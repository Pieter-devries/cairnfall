//! 6 Wacky Cross-Tower Chimera Fusions (Tier-4 hybrid towers).

use crate::towers::{TowerArchetype, TowerKind};

pub const CHIMERA_NONE: u8 = 0;
pub const CHIMERA_SCALD_BOILER: u8 = 1; // Cannon + Frost
pub const CHIMERA_PRISM_DYNAMO: u8 = 2; // Tesla + Arcane
pub const CHIMERA_BRAMBLE_HOWITZER: u8 = 3; // Ballista + Cannon
pub const CHIMERA_RIFT_REPEATER: u8 = 4; // Arrow + Obelisk
pub const CHIMERA_STORM_MAELSTROM: u8 = 5; // Glacier + Tesla
pub const CHIMERA_MIRE_IMPALE: u8 = 6; // Frost + Ballista

/// Matches an unordered pair of tower kinds to one of the 6 Chimera recipes.
/// Works seamlessly across all 20 Order-exclusive towers via archetype mapping.
#[inline]
pub const fn match_recipe(a: TowerKind, b: TowerKind) -> u8 {
    use TowerArchetype::*;
    let pa = a.archetype();
    let pb = b.archetype();
    match (pa, pb) {
        (Siege, Slow) | (Slow, Siege) => CHIMERA_SCALD_BOILER,
        (Signature, Pierce) | (Pierce, Signature) => CHIMERA_PRISM_DYNAMO,
        (Signature, Siege) | (Siege, Signature) => CHIMERA_BRAMBLE_HOWITZER,
        (Fast, Signature) | (Signature, Fast) => CHIMERA_RIFT_REPEATER,
        (Signature, Signature) => CHIMERA_STORM_MAELSTROM,
        (Slow, Signature) | (Signature, Slow) => CHIMERA_MIRE_IMPALE,
        _ => CHIMERA_NONE,
    }
}

#[inline]
pub const fn chimera_name(id: u8) -> &'static str {
    match id {
        CHIMERA_SCALD_BOILER => "Scald-Boiler",
        CHIMERA_PRISM_DYNAMO => "Prism-Dynamo",
        CHIMERA_BRAMBLE_HOWITZER => "Bramble-Howitzer",
        CHIMERA_RIFT_REPEATER => "Rift-Repeater",
        CHIMERA_STORM_MAELSTROM => "Storm-Maelstrom",
        CHIMERA_MIRE_IMPALE => "Mire-Impale",
        _ => "None",
    }
}

/// Base stat overrides/bonuses for fused Tier-4 Chimeras.
#[inline]
pub const fn damage_mult(id: u8) -> f32 {
    match id {
        CHIMERA_SCALD_BOILER => 1.55,
        CHIMERA_PRISM_DYNAMO => 1.45,
        CHIMERA_BRAMBLE_HOWITZER => 1.60,
        CHIMERA_RIFT_REPEATER => 1.35,
        CHIMERA_STORM_MAELSTROM => 1.45,
        CHIMERA_MIRE_IMPALE => 1.50,
        _ => 1.0,
    }
}

#[inline]
pub const fn fire_rate_override(id: u8) -> Option<f32> {
    match id {
        CHIMERA_RIFT_REPEATER => Some(3.2),
        _ => None,
    }
}

#[inline]
pub const fn chain_override(id: u8) -> Option<u8> {
    match id {
        CHIMERA_PRISM_DYNAMO => Some(8),
        _ => None,
    }
}

#[inline]
pub const fn force_full_pierce(id: u8) -> bool {
    matches!(id, CHIMERA_PRISM_DYNAMO | CHIMERA_RIFT_REPEATER)
}
