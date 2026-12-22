//! 3 Active Rim Warden Powers with cooldowns.

pub const POWER_KILN_BARRAGE: u32 = 0; // 2.5 rad dmg (60 + 22*wave) + Cinder, 28s CD
pub const POWER_BRINE_FREEZE: u32 = 1; // 3.0 rad slow 0.25x for 3.5s + Brine, 32s CD
pub const POWER_GALVANIC_OVERCLOCK: u32 = 2; // 2.6 rad towers +45% fire rate for 6.0s, 35s CD

pub const POWER_RADIUS: [f32; 3] = [2.5, 3.0, 2.6];
pub const POWER_COOLDOWNS: [f32; 3] = [28.0, 32.0, 35.0];

pub const FREEZE_SLOW_FACTOR: f32 = 0.25;
pub const FREEZE_DURATION: f32 = 3.5;

pub const OVERCLOCK_FIRE_MULT: f32 = 1.45;
pub const OVERCLOCK_DURATION: f32 = 6.0;

#[derive(Clone, Debug, Default)]
pub struct PowersState {
    pub cooldowns: [f32; 3],
}

impl PowersState {
    pub const fn new() -> Self {
        Self {
            cooldowns: [0.0; 3],
        }
    }

    pub fn tick(&mut self, dt: f32) {
        for cd in &mut self.cooldowns {
            if *cd > 0.0 {
                *cd = (*cd - dt).max(0.0);
            }
        }
    }

    #[inline]
    pub fn ready(&self, power_id: u32) -> bool {
        (power_id as usize) < 3 && self.cooldowns[power_id as usize] <= 0.0
    }

    #[inline]
    pub fn trigger_cooldown(&mut self, power_id: u32) {
        if let Some(cd) = self.cooldowns.get_mut(power_id as usize) {
            *cd = POWER_COOLDOWNS[power_id as usize];
        }
    }
}

#[inline]
pub const fn kiln_barrage_damage(wave: u32) -> f32 {
    60.0 + 22.0 * (wave as f32)
}
