//! Shard economy harvesters: early wave bonus, bank interest, and Shard Siphon towers.

use crate::grid::{Grid, TileKind};
use crate::sim::Tower;

#[derive(Clone, Debug, Default)]
pub struct HarvestersState {
    pub total_siphon_gold: u32,
    pub total_interest_gold: u32,
}

impl HarvestersState {
    pub const fn new() -> Self {
        Self {
            total_siphon_gold: 0,
            total_interest_gold: 0,
        }
    }
}

/// Returns whether a single cell `(col, row)` is orthogonally adjacent to at least one `TileKind::Obstacle`.
pub fn is_adjacent_to_obstacle(grid: &Grid, col: usize, row: usize) -> bool {
    grid.footprint_touches_tile(col, row, 1, 1, TileKind::Obstacle)
}

/// Returns whether a multi-cell tower footprint `(col, row, fw, fh)` touches at least one `TileKind::Obstacle`.
pub fn footprint_adjacent_to_obstacle(grid: &Grid, col: usize, row: usize, fw: usize, fh: usize) -> bool {
    grid.footprint_touches_tile(col, row, fw, fh, TileKind::Obstacle)
}

/// Shard yield per wave clear for a tower in Siphon mode, by tier (1/2/3+).
#[inline]
pub const fn siphon_yield(tier: u8) -> u32 {
    match tier {
        1 => 8,
        2 => 14,
        _ => 22,
    }
}

/// Calculates total Siphon income across all active Siphon towers.
pub fn compute_siphon_payout(towers: &[Tower]) -> u32 {
    let mut total = 0u32;
    for t in towers {
        if t.is_siphon {
            total += siphon_yield(t.tier);
        }
    }
    total
}

/// Module-mode bank interest: +5% of current Shards, capped at +40s/wave.
#[inline]
pub fn compute_interest(gold: u32) -> u32 {
    ((gold as f32) * 0.05).min(40.0) as u32
}

/// Early wave send bonus: +1 Shard per full remaining countdown second, capped at +12s.
#[inline]
pub fn early_send_bonus(wave_countdown: f32) -> u32 {
    (wave_countdown.floor().max(0.0) as u32).min(12)
}
