//! Babel Heat (Ascension 0..=10) difficulty scaling & score multiplier.

pub const MAX_HEAT: u8 = 10;
pub const BASE_STARTING_GOLD: u32 = 135;

#[derive(Clone, Debug, Default)]
pub struct AscensionState {
    pub heat: u8,
}

impl AscensionState {
    pub const fn new() -> Self {
        Self { heat: 0 }
    }

    #[inline]
    pub fn set_heat(&mut self, heat: u32) {
        self.heat = heat.min(MAX_HEAT as u32) as u8;
    }

    #[inline]
    pub const fn creep_hp_mult(&self) -> f32 {
        1.0 + 0.10 * (self.heat as f32)
    }

    #[inline]
    pub const fn creep_speed_mult(&self) -> f32 {
        if self.heat > 2 {
            1.0 + 0.025 * ((self.heat - 2) as f32)
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn bonus_creep_armor(&self) -> f32 {
        0.02 * (self.heat as f32)
    }

    /// Extra Boss Lattice-Shell (+35% max HP) unlocked at Heat 5+.
    #[inline]
    pub const fn boss_extra_shield_ratio(&self) -> f32 {
        if self.heat >= 5 {
            0.35
        } else {
            0.0
        }
    }

    /// Starting Shard penalty applied before wave 1 while no towers are built.
    #[inline]
    pub const fn starting_gold_penalty(&self) -> u32 {
        match self.heat {
            0..=4 => 0,
            5..=7 => 15,
            _ => 25,
        }
    }

    #[inline]
    pub const fn starting_gold(&self) -> u32 {
        BASE_STARTING_GOLD - self.starting_gold_penalty()
    }

    #[inline]
    pub const fn score_mult(&self) -> f32 {
        1.0 + 0.12 * (self.heat as f32)
    }
}
