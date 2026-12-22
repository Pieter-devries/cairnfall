//! Modular gameplay subsystems for Cairnfall (14 isolated, bitmask-gated modules).
//!
//! Default (`MOD_NONE = 0`) preserves exact vanilla simulation parity.

pub mod alchemy;
pub mod anomalies;
pub mod ascension;
pub mod branches;
pub mod brutal;
pub mod chimeras;
pub mod formations;
pub mod harvesters;
pub mod modifiers;
pub mod mutators;
pub mod powers;
pub mod relics;
pub mod targeting;
pub mod veterancy;

pub const MOD_NONE: u32 = 0;
pub const MOD_FORMATIONS: u32 = 1 << 0;
pub const MOD_MODIFIERS: u32 = 1 << 1;
pub const MOD_ALCHEMY: u32 = 1 << 2;
pub const MOD_HARVESTERS: u32 = 1 << 3;
pub const MOD_RELICS: u32 = 1 << 4;
pub const MOD_VETERANCY: u32 = 1 << 5;
pub const MOD_TARGETING: u32 = 1 << 6;
pub const MOD_POWERS: u32 = 1 << 7;
pub const MOD_MUTATORS: u32 = 1 << 8;
pub const MOD_ASCENSION: u32 = 1 << 9;
pub const MOD_BRANCHES: u32 = 1 << 10;
pub const MOD_CHIMERAS: u32 = 1 << 11;
pub const MOD_ANOMALIES: u32 = 1 << 12;
pub const MOD_BRUTAL: u32 = 1 << 13;
pub const MOD_ALL: u32 = 0x3FFF;

pub const MODULES_HEADER_LEN: usize = 15;
pub const MODULES_TOWER_STRIDE: usize = 11;

/// Ground hazard pool (e.g. Cannon Magma-Trench Lobber / Bramble-Howitzer).
#[derive(Clone, Copy, Debug)]
pub struct HazardPool {
    pub x: f32,
    pub y: f32,
    pub radius: f32,
    pub dps: f32,
    pub ttl: f32,
    pub tower_id: u32,
}

/// Aggregated state for all 14 modular subsystems.
/// Kept completely outside `Creep` so existing test literals remain compatible,
/// and idle/empty when `flags == MOD_NONE`.
#[derive(Clone, Debug)]
pub struct ModulesState {
    pub flags: u32,
    pub formations: formations::FormationsState,
    pub alchemy: alchemy::AlchemyState,
    pub harvesters: harvesters::HarvestersState,
    pub relics: relics::RelicsState,
    pub powers: powers::PowersState,
    pub mutators: mutators::MutatorsState,
    pub ascension: ascension::AscensionState,
    pub brutal: brutal::BrutalState,
    pub hazard_pools: Vec<HazardPool>,
    /// Current wave elapsed time in seconds (used by `Dynastic Mainspring` relic).
    pub wave_time_elapsed: f32,
    /// Deterministic shot counter (used by `Oculum Eye` crit relic).
    pub shot_counter: u32,
    /// Packed flat f32 buffer for zero-GC WASM interop.
    pub modules_buf: Vec<f32>,
}

impl Default for ModulesState {
    fn default() -> Self {
        Self::new()
    }
}

impl ModulesState {
    pub fn new() -> Self {
        Self {
            flags: MOD_NONE,
            formations: formations::FormationsState::new(),
            alchemy: alchemy::AlchemyState::new(),
            harvesters: harvesters::HarvestersState::new(),
            relics: relics::RelicsState::new(),
            powers: powers::PowersState::new(),
            mutators: mutators::MutatorsState::new(),
            ascension: ascension::AscensionState::new(),
            brutal: brutal::BrutalState::new(),
            hazard_pools: Vec::with_capacity(16),
            wave_time_elapsed: 0.0,
            shot_counter: 0,
            modules_buf: Vec::with_capacity(256),
        }
    }

    #[inline]
    pub const fn enabled(&self, flag: u32) -> bool {
        (self.flags & flag) != 0
    }

    #[inline]
    pub fn set_flags(&mut self, flags: u32) {
        self.flags = flags & MOD_ALL;
        if !self.enabled(MOD_FORMATIONS) {
            self.formations.reset();
        }
        if !self.enabled(MOD_MUTATORS) {
            self.mutators.current_id = mutators::MUTATOR_CLEAR_RIM;
        }
        if !self.enabled(MOD_BRUTAL) {
            self.brutal.clear();
        }
        if !self.enabled(MOD_BRANCHES) && !self.enabled(MOD_CHIMERAS) {
            self.hazard_pools.clear();
        }
        if !self.enabled(MOD_ALCHEMY)
            && !self.enabled(MOD_POWERS)
            && !self.enabled(MOD_MUTATORS)
            && !self.enabled(MOD_BRANCHES)
            && !self.enabled(MOD_CHIMERAS)
        {
            self.alchemy.clear_statuses();
        }
    }
}
