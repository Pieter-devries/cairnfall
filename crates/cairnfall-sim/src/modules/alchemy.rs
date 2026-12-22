//! 4-Humor Alchemy primers & detonations, stun, and armor shred state.
//!
//! Per-creep statuses are kept here (keyed by monotonic `creep.id`) rather than on `Creep`
//! so existing `Creep { ... }` test literals stay fully compatible.

use crate::towers::{TowerArchetype, TowerElement, TowerKind};

pub const PRIMER_NONE: u8 = 0;
pub const PRIMER_BRINE: u8 = 1 << 0; // Frost / Glacier
pub const PRIMER_CINDER: u8 = 1 << 1; // Cannon / Kiln Barrage
pub const PRIMER_SURGE: u8 = 1 << 2; // Tesla
pub const PRIMER_BRIAR: u8 = 1 << 3; // Arrow / Ballista

pub const PRIMER_DURATION: f32 = 5.0;
pub const STUN_OVERLOAD_DURATION: f32 = 0.35;
pub const ARMOR_SHRED_DURATION: f32 = 4.0;
pub const ARMOR_SHRED_AMOUNT: f32 = 0.20;

pub const OVERLOAD_RADIUS: f32 = 1.8;
pub const WILDFIRE_RADIUS: f32 = 2.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReactionKind {
    ScaldingMist,       // Brine + Cinder: +35% burst true dmg
    OverloadShock,      // Surge + Brine: 1.8 rad AoE shock + 0.35s stun
    WildfireCombustion, // Cinder + Briar: 2.0 rad fiery AoE detonation
    GroundingCircuit,   // Briar + Surge: -20% armor shred 4s + 3 Shards
}

#[derive(Clone, Copy, Debug)]
pub struct CreepStatus {
    pub id: u32,
    pub primer_mask: u8,
    pub primer_timers: [f32; 4],
    pub stun_timer: f32,
    pub armor_shred_timer: f32,
    pub armor_shred_amount: f32,
    pub hook_icd: f32,
    pub regen_block_timer: f32,
    pub frozen_shatter: bool,
}

impl CreepStatus {
    const fn new(id: u32) -> Self {
        Self {
            id,
            primer_mask: 0,
            primer_timers: [0.0; 4],
            stun_timer: 0.0,
            armor_shred_timer: 0.0,
            armor_shred_amount: 0.0,
            hook_icd: 0.0,
            regen_block_timer: 0.0,
            frozen_shatter: false,
        }
    }

    #[inline]
    const fn is_empty(&self) -> bool {
        self.primer_mask == 0
            && self.stun_timer <= 0.0
            && self.armor_shred_timer <= 0.0
            && self.hook_icd <= 0.0
            && self.regen_block_timer <= 0.0
            && !self.frozen_shatter
    }
}

#[derive(Clone, Debug, Default)]
pub struct AlchemyState {
    pub total_reactions: u32,
    statuses: Vec<CreepStatus>,
}

impl AlchemyState {
    pub fn new() -> Self {
        Self {
            total_reactions: 0,
            statuses: Vec::with_capacity(64),
        }
    }

    pub fn clear_statuses(&mut self) {
        self.statuses.clear();
    }

    #[inline]
    pub fn is_empty(&self) -> bool {
        self.statuses.is_empty()
    }

    fn find_idx(&self, id: u32) -> Result<usize, usize> {
        self.statuses.binary_search_by_key(&id, |s| s.id)
    }

    fn ensure_mut(&mut self, id: u32) -> &mut CreepStatus {
        match self.find_idx(id) {
            Ok(i) => &mut self.statuses[i],
            Err(i) => {
                self.statuses.insert(i, CreepStatus::new(id));
                &mut self.statuses[i]
            }
        }
    }

    #[inline]
    pub fn is_stunned(&self, id: u32) -> bool {
        self.find_idx(id)
            .map(|i| self.statuses[i].stun_timer > 0.0)
            .unwrap_or(false)
    }

    #[inline]
    pub fn armor_shred(&self, id: u32) -> f32 {
        self.find_idx(id)
            .map(|i| {
                if self.statuses[i].armor_shred_timer > 0.0 {
                    self.statuses[i].armor_shred_amount
                } else {
                    0.0
                }
            })
            .unwrap_or(0.0)
    }

    #[inline]
    pub fn is_regen_blocked(&self, id: u32) -> bool {
        self.find_idx(id)
            .map(|i| self.statuses[i].regen_block_timer > 0.0)
            .unwrap_or(false)
    }

    #[inline]
    pub fn is_frozen_shatter(&self, id: u32) -> bool {
        self.find_idx(id)
            .map(|i| self.statuses[i].frozen_shatter)
            .unwrap_or(false)
    }

    #[inline]
    pub fn try_consume_hook_icd(&mut self, id: u32, icd: f32) -> bool {
        let s = self.ensure_mut(id);
        if s.hook_icd > 0.0 {
            false
        } else {
            s.hook_icd = icd;
            true
        }
    }

    pub fn apply_regen_block(&mut self, id: u32, duration: f32) {
        if duration <= 0.0 {
            return;
        }
        let s = self.ensure_mut(id);
        if duration > s.regen_block_timer {
            s.regen_block_timer = duration;
        }
    }

    pub fn apply_frozen_shatter(&mut self, id: u32, duration: f32) {
        if duration <= 0.0 {
            return;
        }
        let s = self.ensure_mut(id);
        if duration > s.stun_timer {
            s.stun_timer = duration;
        }
        s.frozen_shatter = true;
    }

    #[inline]
    pub fn primer_mask(&self, id: u32) -> u8 {
        self.find_idx(id)
            .map(|i| self.statuses[i].primer_mask)
            .unwrap_or(0)
    }

    pub fn apply_primer_only(&mut self, id: u32, primer: u8, duration: f32) {
        if primer == PRIMER_NONE || duration <= 0.0 {
            return;
        }
        let s = self.ensure_mut(id);
        let bit_idx = primer.trailing_zeros() as usize;
        if bit_idx < 4 {
            s.primer_mask |= primer;
            if duration > s.primer_timers[bit_idx] {
                s.primer_timers[bit_idx] = duration;
            }
        }
    }

    pub fn apply_stun(&mut self, id: u32, duration: f32) {
        if duration <= 0.0 {
            return;
        }
        let s = self.ensure_mut(id);
        if duration > s.stun_timer {
            s.stun_timer = duration;
        }
    }

    pub fn apply_armor_shred(&mut self, id: u32, duration: f32) {
        self.apply_armor_shred_amount(id, duration, ARMOR_SHRED_AMOUNT);
    }

    pub fn apply_armor_shred_amount(&mut self, id: u32, duration: f32, amount: f32) {
        if duration <= 0.0 || amount <= 0.0 {
            return;
        }
        let s = self.ensure_mut(id);
        if duration > s.armor_shred_timer {
            s.armor_shred_timer = duration;
        }
        if amount > s.armor_shred_amount {
            s.armor_shred_amount = amount;
        }
    }

    /// Attempts to combine `incoming_primer` with any existing primer on `id`.
    /// Returns the triggered reaction (consuming both primers) or sets/refreshes `incoming_primer`.
    pub fn trigger_or_prime(&mut self, id: u32, incoming_primer: u8) -> Option<ReactionKind> {
        if incoming_primer == PRIMER_NONE {
            return None;
        }
        let s = self.ensure_mut(id);
        let existing = s.primer_mask;

        let reaction = match incoming_primer {
            PRIMER_BRINE => {
                if (existing & PRIMER_CINDER) != 0 {
                    Some((ReactionKind::ScaldingMist, PRIMER_CINDER))
                } else if (existing & PRIMER_SURGE) != 0 {
                    Some((ReactionKind::OverloadShock, PRIMER_SURGE))
                } else {
                    None
                }
            }
            PRIMER_CINDER => {
                if (existing & PRIMER_BRINE) != 0 {
                    Some((ReactionKind::ScaldingMist, PRIMER_BRINE))
                } else if (existing & PRIMER_BRIAR) != 0 {
                    Some((ReactionKind::WildfireCombustion, PRIMER_BRIAR))
                } else {
                    None
                }
            }
            PRIMER_SURGE => {
                if (existing & PRIMER_BRINE) != 0 {
                    Some((ReactionKind::OverloadShock, PRIMER_BRINE))
                } else if (existing & PRIMER_BRIAR) != 0 {
                    Some((ReactionKind::GroundingCircuit, PRIMER_BRIAR))
                } else {
                    None
                }
            }
            PRIMER_BRIAR => {
                if (existing & PRIMER_CINDER) != 0 {
                    Some((ReactionKind::WildfireCombustion, PRIMER_CINDER))
                } else if (existing & PRIMER_SURGE) != 0 {
                    Some((ReactionKind::GroundingCircuit, PRIMER_SURGE))
                } else {
                    None
                }
            }
            _ => None,
        };

        if let Some((kind, other_bit)) = reaction {
            s.primer_mask &= !other_bit;
            let other_idx = other_bit.trailing_zeros() as usize;
            if other_idx < 4 {
                s.primer_timers[other_idx] = 0.0;
            }
            let in_idx = incoming_primer.trailing_zeros() as usize;
            if in_idx < 4 {
                s.primer_mask &= !incoming_primer;
                s.primer_timers[in_idx] = 0.0;
            }
            match kind {
                ReactionKind::OverloadShock => {
                    if STUN_OVERLOAD_DURATION > s.stun_timer {
                        s.stun_timer = STUN_OVERLOAD_DURATION;
                    }
                }
                ReactionKind::GroundingCircuit => {
                    if ARMOR_SHRED_DURATION > s.armor_shred_timer {
                        s.armor_shred_timer = ARMOR_SHRED_DURATION;
                    }
                    if ARMOR_SHRED_AMOUNT > s.armor_shred_amount {
                        s.armor_shred_amount = ARMOR_SHRED_AMOUNT;
                    }
                }
                _ => {}
            }
            self.total_reactions += 1;
            Some(kind)
        } else {
            let bit_idx = incoming_primer.trailing_zeros() as usize;
            if bit_idx < 4 {
                s.primer_mask |= incoming_primer;
                s.primer_timers[bit_idx] = PRIMER_DURATION;
            }
            None
        }
    }

    /// Ticks all status timers and drops expired empty entries.
    pub fn tick(&mut self, dt: f32) {
        if self.statuses.is_empty() {
            return;
        }
        for s in &mut self.statuses {
            if s.stun_timer > 0.0 {
                s.stun_timer = (s.stun_timer - dt).max(0.0);
                if s.stun_timer == 0.0 {
                    s.frozen_shatter = false;
                }
            }
            if s.armor_shred_timer > 0.0 {
                s.armor_shred_timer = (s.armor_shred_timer - dt).max(0.0);
                if s.armor_shred_timer == 0.0 {
                    s.armor_shred_amount = 0.0;
                }
            }
            if s.hook_icd > 0.0 {
                s.hook_icd = (s.hook_icd - dt).max(0.0);
            }
            if s.regen_block_timer > 0.0 {
                s.regen_block_timer = (s.regen_block_timer - dt).max(0.0);
            }
            if s.primer_mask != 0 {
                for bit in 0..4 {
                    if (s.primer_mask & (1u8 << bit)) != 0 {
                        s.primer_timers[bit] -= dt;
                        if s.primer_timers[bit] <= 0.0 {
                            s.primer_timers[bit] = 0.0;
                            s.primer_mask &= !(1u8 << bit);
                        }
                    }
                }
            }
        }
        self.statuses.retain(|s| !s.is_empty());
    }

    /// Removes entries belonging to creeps that are no longer alive.
    pub fn retain_alive<F: Fn(u32) -> bool>(&mut self, is_alive: F) {
        if self.statuses.is_empty() {
            return;
        }
        self.statuses.retain(|s| is_alive(s.id));
    }
}

#[inline]
pub const fn primer_for_tower(kind: TowerKind) -> u8 {
    if matches!(kind.archetype(), TowerArchetype::Siege) {
        return PRIMER_CINDER;
    }
    match kind.element() {
        TowerElement::Brine => PRIMER_BRINE,
        TowerElement::Surge => PRIMER_SURGE,
        TowerElement::Briar => PRIMER_BRIAR,
        TowerElement::Glass => PRIMER_NONE,
    }
}
