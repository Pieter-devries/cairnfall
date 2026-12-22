//! Tower veterancy XP & 5 ranks with Ascendant (Rank 4) capstones.

use crate::towers::{TowerArchetype, TowerKind};

pub const RANK_RECRUIT: u8 = 0;
pub const RANK_BLOODED: u8 = 1; // >= 60 XP
pub const RANK_HARDENED: u8 = 2; // >= 180 XP
pub const RANK_RIM_FORGED: u8 = 3; // >= 400 XP
pub const RANK_ASCENDANT: u8 = 4; // >= 800 XP

pub const XP_THRESHOLDS: [f32; 5] = [0.0, 60.0, 180.0, 400.0, 800.0];

pub const XP_PER_DAMAGE: f32 = 0.20;
pub const XP_PER_KILL: f32 = 10.0;

#[inline]
pub fn rank_for_xp(xp: f32) -> u8 {
    if xp >= XP_THRESHOLDS[4] {
        RANK_ASCENDANT
    } else if xp >= XP_THRESHOLDS[3] {
        RANK_RIM_FORGED
    } else if xp >= XP_THRESHOLDS[2] {
        RANK_HARDENED
    } else if xp >= XP_THRESHOLDS[1] {
        RANK_BLOODED
    } else {
        RANK_RECRUIT
    }
}

#[inline]
pub const fn damage_mult(rank: u8) -> f32 {
    1.0 + 0.05 * (rank as f32)
}

#[inline]
pub const fn fire_rate_mult(rank: u8) -> f32 {
    1.0 + 0.03 * (rank as f32)
}

#[inline]
pub const fn range_mult(rank: u8) -> f32 {
    1.0 + 0.02 * (rank as f32)
}

/// Ascendant (Rank 4) capstone: +1 chain target for Tesla/chain towers.
#[inline]
pub const fn capstone_bonus_chain(rank: u8, kind: TowerKind) -> u8 {
    if rank >= RANK_ASCENDANT
        && matches!(kind, TowerKind::Tesla | TowerKind::SparkRepeater | TowerKind::StaticPylon)
    {
        1
    } else {
        0
    }
}

/// Ascendant (Rank 4) capstone: +20% execute bonus vs <40% HP for Ballista/precision snipers.
#[inline]
pub const fn capstone_execute_bonus(rank: u8, kind: TowerKind, hp_ratio: f32) -> f32 {
    if rank >= RANK_ASCENDANT
        && matches!(kind, TowerKind::Ballista | TowerKind::NeedleBough)
        && hp_ratio < 0.40
    {
        0.20
    } else {
        0.0
    }
}

/// Ascendant (Rank 4) capstone: +0.5 splash radius for Siege mortars.
#[inline]
pub const fn capstone_bonus_splash(rank: u8, kind: TowerKind) -> f32 {
    if rank >= RANK_ASCENDANT && matches!(kind.archetype(), TowerArchetype::Siege) {
        0.5
    } else {
        0.0
    }
}

/// Ascendant (Rank 4) capstone: +15% armor pierce for other towers.
#[inline]
pub const fn capstone_bonus_pierce(rank: u8, kind: TowerKind) -> f32 {
    if rank >= RANK_ASCENDANT
        && !matches!(
            kind,
            TowerKind::Tesla
                | TowerKind::SparkRepeater
                | TowerKind::StaticPylon
                | TowerKind::Ballista
                | TowerKind::NeedleBough
        )
        && !matches!(kind.archetype(), TowerArchetype::Siege)
    {
        0.15
    } else {
        0.0
    }
}
