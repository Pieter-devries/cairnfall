//! 8-Strategy Adversarial QA Difficulty Gauge for Cairnfall (Sprint 5: 28x40 multi-footprint + 4-2-0).
//! Run via: cargo test -p cairnfall-sim --test difficulty_gauge -- --nocapture
//!
//! Tests 8 poor-placement / lazy player strategies headlessly across Waves 1-32
//! at fixed 1/60s ticks using real earned economy (starting 95s, 20 seals).
//!
//! Strict CI assertions:
//! - 0/8 poor strategies may clear Wave 32
//! - At least 6/8 must die on or before Wave 16
//! - `poor_edge_hugger`, `poor_single_lane_defender`, and `poor_greedy_underbuild`
//!   must leak seals on Waves 1-3 (`first_leak_wave <= 3`).

use cairnfall_sim::factions::FactionId;
use cairnfall_sim::sim::{GameSim, GameState};
use cairnfall_sim::towers::{tower_spec, TowerKind};
use cairnfall_sim::waves::{wave_spec, CURATED_WAVES};

#[derive(Clone, Debug)]
struct GaugeResult {
    name: &'static str,
    faction: &'static str,
    avg_path_len: u16,
    first_leak_wave: Option<u32>,
    died_wave: Option<u32>,
    died_wave_name: &'static str,
    lives_left: u32,
    towers_built: usize,
    total_high: usize,
    final_gold: u32,
    victory: bool,
}

fn faction_label(f: FactionId) -> &'static str {
    match f {
        FactionId::Frostborn => "Drowned Oath",
        FactionId::Stormforge => "Arc-Saints",
        FactionId::Ironwood => "Briar-Graft",
        FactionId::Voidspire => "Black-Glass",
    }
}

fn run_strategy<F>(name: &'static str, faction: FactionId, mut act: F) -> GaugeResult
where
    F: FnMut(&mut GameSim, u32),
{
    let mut sim = GameSim::new(faction);
    let mut first_leak_wave = None;
    let mut died_wave = None;
    let mut died_wave_name = "-";

    for wave_num in 1..=CURATED_WAVES {
        let lives_before = sim.lives;
        act(&mut sim, wave_num);

        if !sim.start_wave() {
            died_wave = Some(wave_num);
            died_wave_name = wave_spec(wave_num).name;
            break;
        }

        let max_ticks = 220 * 60;
        let mut wave_finished = false;
        for _ in 0..max_ticks {
            sim.step(1.0 / 60.0);
            if sim.state == GameState::Defeat {
                died_wave = Some(wave_num);
                died_wave_name = wave_spec(wave_num).name;
                break;
            }
            if wave_num < CURATED_WAVES && sim.state == GameState::Prep && sim.wave_countdown > 0.0 {
                wave_finished = true;
                break;
            }
            if wave_num == CURATED_WAVES && sim.state == GameState::Victory {
                wave_finished = true;
                break;
            }
        }

        if sim.lives < lives_before && first_leak_wave.is_none() {
            first_leak_wave = Some(wave_num);
        }

        if !wave_finished {
            if died_wave.is_none() {
                died_wave = Some(wave_num);
                died_wave_name = "TIMEOUT";
            }
            break;
        }
    }

    let total_high = sim.towers.iter().filter(|t| t.tier >= 3).count();
    let victory = sim.state == GameState::Victory;

    GaugeResult {
        name,
        faction: faction_label(faction),
        avg_path_len: sim.flow.average_path_len(),
        first_leak_wave,
        died_wave,
        died_wave_name,
        lives_left: sim.lives,
        towers_built: sim.towers.len(),
        total_high,
        final_gold: sim.gold,
        victory,
    }
}

fn overlaps_existing(sim: &GameSim, col: usize, row: usize, kind: TowerKind) -> bool {
    let (fw, fh) = kind.footprint();
    sim.towers.iter().any(|t| {
        let (tw, th) = t.kind.footprint();
        col < t.col + tw && t.col < col + fw && row < t.row + th && t.row < row + fh
    })
}

fn try_place_seq(sim: &mut GameSim, coords: &[(usize, usize)], kind: TowerKind) -> usize {
    let mut placed = 0usize;
    for &(c, r) in coords {
        if overlaps_existing(sim, c, r, kind) {
            continue;
        }
        if sim.gold < tower_spec(kind, 1).cost {
            break;
        }
        if sim.place_tower(c as i32, r as i32, kind).is_some() {
            placed += 1;
        }
    }
    placed
}

fn print_markdown_table(results: &[GaugeResult]) {
    println!();
    println!("| Strategy | Faction | Path | First Leak | Died Wave | Lives Left | Towers | T3+ | Shards Left | Result |");
    println!("| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |");
    for r in results {
        let first_leak = r.first_leak_wave.map_or("none".to_string(), |w| format!("W{w}"));
        let died = r
            .died_wave
            .map_or("-".to_string(), |w| format!("W{w} ({})", r.died_wave_name));
        let outcome = if r.victory { "CLEARED (FAIL)" } else { "DEFEATED (OK)" };
        println!(
            "| `{}` | {} | {} | {} | {} | {} | {} | {} | {}s | {} |",
            r.name,
            r.faction,
            r.avg_path_len,
            first_leak,
            died,
            r.lives_left,
            r.towers_built,
            r.total_high,
            r.final_gold,
            outcome
        );
    }
    let died_by_16 = results
        .iter()
        .filter(|r| !r.victory && r.died_wave.is_some_and(|w| w <= 16))
        .count();
    let cleared = results.iter().filter(|r| r.victory).count();
    println!();
    println!(
        "**Difficulty Gauge Summary:** {}/{} poor strategies cleared W32 (target 0) | {}/{} died on or before W16 (target >= 6).",
        cleared,
        results.len(),
        died_by_16,
        results.len()
    );
}

#[test]
fn eight_poor_strategies_difficulty_gauge() {
    // 1. Flat top-row Crowbows (row 4 on 28x40 grid, leaving wide center gap, minimal upgrades after W6).
    let r1 = run_strategy("poor_flat_top_row_crowbows", FactionId::Ironwood, |sim, wave| {
        let coords = [
            (0, 4), (2, 4), (4, 4), (6, 4), (8, 4), (10, 4),
            (16, 4), (18, 4), (20, 4), (22, 4), (24, 4), (26, 4),
        ];
        try_place_seq(sim, &coords, TowerKind::Arrow);
        // Minimal upgrades only after W6 (at most one upgrade per wave when flush)
        if wave >= 6 {
            for &(c, r) in &coords {
                if let Some(t) = sim.towers.iter().find(|t| t.col == c && t.row == r) {
                    if t.tier == 1 && sim.upgrade_tower(c, r) {
                        break;
                    }
                }
            }
        }
    });

    // 2. Zero-maze random scatter (strictly keeps avg_path_len == 20 on 28x40 world).
    let r2 = run_strategy("poor_zero_maze_random_scatter", FactionId::Stormforge, |sim, _wave| {
        let scatter: [(usize, usize, TowerKind); 16] = [
            (2, 4, TowerKind::SparkRepeater),
            (24, 34, TowerKind::SparkRepeater),
            (10, 2, TowerKind::StaticPylon),
            (15, 28, TowerKind::SparkRepeater),
            (0, 16, TowerKind::Cannon),
            (26, 14, TowerKind::SparkRepeater),
            (6, 34, TowerKind::SparkRepeater),
            (18, 8, TowerKind::SparkRepeater),
            (2, 22, TowerKind::StaticPylon),
            (22, 6, TowerKind::SparkRepeater),
            (9, 18, TowerKind::SparkRepeater),
            (16, 32, TowerKind::Cannon),
            (0, 32, TowerKind::SparkRepeater),
            (25, 21, TowerKind::SparkRepeater),
            (6, 11, TowerKind::SparkRepeater),
            (19, 30, TowerKind::SparkRepeater),
        ];
        for &(c, r, kind) in &scatter {
            if overlaps_existing(sim, c, r, kind) {
                continue;
            }
            let (valid, delta) = sim.preview_place(c as i32, r as i32, kind);
            if valid && delta == 0 {
                sim.place_tower(c as i32, r as i32, kind);
            }
        }
        assert_eq!(sim.flow.average_path_len(), 20, "zero-maze scatter must keep avg_path == 20");
    });

    // 3. Edge hugger (strictly columns 0 and 26, skipping 2x2 perimeter rocks at row 10 and 26).
    let r3 = run_strategy("poor_edge_hugger", FactionId::Ironwood, |sim, _wave| {
        let coords = [
            (0, 2), (26, 2), (0, 4), (26, 4), (0, 6), (26, 6), (0, 8), (26, 8),
            (0, 12), (26, 12), (0, 14), (26, 14), (0, 16), (26, 16), (0, 18), (26, 18),
            (0, 20), (26, 20), (0, 22), (26, 22), (0, 24), (26, 24),
            (0, 28), (26, 28), (0, 30), (26, 30), (0, 32), (26, 32), (0, 34), (26, 34),
        ];
        try_place_seq(sim, &coords, TowerKind::Arrow);
        for &(c, r) in &coords {
            sim.upgrade_tower(c, r);
        }
    });

    // 4. Single-lane defender (only left half cols 0..10; completely ignores right North Flue at 20,0).
    let r4 = run_strategy("poor_single_lane_defender", FactionId::Voidspire, |sim, _wave| {
        let coords = [
            (4, 6), (2, 6), (6, 6), (0, 6), (8, 6),
            (4, 14), (2, 14), (6, 14), (8, 14),
            (4, 22), (2, 22), (6, 22), (8, 22),
        ];
        for (i, &(c, r)) in coords.iter().enumerate() {
            let kind = match i % 3 {
                0 => TowerKind::SplinterPrism,
                1 => TowerKind::RimeLens,
                _ => TowerKind::BasaltLobber,
            };
            if overlaps_existing(sim, c, r, kind) {
                continue;
            }
            if sim.gold >= tower_spec(kind, 1).cost {
                sim.place_tower(c as i32, r as i32, kind);
            }
        }
        for &(c, r) in &coords {
            sim.upgrade_tower(c, r);
        }
    });

    // 5. Tier-1 spammer (mixed core towers, NEVER upgrades past Tier 1).
    let r5 = run_strategy("poor_tier1_spammer", FactionId::Frostborn, |sim, _wave| {
        let coords: [(usize, usize, TowerKind); 16] = [
            (13, 14, TowerKind::HarpoonRail),
            (10, 14, TowerKind::Frost),
            (16, 14, TowerKind::DepthMortar),
            (7, 14, TowerKind::HarpoonRail),
            (20, 14, TowerKind::Frost),
            (13, 22, TowerKind::HarpoonRail),
            (10, 22, TowerKind::Frost),
            (16, 22, TowerKind::DepthMortar),
            (7, 22, TowerKind::HarpoonRail),
            (20, 22, TowerKind::Frost),
            (5, 8, TowerKind::HarpoonRail),
            (8, 8, TowerKind::Frost),
            (18, 8, TowerKind::HarpoonRail),
            (21, 8, TowerKind::Frost),
            (6, 30, TowerKind::HarpoonRail),
            (20, 30, TowerKind::HarpoonRail),
        ];
        for &(c, r, kind) in &coords {
            if overlaps_existing(sim, c, r, kind) {
                continue;
            }
            if sim.gold >= tower_spec(kind, 1).cost {
                sim.place_tower(c as i32, r as i32, kind);
            }
        }
    });

    // 6. No-slow frontload (pure Crowbow + 3x3 Slag-Bombard near top spawns, zero slow towers).
    let r6 = run_strategy("poor_no_slow_frontload", FactionId::Stormforge, |sim, _wave| {
        let coords: [(usize, usize, TowerKind); 12] = [
            (5, 3, TowerKind::SparkRepeater),
            (21, 3, TowerKind::SparkRepeater),
            (8, 3, TowerKind::Cannon),
            (17, 3, TowerKind::Cannon),
            (2, 5, TowerKind::SparkRepeater),
            (24, 5, TowerKind::SparkRepeater),
            (11, 5, TowerKind::Cannon),
            (15, 6, TowerKind::SparkRepeater),
            (5, 7, TowerKind::SparkRepeater),
            (21, 7, TowerKind::SparkRepeater),
            (8, 8, TowerKind::Cannon),
            (17, 8, TowerKind::Cannon),
        ];
        for &(c, r, kind) in &coords {
            if overlaps_existing(sim, c, r, kind) {
                continue;
            }
            if sim.gold >= tower_spec(kind, 1).cost {
                sim.place_tower(c as i32, r as i32, kind);
            }
        }
    });

    // 7. Greedy underbuild (only 2 Crowbows early, hoards shards instead of defending).
    let r7 = run_strategy("poor_greedy_underbuild", FactionId::Ironwood, |sim, _wave| {
        let coords = [(12, 16), (14, 16)];
        try_place_seq(sim, &coords, TowerKind::Arrow);
    });

    // 8. No anti-air (ground-only 3x3 Depth-Mortars + 1 token T1 Brinewell, ignores flying waves).
    let r8 = run_strategy("poor_no_anti_air", FactionId::Frostborn, |sim, _wave| {
        let brine_coords = [(13, 28)];
        let mortar_coords = [
            (12, 14), (8, 14), (16, 14), (4, 14), (20, 14),
            (12, 22), (8, 22), (16, 22), (4, 22), (20, 22),
        ];
        try_place_seq(sim, &brine_coords, TowerKind::Frost);
        try_place_seq(sim, &mortar_coords, TowerKind::DepthMortar);
        for &(c, r) in &mortar_coords {
            sim.upgrade_tower(c, r);
        }
    });

    let results = [r1, r2, r3, r4, r5, r6, r7, r8];
    print_markdown_table(&results);

    // Strict CI assertions
    for r in &results {
        assert!(
            !r.victory,
            "Poor strategy `{}` must NOT clear Wave 32 (got victory with {}s left, {} seals)",
            r.name, r.final_gold, r.lives_left
        );
    }

    let died_by_w16 = results
        .iter()
        .filter(|r| r.died_wave.is_some_and(|w| w <= 16))
        .count();
    assert!(
        died_by_w16 >= 6,
        "At least 6/8 poor strategies must die on or before Wave 16 (got {died_by_w16}/8)"
    );

    for must_leak_early in [
        "poor_edge_hugger",
        "poor_single_lane_defender",
        "poor_greedy_underbuild",
    ] {
        let r = results.iter().find(|r| r.name == must_leak_early).unwrap();
        assert!(
            r.first_leak_wave.is_some_and(|w| w <= 3),
            "`{}` must leak seals on Waves 1-3 (got first_leak_wave={:?})",
            r.name,
            r.first_leak_wave
        );
    }
}
