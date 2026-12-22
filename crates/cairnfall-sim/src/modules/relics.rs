//! 12 Caldera Relics & deterministic 3-choice draft after Waves 4, 8, 16, 24.

pub const RELIC_COUNT: usize = 12;

pub const RELIC_CRUCIBLE_PRISM: u8 = 0; // +35% reaction dmg
pub const RELIC_DYNASTIC_MAINSPRING: u8 = 1; // +18% fire rate first 8s of wave
pub const RELIC_BASALT_LEDGER: u8 = 2; // +15% sell refund & -10% upgrade cost
pub const RELIC_OCULUM_EYE: u8 = 3; // 20% deterministic crit for 2x dmg
pub const RELIC_ASHWOOD_SIPHON: u8 = 4; // +2 Seals on Boss wave clear
pub const RELIC_KILN_BELLOWS: u8 = 5; // +25% splash
pub const RELIC_LEAD_COUNTERWEIGHT: u8 = 6; // +30% dmg vs Bosses
pub const RELIC_TALLOW_SEAL: u8 = 7; // blocks 1st leak per Act
pub const RELIC_COPPER_WINDING: u8 = 8; // +1 chain target
pub const RELIC_SERRATED_RIVETS: u8 = 9; // +10% global pierce
pub const RELIC_QUARRY_TITHE: u8 = 10; // +15% kill bounty
pub const RELIC_KEYSTONE_WARD: u8 = 11; // +12% global range

#[derive(Clone, Debug)]
pub struct RelicsState {
    pub relic_mask: u32,
    pub draft_choices: [i8; 3],
    tallow_used_act_mask: u8,
}

impl Default for RelicsState {
    fn default() -> Self {
        Self::new()
    }
}

impl RelicsState {
    pub const fn new() -> Self {
        Self {
            relic_mask: 0,
            draft_choices: [-1, -1, -1],
            tallow_used_act_mask: 0,
        }
    }

    #[inline]
    pub const fn has(&self, relic_id: u8) -> bool {
        (self.relic_mask & (1u32 << relic_id)) != 0
    }

    #[inline]
    pub const fn is_draft_wave(wave: u32) -> bool {
        matches!(wave, 4 | 8 | 16 | 24)
    }

    /// Deterministically populates up to 3 unowned relic draft choices.
    pub fn roll_draft(&mut self, wave: u32, faction_id: u8) {
        let mut pool = [0u8; RELIC_COUNT];
        let mut pool_len = 0usize;
        for id in 0..(RELIC_COUNT as u8) {
            if !self.has(id) {
                pool[pool_len] = id;
                pool_len += 1;
            }
        }
        self.draft_choices = [-1, -1, -1];
        if pool_len == 0 {
            return;
        }

        // Deterministic seed mixing wave, faction, and current owned mask
        let mut seed: u32 = wave
            .wrapping_mul(0x9E37_79B9)
            ^ (faction_id as u32).wrapping_mul(0x85EB_CA6B)
            ^ self.relic_mask.wrapping_mul(0xC2B2_AE35)
            ^ 0x27D4_EB2D;

        let pick_count = pool_len.min(3);
        for slot in 0..pick_count {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            let remaining = pool_len - slot;
            let idx = (seed as usize) % remaining;
            let chosen = pool[idx];
            self.draft_choices[slot] = chosen as i8;
            // Swap chosen out with last unpicked element
            pool[idx] = pool[remaining - 1];
        }
    }

    /// Grants the relic at `choice_idx` (0..3) and clears the active draft.
    pub fn pick(&mut self, choice_idx: usize) -> bool {
        if choice_idx >= 3 {
            return false;
        }
        let chosen = self.draft_choices[choice_idx];
        if chosen < 0 || chosen >= RELIC_COUNT as i8 {
            return false;
        }
        self.relic_mask |= 1u32 << (chosen as u8);
        self.draft_choices = [-1, -1, -1];
        true
    }

    /// Checks and consumes Tallow Seal leak block for `act` (1..=4).
    /// Returns `true` if the leak is blocked.
    pub fn try_block_leak(&mut self, act: u8) -> bool {
        if !self.has(RELIC_TALLOW_SEAL) {
            return false;
        }
        let bit = 1u8 << (act.min(7));
        if (self.tallow_used_act_mask & bit) != 0 {
            return false;
        }
        self.tallow_used_act_mask |= bit;
        true
    }

    #[inline]
    pub const fn reaction_dmg_mult(&self) -> f32 {
        if self.has(RELIC_CRUCIBLE_PRISM) {
            1.35
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn fire_rate_mult(&self, wave_time_elapsed: f32) -> f32 {
        if self.has(RELIC_DYNASTIC_MAINSPRING) && wave_time_elapsed < 8.0 {
            1.18
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn sell_refund_bonus(&self) -> f32 {
        if self.has(RELIC_BASALT_LEDGER) {
            0.15
        } else {
            0.0
        }
    }

    #[inline]
    pub const fn upgrade_cost_mult(&self) -> f32 {
        if self.has(RELIC_BASALT_LEDGER) {
            0.90
        } else {
            1.0
        }
    }

    /// Deterministic 20% crit (every 5th shot) for 2x damage.
    #[inline]
    pub const fn crit_mult(&self, shot_counter: u32) -> f32 {
        if self.has(RELIC_OCULUM_EYE) && shot_counter % 5 == 0 {
            2.0
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn boss_clear_seals(&self) -> u32 {
        if self.has(RELIC_ASHWOOD_SIPHON) {
            2
        } else {
            0
        }
    }

    #[inline]
    pub const fn splash_mult(&self) -> f32 {
        if self.has(RELIC_KILN_BELLOWS) {
            1.25
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn boss_dmg_mult(&self) -> f32 {
        if self.has(RELIC_LEAD_COUNTERWEIGHT) {
            1.30
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn bonus_chain(&self) -> u8 {
        if self.has(RELIC_COPPER_WINDING) {
            1
        } else {
            0
        }
    }

    #[inline]
    pub const fn bonus_pierce(&self) -> f32 {
        if self.has(RELIC_SERRATED_RIVETS) {
            0.10
        } else {
            0.0
        }
    }

    #[inline]
    pub const fn bounty_mult(&self) -> f32 {
        if self.has(RELIC_QUARRY_TITHE) {
            1.15
        } else {
            1.0
        }
    }

    #[inline]
    pub const fn range_mult(&self) -> f32 {
        if self.has(RELIC_KEYSTONE_WARD) {
            1.12
        } else {
            1.0
        }
    }
}
