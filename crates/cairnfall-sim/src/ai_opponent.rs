//! 4 Distinct AI Opponent Personalities for Cairnfall parallel-pass multiplayer.
//! Owned by @code-multiplayer-rust.

use crate::grid::{Grid, TileKind};
use crate::modules::{chimeras, MOD_BRANCHES, MOD_CHIMERAS, MOD_RELICS};
use crate::multiplayer::merc_spec;
use crate::sim::{GameSim, GameState};
use crate::towers::{can_upgrade_path, path_upgrade_spec, tower_spec, TowerKind};

pub const AI_ARCHITECT: u8 = 0;
pub const AI_RUSHER: u8 = 1;
pub const AI_ALCHEMIST: u8 = 2;
pub const AI_BRUTAL: u8 = 3;

/// Read-only snapshot of a living rival used by AI personalities (especially `AI_BRUTAL`).
#[derive(Clone, Copy, Debug)]
pub struct RivalIntel {
    pub player_id: usize,
    pub lives: u32,
    pub wave: u32,
    pub tower_count: usize,
    pub anti_air_count: usize,
    pub high_pierce_count: usize,
    pub avg_path_len: u16,
    pub threat_score: f32,
}

/// Optional multiplayer action emitted by an AI decision tick.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AiAction {
    None,
    SendMerc { target_player: usize, merc_id: u8 },
    UpgradeBranch { col: usize, row: usize, branch: u8 },
    FuseTowers { c1: usize, r1: usize, c2: usize, r2: usize },
}

/// Executes one deterministic AI decision tick for `ai_style` on `sim`.
pub fn tick_ai(
    ai_style: u8,
    sim: &mut GameSim,
    income: u32,
    mercs_sent: u32,
    rivals: &[RivalIntel],
    tick_count: u64,
) -> AiAction {
    if matches!(sim.state, GameState::Defeat | GameState::Victory) {
        return AiAction::None;
    }

    let action = match ai_style {
        AI_RUSHER => tick_rusher(sim, income, mercs_sent, rivals, tick_count),
        AI_ALCHEMIST => tick_alchemist(sim, income, mercs_sent, rivals, tick_count),
        AI_BRUTAL => tick_brutal(sim, income, mercs_sent, rivals, tick_count),
        _ => tick_architect(sim, income, mercs_sent, rivals, tick_count),
    };

    // Launch wave 1 once the AI has at least 2 towers placed.
    if sim.wave == 0 && sim.towers.len() >= 2 {
        sim.start_wave();
    }

    action
}

// ---------------------------------------------------------------------------
// 0: AI_ARCHITECT — Deep alternating zig-zag maze walls near rows 4..10
// ---------------------------------------------------------------------------
fn tick_architect(
    sim: &mut GameSim,
    _income: u32,
    _mercs_sent: u32,
    rivals: &[RivalIntel],
    tick_count: u64,
) -> AiAction {
    // Alternating maze rows on 28x40 grid (spaced for 2x2/3x3 buildings leaving opposite chokes).
    const ZIG_ZAG_SLOTS: &[(i32, i32)] = &[
        (2, 12), (4, 12), (6, 12), (8, 12), (10, 12), (12, 12), (14, 12), (16, 12), (18, 12), (20, 12),
        (24, 18), (22, 18), (20, 18), (18, 18), (16, 18), (14, 18), (12, 18), (10, 18), (8, 18), (6, 18),
        (2, 24), (4, 24), (6, 24), (8, 24), (10, 24), (12, 24), (14, 24), (16, 24), (18, 24), (20, 24),
    ];

    let fast = sim.faction.fast_tower();
    let slow = sim.faction.slow_tower();
    let pierce = sim.faction.pierce_tower();
    let sig = sim.faction.signature_tower();
    let placed_count = sim.towers.len();

    // Alternate cheap maze walls with slow + high-pierce anchors.
    let kind = match placed_count % 5 {
        0 | 2 => fast,
        1 => slow,
        3 => pierce,
        _ => sig,
    };

    // Build maze when we still have open slots or gold is low for upgrades.
    let want_upgrade = placed_count >= 6 && (tick_count % 3 == 0 || sim.gold >= 95);
    if want_upgrade {
        if let Some(action) = try_chimera_or_branch(sim, AI_ARCHITECT) {
            return action;
        }
        if try_upgrade_best_value(sim) {
            return AiAction::None;
        }
    }

    if try_place_from_list(sim, ZIG_ZAG_SLOTS, kind)
        || try_place_from_list(sim, ZIG_ZAG_SLOTS, fast)
    {
        return AiAction::None;
    }

    if let Some(action) = try_chimera_or_branch(sim, AI_ARCHITECT) {
        return action;
    }
    let _ = try_upgrade_best_value(sim);

    // Occasional eco send once maze foundation is established.
    if sim.towers.len() >= 8 && sim.gold >= 60 {
        if let Some(target) = pick_weakest_rival(rivals) {
            if let Some(m) = pick_affordable_merc(sim.gold, &[4, 1, 0]) {
                return AiAction::SendMerc {
                    target_player: target.player_id,
                    merc_id: m,
                };
            }
        }
    }

    AiAction::None
}

// ---------------------------------------------------------------------------
// 1: AI_RUSHER — Compact central killbox + aggressive early merc pressure
// ---------------------------------------------------------------------------
fn tick_rusher(
    sim: &mut GameSim,
    _income: u32,
    mercs_sent: u32,
    rivals: &[RivalIntel],
    _tick_count: u64,
) -> AiAction {
    const KILLBOX_SLOTS: &[(i32, i32)] = &[
        (10, 14), (16, 14), (13, 17), (7, 14), (19, 14),
        (10, 20), (16, 20), (13, 11), (7, 18), (19, 18),
        (10, 11), (16, 11), (13, 23),
    ];

    // Establish minimal 2-tower defense before snowballing sends.
    let fast = sim.faction.fast_tower();
    let slow = sim.faction.slow_tower();
    let siege = sim.faction.siege_tower();
    if sim.towers.len() < 2 {
        let kind = if sim.towers.is_empty() { fast } else { slow };
        let _ = try_place_from_list(sim, KILLBOX_SLOTS, kind)
            || try_place_from_list(sim, KILLBOX_SLOTS, fast);
        return AiAction::None;
    }

    // Aggressively send early Ash-Hound / Rivet-Bulwark whenever affordable.
    let min_reserve = if sim.lives > 12 { 0 } else { 25 };
    if sim.gold >= min_reserve + 25 {
        if let Some(target) = pick_weakest_rival(rivals) {
            let pref: &[u8] = if sim.wave >= 12 && sim.gold >= 320 {
                &[6, 5, 3, 1, 0]
            } else if sim.wave >= 6 || mercs_sent >= 4 {
                &[3, 1, 0]
            } else {
                &[1, 0]
            };
            if let Some(merc_id) = pick_affordable_merc(sim.gold.saturating_sub(min_reserve), pref) {
                return AiAction::SendMerc {
                    target_player: target.player_id,
                    merc_id,
                };
            }
        }
    }

    // Spend leftovers on compact killbox towers & upgrades.
    let sig = sim.faction.signature_tower();
    let kind = match sim.towers.len() % 4 {
        0 => fast,
        1 => siege,
        2 => slow,
        _ => sig,
    };
    if !try_place_from_list(sim, KILLBOX_SLOTS, kind) {
        let _ = try_upgrade_best_value(sim);
    }

    AiAction::None
}

// ---------------------------------------------------------------------------
// 2: AI_ALCHEMIST — 2x2 complementary clusters + fast T2/T3 upgrades
// ---------------------------------------------------------------------------
fn tick_alchemist(
    sim: &mut GameSim,
    _income: u32,
    _mercs_sent: u32,
    rivals: &[RivalIntel],
    tick_count: u64,
) -> AiAction {
    // 3 complementary 2x2 cluster blocks across the central caldera.
    // Order: Frost (Brinewell), Cannon (Slag-Bombard), Arc/Arcane, Arrow (Crowbow).
    let fast = sim.faction.fast_tower();
    let slow = sim.faction.slow_tower();
    let siege = sim.faction.siege_tower();
    let pierce = sim.faction.pierce_tower();
    let sig = sim.faction.signature_tower();

    let cluster_plan: &[(i32, i32, TowerKind)] = &[
        // West cluster (spaced for 2x2 & 3x3 siege touching edges!)
        (8, 15, slow),
        (10, 15, siege),
        (8, 17, sig),
        (10, 18, fast),
        // East cluster
        (16, 15, slow),
        (18, 15, siege),
        (16, 17, sig),
        (18, 18, fast),
        // Lower-center cluster
        (11, 25, slow),
        (13, 25, sig),
        (11, 27, siege),
        (14, 27, pierce),
    ];

    // Alchemist prioritizes Chimera Fusions and wild T3 Branch Evolutions immediately!
    if let Some(action) = try_chimera_or_branch(sim, AI_ALCHEMIST) {
        return action;
    }

    // Fast upgrade priority once a 2x2 cluster is formed.
    if sim.towers.len() >= 4 && sim.towers.len() % 4 == 0 {
        if try_upgrade_lowest_tier_cluster(sim, 2) {
            return AiAction::None;
        }
    }

    // Place next complementary slot in a 2x2 formation.
    for &(col, row, kind) in cluster_plan {
        if sim.grid.get(col as usize, row as usize) == TileKind::Empty {
            if sim.place_tower(col, row, kind).is_some() {
                return AiAction::None;
            }
            if sim.place_tower(col, row, fast).is_some() {
                return AiAction::None;
            }
            break;
        }
    }

    // Push completed clusters toward T2 (then branch/fuse when enabled, or T3 in vanilla).
    let max_linear = if sim.modules.enabled(MOD_BRANCHES) || sim.modules.enabled(MOD_CHIMERAS) {
        2
    } else {
        3
    };
    if try_upgrade_lowest_tier_cluster(sim, max_linear) {
        return AiAction::None;
    }
    if let Some(action) = try_chimera_or_branch(sim, AI_ALCHEMIST) {
        return action;
    }

    // Synergistic mid/late sends once economy stabilizes.
    if tick_count % 2 == 0 && sim.gold >= 90 {
        if let Some(target) = pick_weakest_rival(rivals) {
            let pref: &[u8] = if sim.wave >= 14 {
                &[6, 5, 2]
            } else {
                &[2, 3, 1]
            };
            if let Some(merc_id) = pick_affordable_merc(sim.gold, pref) {
                return AiAction::SendMerc {
                    target_player: target.player_id,
                    merc_id,
                };
            }
        }
    }

    AiAction::None
}

// ---------------------------------------------------------------------------
// 3: AI_BRUTAL — Counter-sends based on rival tower telemetry + balanced maze
// ---------------------------------------------------------------------------
fn tick_brutal(
    sim: &mut GameSim,
    income: u32,
    _mercs_sent: u32,
    rivals: &[RivalIntel],
    tick_count: u64,
) -> AiAction {
    const BRUTAL_SLOTS: &[(i32, i32)] = &[
        (6, 12), (9, 12), (12, 12), (16, 12), (19, 12), (22, 12),
        (13, 18), (10, 18), (16, 18), (7, 18), (19, 18),
        (3, 12), (23, 18), (20, 22), (6, 22), (13, 24), (10, 24), (16, 24),
    ];

    // Establish strong opening defense before fusing/branching/countering.
    if sim.towers.len() >= 3 {
        if let Some(action) = find_chimera_pair(sim) {
            return action;
        }
        if let Some(action) = choose_brutal_counter_send(sim, income, rivals) {
            return action;
        }
    }

    // Balanced counter-defense: mix anti-air, slow, and pierce using this Order's 5 exclusive towers.
    let fast = sim.faction.fast_tower();
    let slow = sim.faction.slow_tower();
    let siege = sim.faction.siege_tower();
    let pierce = sim.faction.pierce_tower();
    let sig = sim.faction.signature_tower();
    let kind = match sim.towers.len() % 5 {
        0 => fast,
        1 => slow,
        2 => sig,
        3 => pierce,
        _ => siege,
    };

    let prefer_upgrade = sim.towers.len() >= 5 && (tick_count % 2 == 0 || sim.gold >= 110);
    if prefer_upgrade {
        if let Some(action) = try_chimera_or_branch(sim, AI_BRUTAL) {
            return action;
        }
        if try_upgrade_best_value(sim) {
            return AiAction::None;
        }
    }

    if !try_place_from_list(sim, BRUTAL_SLOTS, kind)
        && !try_place_from_list(sim, BRUTAL_SLOTS, fast)
    {
        if let Some(action) = try_chimera_or_branch(sim, AI_BRUTAL) {
            return action;
        }
        let _ = try_upgrade_best_value(sim);
    }

    AiAction::None
}

fn choose_brutal_counter_send(
    sim: &GameSim,
    income: u32,
    rivals: &[RivalIntel],
) -> Option<AiAction> {
    if rivals.is_empty() {
        return None;
    }

    let reserve = if sim.lives <= 10 { 40 } else { 20 };
    let spendable = sim.gold.saturating_sub(reserve);
    if spendable < 25 {
        return None;
    }

    // Evaluate each rival for exploitable weaknesses.
    let mut best_target: Option<(f32, usize, u8)> = None;

    for rival in rivals {
        let late_game = sim.wave >= 12 || income >= 35 || spendable >= 320;

        // 1. Late-game Cairn-Breaker boss send!
        if late_game && spendable >= merc_spec(6).map(|m| m.cost).unwrap_or(u32::MAX) {
            let score = 200.0 + (20.0 - rival.lives.min(20) as f32) * 3.0;
            if best_target.map(|b| score > b.0).unwrap_or(true) {
                best_target = Some((score, rival.player_id, 6));
            }
            continue;
        }

        // 2. Exploit weak anti-air coverage with Kiln-Pinion / Glass-Harrier.
        let air_ratio = if rival.tower_count == 0 {
            0.0
        } else {
            rival.anti_air_count as f32 / rival.tower_count as f32
        };
        if rival.anti_air_count < 3 || air_ratio < 0.45 {
            if let Some(m) = pick_affordable_merc(spendable, &[5, 3]) {
                let score = 140.0 + (1.0 - air_ratio) * 30.0 + (20.0 - rival.lives.min(20) as f32);
                if best_target.map(|b| score > b.0).unwrap_or(true) {
                    best_target = Some((score, rival.player_id, m));
                }
                continue;
            }
        }

        // 3. Exploit low high-pierce coverage with Rivet-Bulwark / Gargolith.
        if rival.high_pierce_count < 2 {
            if let Some(m) = pick_affordable_merc(spendable, &[4, 1]) {
                let score = 115.0 + (2 - rival.high_pierce_count) as f32 * 18.0;
                if best_target.map(|b| score > b.0).unwrap_or(true) {
                    best_target = Some((score, rival.player_id, m));
                }
                continue;
            }
        }

        // 4. Default eco snowball if no hard counter gap is open.
        if sim.towers.len() >= 4 {
            if let Some(m) = pick_affordable_merc(spendable, &[5, 4, 2, 1, 0]) {
                let score = 60.0 + (20.0 - rival.lives.min(20) as f32);
                if best_target.map(|b| score > b.0).unwrap_or(true) {
                    best_target = Some((score, rival.player_id, m));
                }
            }
        }
    }

    best_target.map(|(_, target_player, merc_id)| AiAction::SendMerc {
        target_player,
        merc_id,
    })
}

// ---------------------------------------------------------------------------
// Shared Helpers
// ---------------------------------------------------------------------------

fn try_place_from_list(sim: &mut GameSim, coords: &[(i32, i32)], kind: TowerKind) -> bool {
    if !sim.faction.can_build(kind) {
        return false;
    }
    let cost = tower_spec(kind, 1).cost;
    if sim.gold < cost {
        return false;
    }
    for &(col, row) in coords {
        if Grid::in_bounds(col, row)
            && sim.grid.get(col as usize, row as usize) == TileKind::Empty
            && sim.place_tower(col, row, kind).is_some()
        {
            return true;
        }
    }
    false
}

fn try_upgrade_best_value(sim: &mut GameSim) -> bool {
    let mut best: Option<(u32, usize, usize, usize)> = None;
    for t in &sim.towers {
        for path in 0..3usize {
            if !can_upgrade_path(t.path_tiers, path) {
                continue;
            }
            let target_tier = t.path_tiers[path] + 1;
            let Some(spec) = path_upgrade_spec(t.kind, path, target_tier) else {
                continue;
            };
            if sim.gold < spec.cost {
                continue;
            }
            let priority = (target_tier as u32) * 1000 - spec.cost.min(999);
            if best.map(|b| priority > b.0).unwrap_or(true) {
                best = Some((priority, t.col, t.row, path));
            }
        }
    }
    if let Some((_, col, row, path)) = best {
        return sim.upgrade_tower_path(col, row, path);
    }
    false
}

fn try_upgrade_lowest_tier_cluster(sim: &mut GameSim, target_max_tier: u8) -> bool {
    let mut candidate: Option<(u8, u32, usize, usize, usize)> = None;
    for t in &sim.towers {
        if t.tier >= target_max_tier || t.tier >= 3 {
            continue;
        }
        let path = (0..3usize).find(|&p| can_upgrade_path(t.path_tiers, p));
        let Some(p) = path else {
            continue;
        };
        let target_tier = t.path_tiers[p] + 1;
        let Some(spec) = path_upgrade_spec(t.kind, p, target_tier) else {
            continue;
        };
        if sim.gold < spec.cost {
            continue;
        }
        let key = (t.tier, spec.cost, t.col, t.row, p);
        if candidate.map(|c| key.0 < c.0 || (key.0 == c.0 && key.1 < c.1)).unwrap_or(true) {
            candidate = Some(key);
        }
    }
    if let Some((_, _, col, row, path)) = candidate {
        return sim.upgrade_tower_path(col, row, path);
    }
    false
}

fn pick_weakest_rival(rivals: &[RivalIntel]) -> Option<&RivalIntel> {
    rivals.iter().min_by(|a, b| {
        a.lives
            .cmp(&b.lives)
            .then_with(|| a.threat_score.partial_cmp(&b.threat_score).unwrap_or(std::cmp::Ordering::Equal))
    })
}

fn pick_affordable_merc(gold: u32, preferred_order: &[u8]) -> Option<u8> {
    for &id in preferred_order {
        if let Some(spec) = merc_spec(id) {
            if gold >= spec.cost {
                return Some(id);
            }
        }
    }
    None
}

fn find_chimera_pair(sim: &GameSim) -> Option<AiAction> {
    if !sim.modules.enabled(MOD_CHIMERAS) {
        return None;
    }
    for i in 0..sim.towers.len() {
        let a = &sim.towers[i];
        if a.tier < 2 || a.chimera != 0 {
            continue;
        }
        let (aw, ah) = a.kind.footprint();
        for j in (i + 1)..sim.towers.len() {
            let b = &sim.towers[j];
            if b.tier < 2 || b.chimera != 0 {
                continue;
            }
            let (bw, bh) = b.kind.footprint();
            if !Grid::footprints_touch(a.col, a.row, aw, ah, b.col, b.row, bw, bh) {
                continue;
            }
            if chimeras::match_recipe(a.kind, b.kind) != chimeras::CHIMERA_NONE {
                return Some(AiAction::FuseTowers {
                    c1: a.col,
                    r1: a.row,
                    c2: b.col,
                    r2: b.row,
                });
            }
        }
    }
    None
}

fn preferred_branch(ai_style: u8, kind: TowerKind, tower_id: u32) -> u8 {
    use crate::towers::TowerArchetype;
    match ai_style {
        AI_ALCHEMIST => match kind.archetype() {
            TowerArchetype::Fast => 1,
            TowerArchetype::Slow => 1,
            TowerArchetype::Siege => 1,
            TowerArchetype::Pierce => 2,
            TowerArchetype::Signature => match kind {
                TowerKind::Glacier => 2,
                _ => 1,
            },
        },
        AI_BRUTAL => match kind.archetype() {
            TowerArchetype::Fast => 2,
            TowerArchetype::Slow => 2,
            TowerArchetype::Siege => 2,
            TowerArchetype::Pierce => 1,
            TowerArchetype::Signature => match kind {
                TowerKind::Tesla | TowerKind::Ballista => 2,
                _ => 1,
            },
        },
        _ => ((tower_id % 2) + 1) as u8,
    }
}

fn find_branch_candidate(sim: &GameSim, ai_style: u8) -> Option<AiAction> {
    if !sim.modules.enabled(MOD_BRANCHES) {
        return None;
    }
    let upgrade_mult = if sim.modules.enabled(MOD_RELICS) {
        sim.modules.relics.upgrade_cost_mult()
    } else {
        1.0
    };
    for t in &sim.towers {
        if t.tier != 2 || t.branch != 0 || t.chimera != 0 {
            continue;
        }
        let cost = ((tower_spec(t.kind, 3).cost as f32) * upgrade_mult).round() as u32;
        if sim.gold >= cost {
            return Some(AiAction::UpgradeBranch {
                col: t.col,
                row: t.row,
                branch: preferred_branch(ai_style, t.kind, t.id),
            });
        }
    }
    None
}

fn try_chimera_or_branch(sim: &GameSim, ai_style: u8) -> Option<AiAction> {
    find_chimera_pair(sim).or_else(|| find_branch_candidate(sim, ai_style))
}
