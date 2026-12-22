//! Per-tower 5-mode targeting priority selector.

use crate::sim::Creep;

pub const TARGET_FIRST: u8 = 0; // Closest to goal
pub const TARGET_LAST: u8 = 1; // Furthest from goal
pub const TARGET_STRONGEST: u8 = 2; // Highest hp + shield
pub const TARGET_WEAKEST: u8 = 3; // Lowest hp
pub const TARGET_AIR_PRIORITY: u8 = 4; // Flying creeps first, tiebreak First

pub const MAX_TARGET_MODE: u8 = 4;

/// Returns `true` if candidate `c` with `goal_dist` should replace the current best target.
#[inline]
pub fn is_better_target(
    mode: u8,
    c: &Creep,
    goal_dist: f32,
    best_goal_dist: f32,
    best_ehp: f32,
    best_hp: f32,
    best_is_flying: bool,
    has_best: bool,
) -> bool {
    if !has_best {
        return true;
    }
    match mode {
        TARGET_LAST => goal_dist > best_goal_dist,
        TARGET_STRONGEST => {
            let ehp = c.hp + c.shield;
            ehp > best_ehp || (ehp == best_ehp && goal_dist < best_goal_dist)
        }
        TARGET_WEAKEST => c.hp < best_hp || (c.hp == best_hp && goal_dist < best_goal_dist),
        TARGET_AIR_PRIORITY => {
            if c.is_flying != best_is_flying {
                c.is_flying
            } else {
                goal_dist < best_goal_dist
            }
        }
        _ => goal_dist < best_goal_dist, // TARGET_FIRST
    }
}
