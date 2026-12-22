//! Brutal Crucible Mode: harsher economy, faster tougher waves, Boss Cairn-Quake & flankers.

pub const BOUNTY_MULT: f32 = 0.82; // -18% wave kill bounties (min 1)
pub const LATE_ACT_HP_MULT: f32 = 1.22; // +22% Act II-IV creep HP (wave >= 9)
pub const CREEP_SPEED_MULT: f32 = 1.12; // +12% creep speed
pub const BOSS_EXTRA_LEAK_DAMAGE: u32 = 1;

pub const BOSS_QUAKE_INTERVAL: f32 = 7.0;
pub const BOSS_QUAKE_RADIUS: f32 = 2.2;
pub const BOSS_QUAKE_STUN_DURATION: f32 = 1.2;
pub const BOSS_FLANKER_COUNT: usize = 4;

#[derive(Clone, Debug, Default)]
pub struct BrutalState {
    /// Per-boss runtime tracking: `(boss_creep_id, quake_timer, flankers_spawned)`.
    boss_entries: Vec<(u32, f32, bool)>,
}

impl BrutalState {
    pub fn new() -> Self {
        Self {
            boss_entries: Vec::with_capacity(8),
        }
    }

    pub fn clear(&mut self) {
        self.boss_entries.clear();
    }

    /// Ticks boss quake cooldown. Returns `true` when Cairn-Quake should fire this frame.
    pub fn tick_boss_quake(&mut self, boss_id: u32, dt: f32) -> bool {
        if let Some(entry) = self.boss_entries.iter_mut().find(|e| e.0 == boss_id) {
            entry.1 -= dt;
            if entry.1 <= 0.0 {
                entry.1 += BOSS_QUAKE_INTERVAL;
                return true;
            }
            false
        } else {
            self.boss_entries.push((boss_id, BOSS_QUAKE_INTERVAL, false));
            false
        }
    }

    /// Marks flankers spawned for `boss_id`. Returns `true` only the first time.
    pub fn try_trigger_flankers(&mut self, boss_id: u32) -> bool {
        if let Some(entry) = self.boss_entries.iter_mut().find(|e| e.0 == boss_id) {
            if entry.2 {
                false
            } else {
                entry.2 = true;
                true
            }
        } else {
            self.boss_entries.push((boss_id, BOSS_QUAKE_INTERVAL, true));
            true
        }
    }

    pub fn retain_alive<F: Fn(u32) -> bool>(&mut self, is_alive: F) {
        if self.boss_entries.is_empty() {
            return;
        }
        self.boss_entries.retain(|e| is_alive(e.0));
    }
}

#[inline]
pub fn scale_bounty(bounty: u32) -> u32 {
    if bounty == 0 {
        0
    } else {
        (((bounty as f32) * BOUNTY_MULT).round() as u32).max(1)
    }
}

#[inline]
pub const fn hp_mult_for_wave(wave: u32) -> f32 {
    if wave >= 9 {
        LATE_ACT_HP_MULT
    } else {
        1.0
    }
}
