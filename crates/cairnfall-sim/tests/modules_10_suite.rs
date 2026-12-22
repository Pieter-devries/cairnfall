//! Comprehensive test suite for all 10 pluggable modular subsystems in `cairnfall-sim`.
//! Verifies vanilla isolation (`MOD_NONE`), each module independently, `MOD_ALL` 32-wave clear,
//! determinism, zero NaN/Inf, and `pack_modules_state()` binary contract.

use cairnfall_sim::factions::FactionId;
use cairnfall_sim::modules::{
    alchemy, ascension, formations, harvesters, modifiers, mutators, powers, relics, targeting,
    veterancy, MODULES_HEADER_LEN, MODULES_TOWER_STRIDE, MOD_ALCHEMY, MOD_ALL, MOD_ASCENSION,
    MOD_FORMATIONS, MOD_HARVESTERS, MOD_MODIFIERS, MOD_MUTATORS, MOD_NONE, MOD_POWERS, MOD_RELICS,
    MOD_TARGETING, MOD_VETERANCY,
};
use cairnfall_sim::sim::{Creep, GameSim, GameState};
use cairnfall_sim::towers::TowerKind;
use cairnfall_sim::waves::{CreepKind, CURATED_WAVES, SKILL_BOSS, SKILL_MAGIC_SHIELD, SKILL_NONE};

fn make_creep(
    id: u32,
    kind: CreepKind,
    x: f32,
    y: f32,
    hp: f32,
    shield: f32,
    speed: f32,
    armor: f32,
    is_flying: bool,
    skills: u16,
) -> Creep {
    Creep {
        id,
        kind,
        x,
        y,
        z: if is_flying { 1.35 } else { 0.0 },
        hp,
        max_hp: hp,
        shield,
        max_shield: shield,
        speed,
        armor,
        regen_rate: 0.0,
        bounty: 5,
        slow_factor: 1.0,
        slow_timer: 0.0,
        heading: std::f32::consts::FRAC_PI_2,
        is_flying,
        leak_damage: 1,
        skills,
        skill_timer: 2.5,
        visual_scale: kind.base_scale(),
        alive: true,
    }
}

fn assert_modules_buf_finite(sim: &mut GameSim, label: &str) {
    let expected_towers = sim.towers.len();
    let buf = sim.pack_modules_state();
    let expected_len = MODULES_HEADER_LEN + expected_towers * MODULES_TOWER_STRIDE;
    assert_eq!(buf.len(), expected_len, "{label}: modules_buf length mismatch");
    assert_eq!(buf[14] as usize, expected_towers, "{label}: header tower_count mismatch");
    for (i, &v) in buf.iter().enumerate() {
        assert!(v.is_finite(), "{label}: non-finite float at modules_buf[{i}]: {v}");
    }
}

// ── 1. Vanilla Isolation & Packed Buffer Contract ────────────────────────────

#[test]
fn vanilla_mod_none_rejects_all_module_actions() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 500;
    assert_eq!(sim.get_module_flags(), MOD_NONE);
    // 2x2 towers adjacent to perimeter rock at (0, 10)
    assert!(sim.place_tower(2, 10, TowerKind::HarpoonRail).is_some());
    assert!(sim.place_tower(4, 10, TowerKind::HarpoonRail).is_some());
    assert!(sim.place_tower(6, 10, TowerKind::HarpoonRail).is_some());

    assert!(!sim.set_targeting(2, 10, targeting::TARGET_STRONGEST));
    assert!(!sim.install_modifier(2, 10, modifiers::MOD_SERRATED));
    assert!(!sim.toggle_siphon(2, 10));
    assert!(!sim.pick_relic(0));
    assert!(!sim.cast_power(powers::POWER_KILN_BARRAGE, 10, 10));

    assert_eq!(sim.modules.formations.formation_count, 0);
    assert_eq!(sim.towers[0].formation_mask, 0);
    assert_eq!(sim.towers[0].mod_slots, [0, 0]);
    assert_eq!(sim.towers[0].targeting_mode, targeting::TARGET_FIRST);
    assert!(!sim.towers[0].is_siphon);
    assert_modules_buf_finite(&mut sim, "vanilla");
}

#[test]
fn pack_modules_state_header_and_tower_rows_match_contract() {
    let mut sim = GameSim::new(FactionId::Stormforge);
    sim.gold = 1000;
    sim.set_module_flags(MOD_ALL);
    sim.set_ascension(6);
    let tid = sim.place_tower(2, 10, TowerKind::Tesla).unwrap();
    assert!(sim.set_targeting(2, 10, targeting::TARGET_AIR_PRIORITY));
    assert!(sim.install_modifier(2, 10, modifiers::MOD_SERRATED));
    assert!(sim.install_modifier(2, 10, modifiers::MOD_FARSIGHT));
    assert!(sim.toggle_siphon(2, 10));

    let buf = sim.pack_modules_state();
    assert_eq!(buf.len(), MODULES_HEADER_LEN + MODULES_TOWER_STRIDE);
    assert_eq!(buf[0] as u32, MOD_ALL);
    assert_eq!(buf[1] as u32, 6);
    assert_eq!(buf[14] as usize, 1);

    let o = MODULES_HEADER_LEN;
    assert_eq!(buf[o] as u32, tid);
    assert_eq!(buf[o + 1] as u8, targeting::TARGET_AIR_PRIORITY);
    assert_eq!(buf[o + 2] as u8, 0); // Recruit
    assert_eq!(buf[o + 3] as u8, modifiers::MOD_SERRATED);
    assert_eq!(buf[o + 4] as u8, modifiers::MOD_FARSIGHT);
    assert_ne!((buf[o + 5] as u8) & formations::FORM_KEYSTONE_WATCH, 0);
    assert_eq!(buf[o + 6], 1.0); // siphoning
}

// ── 2. Formations (MOD_FORMATIONS) ───────────────────────────────────────────

#[test]
fn formations_kiln_battery_and_sell_recompute() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 500;
    sim.set_module_flags(MOD_FORMATIONS);
    // 3 adjacent 2x2 HarpoonRails in a horizontal row
    sim.place_tower(6, 12, TowerKind::HarpoonRail).unwrap();
    sim.place_tower(8, 12, TowerKind::HarpoonRail).unwrap();
    assert_eq!(sim.modules.formations.formation_count, 0);

    sim.place_tower(10, 12, TowerKind::HarpoonRail).unwrap();
    assert!(sim.modules.formations.formation_count >= 1);
    for t in &sim.towers {
        assert_ne!(t.formation_mask & formations::FORM_KILN_BATTERY, 0);
    }

    // Selling the middle tower breaks the 3-in-a-row line immediately
    sim.sell_tower(8, 12).unwrap();
    assert_eq!(sim.modules.formations.formation_count, 0);
    for t in &sim.towers {
        assert_eq!(t.formation_mask & formations::FORM_KILN_BATTERY, 0);
    }
}

#[test]
fn formations_bastion_redoubt_conduit_and_keystone_watch() {
    let mut sim = GameSim::new(FactionId::Stormforge);
    sim.gold = 1000;
    sim.set_module_flags(MOD_FORMATIONS);

    // 2x2 Bastion Redoubt of 2x2 footprints containing StaticPylon + Tesla (triggers Conduit too!)
    sim.place_tower(8, 14, TowerKind::StaticPylon).unwrap();
    sim.place_tower(10, 14, TowerKind::Tesla).unwrap();
    sim.place_tower(8, 16, TowerKind::SparkRepeater).unwrap();
    sim.place_tower(10, 16, TowerKind::Cannon).unwrap();

    let pylon = sim.towers.iter().find(|t| t.col == 8 && t.row == 14).unwrap();
    let tesla = sim.towers.iter().find(|t| t.col == 10 && t.row == 14).unwrap();
    assert_ne!(pylon.formation_mask & formations::FORM_BASTION_REDOUBT, 0);
    assert_ne!(pylon.formation_mask & formations::FORM_CONDUIT, 0);
    assert_ne!(tesla.formation_mask & formations::FORM_CONDUIT, 0);

    // Adjacent to rock pillar (0, 10) -> Keystone Watch
    sim.place_tower(2, 10, TowerKind::SparkRepeater).unwrap();
    let watch = sim.towers.iter().find(|t| t.col == 2 && t.row == 10).unwrap();
    assert_ne!(watch.formation_mask & formations::FORM_KEYSTONE_WATCH, 0);
}

// ── 3. Modifiers (MOD_MODIFIERS) ─────────────────────────────────────────────

#[test]
fn modifiers_two_sockets_validation_refund_and_stat_boost() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 200;
    sim.set_module_flags(MOD_MODIFIERS);
    sim.place_tower(10, 12, TowerKind::HarpoonRail).unwrap(); // 25g -> 175g left

    // Reject invalid mod IDs
    assert!(!sim.install_modifier(10, 12, 0));
    assert!(!sim.install_modifier(10, 12, 9));
    assert!(!sim.install_modifier(10, 12, 255));

    // Install 2 modifiers cleanly (Serrated 20g + Quicksilver 22g)
    assert!(sim.install_modifier(10, 12, modifiers::MOD_SERRATED));
    assert_eq!(sim.gold, 155);
    assert!(sim.install_modifier(10, 12, modifiers::MOD_QUICKSILVER));
    assert_eq!(sim.gold, 133);

    // 3rd modifier rejected (2-socket cap)
    assert!(!sim.install_modifier(10, 12, modifiers::MOD_FARSIGHT));
    assert_eq!(sim.gold, 133);

    // Selling refunds 75% of (25 + 20 + 22 = 67) = 50
    let refund = sim.sell_tower(10, 12).unwrap();
    assert_eq!(refund, 50);

    // Insufficient Shards rejected
    sim.place_tower(8, 12, TowerKind::HarpoonRail).unwrap();
    sim.gold = 10;
    assert!(!sim.install_modifier(8, 12, modifiers::MOD_SERRATED));
}

#[test]
fn modifier_serrated_increases_damage_in_combat() {
    let mut base_sim = GameSim::new(FactionId::Frostborn);
    base_sim.gold = 500;
    base_sim.set_module_flags(MOD_MODIFIERS);
    base_sim.place_tower(8, 12, TowerKind::HarpoonRail).unwrap();
    base_sim.creeps.push(make_creep(1, CreepKind::Brute, 5.5, 6.5, 500.0, 0.0, 0.0, 0.40, false, SKILL_NONE));

    let mut mod_sim = GameSim::new(FactionId::Frostborn);
    mod_sim.gold = 500;
    mod_sim.set_module_flags(MOD_MODIFIERS);
    mod_sim.place_tower(8, 12, TowerKind::HarpoonRail).unwrap();
    assert!(mod_sim.install_modifier(8, 12, modifiers::MOD_SERRATED));
    mod_sim.creeps.push(make_creep(1, CreepKind::Brute, 5.5, 6.5, 500.0, 0.0, 0.0, 0.40, false, SKILL_NONE));

    for _ in 0..180 {
        base_sim.step(1.0 / 60.0);
        mod_sim.step(1.0 / 60.0);
    }
    assert!(mod_sim.creeps[0].hp < base_sim.creeps[0].hp);
}

// ── 4. Alchemy (MOD_ALCHEMY) ─────────────────────────────────────────────────

#[test]
fn alchemy_all_four_reactions_trigger_cleanly() {
    let mut st = alchemy::AlchemyState::new();

    // 1. Brine + Cinder = ScaldingMist
    assert_eq!(st.trigger_or_prime(1, alchemy::PRIMER_BRINE), None);
    assert_eq!(st.trigger_or_prime(1, alchemy::PRIMER_CINDER), Some(alchemy::ReactionKind::ScaldingMist));

    // 2. Surge + Brine = OverloadShock (+ stun)
    assert_eq!(st.trigger_or_prime(2, alchemy::PRIMER_SURGE), None);
    assert_eq!(st.trigger_or_prime(2, alchemy::PRIMER_BRINE), Some(alchemy::ReactionKind::OverloadShock));
    assert!(st.is_stunned(2));

    // 3. Cinder + Briar = WildfireCombustion
    assert_eq!(st.trigger_or_prime(3, alchemy::PRIMER_CINDER), None);
    assert_eq!(st.trigger_or_prime(3, alchemy::PRIMER_BRIAR), Some(alchemy::ReactionKind::WildfireCombustion));

    // 4. Briar + Surge = GroundingCircuit (+ armor shred)
    assert_eq!(st.trigger_or_prime(4, alchemy::PRIMER_BRIAR), None);
    assert_eq!(st.trigger_or_prime(4, alchemy::PRIMER_SURGE), Some(alchemy::ReactionKind::GroundingCircuit));
    assert_eq!(st.armor_shred(4), alchemy::ARMOR_SHRED_AMOUNT);

    assert_eq!(st.total_reactions, 4);
}

#[test]
fn alchemy_reactions_fire_in_live_combat() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 500;
    sim.set_module_flags(MOD_ALCHEMY);
    // Brinewell (Brine) + Depth-Mortar (Siege -> Cinder) triggers ScaldingMist
    sim.place_tower(8, 12, TowerKind::Frost).unwrap();
    sim.place_tower(12, 12, TowerKind::DepthMortar).unwrap();
    sim.creeps.push(make_creep(1, CreepKind::Golem, 5.5, 6.5, 800.0, 0.0, 0.0, 0.20, false, SKILL_NONE));

    for _ in 0..240 {
        sim.step(1.0 / 60.0);
    }
    assert!(sim.modules.alchemy.total_reactions >= 1, "expected ScaldingMist reaction in combat");
}

// ── 5. Harvesters (MOD_HARVESTERS) ───────────────────────────────────────────

#[test]
fn harvesters_siphon_requires_obstacle_disables_weapon_and_pays_out() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 500;
    sim.set_module_flags(MOD_HARVESTERS);

    // Center tile is NOT adjacent to obstacle
    sim.place_tower(10, 12, TowerKind::HarpoonRail).unwrap();
    assert!(!sim.toggle_siphon(10, 12));

    // (2, 10) IS adjacent to 2x2 rock pillar (0, 10)
    sim.place_tower(2, 10, TowerKind::HarpoonRail).unwrap();
    assert!(sim.toggle_siphon(2, 10));
    assert!(sim.towers.iter().find(|t| t.col == 2 && t.row == 10).unwrap().is_siphon);

    // Weapon disabled while siphoning: creep sitting right next to (2,10) takes 0 damage
    sim.creeps.push(make_creep(1, CreepKind::Scout, 1.5, 5.5, 100.0, 0.0, 0.0, 0.0, false, SKILL_NONE));
    for _ in 0..120 {
        sim.step(1.0 / 60.0);
    }
    assert_eq!(sim.creeps[0].hp, 100.0, "siphon tower must not fire");

    // Kill creep manually & verify wave clear pays +8s T1 siphon + 5% interest (capped at 40)
    sim.wave = 1;
    sim.wave_countdown = 0.0;
    sim.state = GameState::WaveActive;
    sim.creeps[0].alive = false;
    sim.gold = 1000;
    sim.step(1.0 / 60.0);
    assert_eq!(sim.modules.harvesters.total_siphon_gold, harvesters::siphon_yield(1));
    assert_eq!(sim.modules.harvesters.total_interest_gold, 40); // min(1000 * 0.05, 40)
    assert_eq!(harvesters::early_send_bonus(99.0), 12);
}

// ── 6. Relics (MOD_RELICS) ───────────────────────────────────────────────────

#[test]
fn relics_draft_rolls_deterministically_picks_and_blocks_leaks() {
    let mut r = relics::RelicsState::new();
    r.roll_draft(4, 0);
    let first_roll = r.draft_choices;
    assert!(first_roll.iter().all(|&id| id >= 0));

    // Deterministic repeat with same seed inputs
    let mut r2 = relics::RelicsState::new();
    r2.roll_draft(4, 0);
    assert_eq!(r2.draft_choices, first_roll);

    // Out-of-range index rejected
    assert!(!r.pick(3));
    assert!(r.pick(1));
    assert!(r.has(first_roll[1] as u8));
    assert_eq!(r.draft_choices, [-1, -1, -1]);
    assert!(!r.pick(0)); // already cleared

    // Tallow Seal blocks 1st leak per act
    r.relic_mask |= 1u32 << relics::RELIC_TALLOW_SEAL;
    assert!(r.try_block_leak(1));
    assert!(!r.try_block_leak(1));
    assert!(r.try_block_leak(2));
}

#[test]
fn relics_draft_triggers_on_wave_4_and_ashwood_siphon_grants_seals() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 50_000;
    sim.set_module_flags(MOD_RELICS);
    // Cover both spawn lanes cleanly across the 28x40 arena
    for &(c, r) in &[(6, 12), (10, 12), (16, 12), (20, 12)] {
        sim.place_tower(c, r, TowerKind::SiphonSpire).unwrap();
        sim.upgrade_tower_path(c as usize, r as usize, 0);
        sim.upgrade_tower_path(c as usize, r as usize, 0);
        sim.upgrade_tower_path(c as usize, r as usize, 0);
    }

    sim.wave = 3; // Next wave is Wave 4 (draft wave)
    sim.start_wave();
    for _ in 0..(90 * 60) {
        sim.step(1.0 / 60.0);
        if sim.state == GameState::Prep {
            break;
        }
    }
    assert!(sim.modules.relics.draft_choices[0] >= 0, "expected relic draft after Wave 4");
    assert!(sim.pick_relic(0));
    assert_ne!(sim.modules.relics.relic_mask, 0);

    // Ashwood Siphon grants +2 Seals on Boss wave clear (Wave 8)
    sim.modules.relics.relic_mask |= 1u32 << relics::RELIC_ASHWOOD_SIPHON;
    let seals_before = sim.lives;
    sim.wave = 7;
    sim.start_wave();
    for _ in 0..(90 * 60) {
        sim.step(1.0 / 60.0);
        if sim.state == GameState::Prep {
            break;
        }
    }
    assert_eq!(sim.lives, seals_before + 2);
}

// ── 7. Veterancy (MOD_VETERANCY) ─────────────────────────────────────────────

#[test]
fn veterancy_ranks_up_from_combat_and_applies_ascendant_capstones() {
    assert_eq!(veterancy::rank_for_xp(0.0), veterancy::RANK_RECRUIT);
    assert_eq!(veterancy::rank_for_xp(60.0), veterancy::RANK_BLOODED);
    assert_eq!(veterancy::rank_for_xp(180.0), veterancy::RANK_HARDENED);
    assert_eq!(veterancy::rank_for_xp(400.0), veterancy::RANK_RIM_FORGED);
    assert_eq!(veterancy::rank_for_xp(800.0), veterancy::RANK_ASCENDANT);

    assert_eq!(veterancy::capstone_bonus_chain(4, TowerKind::Tesla), 1);
    assert_eq!(veterancy::capstone_execute_bonus(4, TowerKind::Ballista, 0.30), 0.20);
    assert_eq!(veterancy::capstone_bonus_splash(4, TowerKind::Cannon), 0.5);
    assert_eq!(veterancy::capstone_bonus_pierce(4, TowerKind::Arrow), 0.15);

    let mut sim = GameSim::new(FactionId::Ironwood);
    sim.gold = 500;
    sim.set_module_flags(MOD_VETERANCY);
    sim.place_tower(8, 12, TowerKind::Ballista).unwrap();
    sim.creeps.push(make_creep(1, CreepKind::Brute, 5.5, 6.5, 400.0, 0.0, 0.0, 0.0, false, SKILL_NONE));

    for _ in 0..600 {
        sim.step(1.0 / 60.0);
    }
    assert!(sim.towers[0].xp >= 60.0, "expected >=60 XP from 400 dmg + kill, got {}", sim.towers[0].xp);
    assert!(sim.towers[0].rank >= veterancy::RANK_BLOODED);
}

// ── 8. Targeting (MOD_TARGETING) ─────────────────────────────────────────────

#[test]
fn targeting_all_five_modes_select_expected_creeps() {
    let modes = [
        (targeting::TARGET_FIRST, 102),        // closest to goal
        (targeting::TARGET_LAST, 101),         // furthest from goal
        (targeting::TARGET_STRONGEST, 103),    // highest hp+shield
        (targeting::TARGET_WEAKEST, 102),      // lowest hp
        (targeting::TARGET_AIR_PRIORITY, 104), // flying creep
    ];

    for (mode, expected_id) in modes {
        let mut sim = GameSim::new(FactionId::Frostborn);
        sim.gold = 500;
        sim.set_module_flags(MOD_TARGETING);
        // 2x2 HarpoonRail at (10, 12) -> world center (5.5, 6.5)
        sim.place_tower(10, 12, TowerKind::HarpoonRail).unwrap();
        assert!(sim.set_targeting(10, 12, mode));

        sim.creeps.push(make_creep(101, CreepKind::Scout, 5.5, 4.5, 200.0, 0.0, 0.0, 0.0, false, SKILL_NONE)); // last
        sim.creeps.push(make_creep(102, CreepKind::Scout, 5.5, 8.5, 50.0, 0.0, 0.0, 0.0, false, SKILL_NONE)); // first + weakest
        sim.creeps.push(make_creep(103, CreepKind::Brute, 4.5, 6.5, 500.0, 100.0, 0.0, 0.0, false, SKILL_MAGIC_SHIELD)); // strongest
        sim.creeps.push(make_creep(104, CreepKind::Hawk, 5.5, 5.5, 180.0, 0.0, 0.0, 0.0, true, SKILL_NONE)); // flying

        sim.step(1.0 / 60.0);
        assert_eq!(sim.projectiles.len(), 1);
        assert_eq!(
            sim.projectiles[0].target_id, expected_id,
            "targeting mode {mode} picked wrong creep"
        );
    }
}

// ── 9. Active Powers (MOD_POWERS) ────────────────────────────────────────────

#[test]
fn powers_blocked_in_prep_work_in_wave_and_respect_cooldowns() {
    let mut sim = GameSim::new(FactionId::Stormforge);
    sim.gold = 500;
    sim.set_module_flags(MOD_POWERS);
    // 2x2 SparkRepeater at (10, 12) -> world center (5.5, 6.5)
    sim.place_tower(10, 12, TowerKind::SparkRepeater).unwrap();

    // Blocked during Prep
    assert!(!sim.cast_power(powers::POWER_KILN_BARRAGE, 10, 12));
    assert!(!sim.cast_power(powers::POWER_BRINE_FREEZE, 10, 12));
    assert!(!sim.cast_power(powers::POWER_GALVANIC_OVERCLOCK, 10, 12));

    sim.wave = 1;
    sim.state = GameState::WaveActive;
    sim.creeps.push(make_creep(1, CreepKind::Brute, 5.5, 6.5, 500.0, 0.0, 1.5, 0.0, false, SKILL_NONE));

    // Invalid power ID & OOB rejected
    assert!(!sim.cast_power(99, 10, 12));
    assert!(!sim.cast_power(powers::POWER_KILN_BARRAGE, -1, 12));

    assert!(sim.cast_power(powers::POWER_KILN_BARRAGE, 10, 12));
    assert!(sim.creeps[0].hp < 500.0);
    assert!(!sim.cast_power(powers::POWER_KILN_BARRAGE, 10, 12)); // on cooldown

    assert!(sim.cast_power(powers::POWER_BRINE_FREEZE, 10, 12));
    assert_eq!(sim.creeps[0].slow_factor, powers::FREEZE_SLOW_FACTOR);

    assert!(sim.cast_power(powers::POWER_GALVANIC_OVERCLOCK, 10, 12));
    assert!(sim.towers[0].overclock_timer > 0.0);

    // Cooldown decays over time
    let cd0 = sim.modules.powers.cooldowns[0];
    sim.step(0.05);
    assert!(sim.modules.powers.cooldowns[0] < cd0);
}

// ── 10. Mutators (MOD_MUTATORS) ──────────────────────────────────────────────

#[test]
fn mutators_rotate_deterministically_and_modify_stats() {
    let mut m = mutators::MutatorsState::new();
    let mut seen = Vec::new();
    for w in 1..=6 {
        m.rotate_for_wave(w);
        seen.push(m.current_id);
    }
    assert_eq!(seen, vec![0, 1, 2, 3, 4, 5]);
    m.rotate_for_wave(7);
    assert_eq!(m.current_id, 0);

    assert_eq!(mutators::range_mult(mutators::MUTATOR_ASH_GALE), 1.12);
    assert_eq!(mutators::creep_speed_mult(mutators::MUTATOR_ASH_GALE, true), 0.90);
    assert_eq!(mutators::tower_damage_mult(mutators::MUTATOR_MAGNETITE_STORM, TowerKind::Tesla), 1.20);
    assert_eq!(mutators::tower_damage_mult(mutators::MUTATOR_THERMAL_UPDRAFT, TowerKind::Cannon), 1.15);
    assert_eq!(mutators::bonus_creep_armor(mutators::MUTATOR_HIGH_PRESSURE), 0.20);
    assert_eq!(mutators::bounty_mult(mutators::MUTATOR_HIGH_PRESSURE), 1.25);

    // Live GameSim mutator rotation check
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.set_module_flags(MOD_MUTATORS);
    assert!(sim.start_wave());
    assert_eq!(sim.modules.mutators.current_id, mutators::MUTATOR_CLEAR_RIM);
    let mut sim2 = GameSim::new(FactionId::Frostborn);
    sim2.set_module_flags(MOD_MUTATORS);
    sim2.wave = 1;
    assert!(sim2.start_wave());
    assert_eq!(sim2.modules.mutators.current_id, mutators::MUTATOR_ASH_GALE);
}

// ── 11. Ascension / Babel Heat (MOD_ASCENSION) ───────────────────────────────

#[test]
fn ascension_heat_clamps_scales_and_applies_boss_shield_and_gold_penalty() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.set_module_flags(MOD_ASCENSION);
    sim.set_ascension(5);
    assert_eq!(sim.modules.ascension.heat, 5);
    assert_eq!(sim.gold, 80); // 95 - 15

    sim.set_ascension(99);
    assert_eq!(sim.modules.ascension.heat, ascension::MAX_HEAT);
    assert_eq!(sim.gold, 70); // 95 - 25
    assert_eq!(sim.modules.ascension.boss_extra_shield_ratio(), 0.35);
    assert!(sim.modules.ascension.creep_hp_mult() > 1.9);
    assert!(sim.modules.ascension.score_mult() > 2.0);

    // Lowering heat back to 0 restores starting Shards cleanly
    sim.set_ascension(0);
    assert_eq!(sim.gold, 95);
    assert_eq!(sim.modules.ascension.boss_extra_shield_ratio(), 0.0);

    // Boss wave spawns with bonus Lattice-Shell at Heat 5+
    sim.set_ascension(6);
    sim.wave = 7; // Wave 8 boss
    sim.start_wave();
    sim.step(1.0 / 60.0);
    let boss = sim.creeps.iter().find(|c| (c.skills & SKILL_BOSS) != 0).unwrap();
    assert!(boss.max_shield > 0.0, "expected Heat 6 boss to gain Lattice-Shell");
}

// ── 12. Full 32-Wave MOD_ALL Combined Soak & Determinism ─────────────────────

fn run_mod_all_campaign() -> (GameState, u32, u32, u32, u32, u32) {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 250_000;
    sim.set_module_flags(MOD_ALL);
    sim.set_ascension(3);

    let mut layout = Vec::new();
    for c in [0, 3, 6, 9, 12, 15, 18, 21] {
        layout.push((c, 6));
    }
    for c in [4, 7, 10, 13, 16, 19, 22, 25] {
        layout.push((c, 12));
    }
    for c in [0, 3, 6, 9, 12, 15, 18, 21] {
        layout.push((c, 18));
    }
    for c in [4, 7, 10, 13, 16, 19, 22, 25] {
        layout.push((c, 24));
    }
    for (i, &(c, r)) in layout.iter().enumerate() {
        let kind = match i % 5 {
            0 => TowerKind::Frost,
            1 => TowerKind::Glacier,
            2 => TowerKind::DepthMortar,
            3 => TowerKind::SiphonSpire,
            _ => TowerKind::HarpoonRail,
        };
        if sim.place_tower(c, r, kind).is_some() {
            sim.upgrade_tower_path(c as usize, r as usize, 0);
            sim.upgrade_tower_path(c as usize, r as usize, 0);
            sim.upgrade_tower_path(c as usize, r as usize, 0);
            sim.upgrade_tower_path(c as usize, r as usize, 1);
            sim.upgrade_tower_path(c as usize, r as usize, 1);
            if i < 4 {
                sim.install_modifier(c as usize, r as usize, modifiers::MOD_SERRATED);
                sim.install_modifier(c as usize, r as usize, modifiers::MOD_QUICKSILVER);
            }
            if i == 0 {
                sim.set_targeting(c as usize, r as usize, targeting::TARGET_STRONGEST);
            }
        }
    }

    for expected_wave in 1..=CURATED_WAVES {
        assert!(sim.start_wave(), "MOD_ALL failed to start Wave {expected_wave}");
        if expected_wave == 1 {
            sim.cast_power(powers::POWER_GALVANIC_OVERCLOCK, 10, 12);
        }
        let mut finished = false;
        for tick in 0..(150 * 60) {
            sim.step(1.0 / 60.0);
            if tick % 900 == 0 {
                assert_modules_buf_finite(&mut sim, &format!("MOD_ALL W{expected_wave}"));
            }
            if sim.state == GameState::Defeat {
                panic!("MOD_ALL defeated on Wave {expected_wave}");
            }
            if expected_wave < CURATED_WAVES && sim.state == GameState::Prep && sim.wave_countdown > 0.0 {
                // Pick any drafted relic deterministically
                if sim.modules.relics.draft_choices[0] >= 0 {
                    assert!(sim.pick_relic(0));
                }
                finished = true;
                break;
            }
            if expected_wave == CURATED_WAVES && sim.state == GameState::Victory {
                finished = true;
                break;
            }
        }
        assert!(finished, "MOD_ALL Wave {expected_wave} timed out");
    }

    assert_modules_buf_finite(&mut sim, "MOD_ALL final");
    (
        sim.state,
        sim.lives,
        sim.kills,
        sim.score,
        sim.modules.alchemy.total_reactions,
        sim.modules.relics.relic_mask,
    )
}

#[test]
fn mod_all_clears_all_32_waves_deterministically() {
    let run1 = run_mod_all_campaign();
    let run2 = run_mod_all_campaign();
    assert_eq!(run1, run2, "MOD_ALL full 32-wave campaign must be strictly deterministic");
    assert_eq!(run1.0, GameState::Victory);
    assert!(run1.1 > 0);
    assert!(run1.4 > 0, "expected alchemy reactions across 32 waves");
    assert_eq!(run1.5.count_ones(), 4, "expected 4 relics drafted (W4, W8, W16, W24)");
}
