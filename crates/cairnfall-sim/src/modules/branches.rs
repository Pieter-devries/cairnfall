//! 16 Wild Tier-3 Evolution Branches (2 per tower archetype).

use crate::towers::{TowerArchetype, TowerKind};

pub const BRANCH_NONE: u8 = 0;
pub const BRANCH_A: u8 = 1;
pub const BRANCH_B: u8 = 2;

/// Human-readable short code / IDs for each `(TowerKind, branch)`.
#[inline]
pub const fn branch_name(kind: TowerKind, branch: u8) -> &'static str {
    match (kind, branch) {
        (TowerKind::Arrow, 1) => "Split-Volley Flock",
        (TowerKind::Arrow, 2) => "Hook-Chain Harpoon",
        (TowerKind::Frost, 1) => "Flash-Brine Geyser",
        (TowerKind::Frost, 2) => "Salt-Leech Mire",
        (TowerKind::Cannon, 1) => "Cluster-Cinder Mortar",
        (TowerKind::Cannon, 2) => "Magma-Trench Lobber",
        (TowerKind::Arcane, 1) => "Prismatic Refractor",
        (TowerKind::Arcane, 2) => "Vitriol Meltdown",
        (TowerKind::Glacier, 1) => "Abyssal Maelstrom",
        (TowerKind::Glacier, 2) => "Glacial Salt-Shatter",
        (TowerKind::Tesla, 1) => "Overload Conductor",
        (TowerKind::Tesla, 2) => "Polarity Reverser",
        (TowerKind::Ballista, 1) => "Briar-Spore Impaler",
        (TowerKind::Ballista, 2) => "Graft-Harvester",
        (TowerKind::Obelisk, 1) => "Gravity Rift-Well",
        (TowerKind::Obelisk, 2) => "Void-Tax Monolith",
        (k, b) => match (k.archetype(), b) {
            (TowerArchetype::Fast, 1) => "Split-Volley Flock",
            (TowerArchetype::Fast, 2) => "Hook-Chain Harpoon",
            (TowerArchetype::Slow, 1) => "Flash-Brine Geyser",
            (TowerArchetype::Slow, 2) => "Salt-Leech Mire",
            (TowerArchetype::Siege, 1) => "Cluster-Cinder Mortar",
            (TowerArchetype::Siege, 2) => "Magma-Trench Lobber",
            (TowerArchetype::Pierce, 1) => "Prismatic Refractor",
            (TowerArchetype::Pierce, 2) => "Vitriol Meltdown",
            _ => "Standard",
        },
    }
}

/// Vitriol Meltdown (Arcane B): +25% dmg per consecutive hit on same target, up to +175% (7 stacks).
#[inline]
pub const fn vitriol_dmg_mult(stacks: u8) -> f32 {
    let capped = if stacks > 7 { 7 } else { stacks };
    1.0 + 0.25 * (capped as f32)
}

/// Overload Conductor (Tesla A): +28% dmg per nearby Tesla within 3.2 cells (up to 2 relays).
#[inline]
pub const fn relay_dmg_mult(nearby_count: u8) -> f32 {
    let capped = if nearby_count > 2 { 2 } else { nearby_count };
    1.0 + 0.28 * (capped as f32)
}

/// Void-Tax Monolith (Obelisk B): +18% resonance dmg per nearby Obelisk within 3.4 cells (up to 2).
#[inline]
pub const fn obelisk_resonance_mult(nearby_count: u8) -> f32 {
    let capped = if nearby_count > 2 { 2 } else { nearby_count };
    1.0 + 0.18 * (capped as f32)
}

/// Hook-Chain Harpoon (Arrow B) pullback distance & internal cooldown.
pub const HOOK_PULL_DIST: f32 = 0.85;
pub const HOOK_ICD: f32 = 2.5;

/// Flash-Brine Geyser (Frost A) radius, knockback & cadence.
pub const GEYSER_RADIUS: f32 = 2.4;
pub const GEYSER_KNOCKBACK: f32 = 0.45;
pub const GEYSER_CADENCE: u32 = 3;

/// Salt-Leech Mire (Frost B) armor shred & chilled kill bounty.
pub const SALT_LEECH_SHRED: f32 = 0.15;
pub const SALT_LEECH_DURATION: f32 = 3.5;
pub const SALT_LEECH_BOUNTY: u32 = 3;

/// Cluster-Cinder Mortar (Cannon A) sub-munition tuning.
pub const CLUSTER_COUNT: usize = 4;
pub const CLUSTER_DMG_MULT: f32 = 0.42;
pub const CLUSTER_RADIUS: f32 = 0.95;

/// Magma-Trench Lobber (Cannon B) burning ground pool tuning.
pub const MAGMA_POOL_RADIUS: f32 = 1.45;
pub const MAGMA_POOL_TTL: f32 = 4.0;
pub const MAGMA_POOL_DPS_RATIO: f32 = 0.45;

/// Prismatic Refractor (Arcane A) bounce range & dmg multiplier.
pub const REFRACT_RANGE: f32 = 3.6;
pub const REFRACT_MAX_BOUNCES: usize = 2;
pub const REFRACT_DMG_MULT: f32 = 0.55;

/// Abyssal Maelstrom (Glacier A) pull radius, dist & cadence.
pub const MAELSTROM_RADIUS: f32 = 2.6;
pub const MAELSTROM_PULL: f32 = 0.55;
pub const MAELSTROM_CADENCE: u32 = 3;

/// Glacial Salt-Shatter (Glacier B) freeze stun & death shatter.
pub const SHATTER_FREEZE_DURATION: f32 = 1.1;
pub const SHATTER_CADENCE: u32 = 4;
pub const SHATTER_RADIUS: f32 = 1.8;
pub const SHATTER_HP_RATIO: f32 = 0.45;
pub const SHATTER_DMG_CAP: f32 = 320.0;

/// Polarity Reverser (Tesla B) regen block & jolt knockback.
pub const POLARITY_REGEN_BLOCK: f32 = 3.0;
pub const POLARITY_JOLT: f32 = 0.22;

/// Briar-Spore Impaler (Ballista A) pierce count & death spore burst.
pub const IMPALER_MAX_TARGETS: usize = 4;
pub const IMPALER_SPORE_RADIUS: f32 = 1.5;
pub const IMPALER_SPORE_DMG_MULT: f32 = 0.40;

/// Graft-Harvester (Ballista B) kills per stack & damage gained.
pub const GRAFT_KILLS_PER_STACK: u32 = 3;
pub const GRAFT_DMG_BONUS: f32 = 5.0;

/// Gravity Rift-Well (Obelisk A) cadence & teleport rollback distance.
pub const RIFT_CADENCE: u32 = 6;
pub const RIFT_TELEPORT_DIST: f32 = 3.0;

/// Void-Tax Monolith (Obelisk B) overkill conversion fraction.
pub const VOID_TAX_RATIO: f32 = 0.20;
