//! 20-Build Headless 32-Wave Gauntlet Runner for Cairnfall.
//! Run via: cargo run --release -p cairnfall-sim --bin gauntlet
//!
//! Covers all 4 Rim Orders (Drowned Oath, Arc-Saints, Briar-Graft, Black-Glass) with
//! 5 distinct builds each (16 realistic earned-economy viable builds +
//! 4 intentional diagnostic/flawed counter-builds).

use cairnfall_sim::factions::FactionId;
use cairnfall_sim::grid::CELL_COUNT;
use cairnfall_sim::modules::{MOD_BRUTAL, MOD_NONE};
use cairnfall_sim::sim::{GameSim, GameState, CREEP_STRIDE, SNAPSHOT_HEADER_LEN, TOWER_STRIDE};
use cairnfall_sim::towers::{can_upgrade_path, path_upgrade_spec, tower_spec, TowerKind};
use cairnfall_sim::waves::{wave_spec, CURATED_WAVES};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BuildCategory {
    Viable,
    Flawed,
}

#[derive(Clone, Copy, Debug)]
pub struct Slot {
    pub col: usize,
    pub row: usize,
    pub kind: TowerKind,
    pub target_tier: u8,
}

#[derive(Clone, Copy, Debug)]
pub struct SellPivot {
    pub min_wave: u32,
    pub col: usize,
    pub row: usize,
    pub replace_with: TowerKind,
    pub target_tier: u8,
}

pub struct BuildPlan {
    pub id: &'static str,
    pub name: &'static str,
    pub faction: FactionId,
    pub category: BuildCategory,
    pub early_send: bool,
    pub max_upgrade_tier: u8,
    pub prefer_upgrade_after_wave: u32,
    pub prefer_upgrade_min_towers: usize,
    pub slots: Vec<Slot>,
    pub pivots: Vec<SellPivot>,
    pub notes: &'static str,
    pub expected_fail_range: Option<(u32, u32)>,
}

#[derive(Clone, Debug)]
pub struct GauntletResult {
    pub id: &'static str,
    pub name: &'static str,
    pub faction: FactionId,
    pub category: BuildCategory,
    pub waves_cleared: u32,
    pub victory: bool,
    pub lives_left: u32,
    pub kills: u32,
    pub towers_built: usize,
    pub total_t3: usize,
    pub avg_path_len: u16,
    pub final_gold: u32,
    pub total_gold_earned: u32,
    pub total_gold_spent: u32,
    pub total_gold_refunded: u32,
    pub failure_wave: Option<u32>,
    pub failure_wave_name: &'static str,
    pub first_leak_wave: Option<u32>,
    pub max_wave_ticks: u32,
    pub notes: &'static str,
    pub expected_fail_range: Option<(u32, u32)>,
    pub snapshot_ok: bool,
    pub deterministic_sig: u64,
    pub gold_at_w8: u32,
    pub gold_at_w16: u32,
    pub gold_at_w24: u32,
    pub gold_at_w32: u32,
    pub lives_at_w8: u32,
    pub lives_at_w16: u32,
    pub lives_at_w24: u32,
}

fn s(col: usize, row: usize, kind: TowerKind, target_tier: u8) -> Slot {
    Slot {
        col,
        row,
        kind,
        target_tier,
    }
}

fn faction_label(f: FactionId) -> &'static str {
    match f {
        FactionId::Frostborn => "Drowned Oath",
        FactionId::Stormforge => "Arc-Saints",
        FactionId::Ironwood => "Briar-Graft",
        FactionId::Voidspire => "Black-Glass",
    }
}

/// Build a watertight horizontal baffle row using exact tower footprints (`2x2` or `3x3`),
/// leaving an intentional gap at `gap_start..gap_end` so creeps truly serpentine around walls.
fn build_baffle_slots(
    rows: &[(usize, usize, usize)], // (row, gap_start, gap_end)
    pattern: &[(TowerKind, u8)],
) -> Vec<Slot> {
    let mut out = Vec::new();
    let mut p_idx = 0usize;
    for &(row, gap_start, gap_end) in rows {
        let mut c = 0usize;
        while c < 28 {
            let (kind, tier) = pattern[p_idx % pattern.len()];
            let (fw, _fh) = kind.footprint();
            if c + fw > 28 {
                break;
            }
            if c < gap_end && c + fw > gap_start {
                c = c.max(gap_end);
                continue;
            }
            let hits_rock = (c < 2 && row < 12 && row + 3 > 10)
                || (c + fw > 26 && row < 12 && row + 3 > 10)
                || (c < 2 && row < 28 && row + 3 > 26)
                || (c + fw > 26 && row < 28 && row + 3 > 26);
            if hits_rock {
                c += 2;
                continue;
            }
            out.push(s(c, row, kind, tier));
            p_idx += 1;
            c += fw;
        }
    }
    out
}

fn sort_center_first(slots: &mut [Slot], row_order: &[usize]) {
    slots.sort_by_key(|sl| {
        let rp = row_order.iter().position(|&r| r == sl.row).unwrap_or(row_order.len());
        let dist = (sl.col as isize - 13).abs();
        (rp, dist)
    });
}

fn zigzag_4row_pattern(pattern: &[(TowerKind, u8)]) -> Vec<Slot> {
    let mut slots = build_baffle_slots(
        &[
            (12, 23, 28),
            (18, 0, 5),
            (6, 0, 5),
            (24, 23, 28),
        ],
        pattern,
    );
    sort_center_first(&mut slots, &[12, 18, 6, 24]);
    slots
}

fn deep_spiral_pattern(pattern: &[(TowerKind, u8)]) -> Vec<Slot> {
    let mut slots = build_baffle_slots(
        &[
            (12, 24, 28),
            (17, 0, 4),
            (7, 0, 4),
            (22, 24, 28),
            (29, 0, 4),
        ],
        pattern,
    );
    sort_center_first(&mut slots, &[12, 17, 7, 22, 29]);
    slots
}

fn twin_choke_pattern(pattern: &[(TowerKind, u8)]) -> Vec<Slot> {
    let mut slots = build_baffle_slots(
        &[
            (13, 0, 4),
            (19, 24, 28),
            (7, 24, 28),
            (25, 0, 4),
        ],
        pattern,
    );
    sort_center_first(&mut slots, &[13, 19, 7, 25]);
    slots
}

fn sniper_ridge_pattern(pattern: &[(TowerKind, u8)]) -> Vec<Slot> {
    let mut slots = build_baffle_slots(
        &[
            (12, 23, 28),
            (18, 0, 5),
            (6, 0, 5),
            (24, 23, 28),
        ],
        pattern,
    );
    sort_center_first(&mut slots, &[12, 18, 6, 24]);
    slots
}

fn no_maze_edge_coords() -> Vec<(usize, usize)> {
    vec![
        (0, 4), (26, 4), (0, 6), (26, 6), (0, 8), (26, 8),
        (0, 13), (26, 13), (0, 15), (26, 15), (0, 17), (26, 17),
        (0, 19), (26, 19), (0, 21), (26, 21), (0, 23), (26, 23),
        (0, 29), (26, 29), (0, 31), (26, 31), (0, 33), (26, 33),
    ]
}

fn assign_pattern(coords: Vec<(usize, usize)>, pattern: &[(TowerKind, u8)]) -> Vec<Slot> {
    coords
        .into_iter()
        .enumerate()
        .map(|(i, (c, r))| {
            let (kind, tier) = pattern[i % pattern.len()];
            s(c, r, kind, tier)
        })
        .collect()
}

pub fn build_catalog() -> Vec<BuildPlan> {
    let mut builds = Vec::with_capacity(20);

    // ══════════════════════════════════════════════════════════════════════════
    // FROSTBORN (5 builds: 4 viable + 1 flawed)
    // ══════════════════════════════════════════════════════════════════════════
    builds.push(BuildPlan {
        id: "FB-01",
        name: "Tide-Cauldron Zig-Zag",
        faction: FactionId::Frostborn,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 6,
        prefer_upgrade_min_towers: 6,
        slots: zigzag_4row_pattern(&[
                (TowerKind::HarpoonRail, 2),
                (TowerKind::Frost, 2),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::Glacier, 3),
                (TowerKind::DepthMortar, 2),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::Glacier, 3),
            ],
        ),
        pivots: vec![],
        notes: "Classic 4-row zig-zag w/ Cauldron+Siphon core",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "FB-02",
        name: "Deep Cauldron Spiral",
        faction: FactionId::Frostborn,
        category: BuildCategory::Viable,
        early_send: false,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 7,
        prefer_upgrade_min_towers: 7,
        slots: deep_spiral_pattern(&[
                (TowerKind::Glacier, 3),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::HarpoonRail, 2),
                (TowerKind::Frost, 2),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::Glacier, 3),
                (TowerKind::HarpoonRail, 2),
            ],
        ),
        pivots: vec![],
        notes: "6-row serpentine maximizing Drowned Oath slow duration (auto-wave timer)",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "FB-03",
        name: "Brine & Mortar Hybrid",
        faction: FactionId::Frostborn,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 5,
        slots: zigzag_4row_pattern(&[
                (TowerKind::Glacier, 3),
                (TowerKind::DepthMortar, 3),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::Frost, 2),
                (TowerKind::DepthMortar, 3),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::HarpoonRail, 2),
            ],
        ),
        pivots: vec![],
        notes: "Cauldron slow-pool + heavy Depth-Mortar + Siphon Spire AA",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "FB-04",
        name: "Twin-Choke Cauldron Keep",
        faction: FactionId::Frostborn,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 8,
        prefer_upgrade_min_towers: 10,
        slots: twin_choke_pattern(&[
                (TowerKind::Glacier, 3),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::Frost, 2),
                (TowerKind::SiphonSpire, 3),
                (TowerKind::SiphonSpire, 3),
            ],
        ),
        pivots: vec![],
        notes: "Dual-pinch center diamond killbox",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "FB-05",
        name: "[FLAWED] Brinewell-Only Zero-Pierce",
        faction: FactionId::Frostborn,
        category: BuildCategory::Flawed,
        early_send: true,
        max_upgrade_tier: 2,
        prefer_upgrade_after_wave: 8,
        prefer_upgrade_min_towers: 8,
        slots: zigzag_4row_pattern(&[(TowerKind::Frost, 2)]),
        pivots: vec![],
        notes: "Only L1-L2 Brinewell towers: zero burst/pierce vs armor/regen/bosses",
        expected_fail_range: Some((18, 28)),
    });

    // ══════════════════════════════════════════════════════════════════════════
    // STORMFORGE (5 builds: 4 viable + 1 flawed)
    // ══════════════════════════════════════════════════════════════════════════
    builds.push(BuildPlan {
        id: "SF-01",
        name: "Arc-Crown Swarm Zig-Zag",
        faction: FactionId::Stormforge,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 5,
        slots: zigzag_4row_pattern(&[
                (TowerKind::Tesla, 3),
                (TowerKind::StaticPylon, 2),
                (TowerKind::Fulminator, 3),
                (TowerKind::Tesla, 3),
                (TowerKind::SparkRepeater, 2),
                (TowerKind::Fulminator, 3),
            ],
        ),
        pivots: vec![],
        notes: "Chain-lightning core w/ +12% fire rate",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "SF-02",
        name: "Arc-Crown + Fulminator Boss-Killer",
        faction: FactionId::Stormforge,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 6,
        prefer_upgrade_min_towers: 5,
        slots: deep_spiral_pattern(&[
                (TowerKind::Fulminator, 3),
                (TowerKind::Tesla, 3),
                (TowerKind::StaticPylon, 2),
                (TowerKind::Fulminator, 3),
                (TowerKind::Tesla, 3),
                (TowerKind::SparkRepeater, 2),
            ],
        ),
        pivots: vec![],
        notes: "Deep spiral pairing Fulminator pierce w/ Arc-Crown chain",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "SF-03",
        name: "Overclocked Rapid Corridor",
        faction: FactionId::Stormforge,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 6,
        slots: twin_choke_pattern(&[
                (TowerKind::SparkRepeater, 3),
                (TowerKind::Tesla, 3),
                (TowerKind::StaticPylon, 3),
                (TowerKind::Fulminator, 3),
                (TowerKind::Tesla, 3),
                (TowerKind::SparkRepeater, 3),
            ],
        ),
        pivots: vec![],
        notes: "Rapid-fire corridor exploiting Arc-Saints haste",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "SF-04",
        name: "Bombard + Arc-Crown Dual-Layer",
        faction: FactionId::Stormforge,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 6,
        prefer_upgrade_min_towers: 6,
        slots: zigzag_4row_pattern(&[
                (TowerKind::Tesla, 3),
                (TowerKind::Cannon, 3),
                (TowerKind::StaticPylon, 2),
                (TowerKind::Fulminator, 3),
                (TowerKind::Tesla, 3),
                (TowerKind::Cannon, 2),
            ],
        ),
        pivots: vec![],
        notes: "Heavy ground bombards + instant Arc-Crown anti-air",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "SF-05",
        name: "[FLAWED] Ground-Only Bombard Trap",
        faction: FactionId::Stormforge,
        category: BuildCategory::Flawed,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 5,
        slots: zigzag_4row_pattern(&[(TowerKind::Cannon, 3)]),
        pivots: vec![],
        notes: "Zero anti-air: Ash-Borne Kites/Pinions bypass ground bombards",
        expected_fail_range: Some((7, 19)),
    });

    // ══════════════════════════════════════════════════════════════════════════
    // IRONWOOD (5 builds: 4 viable + 1 flawed)
    // ══════════════════════════════════════════════════════════════════════════
    builds.push(BuildPlan {
        id: "IW-01",
        name: "Long-Range Thorn-Scorpion",
        faction: FactionId::Ironwood,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 5,
        slots: sniper_ridge_pattern(&[
                (TowerKind::Ballista, 3),
                (TowerKind::SporeCenser, 3),
                (TowerKind::Arrow, 3),
                (TowerKind::Ballista, 3),
                (TowerKind::NeedleBough, 3),
                (TowerKind::Ballista, 3),
            ],
        ),
        pivots: vec![],
        notes: "5.8-range Thorn-Scorpion ridge w/ +15% bonus pierce",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "IW-02",
        name: "Briar-Graft Salvage Pivot",
        faction: FactionId::Ironwood,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 6,
        prefer_upgrade_min_towers: 6,
        slots: zigzag_4row_pattern(&[
                (TowerKind::Arrow, 3),
                (TowerKind::Arrow, 3),
                (TowerKind::SporeCenser, 3),
                (TowerKind::Ballista, 3),
                (TowerKind::NeedleBough, 3),
                (TowerKind::Ballista, 3),
            ],
        ),
        pivots: vec![
            SellPivot { min_wave: 12, col: 12, row: 12, replace_with: TowerKind::Ballista, target_tier: 3 },
            SellPivot { min_wave: 15, col: 10, row: 12, replace_with: TowerKind::NeedleBough, target_tier: 3 },
            SellPivot { min_wave: 19, col: 12, row: 18, replace_with: TowerKind::Ballista, target_tier: 3 },
            SellPivot { min_wave: 23, col: 10, row: 18, replace_with: TowerKind::NeedleBough, target_tier: 3 },
        ],
        notes: "Uses 85% salvage refund to pivot early Crowbows -> T3 Scorpion/Bough",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "IW-03",
        name: "Crowbow Volley & Spore Snare",
        faction: FactionId::Ironwood,
        category: BuildCategory::Viable,
        early_send: false,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 6,
        slots: zigzag_4row_pattern(&[
                (TowerKind::Arrow, 3),
                (TowerKind::Ballista, 3),
                (TowerKind::SporeCenser, 2),
                (TowerKind::NeedleBough, 3),
                (TowerKind::Ballista, 3),
                (TowerKind::Arrow, 2),
            ],
        ),
        pivots: vec![],
        notes: "High-uptime Crowbows + Spore-Censer snare + Scorpion finisher (auto-wave timer)",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "IW-04",
        name: "Briar Deep Spiral",
        faction: FactionId::Ironwood,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 7,
        prefer_upgrade_min_towers: 7,
        slots: deep_spiral_pattern(&[
                (TowerKind::Ballista, 3),
                (TowerKind::SporeCenser, 2),
                (TowerKind::RootCatapult, 3),
                (TowerKind::NeedleBough, 3),
                (TowerKind::Ballista, 3),
                (TowerKind::Arrow, 2),
            ],
        ),
        pivots: vec![],
        notes: "Long serpentine maximizing Thorn-Scorpion cross-leg uptime",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "IW-05",
        name: "[FLAWED] L1 Crowbow Spam",
        faction: FactionId::Ironwood,
        category: BuildCategory::Flawed,
        early_send: true,
        max_upgrade_tier: 1,
        prefer_upgrade_after_wave: 99,
        prefer_upgrade_min_towers: 99,
        slots: zigzag_4row_pattern(&[(TowerKind::Arrow, 1)]),
        pivots: vec![],
        notes: "Un-upgraded T1 Crowbows only: starved of pierce, splash & burst DPS",
        expected_fail_range: Some((8, 22)),
    });

    // ══════════════════════════════════════════════════════════════════════════
    // VOIDSPIRE (5 builds: 4 viable + 1 flawed)
    // ══════════════════════════════════════════════════════════════════════════
    builds.push(BuildPlan {
        id: "VS-01",
        name: "Oculum Pierce-Econ Core",
        faction: FactionId::Voidspire,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 5,
        slots: zigzag_4row_pattern(&[
                (TowerKind::Obelisk, 3),
                (TowerKind::RimeLens, 2),
                (TowerKind::Arcane, 3),
                (TowerKind::Obelisk, 3),
                (TowerKind::SplinterPrism, 2),
                (TowerKind::Obelisk, 3),
            ],
        ),
        pivots: vec![],
        notes: "True-damage Oculum splash w/ +1s/4-kill econ bonus",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "VS-02",
        name: "Oculum Horizon Sniper Grid",
        faction: FactionId::Voidspire,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 6,
        prefer_upgrade_min_towers: 5,
        slots: sniper_ridge_pattern(&[
                (TowerKind::Obelisk, 3),
                (TowerKind::Arcane, 3),
                (TowerKind::RimeLens, 2),
                (TowerKind::Obelisk, 3),
                (TowerKind::Arcane, 3),
                (TowerKind::SplinterPrism, 2),
            ],
        ),
        pivots: vec![],
        notes: "Exploits +15% range multiplier for cross-map overlap",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "VS-03",
        name: "Singularity Choke Hybrid",
        faction: FactionId::Voidspire,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 6,
        prefer_upgrade_min_towers: 6,
        slots: twin_choke_pattern(&[
                (TowerKind::Obelisk, 3),
                (TowerKind::BasaltLobber, 3),
                (TowerKind::RimeLens, 3),
                (TowerKind::Arcane, 3),
                (TowerKind::Obelisk, 3),
                (TowerKind::SplinterPrism, 2),
            ],
        ),
        pivots: vec![],
        notes: "Deep-slow choke feeding Oculum + Basalt-Lobber splash",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "VS-04",
        name: "Balanced Flue Citadel",
        faction: FactionId::Voidspire,
        category: BuildCategory::Viable,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 5,
        prefer_upgrade_min_towers: 6,
        slots: deep_spiral_pattern(&[
                (TowerKind::Obelisk, 3),
                (TowerKind::RimeLens, 2),
                (TowerKind::Arcane, 3),
                (TowerKind::SplinterPrism, 2),
                (TowerKind::BasaltLobber, 2),
                (TowerKind::Obelisk, 3),
            ],
        ),
        pivots: vec![],
        notes: "All 5 Black-Glass works in deep serpentine spiral",
        expected_fail_range: None,
    });

    builds.push(BuildPlan {
        id: "VS-05",
        name: "[FLAWED] No-Maze Straight Lane",
        faction: FactionId::Voidspire,
        category: BuildCategory::Flawed,
        early_send: true,
        max_upgrade_tier: 3,
        prefer_upgrade_after_wave: 4,
        prefer_upgrade_min_towers: 4,
        slots: assign_pattern(
            no_maze_edge_coords(),
            &[
                (TowerKind::Obelisk, 3),
                (TowerKind::Arcane, 3),
                (TowerKind::SplinterPrism, 2),
            ],
        ),
        pivots: vec![],
        notes: "Outer-flank firing line (18-tile shortest path, zero mazing)",
        expected_fail_range: Some((1, 32)),
    });

    builds
}

fn check_snapshot_finite(sim: &mut GameSim) -> bool {
    let snap = sim.pack_snapshot();
    if snap.len() < SNAPSHOT_HEADER_LEN {
        return false;
    }
    if !snap.iter().all(|v| v.is_finite()) {
        return false;
    }
    let tower_count = snap[10] as usize;
    let creep_count = snap[11] as usize;
    let left_len = snap[14] as usize;
    let right_len = snap[15] as usize;
    let expected_min = SNAPSHOT_HEADER_LEN + CELL_COUNT + left_len + right_len + tower_count * TOWER_STRIDE + creep_count * CREEP_STRIDE;
    snap.len() >= expected_min
}

fn apply_build_actions(
    sim: &mut GameSim,
    plan: &BuildPlan,
    wave_upcoming: u32,
    pivots_done: &mut [bool],
    total_spent: &mut u32,
    total_refunded: &mut u32,
) {
    // 1. Execute scheduled sell-pivots (e.g. Ironwood 85% refund economy!)
    for (i, pivot) in plan.pivots.iter().enumerate() {
        if pivots_done[i] || wave_upcoming < pivot.min_wave {
            continue;
        }
        let target_cost = tower_spec(pivot.replace_with, 1).cost;
        if let Some(t) = sim.towers.iter().find(|t| t.col == pivot.col && t.row == pivot.row) {
            if t.kind != pivot.replace_with {
                let refund = ((t.invested_gold as f32) * sim.faction.sell_refund_rate()).round() as u32;
                if sim.gold + refund >= target_cost {
                    if let Some(actual_refund) = sim.sell_tower(pivot.col, pivot.row) {
                        *total_refunded += actual_refund;
                        if sim.place_tower(pivot.col as i32, pivot.row as i32, pivot.replace_with).is_some() {
                            *total_spent += target_cost;
                        }
                        pivots_done[i] = true;
                    }
                }
            } else {
                pivots_done[i] = true;
            }
        }
    }

    // 2. Greedy spending loop: alternate placing maze towers & upgrading high-value core towers.
    let mut progress = true;
    while progress {
        progress = false;

        let should_prioritize_upgrade = wave_upcoming >= plan.prefer_upgrade_after_wave
            && sim.towers.len() >= plan.prefer_upgrade_min_towers;

        if should_prioritize_upgrade {
            if try_upgrade_best(sim, plan, total_spent) {
                progress = true;
                continue;
            }
        }

        // Try placing the next unbuilt slot in build order.
        let mut placed = false;
        for slot in &plan.slots {
            if sim.towers.iter().any(|t| t.col == slot.col && t.row == slot.row) {
                continue;
            }
            let cost = tower_spec(slot.kind, 1).cost;
            if sim.gold < cost {
                // Don't skip past an expensive core tower if we're saving for it early,
                // unless we can't afford it and have very few towers on Wave 1-2.
                if sim.towers.len() >= 3 {
                    break;
                }
                continue;
            }
            if sim.place_tower(slot.col as i32, slot.row as i32, slot.kind).is_some() {
                *total_spent += cost;
                placed = true;
                progress = true;
                break;
            }
        }

        if placed {
            continue;
        }

        // Fallback: upgrade existing towers if we couldn't place more.
        if try_upgrade_best(sim, plan, total_spent) {
            progress = true;
        }
    }
}

fn try_upgrade_best(sim: &mut GameSim, plan: &BuildPlan, total_spent: &mut u32) -> bool {
    if plan.max_upgrade_tier <= 1 {
        return false;
    }

    let mut best_choice: Option<(usize, usize, usize, u32)> = None;
    let mut best_score = i32::MIN;

    for (ti, t) in sim.towers.iter().enumerate() {
        let cap = plan
            .slots
            .iter()
            .find(|sl| sl.col == t.col && sl.row == t.row)
            .map(|sl| sl.target_tier.min(plan.max_upgrade_tier))
            .or_else(|| {
                plan.pivots
                    .iter()
                    .find(|pv| pv.col == t.col && pv.row == t.row)
                    .map(|pv| pv.target_tier.min(plan.max_upgrade_tier))
            })
            .unwrap_or(plan.max_upgrade_tier);

        if cap <= 1 {
            continue;
        }
        let max_p0 = if cap == 2 { 2 } else { 4 };
        let max_p1 = if cap == 2 { 1 } else { 2 };
        let (path, cur_pt) = if t.path_tiers[0] < max_p0 && can_upgrade_path(t.path_tiers, 0) {
            (0usize, t.path_tiers[0])
        } else if t.path_tiers[1] < max_p1 && can_upgrade_path(t.path_tiers, 1) {
            (1usize, t.path_tiers[1])
        } else {
            continue;
        };

        let Some(spec) = path_upgrade_spec(t.kind, path, cur_pt + 1) else {
            continue;
        };
        let next_cost = spec.cost;
        if sim.gold < next_cost {
            continue;
        }

        let role_bonus = match t.kind.archetype() {
            cairnfall_sim::towers::TowerArchetype::Signature => 35,
            cairnfall_sim::towers::TowerArchetype::Pierce => 30,
            cairnfall_sim::towers::TowerArchetype::Siege => 18,
            cairnfall_sim::towers::TowerArchetype::Slow => 14,
            cairnfall_sim::towers::TowerArchetype::Fast => 8,
        };
        let center_bonus = if (9..=22).contains(&t.row) && (6..=18).contains(&t.col) {
            20
        } else {
            0
        };
        let tier_bonus = match cur_pt {
            0 => 28,
            1 => 24,
            2 => 22,
            _ => 18,
        };
        let score = role_bonus + center_bonus + tier_bonus - (ti as i32);

        if score > best_score {
            best_score = score;
            best_choice = Some((t.col, t.row, path, next_cost));
        }
    }

    if let Some((col, row, path, cost)) = best_choice {
        if sim.upgrade_tower_path(col, row, path) {
            *total_spent += cost;
            return true;
        }
    }
    false
}

pub fn run_build(plan: &BuildPlan) -> GauntletResult {
    run_build_with_flags(plan, MOD_NONE)
}

pub fn run_build_with_flags(plan: &BuildPlan, module_flags: u32) -> GauntletResult {
    let mut sim = GameSim::new(plan.faction);
    if module_flags != MOD_NONE {
        sim.set_module_flags(module_flags);
    }
    let starting_gold = sim.gold;
    let mut total_gold_spent = 0u32;
    let mut total_gold_refunded = 0u32;
    let mut pivots_done = vec![false; plan.pivots.len()];

    let mut waves_cleared = 0u32;
    let mut failure_wave = None;
    let mut failure_wave_name: &'static str = "-";
    let mut first_leak_wave = None;
    let mut max_wave_ticks = 0u32;
    let mut snapshot_ok = true;
    let mut sig: u64 = 0xcbf29ce484222325;

    let mut gold_at_w8 = 0;
    let mut gold_at_w16 = 0;
    let mut gold_at_w24 = 0;
    let mut gold_at_w32 = 0;
    let mut lives_at_w8 = sim.lives;
    let mut lives_at_w16 = sim.lives;
    let mut lives_at_w24 = sim.lives;

    for wave_num in 1..=CURATED_WAVES {
        let lives_before = sim.lives;
        apply_build_actions(
            &mut sim,
            plan,
            wave_num,
            &mut pivots_done,
            &mut total_gold_spent,
            &mut total_gold_refunded,
        );

        // Realistic player either clicks Next Wave immediately (earning early-send bonus)
        // or lets countdown expire.
        if !plan.early_send && sim.wave > 0 {
            sim.wave_countdown = 0.5;
        }

        if !sim.start_wave() {
            failure_wave = Some(wave_num);
            failure_wave_name = wave_spec(wave_num).name;
            break;
        }

        let mut ticks = 0u32;
        let max_ticks = 220 * 60;
        let mut wave_finished = false;
        while ticks < max_ticks {
            sim.step(1.0 / 60.0);
            ticks += 1;

            if ticks % 300 == 0 && !check_snapshot_finite(&mut sim) {
                snapshot_ok = false;
            }
            if sim.state == GameState::Defeat {
                failure_wave = Some(wave_num);
                failure_wave_name = wave_spec(wave_num).name;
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
        max_wave_ticks = max_wave_ticks.max(ticks);

        if sim.lives < lives_before && first_leak_wave.is_none() {
            first_leak_wave = Some(wave_num);
        }

        // Mix deterministic signature (kills, lives, gold, tower count, wave).
        for v in [wave_num, sim.kills, sim.lives, sim.gold, sim.towers.len() as u32] {
            sig ^= v as u64;
            sig = sig.wrapping_mul(0x100000001b3);
        }

        if !wave_finished {
            if failure_wave.is_none() {
                failure_wave = Some(wave_num);
                failure_wave_name = "TIMEOUT";
            }
            break;
        }

        waves_cleared = wave_num;
        let cum_gold = sim.gold + total_gold_spent - total_gold_refunded;
        match wave_num {
            8 => { gold_at_w8 = cum_gold; lives_at_w8 = sim.lives; }
            16 => { gold_at_w16 = cum_gold; lives_at_w16 = sim.lives; }
            24 => { gold_at_w24 = cum_gold; lives_at_w24 = sim.lives; }
            32 => { gold_at_w32 = cum_gold; }
            _ => {}
        }
    }

    if !check_snapshot_finite(&mut sim) {
        snapshot_ok = false;
    }

    let total_t3 = sim.towers.iter().filter(|t| t.tier >= 3).count();
    let total_gold_earned = sim.gold + total_gold_spent - total_gold_refunded - starting_gold;
    let victory = sim.state == GameState::Victory;

    GauntletResult {
        id: plan.id,
        name: plan.name,
        faction: plan.faction,
        category: plan.category,
        waves_cleared,
        victory,
        lives_left: sim.lives,
        kills: sim.kills,
        towers_built: sim.towers.len(),
        total_t3,
        avg_path_len: sim.flow.average_path_len(),
        final_gold: sim.gold,
        total_gold_earned,
        total_gold_spent,
        total_gold_refunded,
        failure_wave,
        failure_wave_name,
        first_leak_wave,
        max_wave_ticks,
        notes: plan.notes,
        expected_fail_range: plan.expected_fail_range,
        snapshot_ok,
        deterministic_sig: sig,
        gold_at_w8,
        gold_at_w16,
        gold_at_w24,
        gold_at_w32,
        lives_at_w8,
        lives_at_w16,
        lives_at_w24,
    }
}

pub fn run_all_20_builds() -> Vec<GauntletResult> {
    build_catalog().iter().map(run_build).collect()
}

pub fn run_all_20_builds_with_flags(module_flags: u32) -> Vec<GauntletResult> {
    build_catalog()
        .iter()
        .map(|p| run_build_with_flags(p, module_flags))
        .collect()
}

pub fn format_brutal_summary_markdown(results: &[GauntletResult]) -> String {
    let mut out = String::new();
    out.push_str("\n### Brutal Crucible (`MOD_BRUTAL`) 20-Build Summary\n");
    out.push_str("| Build # | Name | Order | Type | Waves Cleared | Seals Left | First Leak | Failure Wave / Notes |\n");
    out.push_str("| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |\n");

    for r in results {
        let typ = match r.category {
            BuildCategory::Viable => "Viable",
            BuildCategory::Flawed => "Flawed",
        };
        let first_leak = r.first_leak_wave.map_or("none".to_string(), |w| format!("W{w}"));
        let status = if r.victory {
            format!("CLEAR ({}s left)", r.final_gold)
        } else if let Some(fw) = r.failure_wave {
            format!("W{fw} ({})", r.failure_wave_name)
        } else {
            "-".to_string()
        };
        out.push_str(&format!(
            "| {} | {} | {} | {} | {}/32 | {} | {} | {} |\n",
            r.id,
            r.name,
            faction_label(r.faction),
            typ,
            r.waves_cleared,
            r.lives_left,
            first_leak,
            status
        ));
    }

    let viable: Vec<&GauntletResult> = results.iter().filter(|r| r.category == BuildCategory::Viable).collect();
    let viable_cleared = viable.iter().filter(|r| r.victory).count();
    let viable_leaked = viable.iter().filter(|r| r.first_leak_wave.is_some()).count();
    let flawed: Vec<&GauntletResult> = results.iter().filter(|r| r.category == BuildCategory::Flawed).collect();
    let flawed_failed = flawed.iter().filter(|r| !r.victory).count();
    out.push_str(&format!(
        "\n**Brutal Summary:** {}/{} viable cleared ({} leaked or defeated) | {}/{} flawed defeated.\n",
        viable_cleared,
        viable.len(),
        viable_leaked,
        flawed_failed,
        flawed.len(),
    ));
    out
}

pub fn format_scorecard_markdown(results: &[GauntletResult]) -> String {
    let mut out = String::new();
    out.push_str("| Build # | Name | Order | Type | Waves Cleared | Seals Left | Kills | Works Built (T3) | Path | Final Shards | Failure Wave / Notes |\n");
    out.push_str("| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |\n");

    for r in results {
        let typ = match r.category {
            BuildCategory::Viable => "Viable",
            BuildCategory::Flawed => "Flawed",
        };
        let status = if r.victory {
            format!("CLEAR (first leak: {})", r.first_leak_wave.map_or("none".to_string(), |w| format!("W{w}")))
        } else if let Some(fw) = r.failure_wave {
            format!("W{fw} ({}) — {}", r.failure_wave_name, r.notes)
        } else {
            r.notes.to_string()
        };
        out.push_str(&format!(
            "| {} | {} | {} | {} | {}/32 | {} | {} | {} ({}) | {} | {}s | {} |\n",
            r.id,
            r.name,
            faction_label(r.faction),
            typ,
            r.waves_cleared,
            r.lives_left,
            r.kills,
            r.towers_built,
            r.total_t3,
            r.avg_path_len,
            r.final_gold,
            status
        ));
    }

    let viable: Vec<&GauntletResult> = results.iter().filter(|r| r.category == BuildCategory::Viable).collect();
    let viable_cleared = viable.iter().filter(|r| r.victory).count();
    let flawed: Vec<&GauntletResult> = results.iter().filter(|r| r.category == BuildCategory::Flawed).collect();
    let flawed_failed = flawed.iter().filter(|r| !r.victory).count();

    out.push_str(&format!(
        "\n**Summary:** {}/{} viable builds cleared 32/32 | {}/{} flawed diagnostic builds defeated as expected.\n",
        viable_cleared,
        viable.len(),
        flawed_failed,
        flawed.len(),
    ));

    out.push_str("\n### Earned-Economy Telemetry (Act Checkpoints: Cumulative Shards / Seals)\n");
    out.push_str("| Build | W8 | W16 | W24 | W32 Total Shards |\n");
    out.push_str("| :--- | :---: | :---: | :---: | :---: |\n");
    for r in results {
        let fmt_cp = |wave: u32, gold: u32, lives: u32| -> String {
            if r.waves_cleared >= wave {
                format!("{gold}s / {lives}S")
            } else {
                "—".to_string()
            }
        };
        out.push_str(&format!(
            "| {} | {} | {} | {} | {}s |\n",
            r.id,
            fmt_cp(8, r.gold_at_w8, r.lives_at_w8),
            fmt_cp(16, r.gold_at_w16, r.lives_at_w16),
            fmt_cp(24, r.gold_at_w24, r.lives_at_w24),
            r.total_gold_earned + 95,
        ));
    }

    out
}

#[allow(dead_code)]
fn main() {
    let brutal_only = std::env::args().any(|a| a == "--brutal");
    if brutal_only {
        let brutal_results = run_all_20_builds_with_flags(MOD_BRUTAL);
        print!("{}", format_brutal_summary_markdown(&brutal_results));
        return;
    }
    let results = run_all_20_builds();
    print!("{}", format_scorecard_markdown(&results));
    let brutal_results = run_all_20_builds_with_flags(MOD_BRUTAL);
    print!("{}", format_brutal_summary_markdown(&brutal_results));
}
