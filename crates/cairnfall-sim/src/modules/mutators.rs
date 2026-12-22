//! Deterministic 6-mutator rotation across waves.

use crate::towers::{TowerArchetype, TowerElement, TowerKind};

pub const MUTATOR_CLEAR_RIM: u8 = 0; // Neutral
pub const MUTATOR_ASH_GALE: u8 = 1; // +12% range, flyers -10% speed
pub const MUTATOR_MAGNETITE_STORM: u8 = 2; // +20% Tesla/Surge dmg, creeps +10% speed
pub const MUTATOR_BRINE_MIST: u8 = 3; // Spawns start Drenched (Brine primer 4s)
pub const MUTATOR_THERMAL_UPDRAFT: u8 = 4; // +15% Cannon/Cinder dmg, -15% slow efficacy
pub const MUTATOR_HIGH_PRESSURE: u8 = 5; // +20% creep armor, +25% kill bounty

pub const MUTATOR_COUNT: u32 = 6;
pub const BRINE_MIST_DURATION: f32 = 4.0;

#[derive(Clone, Debug, Default)]
pub struct MutatorsState {
    pub current_id: u8,
}

impl MutatorsState {
    pub const fn new() -> Self {
        Self {
            current_id: MUTATOR_CLEAR_RIM,
        }
    }

    pub fn rotate_for_wave(&mut self, wave: u32) {
        self.current_id = if wave == 0 {
            MUTATOR_CLEAR_RIM
        } else {
            ((wave - 1) % MUTATOR_COUNT) as u8
        };
    }
}

#[inline]
pub const fn range_mult(mutator_id: u8) -> f32 {
    if mutator_id == MUTATOR_ASH_GALE {
        1.12
    } else {
        1.0
    }
}

#[inline]
pub const fn tower_damage_mult(mutator_id: u8, kind: TowerKind) -> f32 {
    match mutator_id {
        MUTATOR_MAGNETITE_STORM
            if matches!(kind.element(), TowerElement::Surge)
                && !matches!(kind.archetype(), TowerArchetype::Siege) =>
        {
            1.20
        }
        MUTATOR_THERMAL_UPDRAFT if matches!(kind.archetype(), TowerArchetype::Siege) => 1.15,
        _ => 1.0,
    }
}

#[inline]
pub const fn surge_reaction_mult(mutator_id: u8) -> f32 {
    if mutator_id == MUTATOR_MAGNETITE_STORM {
        1.20
    } else {
        1.0
    }
}

#[inline]
pub const fn cinder_reaction_mult(mutator_id: u8) -> f32 {
    if mutator_id == MUTATOR_THERMAL_UPDRAFT {
        1.15
    } else {
        1.0
    }
}

#[inline]
pub const fn creep_speed_mult(mutator_id: u8, is_flying: bool) -> f32 {
    match mutator_id {
        MUTATOR_ASH_GALE if is_flying => 0.90,
        MUTATOR_MAGNETITE_STORM => 1.10,
        _ => 1.0,
    }
}

#[inline]
pub const fn slow_effectiveness_mult(mutator_id: u8) -> f32 {
    if mutator_id == MUTATOR_THERMAL_UPDRAFT {
        0.85
    } else {
        1.0
    }
}

#[inline]
pub const fn bonus_creep_armor(mutator_id: u8) -> f32 {
    if mutator_id == MUTATOR_HIGH_PRESSURE {
        0.20
    } else {
        0.0
    }
}

#[inline]
pub const fn bounty_mult(mutator_id: u8) -> f32 {
    if mutator_id == MUTATOR_HIGH_PRESSURE {
        1.25
    } else {
        1.0
    }
}
