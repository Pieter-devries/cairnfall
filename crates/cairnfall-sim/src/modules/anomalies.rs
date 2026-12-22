//! 8 Unexpected Crucible Upgrade Mutations (deterministic LCG roll on T2/T3).

pub const ANOMALY_NONE: u8 = 0;
pub const ANOMALY_TWIN_LINKED: u8 = 1; // 2x projectiles @ 0.62x dmg
pub const ANOMALY_GLASS_CRUCIBLE: u8 = 2; // +65% dmg, -15% range
pub const ANOMALY_MIDAS_SLAG: u8 = 3; // +4s per kill
pub const ANOMALY_RICOCHET_SHARD: u8 = 4; // +2 chain bounces
pub const ANOMALY_OVERCLOCKED_SPRING: u8 = 5; // +38% fire rate
pub const ANOMALY_SEAL_MENDER: u8 = 6; // +1 Seal every 25 kills (cap 20)
pub const ANOMALY_VOLATILE_CORE: u8 = 7; // +0.85 splash radius
pub const ANOMALY_CURSED_EXECUTION: u8 = 8; // +80% dmg vs <45% HP, -10% vs >=90% HP

pub const ANOMALY_COUNT: u32 = 8;
pub const SEAL_MENDER_KILLS: u32 = 25;
pub const SEAL_MENDER_CAP: u32 = 20;

/// Deterministic LCG hash mapping `seed` into `1..=8`.
#[inline]
pub const fn roll_anomaly(seed: u32) -> u8 {
    let x = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
    let mixed = x ^ (x >> 16);
    ((mixed % ANOMALY_COUNT) + 1) as u8
}

#[inline]
pub const fn make_seed(tower_id: u32, wave: u32, tier: u8, kills: u32) -> u32 {
    tower_id
        .wrapping_mul(0x9E37_79B9)
        ^ wave.wrapping_mul(0x85EB_CA6B)
        ^ (tier as u32).wrapping_mul(0xC2B2_AE35)
        ^ kills.wrapping_mul(0x27D4_EB2D)
}

#[inline]
pub const fn damage_mult(anomaly: u8) -> f32 {
    match anomaly {
        ANOMALY_GLASS_CRUCIBLE => 1.65,
        _ => 1.0,
    }
}

#[inline]
pub const fn range_mult(anomaly: u8) -> f32 {
    match anomaly {
        ANOMALY_GLASS_CRUCIBLE => 0.85,
        _ => 1.0,
    }
}

#[inline]
pub const fn fire_rate_mult(anomaly: u8) -> f32 {
    match anomaly {
        ANOMALY_OVERCLOCKED_SPRING => 1.38,
        _ => 1.0,
    }
}

#[inline]
pub const fn bonus_splash(anomaly: u8) -> f32 {
    match anomaly {
        ANOMALY_VOLATILE_CORE => 0.85,
        _ => 0.0,
    }
}

#[inline]
pub const fn bonus_chain(anomaly: u8) -> u8 {
    match anomaly {
        ANOMALY_RICOCHET_SHARD => 2,
        _ => 0,
    }
}

#[inline]
pub const fn bounty_bonus(anomaly: u8) -> u32 {
    match anomaly {
        ANOMALY_MIDAS_SLAG => 4,
        _ => 0,
    }
}

/// Cursed-Execution multiplier based on target HP fraction.
#[inline]
pub const fn cursed_execution_mult(anomaly: u8, hp_ratio: f32) -> f32 {
    if anomaly != ANOMALY_CURSED_EXECUTION {
        return 1.0;
    }
    if hp_ratio < 0.45 {
        1.80
    } else if hp_ratio >= 0.90 {
        0.90
    } else {
        1.0
    }
}
