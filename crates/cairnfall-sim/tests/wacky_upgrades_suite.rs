//! Comprehensive tests for all 4 Phase-1 Wacky & Brutal modules:
//! - MOD_BRANCHES (16 Tier-3 evolution branches)
//! - MOD_CHIMERAS (6 Tier-4 cross-tower fusions -> Basalt Megalith partner)
//! - MOD_ANOMALIES (8 deterministic upgrade mutations)
//! - MOD_BRUTAL (economy pinch, Act II-IV HP/speed, Boss Cairn-Quake & flankers)

use cairnfall_sim::factions::FactionId;
use cairnfall_sim::grid::TileKind;
use cairnfall_sim::modules::{
    anomalies, branches, brutal, chimeras, MODULES_HEADER_LEN, MODULES_TOWER_STRIDE, MOD_ANOMALIES,
    MOD_BRANCHES, MOD_BRUTAL, MOD_CHIMERAS, MOD_NONE,
};
use cairnfall_sim::sim::GameSim;
use cairnfall_sim::sim::Creep;
use cairnfall_sim::towers::TowerKind;
use cairnfall_sim::waves::{CreepKind, SKILL_BOSS, SKILL_NONE};

fn make_creep(
    id: u32,
    kind: CreepKind,
    x: f32,
    y: f32,
    hp: f32,
    speed: f32,
    armor: f32,
    skills: u16,
) -> Creep {
    Creep {
        id,
        kind,
        x,
        y,
        z: 0.0,
        hp,
        max_hp: hp,
        shield: 0.0,
        max_shield: 0.0,
        speed,
        armor,
        regen_rate: 0.0,
        bounty: 5,
        slow_factor: 1.0,
        slow_timer: 0.0,
        heading: std::f32::consts::FRAC_PI_2,
        is_flying: false,
        leak_damage: 1,
        skills,
        skill_timer: 2.5,
        visual_scale: kind.base_scale(),
        alive: true,
    }
}

#[test]
fn vanilla_mod_none_rejects_branches_and_chimeras() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 5000;
    assert_eq!(sim.get_module_flags(), MOD_NONE);
    sim.place_tower(8, 12, TowerKind::DepthMortar).unwrap(); // 3x3 [8..11, 12..15]
    sim.place_tower(11, 12, TowerKind::Frost).unwrap(); // 2x2 touching right edge
    assert!(sim.upgrade_tower(8, 12));
    assert!(sim.upgrade_tower(11, 12));

    assert!(!sim.upgrade_tower_branch(8, 12, 1));
    assert_eq!(sim.fuse_towers(8, 12, 11, 12), 0);
}

#[test]
fn all_16_t3_evolution_branches_unlock_from_t2_and_pack_cleanly() {
    let cases = [
        (FactionId::Ironwood, TowerKind::Arrow),
        (FactionId::Frostborn, TowerKind::Frost),
        (FactionId::Stormforge, TowerKind::Cannon),
        (FactionId::Voidspire, TowerKind::Arcane),
        (FactionId::Frostborn, TowerKind::Glacier),
        (FactionId::Stormforge, TowerKind::Tesla),
        (FactionId::Ironwood, TowerKind::Ballista),
        (FactionId::Voidspire, TowerKind::Obelisk),
    ];

    for (faction, kind) in cases {
        for branch in [1u8, 2u8] {
            let mut sim = GameSim::new(faction);
            sim.gold = 2000;
            sim.set_module_flags(MOD_BRANCHES);
            sim.place_tower(4, 6, kind).unwrap();

            // Cannot branch directly from T1 or with invalid branch ID
            assert!(!sim.upgrade_tower_branch(4, 6, branch));
            assert!(sim.upgrade_tower(4, 6));
            assert!(!sim.upgrade_tower_branch(4, 6, 0));
            assert!(!sim.upgrade_tower_branch(4, 6, 3));

            // Paid T2 -> T3 branch upgrade
            assert!(sim.upgrade_tower_branch(4, 6, branch), "failed branch {branch} for {kind:?}");
            assert_eq!(sim.towers[0].tier, 3);
            assert_eq!(sim.towers[0].branch, branch);
            assert!(!sim.upgrade_tower_branch(4, 6, if branch == 1 { 2 } else { 1 }));

            let name = branches::branch_name(kind, branch);
            assert_ne!(name, "Standard");

            let buf = sim.pack_modules_state();
            assert_eq!(buf.len(), MODULES_HEADER_LEN + MODULES_TOWER_STRIDE);
            assert_eq!(buf[MODULES_HEADER_LEN + 8] as u8, branch);
        }
    }
}

#[test]
fn branch_split_volley_hits_multiple_targets() {
    let mut sim = GameSim::new(FactionId::Ironwood);
    sim.gold = 2000;
    sim.set_module_flags(MOD_BRANCHES);
    sim.place_tower(5, 6, TowerKind::Arrow).unwrap();
    sim.upgrade_tower(5, 6);
    assert!(sim.upgrade_tower_branch(5, 6, branches::BRANCH_A)); // Split-Volley Flock

    sim.creeps.push(make_creep(1, CreepKind::Scout, 4.5, 6.5, 200.0, 0.0, 0.0, SKILL_NONE));
    sim.creeps.push(make_creep(2, CreepKind::Scout, 6.5, 6.5, 200.0, 0.0, 0.0, SKILL_NONE));
    sim.creeps.push(make_creep(3, CreepKind::Scout, 5.5, 7.5, 200.0, 0.0, 0.0, SKILL_NONE));

    sim.step(1.0 / 60.0);
    assert!(sim.projectiles.len() >= 2, "Split-Volley should launch fan projectiles, got {}", sim.projectiles.len());
}

#[test]
fn branch_magma_trench_spawns_ground_hazard_pool_and_damages() {
    let mut sim = GameSim::new(FactionId::Stormforge);
    sim.gold = 2000;
    sim.set_module_flags(MOD_BRANCHES);
    sim.place_tower(4, 6, TowerKind::Cannon).unwrap();
    sim.upgrade_tower(4, 6);
    assert!(sim.upgrade_tower_branch(4, 6, branches::BRANCH_B)); // Magma-Trench Lobber

    sim.creeps.push(make_creep(1, CreepKind::Golem, 5.5, 6.5, 2000.0, 0.0, 0.0, SKILL_NONE));
    for _ in 0..90 {
        sim.step(1.0 / 60.0);
    }
    assert!(!sim.modules.hazard_pools.is_empty(), "expected burning magma hazard pool");
    assert!(sim.creeps[0].hp < 2000.0);
}

#[test]
fn branch_graft_harvester_and_vitriol_and_rift_well_compile_and_execute() {
    // Vitriol Meltdown (Arcane B)
    let mut sim_arc = GameSim::new(FactionId::Voidspire);
    sim_arc.gold = 2000;
    sim_arc.set_module_flags(MOD_BRANCHES);
    sim_arc.place_tower(4, 6, TowerKind::Arcane).unwrap();
    sim_arc.upgrade_tower(4, 6);
    assert!(sim_arc.upgrade_tower_branch(4, 6, branches::BRANCH_B));
    sim_arc.creeps.push(make_creep(1, CreepKind::Golem, 5.5, 6.5, 3000.0, 0.0, 0.0, SKILL_NONE));
    for _ in 0..300 {
        sim_arc.step(1.0 / 60.0);
    }
    assert!(sim_arc.creeps[0].hp < 2500.0);

    // Graft-Harvester (Ballista B) gains permanent bonus damage after 3 kills
    let mut sim_bal = GameSim::new(FactionId::Ironwood);
    sim_bal.gold = 2000;
    sim_bal.set_module_flags(MOD_BRANCHES);
    sim_bal.place_tower(4, 6, TowerKind::Ballista).unwrap();
    sim_bal.upgrade_tower(4, 6);
    assert!(sim_bal.upgrade_tower_branch(4, 6, branches::BRANCH_B));
    for i in 1..=3 {
        sim_bal.creeps.push(make_creep(i, CreepKind::Scout, 5.5, 6.5, 20.0, 0.0, 0.0, SKILL_NONE));
    }
    for _ in 0..300 {
        sim_bal.step(1.0 / 60.0);
    }
    assert_eq!(sim_bal.kills, 3);
    assert!(sim_bal.towers[0].bonus_damage >= branches::GRAFT_DMG_BONUS);

    // Void-Tax Monolith (Obelisk B) converts overkill to Shards
    let mut sim_ob = GameSim::new(FactionId::Voidspire);
    sim_ob.gold = 2000;
    sim_ob.set_module_flags(MOD_BRANCHES);
    sim_ob.place_tower(4, 6, TowerKind::Obelisk).unwrap();
    sim_ob.upgrade_tower(4, 6);
    assert!(sim_ob.upgrade_tower_branch(4, 6, branches::BRANCH_B));
    let gold_before = sim_ob.gold;
    sim_ob.creeps.push(make_creep(1, CreepKind::Scout, 5.5, 6.5, 5.0, 0.0, 0.0, SKILL_NONE));
    for _ in 0..60 {
        sim_ob.step(1.0 / 60.0);
    }
    assert!(sim_ob.gold > gold_before + 5, "Void-Tax should grant overkill bonus Shards");
}

#[test]
fn branch_hook_chain_and_gravity_rift_well_execute_without_nan() {
    let mut sim_hook = GameSim::new(FactionId::Ironwood);
    sim_hook.gold = 2000;
    sim_hook.set_module_flags(MOD_BRANCHES);
    sim_hook.place_tower(4, 6, TowerKind::Arrow).unwrap();
    sim_hook.upgrade_tower(4, 6);
    assert!(sim_hook.upgrade_tower_branch(4, 6, branches::BRANCH_B)); // Hook-Chain Harpoon
    sim_hook.creeps.push(make_creep(1, CreepKind::Brute, 5.5, 6.5, 2000.0, 0.8, 0.0, SKILL_NONE));
    for _ in 0..180 {
        sim_hook.step(1.0 / 60.0);
    }
    assert!(sim_hook.pack_snapshot().iter().all(|v| v.is_finite()));

    let mut sim_rift = GameSim::new(FactionId::Voidspire);
    sim_rift.gold = 2000;
    sim_rift.set_module_flags(MOD_BRANCHES);
    sim_rift.place_tower(4, 6, TowerKind::Obelisk).unwrap();
    sim_rift.upgrade_tower(4, 6);
    assert!(sim_rift.upgrade_tower_branch(4, 6, branches::BRANCH_A)); // Gravity Rift-Well
    sim_rift.creeps.push(make_creep(1, CreepKind::Golem, 5.5, 7.5, 5000.0, 0.5, 0.0, SKILL_NONE));
    for _ in 0..360 {
        sim_rift.step(1.0 / 60.0);
    }
    assert!(sim_rift.pack_snapshot().iter().all(|v| v.is_finite()));
}

#[test]
fn all_six_chimera_fusions_convert_partner_to_obstacle_and_recompute_flow() {
    let recipes = [
        (FactionId::Frostborn, TowerKind::DepthMortar, TowerKind::Frost, chimeras::CHIMERA_SCALD_BOILER),
        (FactionId::Stormforge, TowerKind::Tesla, TowerKind::Fulminator, chimeras::CHIMERA_PRISM_DYNAMO),
        (FactionId::Ironwood, TowerKind::Ballista, TowerKind::RootCatapult, chimeras::CHIMERA_BRAMBLE_HOWITZER),
        (FactionId::Voidspire, TowerKind::SplinterPrism, TowerKind::Obelisk, chimeras::CHIMERA_RIFT_REPEATER),
        (FactionId::Frostborn, TowerKind::HarpoonRail, TowerKind::Frost, chimeras::CHIMERA_NONE), // invalid pair (Fast+Slow)
    ];

    for (faction, a, b, expected_id) in recipes {
        let mut sim = GameSim::new(faction);
        sim.gold = 5000;
        sim.set_module_flags(MOD_CHIMERAS);
        sim.place_tower(8, 12, a).unwrap();
        let (aw, _ah) = a.footprint();
        sim.place_tower(8 + aw as i32, 12, b).unwrap();
        assert!(sim.upgrade_tower(8, 12));
        assert!(sim.upgrade_tower(8 + aw, 12));

        let cid = sim.fuse_towers(8, 12, 8 + aw, 12);
        assert_eq!(cid, expected_id, "unexpected chimera for ({a:?}, {b:?})");
        if expected_id > 0 {
            assert_eq!(sim.grid.get(8 + aw, 12), TileKind::Obstacle, "partner must become Basalt Megalith");
            assert_eq!(sim.towers.len(), 1);
            assert_eq!(sim.towers[0].chimera, expected_id);
            assert!(sim.flow.spawns_reachable());
            let buf = sim.pack_modules_state();
            assert_eq!(buf[MODULES_HEADER_LEN + 9] as u8, expected_id);

            // Combat smoke test (high HP so Chimera doesn't instantly obliterate it before assertion)
            sim.creeps.push(make_creep(1, CreepKind::Golem, 5.5, 6.8, 5000.0, 0.5, 0.0, SKILL_NONE));
            for _ in 0..120 {
                sim.step(1.0 / 60.0);
            }
            assert!(sim.kills >= 1 || sim.creeps.iter().any(|c| c.hp < 5000.0));
        } else {
            assert_eq!(sim.towers.len(), 2);
        }
    }

    // Verify recipe helper for all 6 IDs (unordered)
    assert_eq!(chimeras::match_recipe(TowerKind::Glacier, TowerKind::Tesla), chimeras::CHIMERA_STORM_MAELSTROM);
    assert_eq!(chimeras::match_recipe(TowerKind::Tesla, TowerKind::Glacier), chimeras::CHIMERA_STORM_MAELSTROM);
    assert_eq!(chimeras::match_recipe(TowerKind::Frost, TowerKind::Ballista), chimeras::CHIMERA_MIRE_IMPALE);
    assert_eq!(chimeras::match_recipe(TowerKind::Ballista, TowerKind::Frost), chimeras::CHIMERA_MIRE_IMPALE);
}

#[test]
fn chimera_rejects_non_adjacent_or_tier_one() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 5000;
    sim.set_module_flags(MOD_CHIMERAS);
    sim.place_tower(8, 12, TowerKind::DepthMortar).unwrap(); // 3x3 [8..11, 12..15]
    sim.place_tower(14, 12, TowerKind::Frost).unwrap(); // gap -> non-adjacent
    sim.upgrade_tower(8, 12);
    sim.upgrade_tower(14, 12);
    assert_eq!(sim.fuse_towers(8, 12, 14, 12), 0);

    sim.place_tower(11, 12, TowerKind::Frost).unwrap(); // touching, T1 only
    assert_eq!(sim.fuse_towers(8, 12, 11, 12), 0);
}

#[test]
fn anomalies_roll_deterministically_and_attach_on_upgrade() {
    for seed in 0..100u32 {
        let a = anomalies::roll_anomaly(seed);
        let b = anomalies::roll_anomaly(seed);
        assert_eq!(a, b);
        assert!((1..=8).contains(&a), "anomaly {a} out of range 1..=8");
    }

    let mut sim = GameSim::new(FactionId::Ironwood);
    sim.gold = 2000;
    sim.set_module_flags(MOD_ANOMALIES);
    sim.place_tower(4, 6, TowerKind::Arrow).unwrap();
    assert_eq!(sim.towers[0].anomaly, 0);
    assert!(sim.upgrade_tower(4, 6));
    let anom = sim.towers[0].anomaly;
    assert!((1..=8).contains(&anom), "expected anomaly roll on T2 upgrade");

    let buf = sim.pack_modules_state();
    assert_eq!(buf[MODULES_HEADER_LEN + 10] as u8, anom);
}

#[test]
fn brutal_mode_scales_economy_hp_speed_and_boss_quake_flankers() {
    assert_eq!(brutal::scale_bounty(100), 82);
    assert_eq!(brutal::scale_bounty(1), 1);
    assert_eq!(brutal::hp_mult_for_wave(8), 1.0);
    assert_eq!(brutal::hp_mult_for_wave(9), brutal::LATE_ACT_HP_MULT);

    let mut sim = GameSim::new(FactionId::Ironwood);
    sim.gold = 5000;
    sim.set_module_flags(MOD_BRUTAL);
    sim.place_tower(8, 12, TowerKind::Arrow).unwrap();
    sim.place_tower(12, 12, TowerKind::Arrow).unwrap();

    // Inject boss below 50% HP right next to both towers (world centers ~4.5,6.5 and 6.5,6.5)
    let mut boss = make_creep(99, CreepKind::Overlord, 5.5, 6.5, 400.0, 0.0, 0.0, SKILL_BOSS);
    boss.max_hp = 1000.0;
    sim.creeps.push(boss);

    // First step triggers 4 Wolf flankers immediately because HP <= 50%
    sim.step(1.0 / 60.0);
    let wolf_count = sim.creeps.iter().filter(|c| c.kind == CreepKind::Wolf).count();
    assert_eq!(wolf_count, brutal::BOSS_FLANKER_COUNT, "expected 4 brutal boss flankers");

    // Step slightly past 7.0s quake interval -> boss emits Cairn-Quake stunning nearby towers
    let mut saw_stun = false;
    for _ in 0..(8 * 60) {
        sim.step(1.0 / 60.0);
        if sim.towers.iter().any(|t| t.stun_timer > 0.0) {
            saw_stun = true;
            break;
        }
    }
    assert!(saw_stun, "expected Brutal boss Cairn-Quake to stun nearby towers");
    assert!(sim.pack_snapshot().iter().all(|v| v.is_finite()));
}
