//! Comprehensive headless Rust test suite verifying all 32 curated waves,
//! 16 escalating enemy archetypes, 8 deterministic skills, pedagogical counter-play,
//! undefended + defended full-campaign soak, Endless transition, and all 4 factions.
//! Owned by @coding-manager.

use std::collections::HashSet;

use cairnfall_sim::factions::FactionId;
use cairnfall_sim::sim::{Creep, GameSim, GameState, CREEP_STRIDE, SNAPSHOT_HEADER_LEN};
use cairnfall_sim::towers::TowerKind;
use cairnfall_sim::waves::{
    wave_spec, CreepKind, CREEP_KIND_COUNT, CURATED_WAVES, SKILL_AURA_HEAL, SKILL_BOSS,
    SKILL_ENRAGED_ACTIVE, SKILL_FROST_WARD, SKILL_HASTE_SURGE, SKILL_MAGIC_SHIELD, SKILL_NONE,
    SKILL_REGEN, SKILL_SPLITTER,
};

fn make_creep(
    id: u32,
    kind: CreepKind,
    x: f32,
    y: f32,
    hp: f32,
    shield: f32,
    speed: f32,
    armor: f32,
    regen_rate: f32,
    skills: u16,
    is_flying: bool,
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
        regen_rate,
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

fn build_strong_maze(sim: &mut GameSim, upgrade_tier: u8, primary: TowerKind, support: TowerKind) {
    // Multi-footprint 28x40 Wintermaul zig-zag spaced for 2x2 and 3x3 towers.
    // Alternating gaps keep both 2x2 top spawns clearly reachable.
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
            1 => primary,
            2 => support,
            3 => TowerKind::Arcane,
            _ => TowerKind::Arrow,
        };
        if sim.place_tower(c, r, kind).is_some() {
            let max_p0 = match upgrade_tier {
                0 | 1 => 0,
                2 => 1,
                3 => 3,
                _ => 4,
            };
            for _ in 0..max_p0 {
                sim.upgrade_tower_path(c as usize, r as usize, 0);
            }
            if upgrade_tier >= 3 {
                sim.upgrade_tower_path(c as usize, r as usize, 1);
                sim.upgrade_tower_path(c as usize, r as usize, 1);
            }
        }
    }
}

fn assert_snapshot_finite(sim: &mut GameSim, label: &str) {
    let snap = sim.pack_snapshot();
    assert!(snap.len() >= SNAPSHOT_HEADER_LEN, "{label}: short snapshot");
    let creep_count = snap[11] as usize;
    let tower_count = snap[10] as usize;
    let left_len = snap[14] as usize;
    let right_len = snap[15] as usize;
    let creeps_offset = SNAPSHOT_HEADER_LEN
        + cairnfall_sim::grid::CELL_COUNT
        + left_len
        + right_len
        + tower_count * cairnfall_sim::sim::TOWER_STRIDE;
    for i in 0..creep_count {
        let scale = snap[creeps_offset + i * CREEP_STRIDE + 10];
        assert!(scale > 0.4 && scale < 2.5, "{label}: out-of-range visual scale {scale}");
    }
    for (idx, &v) in snap.iter().enumerate() {
        assert!(v.is_finite(), "{label}: non-finite snapshot float at {idx}: {v}");
    }
}

// ── 1. Structural & Escalation Invariants Across All 32 Waves ─────────────────

#[test]
fn all_32_waves_have_valid_specs_and_cover_all_16_archetypes() {
    assert_eq!(CURATED_WAVES, 32);
    let mut seen_kinds = HashSet::new();
    let mut seen_skills = 0u16;

    for w in 1..=CURATED_WAVES {
        let spec = wave_spec(w);
        assert_eq!(spec.wave, w);
        assert!((1..=4).contains(&spec.act), "W{w} invalid act {}", spec.act);
        assert!(!spec.name.is_empty(), "W{w} empty name");
        assert!(!spec.player_test.is_empty(), "W{w} empty player_test");
        assert!((1..=3).contains(&spec.group_count), "W{w} invalid group_count");
        assert!(spec.total_count() > 0, "W{w} zero total creeps");
        assert!(spec.total_bounty() > 0, "W{w} zero total bounty");

        for g in spec.active_groups() {
            assert!(g.count > 0, "W{w} group has 0 count");
            assert!(g.hp > 0.0 && g.hp.is_finite(), "W{w} invalid hp {}", g.hp);
            assert!(g.shield >= 0.0 && g.shield.is_finite(), "W{w} invalid shield");
            assert!(g.speed > 0.0 && g.speed < 6.0, "W{w} invalid speed {}", g.speed);
            assert!((0.0..=0.75).contains(&g.armor), "W{w} armor out of range {}", g.armor);
            assert!(g.regen_rate >= 0.0 && g.regen_rate <= 0.1, "W{w} invalid regen");
            assert!(g.spawn_interval > 0.05 && g.spawn_interval <= 4.0, "W{w} invalid interval");
            assert!(g.visual_scale >= 0.60 && g.visual_scale <= 1.75, "W{w} invalid scale");
            assert!(!g.kind.model_key().is_empty());
            assert!(!g.kind.display_name().is_empty());
            seen_kinds.insert(g.kind);
            seen_skills |= g.skills;
        }
    }

    assert_eq!(
        seen_kinds.len(),
        CREEP_KIND_COUNT,
        "All 16 creep archetypes must appear in Waves 1..=32 (missing {:?})",
        CreepKind::ALL
            .iter()
            .filter(|k| !seen_kinds.contains(k))
            .collect::<Vec<_>>()
    );

    let required_skills = SKILL_REGEN
        | SKILL_FROST_WARD
        | SKILL_MAGIC_SHIELD
        | SKILL_SPLITTER
        | SKILL_HASTE_SURGE
        | SKILL_AURA_HEAL
        | SKILL_BOSS;
    assert_eq!(seen_skills & required_skills, required_skills, "All 7 static wave skills must appear");
}

#[test]
fn visual_scale_and_ehp_escalate_strictly_across_acts_and_bosses() {
    let mut act_avg_scale = [0.0_f32; 4];
    let mut act_max_scale = [0.0_f32; 4];
    let mut act_avg_ehp = [0.0_f32; 4];

    for act in 1..=4usize {
        let start = (act - 1) * 8 + 1;
        let end = act * 8;
        let mut scale_sum = 0.0;
        let mut ehp_sum = 0.0;
        let mut max_s = 0.0_f32;
        let mut non_boss_max = 0.0_f32;
        let mut boss_max = 0.0_f32;

        for w in start..=end {
            let spec = wave_spec(w as u32);
            assert_eq!(spec.act as usize, act);
            let s = spec.max_visual_scale();
            scale_sum += s;
            ehp_sum += spec.total_ehp();
            max_s = max_s.max(s);
            if spec.has_skill(SKILL_BOSS) {
                boss_max = boss_max.max(s);
            } else {
                non_boss_max = non_boss_max.max(s);
            }
        }
        assert!(
            boss_max > non_boss_max,
            "Act {act} boss scale ({boss_max}) must exceed non-boss max scale ({non_boss_max})"
        );
        act_avg_scale[act - 1] = scale_sum / 8.0;
        act_max_scale[act - 1] = max_s;
        act_avg_ehp[act - 1] = ehp_sum / 8.0;
    }

    for i in 0..3 {
        assert!(
            act_avg_scale[i] < act_avg_scale[i + 1],
            "Avg visual scale must rise Act {} ({}) < Act {} ({})",
            i + 1, act_avg_scale[i], i + 2, act_avg_scale[i + 1]
        );
        assert!(
            act_max_scale[i] < act_max_scale[i + 1],
            "Peak boss visual scale must rise Act {} ({}) < Act {} ({})",
            i + 1, act_max_scale[i], i + 2, act_max_scale[i + 1]
        );
        assert!(
            act_avg_ehp[i] < act_avg_ehp[i + 1],
            "Avg EHP must rise Act {} ({}) < Act {} ({})",
            i + 1, act_avg_ehp[i], i + 2, act_avg_ehp[i + 1]
        );
    }

    let w32_ehp = wave_spec(32).total_ehp();
    for w in 1..32 {
        assert!(
            w32_ehp > wave_spec(w).total_ehp(),
            "Final Boss Wave 32 EHP ({w32_ehp}) must exceed Wave {w} EHP ({})",
            wave_spec(w).total_ehp()
        );
    }
}

// ── 2. Individual Enemy Skill Unit Tests ──────────────────────────────────────

#[test]
fn skill_regen_heals_and_caps_at_max_hp() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    let mut c = make_creep(1, CreepKind::Troll, 5.5, 5.5, 100.0, 0.0, 0.0, 0.0, 0.10, SKILL_REGEN, false);
    c.hp = 50.0;
    sim.creeps.push(c);

    for _ in 0..120 { // 2.0s @ 10%/s = +20 HP
        sim.step(1.0 / 60.0);
    }
    assert!((sim.creeps[0].hp - 70.0).abs() < 1.0, "expected ~70 HP, got {}", sim.creeps[0].hp);

    for _ in 0..600 { // caps cleanly at max_hp
        sim.step(1.0 / 60.0);
    }
    assert_eq!(sim.creeps[0].hp, 100.0);
}

#[test]
fn skill_frost_ward_resists_slow() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    sim.gold = 500;
    // 2x2 Frost at (8, 12) -> world center (4.5, 6.5)
    sim.place_tower(8, 12, TowerKind::Frost).unwrap();

    sim.creeps.push(make_creep(1, CreepKind::Scout, 5.5, 6.5, 500.0, 0.0, 0.0, 0.0, 0.0, SKILL_NONE, false));
    sim.creeps.push(make_creep(2, CreepKind::Golem, 5.5, 6.5, 500.0, 0.0, 0.0, 0.0, 0.0, SKILL_FROST_WARD, false));

    for _ in 0..60 {
        sim.step(1.0 / 60.0);
    }
    let normal = sim.creeps.iter().find(|c| c.id == 1).unwrap();
    let warded = sim.creeps.iter().find(|c| c.id == 2).unwrap();
    assert!(normal.slow_factor < 0.75, "normal creep should be strongly slowed ({})", normal.slow_factor);
    assert!(
        warded.slow_factor > normal.slow_factor,
        "Frost Ward creep ({}) must resist slow compared to normal ({})",
        warded.slow_factor,
        normal.slow_factor
    );
}

#[test]
fn skill_magic_shield_absorbs_before_hp_and_depletes() {
    let mut sim = GameSim::new(FactionId::Ironwood);
    sim.gold = 500;
    // 2x2 Arrow at (8, 12) -> world center (4.5, 6.5)
    sim.place_tower(8, 12, TowerKind::Arrow).unwrap();
    sim.creeps.push(make_creep(1, CreepKind::Shaman, 5.5, 6.5, 200.0, 40.0, 0.0, 0.0, 0.0, SKILL_MAGIC_SHIELD, false));

    // Tick until first shot lands (15 dmg <= 40 shield -> HP must stay untouched!)
    for _ in 0..25 {
        sim.step(1.0 / 60.0);
    }
    assert!(sim.creeps[0].shield < 40.0, "shield should absorb arrow damage");
    assert_eq!(sim.creeps[0].hp, 200.0, "HP must remain intact while shield holds");

    // Continue firing until shield breaks and HP drops
    for _ in 0..200 {
        sim.step(1.0 / 60.0);
    }
    assert_eq!(sim.creeps[0].shield, 0.0);
    assert!(sim.creeps[0].hp < 200.0);
}

#[test]
fn skill_splitter_spawns_two_beetles_on_death_and_clears() {
    let mut sim = GameSim::new(FactionId::Voidspire);
    sim.gold = 500;
    sim.place_tower(8, 12, TowerKind::Obelisk).unwrap();
    sim.creeps.push(make_creep(1, CreepKind::Broodmother, 5.5, 6.5, 30.0, 0.0, 0.0, 0.0, 0.0, SKILL_SPLITTER, false));

    let mut saw_split = false;
    for _ in 0..30 {
        sim.step(1.0 / 60.0);
        if sim.creeps.iter().filter(|c| c.kind == CreepKind::Beetle).count() == 2 {
            saw_split = true;
            break;
        }
    }
    assert!(saw_split, "killing Broodmother must spawn exactly 2 Ice Beetles");
    assert_eq!(sim.kills, 1);

    // Obelisk cleans up the split children cleanly
    for _ in 0..180 {
        sim.step(1.0 / 60.0);
    }
    assert!(sim.creeps.is_empty());
    assert_eq!(sim.kills, 3);
}

#[test]
fn skill_haste_surge_triggers_below_half_hp_and_boosts_speed() {
    let mut sim = GameSim::new(FactionId::Ironwood);
    sim.gold = 500;
    sim.place_tower(8, 12, TowerKind::Arrow).unwrap();
    let base_speed = 1.80;
    sim.creeps.push(make_creep(1, CreepKind::Berserker, 5.5, 6.5, 60.0, 0.0, base_speed, 0.0, 0.0, SKILL_HASTE_SURGE, false));

    let mut enraged = false;
    for _ in 0..240 {
        sim.step(1.0 / 60.0);
        if let Some(c) = sim.creeps.first() {
            if (c.skills & SKILL_ENRAGED_ACTIVE) != 0 {
                enraged = true;
                assert!(
                    (c.speed - base_speed * 1.45).abs() < 0.01,
                    "expected speed {}, got {}",
                    base_speed * 1.45,
                    c.speed
                );
                break;
            }
        }
    }
    assert!(enraged, "Berserker should trigger Haste Surge below 50% HP");
}

#[test]
fn skill_aura_heal_restores_nearby_allies() {
    let mut sim = GameSim::new(FactionId::Frostborn);
    let shaman = make_creep(1, CreepKind::Shaman, 5.5, 5.5, 100.0, 0.0, 0.0, 0.0, 0.0, SKILL_AURA_HEAL, false);
    let mut ally = make_creep(2, CreepKind::Shieldbearer, 6.5, 5.5, 200.0, 0.0, 0.0, 0.0, 0.0, SKILL_NONE, false);
    ally.hp = 100.0;
    sim.creeps.push(shaman);
    sim.creeps.push(ally);

    for _ in 0..160 { // > 2.5s pulse interval
        sim.step(1.0 / 60.0);
    }
    assert!(
        sim.creeps[1].hp > 105.0,
        "Aura Heal should restore nearby ally (+6% max HP = 112), got {}",
        sim.creeps[1].hp
    );
}

// ── 3. Pedagogical Counter-Tests (Proving Each Wave Type Tests the Player) ───

#[test]
fn air_waves_leak_against_cannon_only_and_clear_with_anti_air() {
    for wave in [7, 13, 19, 25, 30] {
        // Cannon-only (3x3 cannons spaced by 3) fails completely against flying waves
        let mut cannon_sim = GameSim::new(FactionId::Stormforge);
        cannon_sim.gold = 50_000;
        for c in [3, 6, 9, 12, 15, 18, 21] {
            cannon_sim.place_tower(c, 12, TowerKind::Cannon);
        }
        cannon_sim.wave = wave - 1;
        cannon_sim.start_wave();
        for _ in 0..(40 * 60) {
            cannon_sim.step(1.0 / 60.0);
        }
        assert!(cannon_sim.lives < 20, "Wave {wave} flyers must bypass Cannon-only defense");

        // Anti-air Arcanes/Teslas (2x2 spaced by 3, upgraded 3-2-0) clear the same air wave cleanly
        let mut aa_sim = GameSim::new(FactionId::Stormforge);
        aa_sim.gold = 50_000;
        for r in [10, 15, 20, 25] {
            for c in [4, 7, 10, 13, 16, 19, 22] {
                let kind = if (c + r) % 2 == 0 { TowerKind::Fulminator } else { TowerKind::Tesla };
                if aa_sim.place_tower(c, r, kind).is_some() {
                    aa_sim.upgrade_tower_path(c as usize, r as usize, 0);
                    aa_sim.upgrade_tower_path(c as usize, r as usize, 0);
                    aa_sim.upgrade_tower_path(c as usize, r as usize, 0);
                    aa_sim.upgrade_tower_path(c as usize, r as usize, 1);
                    aa_sim.upgrade_tower_path(c as usize, r as usize, 1);
                }
            }
        }
        aa_sim.wave = wave - 1;
        aa_sim.start_wave();
        for _ in 0..(60 * 60) {
            aa_sim.step(1.0 / 60.0);
            if aa_sim.state == GameState::Prep {
                break;
            }
        }
        assert_eq!(aa_sim.lives, 20, "Wave {wave} must be clearable by strong anti-air");
    }
}

#[test]
fn heavy_armor_wave_punishes_low_pierce_arrows_vs_arcane() {
    let mut arrow_sim = GameSim::new(FactionId::Frostborn);
    arrow_sim.gold = 500;
    // 2x2 low-pierce HarpoonRails around world (5.5, 7.5) = nav (11, 15)
    for &(c, r) in &[(8, 12), (12, 12), (8, 16), (12, 16)] {
        arrow_sim.place_tower(c, r, TowerKind::HarpoonRail);
    }
    arrow_sim.creeps.push(make_creep(1, CreepKind::Dreadnought, 5.5, 7.5, 800.0, 0.0, 0.0, 0.68, 0.0, SKILL_NONE, false));

    let mut arcane_sim = GameSim::new(FactionId::Frostborn);
    arcane_sim.gold = 500;
    arcane_sim.place_tower(8, 12, TowerKind::SiphonSpire);
    arcane_sim.creeps.push(make_creep(1, CreepKind::Dreadnought, 5.5, 7.5, 800.0, 0.0, 0.0, 0.68, 0.0, SKILL_NONE, false));

    for _ in 0..300 {
        arrow_sim.step(1.0 / 60.0);
        arcane_sim.step(1.0 / 60.0);
    }
    let arrow_dmg = 800.0 - arrow_sim.creeps[0].hp;
    let arcane_dmg = 800.0 - arcane_sim.creeps[0].hp;
    assert!(
        arcane_dmg > arrow_dmg * 0.9,
        "1 SiphonSpire (55g, 78% pierce) should rival or beat 4 HarpoonRails (100g, 14% pierce) vs 68% armor: siphon={arcane_dmg:.1} harpoon={arrow_dmg:.1}"
    );
}

// ── 4. Full 32-Wave Headless Campaign Soak, Victory, Endless & All 4 Factions ─

#[test]
fn all_32_waves_undefended_soak_completes_without_nan_or_hang() {
    for w in 1..=CURATED_WAVES {
        let mut sim = GameSim::new(FactionId::Frostborn);
        sim.lives = 500;
        sim.wave = w - 1;
        assert!(sim.start_wave(), "failed to start wave {w}");
        let mut cleared = false;
        for tick in 0..(120 * 60) {
            sim.step(1.0 / 60.0);
            if tick % 300 == 0 {
                assert_snapshot_finite(&mut sim, &format!("undefended W{w} t={tick}"));
            }
            if sim.wave_countdown > 0.0 || sim.state == GameState::Victory {
                cleared = true;
                break;
            }
        }
        assert!(cleared, "Undefended Wave {w} hung without finishing");
        assert!(sim.lives < 500, "Undefended Wave {w} should deal leak damage");
        if w == CURATED_WAVES {
            assert_eq!(sim.state, GameState::Victory, "Wave 32 must transition to Victory");
        }
    }
}

#[test]
fn all_32_waves_defended_clear_reaches_victory_and_unlocks_endless() {
    let mut sim = GameSim::new(FactionId::Voidspire);
    sim.gold = 250_000;
    build_strong_maze(&mut sim, 3, TowerKind::Obelisk, TowerKind::Tesla);

    for expected_wave in 1..=CURATED_WAVES {
        assert!(sim.start_wave(), "failed to start Wave {expected_wave}");
        assert_eq!(sim.wave, expected_wave);

        let mut finished = false;
        for tick in 0..(150 * 60) {
            sim.step(1.0 / 60.0);
            if tick % 600 == 0 {
                assert_snapshot_finite(&mut sim, &format!("defended W{expected_wave} t={tick}"));
            }
            if sim.state == GameState::Defeat {
                panic!("Defended maze lost on Wave {expected_wave} (lives=0, kills={})", sim.kills);
            }
            if expected_wave < CURATED_WAVES && sim.state == GameState::Prep && sim.wave_countdown > 0.0 {
                finished = true;
                break;
            }
            if expected_wave == CURATED_WAVES && sim.state == GameState::Victory {
                finished = true;
                break;
            }
        }
        assert!(finished, "Defended Wave {expected_wave} timed out");
    }

    assert_eq!(sim.state, GameState::Victory);
    assert!(sim.lives > 0);

    // Transition cleanly into Endless Wave 33
    assert!(sim.start_wave());
    assert_eq!(sim.wave, 33);
    assert_eq!(sim.state, GameState::Endless);
    for _ in 0..180 {
        sim.step(1.0 / 60.0);
    }
    assert_snapshot_finite(&mut sim, "Endless W33");
}

#[test]
fn all_four_factions_survive_multi_act_boss_waves_cleanly() {
    let factions = [
        (FactionId::Frostborn, TowerKind::Glacier),
        (FactionId::Stormforge, TowerKind::Tesla),
        (FactionId::Ironwood, TowerKind::Ballista),
        (FactionId::Voidspire, TowerKind::Obelisk),
    ];
    for (faction, sig) in factions {
        for boss_wave in [8, 16, 24, 32] {
            let mut sim = GameSim::new(faction);
            sim.gold = 250_000;
            build_strong_maze(&mut sim, 3, sig, faction.siege_tower());
            sim.wave = boss_wave - 1;
            assert!(sim.start_wave());
            for tick in 0..(120 * 60) {
                sim.step(1.0 / 60.0);
                if tick % 300 == 0 {
                    assert_snapshot_finite(&mut sim, &format!("{faction:?} W{boss_wave}"));
                }
                if sim.state == GameState::Prep || sim.state == GameState::Victory {
                    break;
                }
            }
            assert_ne!(sim.state, GameState::Defeat, "{faction:?} fell on boss Wave {boss_wave}");
        }
    }
}
