//! Core deterministic Rust Cairnfall simulation & zero-GC binary snapshot packer.
//! Owned by @code-gameplay.

use crate::factions::FactionId;
use crate::grid::{
    Grid, TileKind, CELL_COUNT, NAV_CELL_SIZE, SPAWN_LEFT, SPAWN_RIGHT, WORLD_HEIGHT, WORLD_WIDTH,
};
use crate::modules::{
    alchemy, anomalies, branches, brutal, chimeras, formations, harvesters, modifiers, mutators,
    powers, relics, targeting, veterancy, HazardPool, ModulesState, MODULES_HEADER_LEN,
    MODULES_TOWER_STRIDE, MOD_ALCHEMY, MOD_ANOMALIES, MOD_ASCENSION, MOD_BRANCHES, MOD_BRUTAL,
    MOD_CHIMERAS, MOD_FORMATIONS, MOD_HARVESTERS, MOD_MODIFIERS, MOD_MUTATORS, MOD_POWERS,
    MOD_RELICS, MOD_TARGETING, MOD_VETERANCY,
};
use crate::pathfinding::{
    validate_footprint_placement, world_to_cell_idx, FlowField, PlaceCheck, DIST_UNREACHABLE,
    NEXT_NONE,
};
use crate::towers::{
    can_upgrade_path, compute_effective_stats, path_upgrade_spec, tower_spec,
    visual_tier_from_paths, TowerArchetype, TowerKind,
};
use crate::waves::{
    wave_spec, CreepKind, WaveSpec, CURATED_WAVES, SKILL_AURA_HEAL, SKILL_BOSS,
    SKILL_ENRAGED_ACTIVE, SKILL_FROST_WARD, SKILL_HASTE_SURGE, SKILL_MAGIC_SHIELD, SKILL_NONE,
    SKILL_REGEN, SKILL_SPLITTER,
};

pub const SNAPSHOT_HEADER_LEN: usize = 16;
pub const TOWER_STRIDE: usize = 11;
pub const CREEP_STRIDE: usize = 12;
pub const PROJ_STRIDE: usize = 7;
pub const VFX_STRIDE: usize = 7;
pub const SNAPSHOT_MAX_LEN: usize = 12288;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PreviewPlaceResult {
    Valid { delta: i32 },
    InsufficientFunds { cost: u32, gold: u32 },
    BlocksPath,
    Occupied,
    Defeat,
    InvalidKind,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GameState {
    Prep = 0,
    WaveActive = 1,
    Victory = 2,
    Defeat = 3,
    Endless = 4,
}

#[derive(Clone, Debug)]
pub struct Tower {
    pub id: u32,
    pub col: usize,
    pub row: usize,
    pub kind: TowerKind,
    pub tier: u8,
    pub path_tiers: [u8; 3],
    pub cooldown: f32,
    pub aim_angle: f32,
    pub invested_gold: u32,
    // Modular subsystem fields (idle/zero when module_flags == 0)
    pub targeting_mode: u8,
    pub mod_slots: [u8; 2],
    pub formation_mask: u8,
    pub is_siphon: bool,
    pub xp: f32,
    pub rank: u8,
    pub overclock_timer: f32,
    // Phase 1 expansion fields (idle/zero when module_flags == 0)
    pub branch: u8,
    pub chimera: u8,
    pub anomaly: u8,
    pub shot_count: u32,
    pub stun_timer: f32,
    pub bonus_damage: f32,
    pub tower_kills: u32,
    pub focus_target_id: u32,
    pub focus_stacks: u8,
}

#[derive(Clone, Copy, Debug, Default)]
struct HitMeta {
    tower_id: u32,
    tower_kind: Option<TowerKind>,
    tower_rank: u8,
    tower_branch: u8,
    tower_chimera: u8,
    tower_anomaly: u8,
    tower_shot_count: u32,
    execute_bonus: f32,
    shield_bonus: f32,
    tithe_bonus: u32,
    armor_shred_bonus: f32,
    stun_dur: f32,
    knockback: f32,
    primer: u8,
    is_secondary: bool,
}

impl HitMeta {
    const NONE: Self = Self {
        tower_id: 0,
        tower_kind: None,
        tower_rank: 0,
        tower_branch: 0,
        tower_chimera: 0,
        tower_anomaly: 0,
        tower_shot_count: 0,
        execute_bonus: 0.0,
        shield_bonus: 0.0,
        tithe_bonus: 0,
        armor_shred_bonus: 0.0,
        stun_dur: 0.0,
        knockback: 0.0,
        primer: 0,
        is_secondary: false,
    };
}

#[derive(Clone, Debug)]
pub struct Creep {
    pub id: u32,
    pub kind: CreepKind,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub hp: f32,
    pub max_hp: f32,
    pub shield: f32,
    pub max_shield: f32,
    pub speed: f32,
    pub armor: f32,
    pub regen_rate: f32,
    pub bounty: u32,
    pub slow_factor: f32,
    pub slow_timer: f32,
    pub heading: f32,
    pub is_flying: bool,
    pub leak_damage: u32,
    pub skills: u16,
    pub skill_timer: f32,
    pub visual_scale: f32,
    pub alive: bool,
}

#[derive(Clone, Debug)]
pub struct Projectile {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub vx: f32,
    pub vy: f32,
    pub target_id: u32,
    pub target_x: f32,
    pub target_y: f32,
    pub target_z: f32,
    pub kind: TowerKind,
    pub damage: f32,
    pub speed: f32,
    pub splash_radius: f32,
    pub slow_factor: f32,
    pub slow_duration: f32,
    pub armor_pierce: f32,
    pub hits_air: bool,
    pub alive: bool,
    hit_meta: HitMeta,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum VfxKind {
    AoERing = 0,
    LightningArc = 1,
    Burst = 2,
}

#[derive(Clone, Debug)]
pub struct VfxEvent {
    pub kind: VfxKind,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub x2: f32,
    pub y2: f32,
    pub ttl: f32,
    pub max_ttl: f32,
}

pub struct GameSim {
    pub grid: Grid,
    pub flow: FlowField,
    pub scratch_flow: FlowField,
    pub faction: FactionId,
    pub state: GameState,
    pub endless_unlocked: bool,

    pub gold: u32,
    pub lives: u32,
    pub wave: u32,
    pub kills: u32,
    pub score: u32,
    pub time_elapsed: f32,
    pub wave_countdown: f32,

    pub towers: Vec<Tower>,
    pub creeps: Vec<Creep>,
    pub projectiles: Vec<Projectile>,
    pub vfx: Vec<VfxEvent>,

    next_entity_id: u32,
    active_wave_spec: Option<WaveSpec>,
    active_group_idx: usize,
    group_remaining: u16,
    wave_remaining_to_spawn: u16,
    spawn_timer: f32,
    spawn_side_toggle: bool,

    // Reusable scratch buffers to keep hot loops allocation-free
    ground_cells_scratch: Vec<usize>,
    pending_splits_scratch: Vec<(f32, f32, f32)>,
    pending_heals_scratch: Vec<(f32, f32, f32)>,
    left_path_buf: [u16; CELL_COUNT],
    left_path_len: usize,
    right_path_buf: [u16; CELL_COUNT],
    right_path_len: usize,
    pub snapshot_buf: Vec<f32>,
    pub modules: ModulesState,
    ascension_gold_applied: u32,
}

impl GameSim {
    pub fn new(faction: FactionId) -> Self {
        let grid = Grid::new();
        let mut flow = FlowField::new();
        flow.compute(&grid, None);

        let mut left_path_buf = [0u16; CELL_COUNT];
        let mut right_path_buf = [0u16; CELL_COUNT];
        let left_path_len = flow.trace_path(SPAWN_LEFT.0, SPAWN_LEFT.1, &mut left_path_buf);
        let right_path_len = flow.trace_path(SPAWN_RIGHT.0, SPAWN_RIGHT.1, &mut right_path_buf);

        Self {
            grid,
            flow,
            scratch_flow: FlowField::new(),
            faction,
            state: GameState::Prep,
            endless_unlocked: false,
            gold: 95,
            lives: 20,
            wave: 0,
            kills: 0,
            score: 0,
            time_elapsed: 0.0,
            wave_countdown: 12.0,
            towers: Vec::with_capacity(64),
            creeps: Vec::with_capacity(128),
            projectiles: Vec::with_capacity(128),
            vfx: Vec::with_capacity(64),
            next_entity_id: 1,
            active_wave_spec: None,
            active_group_idx: 0,
            group_remaining: 0,
            wave_remaining_to_spawn: 0,
            spawn_timer: 0.0,
            spawn_side_toggle: false,
            ground_cells_scratch: Vec::with_capacity(128),
            pending_splits_scratch: Vec::with_capacity(16),
            pending_heals_scratch: Vec::with_capacity(16),
            left_path_buf,
            left_path_len,
            right_path_buf,
            right_path_len,
            snapshot_buf: Vec::with_capacity(SNAPSHOT_MAX_LEN),
            modules: ModulesState::new(),
            ascension_gold_applied: 0,
        }
    }

    fn sync_ascension_starting_gold(&mut self) {
        if self.wave != 0 || !self.towers.is_empty() {
            return;
        }
        let target_penalty = if self.modules.enabled(MOD_ASCENSION) {
            self.modules.ascension.starting_gold_penalty()
        } else {
            0
        };
        if target_penalty != self.ascension_gold_applied {
            self.gold = self
                .gold
                .saturating_add(self.ascension_gold_applied)
                .saturating_sub(target_penalty);
            self.ascension_gold_applied = target_penalty;
        }
    }

    pub fn set_module_flags(&mut self, flags: u32) {
        self.modules.set_flags(flags);
        if self.modules.enabled(MOD_FORMATIONS) {
            formations::recompute(&self.grid, &mut self.towers, &mut self.modules.formations);
        } else {
            for t in &mut self.towers {
                t.formation_mask = 0;
            }
            self.modules.formations.reset();
        }
        if self.modules.enabled(MOD_MUTATORS) && self.wave > 0 {
            self.modules.mutators.rotate_for_wave(self.wave);
        }
        self.sync_ascension_starting_gold();
    }

    #[inline]
    pub fn get_module_flags(&self) -> u32 {
        self.modules.flags
    }

    /// Finds the index of the tower whose footprint contains fine nav cell `(col, row)`.
    #[inline]
    pub fn find_tower_at(&self, col: usize, row: usize) -> Option<usize> {
        self.towers.iter().position(|t| {
            let (fw, fh) = t.kind.footprint();
            col >= t.col && col < t.col + fw && row >= t.row && row < t.row + fh
        })
    }

    pub fn set_targeting(&mut self, col: usize, row: usize, mode: u8) -> bool {
        if !self.modules.enabled(MOD_TARGETING) || mode > targeting::MAX_TARGET_MODE {
            return false;
        }
        let Some(idx) = self.find_tower_at(col, row) else {
            return false;
        };
        self.towers[idx].targeting_mode = mode;
        true
    }

    pub fn install_modifier(&mut self, col: usize, row: usize, mod_id: u8) -> bool {
        if !self.modules.enabled(MOD_MODIFIERS) || self.state == GameState::Defeat {
            return false;
        }
        let Some(cost) = modifiers::modifier_cost(mod_id) else {
            return false;
        };
        if self.gold < cost {
            return false;
        }
        let Some(idx) = self.find_tower_at(col, row) else {
            return false;
        };
        let t = &mut self.towers[idx];
        let Some(slot) = t.mod_slots.iter_mut().find(|s| **s == modifiers::MOD_EMPTY) else {
            return false;
        };
        self.gold -= cost;
        t.invested_gold += cost;
        *slot = mod_id;
        true
    }

    pub fn toggle_siphon(&mut self, col: usize, row: usize) -> bool {
        if !self.modules.enabled(MOD_HARVESTERS) || self.state == GameState::Defeat {
            return false;
        }
        let Some(idx) = self.find_tower_at(col, row) else {
            return false;
        };
        let (tc, tr, fw, fh) = {
            let t = &self.towers[idx];
            let (w, h) = t.kind.footprint();
            (t.col, t.row, w, h)
        };
        if !harvesters::footprint_adjacent_to_obstacle(&self.grid, tc, tr, fw, fh) {
            return false;
        }
        self.towers[idx].is_siphon = !self.towers[idx].is_siphon;
        true
    }

    pub fn pick_relic(&mut self, choice_idx: usize) -> bool {
        if !self.modules.enabled(MOD_RELICS) || self.state == GameState::Defeat {
            return false;
        }
        self.modules.relics.pick(choice_idx)
    }

    pub fn cast_power(&mut self, power_id: u32, col: i32, row: i32) -> bool {
        if !self.modules.enabled(MOD_POWERS) {
            return false;
        }
        if !matches!(self.state, GameState::WaveActive | GameState::Endless) {
            return false;
        }
        if !Grid::in_bounds(col, row) || !self.modules.powers.ready(power_id) {
            return false;
        }

        let (cx, cy) = Grid::cell_world_center(col as usize, row as usize);
        let radius = powers::POWER_RADIUS[power_id as usize];
        let r2 = radius * radius;
        let alchemy_on = self.modules.enabled(MOD_ALCHEMY);

        match power_id {
            powers::POWER_KILN_BARRAGE => {
                let dmg = powers::kiln_barrage_damage(self.wave);
                for ci in 0..self.creeps.len() {
                    if !self.creeps[ci].alive {
                        continue;
                    }
                    let dx = self.creeps[ci].x - cx;
                    let dy = self.creeps[ci].y - cy;
                    if dx * dx + dy * dy <= r2 {
                        let meta = HitMeta {
                            primer: if alchemy_on { alchemy::PRIMER_CINDER } else { 0 },
                            ..HitMeta::NONE
                        };
                        self.apply_damage_to_creep_with_meta(ci, dmg, 0.35, 1.0, 0.0, meta);
                    }
                }
                self.vfx.push(VfxEvent {
                    kind: VfxKind::AoERing,
                    x: cx,
                    y: cy,
                    z: 0.10,
                    x2: radius,
                    y2: TowerKind::Cannon as u8 as f32,
                    ttl: 0.45,
                    max_ttl: 0.45,
                });
            }
            powers::POWER_BRINE_FREEZE => {
                let mut hit_ids: Vec<u32> = Vec::new();
                for ci in 0..self.creeps.len() {
                    if !self.creeps[ci].alive {
                        continue;
                    }
                    let dx = self.creeps[ci].x - cx;
                    let dy = self.creeps[ci].y - cy;
                    if dx * dx + dy * dy <= r2 {
                        let eff_slow = if (self.creeps[ci].skills & SKILL_FROST_WARD) != 0 {
                            1.0 - (1.0 - powers::FREEZE_SLOW_FACTOR) * 0.45
                        } else {
                            powers::FREEZE_SLOW_FACTOR
                        };
                        if eff_slow < self.creeps[ci].slow_factor || self.creeps[ci].slow_timer <= 0.0 {
                            self.creeps[ci].slow_factor = eff_slow;
                        }
                        if powers::FREEZE_DURATION > self.creeps[ci].slow_timer {
                            self.creeps[ci].slow_timer = powers::FREEZE_DURATION;
                        }
                        if alchemy_on {
                            hit_ids.push(self.creeps[ci].id);
                        }
                    }
                }
                if alchemy_on {
                    for id in hit_ids {
                        self.modules.alchemy.apply_primer_only(
                            id,
                            alchemy::PRIMER_BRINE,
                            alchemy::PRIMER_DURATION,
                        );
                    }
                }
                self.vfx.push(VfxEvent {
                    kind: VfxKind::AoERing,
                    x: cx,
                    y: cy,
                    z: 0.10,
                    x2: radius,
                    y2: TowerKind::Glacier as u8 as f32,
                    ttl: 0.55,
                    max_ttl: 0.55,
                });
            }
            powers::POWER_GALVANIC_OVERCLOCK => {
                for t in &mut self.towers {
                    let (fw, fh) = t.kind.footprint();
                    let (tx, ty) = Grid::rect_world_center(t.col, t.row, fw, fh);
                    let dx = tx - cx;
                    let dy = ty - cy;
                    if dx * dx + dy * dy <= r2 && powers::OVERCLOCK_DURATION > t.overclock_timer {
                        t.overclock_timer = powers::OVERCLOCK_DURATION;
                    }
                }
                self.vfx.push(VfxEvent {
                    kind: VfxKind::AoERing,
                    x: cx,
                    y: cy,
                    z: 0.12,
                    x2: radius,
                    y2: TowerKind::Tesla as u8 as f32,
                    ttl: 0.50,
                    max_ttl: 0.50,
                });
            }
            _ => return false,
        }

        self.modules.powers.trigger_cooldown(power_id);
        true
    }

    pub fn set_ascension(&mut self, heat: u32) {
        self.modules.ascension.set_heat(heat);
        self.sync_ascension_starting_gold();
    }

    /// Packs the modular subsystem state into `self.modules.modules_buf` for zero-GC WASM transfer.
    ///
    /// Header (15 floats):
    /// `[flags, heat, mutator_id, formation_count, relic_mask, draft0, draft1, draft2,
    ///   power_cd0, power_cd1, power_cd2, total_reactions, total_siphon_gold,
    ///   total_interest_gold, tower_count]`
    /// Per-tower (8 floats * tower_count):
    /// `[id, targeting_mode, rank, mod0, mod1, formation_mask, is_siphon, xp]`
    pub fn pack_modules_state(&mut self) -> &[f32] {
        let buf = &mut self.modules.modules_buf;
        buf.clear();
        buf.reserve(MODULES_HEADER_LEN + self.towers.len() * MODULES_TOWER_STRIDE);

        buf.push(self.modules.flags as f32);
        buf.push(self.modules.ascension.heat as f32);
        buf.push(self.modules.mutators.current_id as f32);
        buf.push(self.modules.formations.formation_count as f32);
        buf.push(self.modules.relics.relic_mask as f32);
        buf.push(self.modules.relics.draft_choices[0] as f32);
        buf.push(self.modules.relics.draft_choices[1] as f32);
        buf.push(self.modules.relics.draft_choices[2] as f32);
        buf.push(self.modules.powers.cooldowns[0]);
        buf.push(self.modules.powers.cooldowns[1]);
        buf.push(self.modules.powers.cooldowns[2]);
        buf.push(self.modules.alchemy.total_reactions as f32);
        buf.push(self.modules.harvesters.total_siphon_gold as f32);
        buf.push(self.modules.harvesters.total_interest_gold as f32);
        buf.push(self.towers.len() as f32);

        for t in &self.towers {
            buf.push(t.id as f32);
            buf.push(t.targeting_mode as f32);
            buf.push(t.rank as f32);
            buf.push(t.mod_slots[0] as f32);
            buf.push(t.mod_slots[1] as f32);
            buf.push(t.formation_mask as f32);
            buf.push(if t.is_siphon { 1.0 } else { 0.0 });
            buf.push(t.xp);
            buf.push(t.branch as f32);
            buf.push(t.chimera as f32);
            buf.push(t.anomaly as f32);
        }

        buf
    }

    /// Upgrades a tower along BTD6 crosspath `path` (`0 = A, 1 = B, 2 = C`), enforcing `4-2-0`.
    pub fn upgrade_tower_path(&mut self, col: usize, row: usize, path: usize) -> bool {
        if self.state == GameState::Defeat || path >= 3 {
            return false;
        }
        let Some(idx) = self.find_tower_at(col, row) else {
            return false;
        };
        let upgrade_mult = if self.modules.enabled(MOD_RELICS) {
            self.modules.relics.upgrade_cost_mult()
        } else {
            1.0
        };
        let anomalies_on = self.modules.enabled(MOD_ANOMALIES);
        let cur_wave = self.wave;
        let t = &mut self.towers[idx];
        if !can_upgrade_path(t.path_tiers, path) {
            return false;
        }
        let target_tier = t.path_tiers[path] + 1;
        let Some(spec) = path_upgrade_spec(t.kind, path, target_tier) else {
            return false;
        };
        let cost = ((spec.cost as f32) * upgrade_mult).round() as u32;
        if self.gold < cost {
            return false;
        }
        self.gold -= cost;
        t.path_tiers[path] = target_tier;
        t.invested_gold += cost;
        let vtier = visual_tier_from_paths(t.path_tiers);
        t.tier = vtier.min(3);
        if anomalies_on && t.tier >= 2 && t.anomaly == 0 {
            let seed = anomalies::make_seed(t.id, cur_wave, t.tier, t.tower_kills);
            t.anomaly = anomalies::roll_anomaly(seed);
        }
        true
    }

    /// Upgrades a Tier-2 tower into one of two wild Tier-3 Evolution Branches (`branch` in `1..=2`).
    pub fn upgrade_tower_branch(&mut self, col: usize, row: usize, branch: u8) -> bool {
        if !self.modules.enabled(MOD_BRANCHES) || self.state == GameState::Defeat {
            return false;
        }
        if branch != branches::BRANCH_A && branch != branches::BRANCH_B {
            return false;
        }
        let upgrade_mult = if self.modules.enabled(MOD_RELICS) {
            self.modules.relics.upgrade_cost_mult()
        } else {
            1.0
        };
        let anomalies_on = self.modules.enabled(MOD_ANOMALIES);
        let cur_wave = self.wave;
        let Some(idx) = self.find_tower_at(col, row) else {
            return false;
        };
        let t = &mut self.towers[idx];
        if t.tier != 2 || t.branch != 0 || t.chimera != 0 {
            return false;
        }
        let next_spec = tower_spec(t.kind, 3);
        let cost = ((next_spec.cost as f32) * upgrade_mult).round() as u32;
        if self.gold < cost {
            return false;
        }
        self.gold -= cost;
        t.tier = 3;
        t.branch = branch;
        if t.path_tiers[0] < 2 && t.path_tiers[1] < 2 && t.path_tiers[2] < 2 {
            t.path_tiers[0] = 2;
        }
        t.invested_gold += cost;
        if anomalies_on && t.anomaly == 0 {
            let seed = anomalies::make_seed(t.id, cur_wave, t.tier, t.tower_kills);
            t.anomaly = anomalies::roll_anomaly(seed);
        }
        true
    }

    /// Fuses two orthogonally touching Tier-2+ towers into a Tier-4 Chimera at `(c1, r1)`.
    /// Converts `(c2, r2)`'s entire footprint into `TileKind::Obstacle` Basalt Megaliths.
    pub fn fuse_towers(&mut self, c1: usize, r1: usize, c2: usize, r2: usize) -> u8 {
        if !self.modules.enabled(MOD_CHIMERAS) || self.state == GameState::Defeat {
            return 0;
        }
        if !Grid::in_bounds(c1 as i32, r1 as i32) || !Grid::in_bounds(c2 as i32, r2 as i32) {
            return 0;
        }
        let Some(i1) = self.find_tower_at(c1, r1) else {
            return 0;
        };
        let Some(i2) = self.find_tower_at(c2, r2) else {
            return 0;
        };
        if i1 == i2 {
            return 0;
        }
        let (fw1, fh1) = self.towers[i1].kind.footprint();
        let (fw2, fh2) = self.towers[i2].kind.footprint();
        if !Grid::footprints_touch(
            self.towers[i1].col,
            self.towers[i1].row,
            fw1,
            fh1,
            self.towers[i2].col,
            self.towers[i2].row,
            fw2,
            fh2,
        ) {
            return 0;
        }
        if self.towers[i1].tier < 2 || self.towers[i2].tier < 2 {
            return 0;
        }
        if self.towers[i1].chimera != 0 || self.towers[i2].chimera != 0 {
            return 0;
        }
        let chimera_id = chimeras::match_recipe(self.towers[i1].kind, self.towers[i2].kind);
        if chimera_id == chimeras::CHIMERA_NONE {
            return 0;
        }

        let t2 = self.towers.remove(i2);
        let kept_idx = if i2 < i1 { i1 - 1 } else { i1 };
        let (vx, vy) = {
            let t1 = &mut self.towers[kept_idx];
            t1.tier = 3;
            t1.chimera = chimera_id;
            t1.invested_gold += t2.invested_gold;
            t1.is_siphon = false;
            Grid::rect_world_center(t1.col, t1.row, fw1, fh1)
        };
        self.grid.set_rect(t2.col, t2.row, fw2, fh2, TileKind::Obstacle);
        self.refresh_paths();
        if self.modules.enabled(MOD_FORMATIONS) {
            formations::recompute(&self.grid, &mut self.towers, &mut self.modules.formations);
        }
        self.vfx.push(VfxEvent {
            kind: VfxKind::AoERing,
            x: vx,
            y: vy,
            z: 0.25,
            x2: 2.0,
            y2: chimera_id as f32,
            ttl: 0.55,
            max_ttl: 0.55,
        });
        chimera_id
    }

    /// Spawns a mercenary creep directly from alternating North Flues (for multiplayer rival sends).
    pub fn spawn_merc_creep(&mut self, kind: CreepKind, hp_mult: f32, bounty: u32) {
        let (sx, sy) = if self.spawn_side_toggle {
            Grid::spawn_right_world()
        } else {
            Grid::spawn_left_world()
        };
        self.spawn_side_toggle = !self.spawn_side_toggle;
        let w = self.wave.max(1);
        let base_hp = (45.0 * (1.16_f32.powi((w as i32) - 1))).max(40.0);
        let (kind_hp_mult, speed, armor, regen, is_flying, leak_dmg, skills, shield_ratio) =
            match kind {
                CreepKind::Wolf => (0.95, 1.95, 0.05, 0.0, false, 1, SKILL_HASTE_SURGE, 0.0),
                CreepKind::Shieldbearer => (2.10, 1.25, 0.35, 0.0, false, 1, SKILL_MAGIC_SHIELD, 0.45),
                CreepKind::Shaman => (1.55, 1.35, 0.15, 0.015, false, 1, SKILL_AURA_HEAL | SKILL_REGEN, 0.0),
                CreepKind::Wyvern => (1.40, 1.85, 0.10, 0.0, true, 2, SKILL_NONE, 0.0),
                CreepKind::Golem => (4.20, 1.00, 0.40, 0.012, false, 2, SKILL_REGEN | SKILL_FROST_WARD, 0.0),
                CreepKind::Seraph => (2.35, 1.95, 0.25, 0.0, true, 2, SKILL_MAGIC_SHIELD, 0.35),
                CreepKind::Overlord => (8.50, 1.05, 0.32, 0.014, false, 5, SKILL_BOSS | SKILL_REGEN | SKILL_FROST_WARD, 0.25),
                _ => (1.20, 1.50, 0.10, 0.0, false, 1, SKILL_NONE, 0.0),
            };
        let hp = (base_hp * kind_hp_mult * hp_mult.max(0.1)).max(15.0);
        let shield = hp * shield_ratio;
        let id = self.next_entity_id;
        self.next_entity_id += 1;
        self.creeps.push(Creep {
            id,
            kind,
            x: sx,
            y: sy,
            z: if is_flying { 1.35 } else { 0.0 },
            hp,
            max_hp: hp,
            shield,
            max_shield: shield,
            speed,
            armor,
            regen_rate: regen,
            bounty,
            slow_factor: 1.0,
            slow_timer: 0.0,
            heading: std::f32::consts::FRAC_PI_2,
            is_flying,
            leak_damage: leak_dmg,
            skills,
            skill_timer: 2.5,
            visual_scale: kind.base_scale(),
            alive: true,
        });
    }

    fn push_creep_backward(&mut self, ci: usize, dist: f32) {
        if ci >= self.creeps.len() || !self.creeps[ci].alive {
            return;
        }
        if (self.creeps[ci].skills & SKILL_BOSS) != 0 {
            return;
        }
        if self.creeps[ci].is_flying {
            let (gx, gy) = Grid::goal_world();
            let dx = self.creeps[ci].x - gx;
            let dy = self.creeps[ci].y - gy;
            let d = (dx * dx + dy * dy).sqrt().max(0.001);
            self.creeps[ci].x = (self.creeps[ci].x + (dx / d) * dist).clamp(0.5, WORLD_WIDTH - 0.5);
            self.creeps[ci].y = (self.creeps[ci].y + (dy / d) * dist).clamp(0.5, WORLD_HEIGHT - 0.5);
            return;
        }
        let mut remaining = dist;
        let mut cx = self.creeps[ci].x;
        let mut cy = self.creeps[ci].y;
        let steps = ((dist * 2.0).ceil() as usize).max(1).min(8);
        for _ in 0..steps {
            if remaining <= 0.01 {
                break;
            }
            let idx = world_to_cell_idx(cx, cy);
            let (col, row) = Grid::coords(idx);
            let cur_d = self.flow.dist[idx];
            if cur_d == DIST_UNREACHABLE {
                break;
            }
            let mut best_cell: Option<(usize, usize)> = None;
            let mut best_d = cur_d;
            for (dc, dr) in [(0i32, -1i32), (-1, 0), (1, 0), (0, 1)] {
                let nc = col as i32 + dc;
                let nr = row as i32 + dr;
                if !Grid::in_bounds(nc, nr) {
                    continue;
                }
                let ni = Grid::idx(nc as usize, nr as usize);
                let nd = self.flow.dist[ni];
                if nd != DIST_UNREACHABLE && nd > best_d {
                    best_d = nd;
                    best_cell = Some((nc as usize, nr as usize));
                }
            }
            let Some((bc, br)) = best_cell else {
                break;
            };
            let (tx, ty) = Grid::cell_world_center(bc, br);
            let dx = tx - cx;
            let dy = ty - cy;
            let step_len = (dx * dx + dy * dy).sqrt().max(0.001);
            let mv = remaining.min(step_len);
            cx = (cx + (dx / step_len) * mv).clamp(0.5, WORLD_WIDTH - 0.5);
            cy = (cy + (dy / step_len) * mv).clamp(0.5, WORLD_HEIGHT - 0.5);
            remaining -= mv;
        }
        self.creeps[ci].x = cx;
        self.creeps[ci].y = cy;
    }

    fn pull_ground_creeps_inward(&mut self, cx: f32, cy: f32, radius: f32, pull_dist: f32) {
        let r2 = radius * radius;
        for c in &mut self.creeps {
            if !c.alive || c.is_flying || (c.skills & SKILL_BOSS) != 0 {
                continue;
            }
            let dx = cx - c.x;
            let dy = cy - c.y;
            let d2 = dx * dx + dy * dy;
            if d2 > 0.01 && d2 <= r2 {
                let d = d2.sqrt();
                let mv = pull_dist.min(d);
                c.x = (c.x + (dx / d) * mv).clamp(0.5, WORLD_WIDTH - 0.5);
                c.y = (c.y + (dy / d) * mv).clamp(0.5, WORLD_HEIGHT - 0.5);
            }
        }
    }

    fn update_hazard_pools(&mut self, dt: f32) {
        if self.modules.hazard_pools.is_empty() {
            return;
        }
        let mut pool_idx = 0;
        while pool_idx < self.modules.hazard_pools.len() {
            self.modules.hazard_pools[pool_idx].ttl -= dt;
            if self.modules.hazard_pools[pool_idx].ttl <= 0.0 {
                self.modules.hazard_pools.swap_remove(pool_idx);
                continue;
            }
            let p = self.modules.hazard_pools[pool_idx];
            let r2 = p.radius * p.radius;
            let tick_dmg = p.dps * dt;
            for ci in 0..self.creeps.len() {
                if !self.creeps[ci].alive || self.creeps[ci].is_flying {
                    continue;
                }
                let dx = self.creeps[ci].x - p.x;
                let dy = self.creeps[ci].y - p.y;
                if dx * dx + dy * dy <= r2 {
                    let meta = HitMeta {
                        tower_id: p.tower_id,
                        is_secondary: true,
                        ..HitMeta::NONE
                    };
                    self.apply_damage_to_creep_with_meta(ci, tick_dmg, 0.25, 1.0, 0.0, meta);
                }
            }
            pool_idx += 1;
        }
    }

    fn update_brutal_bosses(&mut self, dt: f32) {
        let mut quakes: Vec<(f32, f32, f32)> = Vec::new();
        let mut flanker_spawns: Vec<(f32, f32, f32)> = Vec::new();

        for c in &self.creeps {
            if !c.alive || (c.skills & SKILL_BOSS) == 0 {
                continue;
            }
            if self.modules.brutal.tick_boss_quake(c.id, dt) {
                quakes.push((c.x, c.y, c.z));
            }
            if c.hp <= c.max_hp * 0.5 && self.modules.brutal.try_trigger_flankers(c.id) {
                flanker_spawns.push((c.x, c.y, c.max_hp));
            }
        }

        let qr2 = brutal::BOSS_QUAKE_RADIUS * brutal::BOSS_QUAKE_RADIUS;
        for (qx, qy, qz) in quakes {
            for t in &mut self.towers {
                let (fw, fh) = t.kind.footprint();
                let (tx, ty) = Grid::rect_world_center(t.col, t.row, fw, fh);
                let dx = tx - qx;
                let dy = ty - qy;
                if dx * dx + dy * dy <= qr2 && brutal::BOSS_QUAKE_STUN_DURATION > t.stun_timer {
                    t.stun_timer = brutal::BOSS_QUAKE_STUN_DURATION;
                }
            }
            self.vfx.push(VfxEvent {
                kind: VfxKind::AoERing,
                x: qx,
                y: qy,
                z: qz + 0.10,
                x2: brutal::BOSS_QUAKE_RADIUS,
                y2: 12.0, // brutal quake ring tag
                ttl: 0.55,
                max_ttl: 0.55,
            });
        }

        for (fx, fy, boss_max_hp) in flanker_spawns {
            let flanker_hp = (boss_max_hp * 0.08).max(40.0);
            for i in 0..brutal::BOSS_FLANKER_COUNT {
                let ox = ((i as f32) - 1.5) * 0.25;
                let id = self.next_entity_id;
                self.next_entity_id += 1;
                self.creeps.push(Creep {
                    id,
                    kind: CreepKind::Wolf,
                    x: (fx + ox).clamp(0.5, WORLD_WIDTH - 0.5),
                    y: fy.clamp(0.5, WORLD_HEIGHT - 0.5),
                    z: 0.0,
                    hp: flanker_hp,
                    max_hp: flanker_hp,
                    shield: 0.0,
                    max_shield: 0.0,
                    speed: 2.35,
                    armor: 0.05,
                    regen_rate: 0.0,
                    bounty: 3,
                    slow_factor: 1.0,
                    slow_timer: 0.0,
                    heading: std::f32::consts::FRAC_PI_2,
                    is_flying: false,
                    leak_damage: 1,
                    skills: SKILL_HASTE_SURGE,
                    skill_timer: 0.0,
                    visual_scale: CreepKind::Wolf.base_scale(),
                    alive: true,
                });
            }
        }
    }

    fn refresh_paths(&mut self) {
        self.flow.compute(&self.grid, None);
        self.left_path_len = self
            .flow
            .trace_path(SPAWN_LEFT.0, SPAWN_LEFT.1, &mut self.left_path_buf);
        self.right_path_len = self
            .flow
            .trace_path(SPAWN_RIGHT.0, SPAWN_RIGHT.1, &mut self.right_path_buf);
    }

    fn collect_ground_creep_cells(&mut self) {
        self.ground_cells_scratch.clear();
        for c in &self.creeps {
            if c.alive && !c.is_flying {
                self.ground_cells_scratch.push(world_to_cell_idx(c.x, c.y));
            }
        }
    }

    /// Detailed placement preview returning why placement failed.
    /// Checks topology BEFORE funds so an open buildable tile with 0s reports `InsufficientFunds`.
    pub fn preview_place_detailed(
        &mut self,
        col: i32,
        row: i32,
        kind: TowerKind,
    ) -> PreviewPlaceResult {
        if self.state == GameState::Defeat {
            return PreviewPlaceResult::Defeat;
        }
        if !self.faction.can_build(kind) {
            return PreviewPlaceResult::InvalidKind;
        }
        self.collect_ground_creep_cells();
        let old_avg = self.flow.average_path_len() as i32;
        let (fw, fh) = kind.footprint();
        let check = validate_footprint_placement(
            &self.grid,
            col,
            row,
            fw,
            fh,
            &self.ground_cells_scratch,
            &mut self.scratch_flow,
        );
        let new_avg_path = match check {
            PlaceCheck::Valid { new_avg_path } => new_avg_path,
            PlaceCheck::BlocksPath => return PreviewPlaceResult::BlocksPath,
            PlaceCheck::OutOfBounds | PlaceCheck::TileOccupied | PlaceCheck::CreepOnTile => {
                return PreviewPlaceResult::Occupied;
            }
        };
        let spec = tower_spec(kind, 1);
        if self.gold < spec.cost {
            return PreviewPlaceResult::InsufficientFunds {
                cost: spec.cost,
                gold: self.gold,
            };
        }
        PreviewPlaceResult::Valid {
            delta: new_avg_path as i32 - old_avg,
        }
    }

    /// Preview whether placing a tower at `(col, row)` is legal and return `(valid, path_delta)`.
    pub fn preview_place(&mut self, col: i32, row: i32, kind: TowerKind) -> (bool, i32) {
        match self.preview_place_detailed(col, row, kind) {
            PreviewPlaceResult::Valid { delta } => (true, delta),
            _ => (false, 0),
        }
    }

    /// Attempts to place a tower at `(col, row)`. Returns the new tower ID or `None`.
    pub fn place_tower(&mut self, col: i32, row: i32, kind: TowerKind) -> Option<u32> {
        if self.state == GameState::Defeat {
            return None;
        }
        if !self.faction.can_build(kind) {
            return None;
        }
        let spec = tower_spec(kind, 1);
        if self.gold < spec.cost {
            return None;
        }

        self.collect_ground_creep_cells();
        let (fw, fh) = kind.footprint();
        let check = validate_footprint_placement(
            &self.grid,
            col,
            row,
            fw,
            fh,
            &self.ground_cells_scratch,
            &mut self.scratch_flow,
        );
        if !matches!(check, PlaceCheck::Valid { .. }) {
            return None;
        }

        let c = col as usize;
        let r = row as usize;
        self.gold -= spec.cost;
        self.grid.set_rect(c, r, fw, fh, TileKind::Tower);
        self.refresh_paths();

        let id = self.next_entity_id;
        self.next_entity_id += 1;
        self.towers.push(Tower {
            id,
            col: c,
            row: r,
            kind,
            tier: 1,
            path_tiers: [0, 0, 0],
            cooldown: 0.0,
            aim_angle: 0.0,
            invested_gold: spec.cost,
            targeting_mode: targeting::TARGET_FIRST,
            mod_slots: [modifiers::MOD_EMPTY; 2],
            formation_mask: 0,
            is_siphon: false,
            xp: 0.0,
            rank: veterancy::RANK_RECRUIT,
            overclock_timer: 0.0,
            branch: branches::BRANCH_NONE,
            chimera: chimeras::CHIMERA_NONE,
            anomaly: anomalies::ANOMALY_NONE,
            shot_count: 0,
            stun_timer: 0.0,
            bonus_damage: 0.0,
            tower_kills: 0,
            focus_target_id: 0,
            focus_stacks: 0,
        });
        if self.modules.enabled(MOD_FORMATIONS) {
            formations::recompute(&self.grid, &mut self.towers, &mut self.modules.formations);
        }
        Some(id)
    }

    /// Legacy hotkey-U upgrade: advances primary/Path A (or highest active path under 4-2-0).
    pub fn upgrade_tower(&mut self, col: usize, row: usize) -> bool {
        let Some(idx) = self.find_tower_at(col, row) else {
            return false;
        };
        let pts = self.towers[idx].path_tiers;
        // Prefer Path A, else first legal invested path
        let preferred = if can_upgrade_path(pts, 0) {
            Some(0)
        } else {
            (0..3).find(|&p| pts[p] > 0 && can_upgrade_path(pts, p))
        };
        if let Some(p) = preferred {
            self.upgrade_tower_path(col, row, p)
        } else {
            false
        }
    }

    pub fn sell_tower(&mut self, col: usize, row: usize) -> Option<u32> {
        if self.state == GameState::Defeat {
            return None;
        }
        let pos = self.find_tower_at(col, row)?;
        let tower = self.towers.remove(pos);
        let (fw, fh) = tower.kind.footprint();
        let mut refund_rate = self.faction.sell_refund_rate();
        if self.modules.enabled(MOD_RELICS) {
            refund_rate = (refund_rate + self.modules.relics.sell_refund_bonus()).min(1.0);
        }
        let refund = ((tower.invested_gold as f32) * refund_rate).round() as u32;
        self.gold += refund;
        self.grid.set_rect(tower.col, tower.row, fw, fh, TileKind::Empty);
        self.refresh_paths();
        if self.modules.enabled(MOD_FORMATIONS) {
            formations::recompute(&self.grid, &mut self.towers, &mut self.modules.formations);
        }
        Some(refund)
    }

    /// Starts the next wave immediately. Grants a small early-send gold bonus if wave countdown > 1s.
    pub fn start_wave(&mut self) -> bool {
        if self.state == GameState::Defeat {
            return false;
        }
        if self.wave_remaining_to_spawn > 0 {
            return false;
        }
        if self.state == GameState::Victory {
            self.endless_unlocked = true;
            self.state = GameState::Endless;
        }

        if self.modules.enabled(MOD_HARVESTERS) {
            if self.wave > 0
                && self.wave_countdown >= 1.0
                && self.creeps.is_empty()
                && (self.state == GameState::Prep
                    || (self.endless_unlocked && self.state == GameState::Endless))
            {
                let early_bonus = harvesters::early_send_bonus(self.wave_countdown);
                self.gold += early_bonus;
            }
        } else if self.wave > 0 && self.wave_countdown > 1.0 && self.creeps.is_empty() {
            let early_bonus = (self.wave_countdown.floor() as u32).min(12);
            self.gold += early_bonus;
        }

        self.wave += 1;
        self.modules.wave_time_elapsed = 0.0;
        if self.modules.enabled(MOD_MUTATORS) {
            self.modules.mutators.rotate_for_wave(self.wave);
        }
        let spec = wave_spec(self.wave);
        self.active_wave_spec = Some(spec);
        self.active_group_idx = 0;
        self.group_remaining = if spec.group_count > 0 { spec.groups[0].count } else { 0 };
        self.wave_remaining_to_spawn = spec.total_count() as u16;
        self.spawn_timer = 0.0;
        self.wave_countdown = 0.0;
        self.state = if self.endless_unlocked {
            GameState::Endless
        } else {
            GameState::WaveActive
        };
        true
    }

    /// Advances the simulation by `dt` seconds (clamped for stability).
    pub fn step(&mut self, dt: f32) {
        if !dt.is_finite() || dt <= 0.0 {
            return;
        }
        if self.state == GameState::Defeat || self.state == GameState::Victory {
            self.update_vfx(dt.clamp(0.0, 0.1));
            return;
        }

        let dt = dt.clamp(0.0, 0.05);
        self.time_elapsed += dt;
        if self.wave_remaining_to_spawn > 0 || !self.creeps.is_empty() {
            self.modules.wave_time_elapsed += dt;
        }
        if self.modules.enabled(MOD_POWERS) {
            self.modules.powers.tick(dt);
        }
        if !self.modules.alchemy.is_empty() {
            self.modules.alchemy.tick(dt);
        }

        // Auto-wave countdown during Prep between waves (only after Wave 1 starts)
        if self.wave > 0
            && self.wave_remaining_to_spawn == 0
            && self.creeps.is_empty()
            && (self.state == GameState::Prep || self.state == GameState::Endless)
        {
            if self.wave_countdown > 0.0 {
                self.wave_countdown = (self.wave_countdown - dt).max(0.0);
                if self.wave_countdown == 0.0 {
                    self.start_wave();
                }
            }
        }

        self.update_spawner(dt);
        self.update_creeps(dt);
        if !self.modules.hazard_pools.is_empty() {
            self.update_hazard_pools(dt);
        }
        if self.modules.enabled(MOD_BRUTAL) {
            self.update_brutal_bosses(dt);
        }
        self.update_towers(dt);
        self.update_projectiles(dt);
        self.update_vfx(dt);

        // Cleanup dead entities
        self.creeps.retain(|c| c.alive);
        self.projectiles.retain(|p| p.alive);
        if !self.modules.alchemy.is_empty() {
            let creeps = &self.creeps;
            self.modules
                .alchemy
                .retain_alive(|id| creeps.iter().any(|c| c.id == id));
        }
        if self.modules.enabled(MOD_BRUTAL) {
            let creeps = &self.creeps;
            self.modules
                .brutal
                .retain_alive(|id| creeps.iter().any(|c| c.id == id));
        }

        // Check wave completion
        if self.wave > 0
            && self.wave_remaining_to_spawn == 0
            && self.creeps.is_empty()
            && self.state != GameState::Defeat
            && self.state != GameState::Victory
            && self.wave_countdown == 0.0
        {
            // Wave clear bonus + interest (+ Shard Siphon payout when MOD_HARVESTERS is ON)
            let interest = if self.modules.enabled(MOD_HARVESTERS) {
                let i = harvesters::compute_interest(self.gold);
                self.modules.harvesters.total_interest_gold += i;
                i
            } else {
                ((self.gold as f32) * 0.08).min(30.0) as u32
            };
            let siphon_bonus = if self.modules.enabled(MOD_HARVESTERS) {
                let s = harvesters::compute_siphon_payout(&self.towers);
                self.modules.harvesters.total_siphon_gold += s;
                s
            } else {
                0
            };
            let clear_bonus = 12 + self.wave * 2 + interest + siphon_bonus;
            self.gold += clear_bonus;

            let clear_score = self.wave * 50;
            if self.modules.enabled(MOD_ASCENSION) {
                self.score += ((clear_score as f32) * self.modules.ascension.score_mult()).round() as u32;
            } else {
                self.score += clear_score;
            }

            // Relics: Ashwood Siphon (+2 Seals on Boss wave clear) & deterministic 3-choice draft
            if self.modules.enabled(MOD_RELICS) {
                let is_boss_wave = self
                    .active_wave_spec
                    .map(|spec| {
                        (0..spec.group_count).any(|gi| (spec.groups[gi].skills & SKILL_BOSS) != 0)
                    })
                    .unwrap_or(false);
                if is_boss_wave {
                    self.lives += self.modules.relics.boss_clear_seals();
                }
                if relics::RelicsState::is_draft_wave(self.wave) {
                    self.modules.relics.roll_draft(self.wave, self.faction as u8);
                }
            }

            if self.wave == CURATED_WAVES && !self.endless_unlocked {
                self.state = GameState::Victory;
            } else {
                self.wave_countdown = 10.0;
                if !self.endless_unlocked {
                    self.state = GameState::Prep;
                }
            }
        }
    }

    fn update_spawner(&mut self, dt: f32) {
        if self.wave_remaining_to_spawn == 0 {
            return;
        }
        let Some(spec) = self.active_wave_spec else {
            return;
        };

        self.spawn_timer -= dt;
        while self.spawn_timer <= 0.0 && self.wave_remaining_to_spawn > 0 {
            while self.group_remaining == 0 && self.active_group_idx + 1 < spec.group_count {
                self.active_group_idx += 1;
                self.group_remaining = spec.groups[self.active_group_idx].count;
            }
            if self.group_remaining == 0 {
                self.wave_remaining_to_spawn = 0;
                break;
            }

            let g = spec.groups[self.active_group_idx];
            let (sx, sy) = if self.spawn_side_toggle {
                Grid::spawn_right_world()
            } else {
                Grid::spawn_left_world()
            };
            self.spawn_side_toggle = !self.spawn_side_toggle;

            let id = self.next_entity_id;
            self.next_entity_id += 1;

            let mut hp = g.hp;
            let mut shield = g.shield;
            let mut speed = g.speed;
            let mut armor = g.armor;
            let mut skills = g.skills;
            let mut leak_damage = g.leak_damage;

            if self.modules.enabled(MOD_ASCENSION) {
                hp *= self.modules.ascension.creep_hp_mult();
                speed *= self.modules.ascension.creep_speed_mult();
                armor = (armor + self.modules.ascension.bonus_creep_armor()).min(0.90);
                if (skills & SKILL_BOSS) != 0 {
                    let extra_ratio = self.modules.ascension.boss_extra_shield_ratio();
                    if extra_ratio > 0.0 {
                        shield += hp * extra_ratio;
                        skills |= SKILL_MAGIC_SHIELD;
                    }
                }
            }

            if self.modules.enabled(MOD_BRUTAL) {
                hp *= brutal::hp_mult_for_wave(self.wave);
                speed *= brutal::CREEP_SPEED_MULT;
                if (skills & SKILL_BOSS) != 0 {
                    leak_damage += brutal::BOSS_EXTRA_LEAK_DAMAGE;
                }
            }

            let mutator_id = if self.modules.enabled(MOD_MUTATORS) {
                self.modules.mutators.current_id
            } else {
                mutators::MUTATOR_CLEAR_RIM
            };
            if self.modules.enabled(MOD_MUTATORS) {
                speed *= mutators::creep_speed_mult(mutator_id, g.is_flying);
                armor = (armor + mutators::bonus_creep_armor(mutator_id)).min(0.90);
            }

            self.creeps.push(Creep {
                id,
                kind: g.kind,
                x: sx,
                y: sy,
                z: if g.is_flying { 1.35 } else { 0.0 },
                hp,
                max_hp: hp,
                shield,
                max_shield: shield,
                speed,
                armor,
                regen_rate: g.regen_rate,
                bounty: g.bounty,
                slow_factor: 1.0,
                slow_timer: 0.0,
                heading: std::f32::consts::FRAC_PI_2,
                is_flying: g.is_flying,
                leak_damage,
                skills,
                skill_timer: 2.5,
                visual_scale: g.visual_scale,
                alive: true,
            });

            if self.modules.enabled(MOD_MUTATORS) && mutator_id == mutators::MUTATOR_BRINE_MIST {
                self.modules.alchemy.apply_primer_only(
                    id,
                    alchemy::PRIMER_BRINE,
                    mutators::BRINE_MIST_DURATION,
                );
            }

            self.group_remaining -= 1;
            self.wave_remaining_to_spawn -= 1;
            self.spawn_timer += g.spawn_interval;
        }
    }

    fn update_creeps(&mut self, dt: f32) {
        let (goal_x, goal_y) = Grid::goal_world();
        self.pending_heals_scratch.clear();
        let has_statuses = !self.modules.alchemy.is_empty();
        let relics_on = self.modules.enabled(MOD_RELICS);
        let current_act = if self.wave == 0 {
            1u8
        } else {
            (((self.wave - 1) / 8) + 1).min(4) as u8
        };

        for creep in &mut self.creeps {
            if !creep.alive {
                continue;
            }
            if creep.slow_timer > 0.0 {
                creep.slow_timer -= dt;
                if creep.slow_timer <= 0.0 {
                    creep.slow_timer = 0.0;
                    creep.slow_factor = 1.0;
                }
            }

            // Skill: Continuous HP Regeneration (suppressed by Polarity Reverser / Mire-Impale)
            if (creep.skills & SKILL_REGEN) != 0
                && creep.regen_rate > 0.0
                && creep.hp < creep.max_hp
                && !(has_statuses && self.modules.alchemy.is_regen_blocked(creep.id))
            {
                creep.hp = (creep.hp + creep.max_hp * creep.regen_rate * dt).min(creep.max_hp);
            }

            // Skill: Aura Heal pulse timer (every 2.5s)
            if (creep.skills & SKILL_AURA_HEAL) != 0 {
                creep.skill_timer -= dt;
                if creep.skill_timer <= 0.0 {
                    creep.skill_timer += 2.5;
                    self.pending_heals_scratch.push((creep.x, creep.y, creep.z));
                }
            }

            // Alchemy stun prevents movement
            if has_statuses && self.modules.alchemy.is_stunned(creep.id) {
                continue;
            }

            let step_dist = creep.speed * creep.slow_factor * dt;

            if creep.is_flying {
                // Ash-Borne creeps ignore maze walls and fly straight to the Keystone Cairn.
                let dx = goal_x - creep.x;
                let dy = goal_y - creep.y;
                let d = (dx * dx + dy * dy).sqrt();
                if d <= step_dist + 0.25 {
                    creep.alive = false;
                    if !(relics_on && self.modules.relics.try_block_leak(current_act)) {
                        self.lives = self.lives.saturating_sub(creep.leak_damage);
                        if self.lives == 0 {
                            self.state = GameState::Defeat;
                        }
                    }
                } else {
                    creep.x += (dx / d) * step_dist;
                    creep.y += (dy / d) * step_dist;
                    creep.heading = dy.atan2(dx);
                }
            } else {
                // Ground creep follows the WC3 octile flow field with 2-step corner look-ahead smoothing.
                let cell_idx = world_to_cell_idx(creep.x, creep.y);
                let next_idx = self.flow.next_cell[cell_idx];
                let (tx, ty) = if next_idx != NEXT_NONE {
                    let (nc1, nr1) = Grid::coords(next_idx as usize);
                    let (x1, y1) = Grid::cell_world_center(nc1, nr1);
                    let next2_idx = self.flow.next_cell[next_idx as usize];
                    if next2_idx != NEXT_NONE && next2_idx != next_idx {
                        let (nc2, nr2) = Grid::coords(next2_idx as usize);
                        let (x2, y2) = Grid::cell_world_center(nc2, nr2);
                        (x1 * 0.65 + x2 * 0.35, y1 * 0.65 + y2 * 0.35)
                    } else {
                        (x1, y1)
                    }
                } else {
                    (goal_x, goal_y)
                };

                let dx = tx - creep.x;
                let dy = ty - creep.y;
                let d = (dx * dx + dy * dy).sqrt();
                if d > 0.001 {
                    let mv = step_dist.min(d);
                    creep.x += (dx / d) * mv;
                    creep.y += (dy / d) * mv;
                    creep.heading = dy.atan2(dx);
                }

                let gdx = goal_x - creep.x;
                let gdy = goal_y - creep.y;
                if gdx * gdx + gdy * gdy < 0.30 {
                    creep.alive = false;
                    if !(relics_on && self.modules.relics.try_block_leak(current_act)) {
                        self.lives = self.lives.saturating_sub(creep.leak_damage);
                        if self.lives == 0 {
                            self.state = GameState::Defeat;
                        }
                    }
                }
            }
        }

        // Resolve queued Aura Heal pulses
        if !self.pending_heals_scratch.is_empty() {
            const HEAL_RADIUS: f32 = 2.2;
            const HEAL_RADIUS_SQ: f32 = HEAL_RADIUS * HEAL_RADIUS;
            for i in 0..self.pending_heals_scratch.len() {
                let (hx, hy, hz) = self.pending_heals_scratch[i];
                for c in &mut self.creeps {
                    if !c.alive
                        || c.hp >= c.max_hp
                        || (has_statuses && self.modules.alchemy.is_regen_blocked(c.id))
                    {
                        continue;
                    }
                    let dx = c.x - hx;
                    let dy = c.y - hy;
                    if dx * dx + dy * dy <= HEAL_RADIUS_SQ {
                        c.hp = (c.hp + c.max_hp * 0.06).min(c.max_hp);
                    }
                }
                self.vfx.push(VfxEvent {
                    kind: VfxKind::AoERing,
                    x: hx,
                    y: hy,
                    z: hz + 0.08,
                    x2: HEAL_RADIUS,
                    y2: 10.0, // emerald heal ring tag
                    ttl: 0.42,
                    max_ttl: 0.42,
                });
            }
        }
    }

    fn update_towers(&mut self, dt: f32) {
        let base_fire_mult = self.faction.fire_rate_mult();
        let base_range_mult = self.faction.range_mult();
        let frost_dmg_mult = self.faction.frost_damage_mult();
        let slow_dur_mult = self.faction.slow_duration_mult();
        let base_bonus_pierce = self.faction.bonus_armor_pierce();

        let form_on = self.modules.enabled(MOD_FORMATIONS);
        let mod_on = self.modules.enabled(MOD_MODIFIERS);
        let alch_on = self.modules.enabled(MOD_ALCHEMY);
        let harv_on = self.modules.enabled(MOD_HARVESTERS);
        let relic_on = self.modules.enabled(MOD_RELICS);
        let vet_on = self.modules.enabled(MOD_VETERANCY);
        let tgt_on = self.modules.enabled(MOD_TARGETING);
        let mut_on = self.modules.enabled(MOD_MUTATORS);
        let branch_on = self.modules.enabled(MOD_BRANCHES);
        let chimera_on = self.modules.enabled(MOD_CHIMERAS);
        let anomaly_on = self.modules.enabled(MOD_ANOMALIES);

        let mutator_id = if mut_on {
            self.modules.mutators.current_id
        } else {
            mutators::MUTATOR_CLEAR_RIM
        };
        let relic_fire_mult = if relic_on {
            self.modules.relics.fire_rate_mult(self.modules.wave_time_elapsed)
        } else {
            1.0
        };
        let relic_range_mult = if relic_on {
            self.modules.relics.range_mult()
        } else {
            1.0
        };
        let relic_splash_mult = if relic_on {
            self.modules.relics.splash_mult()
        } else {
            1.0
        };
        let relic_bonus_chain = if relic_on {
            self.modules.relics.bonus_chain()
        } else {
            0
        };
        let relic_bonus_pierce = if relic_on {
            self.modules.relics.bonus_pierce()
        } else {
            0.0
        };
        let relic_has_crit = relic_on && self.modules.relics.has(relics::RELIC_OCULUM_EYE);
        let mut_range_mult = if mut_on {
            mutators::range_mult(mutator_id)
        } else {
            1.0
        };

        for t_idx in 0..self.towers.len() {
            if self.towers[t_idx].overclock_timer > 0.0 {
                self.towers[t_idx].overclock_timer =
                    (self.towers[t_idx].overclock_timer - dt).max(0.0);
            }
            if self.towers[t_idx].stun_timer > 0.0 {
                self.towers[t_idx].stun_timer = (self.towers[t_idx].stun_timer - dt).max(0.0);
                continue;
            }
            if harv_on && self.towers[t_idx].is_siphon {
                continue;
            }
            if self.towers[t_idx].cooldown > 0.0 {
                self.towers[t_idx].cooldown = (self.towers[t_idx].cooldown - dt).max(0.0);
                continue;
            }

            let tower_id = self.towers[t_idx].id;
            let tower_kind = self.towers[t_idx].kind;
            let tower_tier = self.towers[t_idx].tier;
            let tower_path_tiers = self.towers[t_idx].path_tiers;
            let (fw, fh) = tower_kind.footprint();
            let (tx, ty) = Grid::rect_world_center(self.towers[t_idx].col, self.towers[t_idx].row, fw, fh);
            let form_mask = if form_on {
                self.towers[t_idx].formation_mask
            } else {
                0
            };
            let tower_branch = if branch_on {
                self.towers[t_idx].branch
            } else {
                0
            };
            let tower_chimera = if chimera_on {
                self.towers[t_idx].chimera
            } else {
                0
            };
            let tower_anomaly = if anomaly_on {
                self.towers[t_idx].anomaly
            } else {
                0
            };
            let bonus_dmg = if branch_on {
                self.towers[t_idx].bonus_damage
            } else {
                0.0
            };
            let mod_bonuses = if mod_on {
                modifiers::ModifierBonuses::from_slots(self.towers[t_idx].mod_slots)
            } else {
                modifiers::ModifierBonuses {
                    dmg_mult: 1.0,
                    fire_rate_mult: 1.0,
                    range_mult: 1.0,
                    ..modifiers::ModifierBonuses::default()
                }
            };
            let tower_rank = if vet_on { self.towers[t_idx].rank } else { 0 };
            let target_mode = if tgt_on {
                self.towers[t_idx].targeting_mode
            } else {
                targeting::TARGET_FIRST
            };
            let overclock_mult = if self.towers[t_idx].overclock_timer > 0.0 {
                powers::OVERCLOCK_FIRE_MULT
            } else {
                1.0
            };

            let spec = compute_effective_stats(tower_kind, tower_path_tiers);
            let range = spec.range
                * base_range_mult
                * formations::range_mult(form_mask)
                * mod_bonuses.range_mult
                * relic_range_mult
                * veterancy::range_mult(tower_rank)
                * mut_range_mult
                * anomalies::range_mult(tower_anomaly);
            let range_sq = range * range;

            let mut best_creep_idx: Option<usize> = None;
            let mut best_goal_dist: f32 = f32::MAX;
            let mut best_ehp: f32 = -1.0;
            let mut best_hp: f32 = f32::MAX;
            let mut best_is_flying = false;

            for (c_idx, c) in self.creeps.iter().enumerate() {
                if !c.alive {
                    continue;
                }
                if c.is_flying && !spec.hits_air {
                    continue;
                }
                if !c.is_flying && !spec.hits_ground {
                    continue;
                }
                let dx = c.x - tx;
                let dy = c.y - ty;
                if dx * dx + dy * dy > range_sq {
                    continue;
                }

                let goal_dist = if c.is_flying {
                    let (gx, gy) = Grid::goal_world();
                    let gx = gx - c.x;
                    let gy = gy - c.y;
                    (gx * gx + gy * gy).sqrt()
                } else {
                    let d = self.flow.dist[world_to_cell_idx(c.x, c.y)];
                    if d == DIST_UNREACHABLE {
                        999.0
                    } else {
                        // Convert octile nav distance (10 per 0.5 world unit) to world units.
                        (d as f32) * (NAV_CELL_SIZE * 0.1)
                    }
                };

                let better = if tgt_on {
                    targeting::is_better_target(
                        target_mode,
                        c,
                        goal_dist,
                        best_goal_dist,
                        best_ehp,
                        best_hp,
                        best_is_flying,
                        best_creep_idx.is_some(),
                    )
                } else {
                    goal_dist < best_goal_dist
                };

                if better {
                    best_goal_dist = goal_dist;
                    best_ehp = c.hp + c.shield;
                    best_hp = c.hp;
                    best_is_flying = c.is_flying;
                    best_creep_idx = Some(c_idx);
                }
            }

            let Some(target_idx) = best_creep_idx else {
                continue;
            };

            let target_x = self.creeps[target_idx].x;
            let target_y = self.creeps[target_idx].y;
            let target_z = self.creeps[target_idx].z + 0.35;
            let target_id = self.creeps[target_idx].id;

            let base_fr = chimeras::fire_rate_override(tower_chimera).unwrap_or(spec.fire_rate);
            let fire_mult = base_fire_mult
                * formations::fire_rate_mult(form_mask)
                * mod_bonuses.fire_rate_mult
                * relic_fire_mult
                * veterancy::fire_rate_mult(tower_rank)
                * overclock_mult
                * anomalies::fire_rate_mult(tower_anomaly);

            self.towers[t_idx].aim_angle = (target_y - ty).atan2(target_x - tx);
            self.towers[t_idx].cooldown = 1.0 / (base_fr * fire_mult);
            self.towers[t_idx].shot_count = self.towers[t_idx].shot_count.wrapping_add(1);
            let shot_count = self.towers[t_idx].shot_count;

            // Vitriol Meltdown (Pierce B): consecutive hits on same target stack +25% up to +175%
            let mut vitriol_mult = 1.0f32;
            if tower_kind.archetype() == TowerArchetype::Pierce && tower_branch == branches::BRANCH_B {
                if self.towers[t_idx].focus_target_id == target_id {
                    vitriol_mult = branches::vitriol_dmg_mult(self.towers[t_idx].focus_stacks);
                    self.towers[t_idx].focus_stacks =
                        (self.towers[t_idx].focus_stacks + 1).min(7);
                } else {
                    self.towers[t_idx].focus_target_id = target_id;
                    self.towers[t_idx].focus_stacks = 1;
                }
            }

            let mut dmg = spec.damage + bonus_dmg + spec.burn_dps * 0.45;
            if tower_kind.is_frost() {
                dmg *= frost_dmg_mult;
            }
            dmg *= formations::damage_mult(form_mask, tower_kind)
                * mod_bonuses.dmg_mult
                * veterancy::damage_mult(tower_rank)
                * mutators::tower_damage_mult(mutator_id, tower_kind)
                * chimeras::damage_mult(tower_chimera)
                * anomalies::damage_mult(tower_anomaly)
                * vitriol_mult;

            // Overload Conductor (Tesla A): +28% dmg per nearby Tesla within 3.2 cells (max 2)
            if tower_kind == TowerKind::Tesla && tower_branch == branches::BRANCH_A {
                let mut relays = 0u8;
                let r2 = 3.2_f32 * 3.2_f32;
                for other in &self.towers {
                    if other.id == tower_id || other.kind != TowerKind::Tesla {
                        continue;
                    }
                    let (ofw, ofh) = other.kind.footprint();
                    let (ox, oy) = Grid::rect_world_center(other.col, other.row, ofw, ofh);
                    let dx = ox - tx;
                    let dy = oy - ty;
                    if dx * dx + dy * dy <= r2 {
                        relays += 1;
                        if relays >= 2 {
                            break;
                        }
                    }
                }
                dmg *= branches::relay_dmg_mult(relays);
            }
            // Void-Tax Monolith (Obelisk B): +18% resonance dmg per nearby Obelisk within 3.4 cells
            if tower_kind == TowerKind::Obelisk && tower_branch == branches::BRANCH_B {
                let mut peers = 0u8;
                let r2 = 3.4_f32 * 3.4_f32;
                for other in &self.towers {
                    if other.id == tower_id || other.kind != TowerKind::Obelisk {
                        continue;
                    }
                    let (ofw, ofh) = other.kind.footprint();
                    let (ox, oy) = Grid::rect_world_center(other.col, other.row, ofw, ofh);
                    let dx = ox - tx;
                    let dy = oy - ty;
                    if dx * dx + dy * dy <= r2 {
                        peers += 1;
                        if peers >= 2 {
                            break;
                        }
                    }
                }
                dmg *= branches::obelisk_resonance_mult(peers);
            }

            if relic_has_crit {
                self.modules.shot_counter = self.modules.shot_counter.wrapping_add(1);
                dmg *= self.modules.relics.crit_mult(self.modules.shot_counter);
            }

            let pierce = if chimeras::force_full_pierce(tower_chimera) {
                1.0
            } else {
                (spec.armor_pierce
                    + base_bonus_pierce
                    + formations::bonus_pierce(form_mask)
                    + mod_bonuses.bonus_pierce
                    + relic_bonus_pierce
                    + veterancy::capstone_bonus_pierce(tower_rank, tower_kind))
                .min(1.0)
            };

            let mut slow_factor = spec.slow_factor;
            let mut slow_dur = spec.slow_duration * slow_dur_mult;
            if mod_bonuses.has_chilling {
                if slow_dur <= 0.0 || slow_factor > 0.75 {
                    slow_factor = 0.75;
                }
                if slow_dur < 1.5 {
                    slow_dur = 1.5;
                }
            }

            let splash = (spec.splash_radius
                + mod_bonuses.bonus_splash
                + veterancy::capstone_bonus_splash(tower_rank, tower_kind)
                + anomalies::bonus_splash(tower_anomaly))
                * formations::splash_mult(form_mask, tower_kind)
                * relic_splash_mult;

            let hit_meta = HitMeta {
                tower_id,
                tower_kind: Some(tower_kind),
                tower_rank,
                tower_branch,
                tower_chimera,
                tower_anomaly,
                tower_shot_count: shot_count,
                execute_bonus: mod_bonuses.execute_bonus + spec.execute_bonus,
                shield_bonus: mod_bonuses.shield_bonus + spec.shield_mult,
                tithe_bonus: mod_bonuses.tithe_bonus + spec.bounty_add,
                armor_shred_bonus: spec.armor_shred,
                stun_dur: spec.stun_dur,
                knockback: spec.knockback,
                primer: if alch_on {
                    alchemy::primer_for_tower(tower_kind)
                } else {
                    0
                },
                is_secondary: false,
            };

            let base_chains = chimeras::chain_override(tower_chimera).unwrap_or(spec.chain_targets);
            if base_chains > 0 {
                let chains = base_chains
                    .saturating_add(formations::bonus_chain(form_mask, tower_kind))
                    .saturating_add(relic_bonus_chain)
                    .saturating_add(veterancy::capstone_bonus_chain(tower_rank, tower_kind))
                    .saturating_add(anomalies::bonus_chain(tower_anomaly));
                // Instant chain lightning (Arc-Crown / Prism-Dynamo)
                self.fire_chain_lightning(
                    tx,
                    ty,
                    target_idx,
                    dmg,
                    pierce,
                    chains,
                    spec.hits_air,
                    spec.hits_ground,
                    slow_factor,
                    slow_dur,
                    hit_meta,
                );
            } else {
                // Twin-Linked anomaly or multi-shot crosspath upgrades
                let base_volley = spec.multi_shot.max(1) as usize;
                let (volley_count, volley_dmg) = if tower_anomaly == anomalies::ANOMALY_TWIN_LINKED {
                    (base_volley * 2, dmg * 0.62)
                } else {
                    (base_volley, dmg)
                };

                // Split-Volley Flock (Fast A): fan of up to 3 arrows at distinct in-range targets
                if tower_kind.archetype() == TowerArchetype::Fast && tower_branch == branches::BRANCH_A {
                    let mut targets = [target_idx; 3];
                    let mut t_count = 1usize;
                    for (ci, c) in self.creeps.iter().enumerate() {
                        if t_count >= 3 {
                            break;
                        }
                        if ci == target_idx || !c.alive {
                            continue;
                        }
                        let cdx = c.x - tx;
                        let cdy = c.y - ty;
                        if cdx * cdx + cdy * cdy <= range_sq {
                            targets[t_count] = ci;
                            t_count += 1;
                        }
                    }
                    let shot_total = 3usize;
                    for s_i in 0..shot_total {
                        let ti = targets[s_i % t_count];
                        let t_x = self.creeps[ti].x;
                        let t_y = self.creeps[ti].y;
                        let t_z = self.creeps[ti].z + 0.35;
                        let t_id = self.creeps[ti].id;
                        let dx = t_x - tx;
                        let dy = t_y - ty;
                        let d = (dx * dx + dy * dy).sqrt().max(0.001);
                        self.projectiles.push(Projectile {
                            x: tx,
                            y: ty,
                            z: 0.72 + (tower_tier as f32 - 1.0) * 0.14,
                            vx: (dx / d) * spec.proj_speed,
                            vy: (dy / d) * spec.proj_speed,
                            target_id: t_id,
                            target_x: t_x,
                            target_y: t_y,
                            target_z: t_z,
                            kind: tower_kind,
                            damage: volley_dmg * 0.78,
                            speed: spec.proj_speed,
                            splash_radius: splash,
                            slow_factor,
                            slow_duration: slow_dur,
                            armor_pierce: pierce,
                            hits_air: spec.hits_air,
                            alive: true,
                            hit_meta,
                        });
                    }
                } else {
                    for v_i in 0..volley_count {
                        let offset = if volley_count > 1 {
                            (v_i as f32 - (volley_count as f32 - 1.0) * 0.5) * 0.14
                        } else {
                            0.0
                        };
                        let dx = target_x - tx;
                        let dy = target_y - ty;
                        let d = (dx * dx + dy * dy).sqrt().max(0.001);
                        self.projectiles.push(Projectile {
                            x: tx + offset,
                            y: ty,
                            z: 0.72 + (tower_tier as f32 - 1.0) * 0.14,
                            vx: (dx / d) * spec.proj_speed,
                            vy: (dy / d) * spec.proj_speed,
                            target_id,
                            target_x,
                            target_y,
                            target_z,
                            kind: tower_kind,
                            damage: volley_dmg,
                            speed: spec.proj_speed,
                            splash_radius: splash,
                            slow_factor,
                            slow_duration: slow_dur,
                            armor_pierce: pierce,
                            hits_air: spec.hits_air,
                            alive: true,
                            hit_meta,
                        });
                    }
                }

                // Prismatic Refractor (Pierce A): bounce shot to up to 2 nearby friendly towers
                if tower_kind.archetype() == TowerArchetype::Pierce && tower_branch == branches::BRANCH_A {
                    let r2 = branches::REFRACT_RANGE * branches::REFRACT_RANGE;
                    let mut bounced = 0usize;
                    let mut relay_coords: [(f32, f32); branches::REFRACT_MAX_BOUNCES] = [(0.0, 0.0); 2];
                    for other in &self.towers {
                        if bounced >= branches::REFRACT_MAX_BOUNCES || other.id == tower_id {
                            continue;
                        }
                        let (ofw, ofh) = other.kind.footprint();
                        let (ox, oy) = Grid::rect_world_center(other.col, other.row, ofw, ofh);
                        let dx = ox - tx;
                        let dy = oy - ty;
                        if dx * dx + dy * dy <= r2 {
                            relay_coords[bounced] = (ox, oy);
                            bounced += 1;
                        }
                    }
                    for &(rx, ry) in &relay_coords[..bounced] {
                        let dx = target_x - rx;
                        let dy = target_y - ry;
                        let d = (dx * dx + dy * dy).sqrt().max(0.001);
                        self.vfx.push(VfxEvent {
                            kind: VfxKind::LightningArc,
                            x: tx,
                            y: ty,
                            z: 0.90,
                            x2: rx,
                            y2: ry,
                            ttl: 0.14,
                            max_ttl: 0.14,
                        });
                        let ref_meta = HitMeta {
                            is_secondary: true,
                            ..hit_meta
                        };
                        self.projectiles.push(Projectile {
                            x: rx,
                            y: ry,
                            z: 0.86,
                            vx: (dx / d) * spec.proj_speed,
                            vy: (dy / d) * spec.proj_speed,
                            target_id,
                            target_x,
                            target_y,
                            target_z,
                            kind: tower_kind,
                            damage: dmg * branches::REFRACT_DMG_MULT,
                            speed: spec.proj_speed,
                            splash_radius: 0.0,
                            slow_factor: 1.0,
                            slow_duration: 0.0,
                            armor_pierce: pierce,
                            hits_air: spec.hits_air,
                            alive: true,
                            hit_meta: ref_meta,
                        });
                    }
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn fire_chain_lightning(
        &mut self,
        start_x: f32,
        start_y: f32,
        first_idx: usize,
        base_damage: f32,
        armor_pierce: f32,
        max_targets: u8,
        hits_air: bool,
        hits_ground: bool,
        slow_factor: f32,
        slow_duration: f32,
        hit_meta: HitMeta,
    ) {
        let mut hit_indices = [usize::MAX; 12];
        let mut hit_count = 0usize;
        let mut cur_x = start_x;
        let mut cur_y = start_y;
        let mut cur_idx = Some(first_idx);
        let mut dmg = base_damage;
        let cap = (max_targets as usize).min(12);

        while hit_count < cap {
            let Some(idx) = cur_idx else {
                break;
            };
            hit_indices[hit_count] = idx;
            hit_count += 1;

            let cx = self.creeps[idx].x;
            let cy = self.creeps[idx].y;
            let cz = self.creeps[idx].z + 0.45;

            self.vfx.push(VfxEvent {
                kind: VfxKind::LightningArc,
                x: cur_x,
                y: cur_y,
                z: cz.max(0.75),
                x2: cx,
                y2: cy,
                ttl: 0.16,
                max_ttl: 0.16,
            });

            self.apply_damage_to_creep_with_meta(
                idx,
                dmg,
                armor_pierce,
                slow_factor,
                slow_duration,
                hit_meta,
            );

            cur_x = cx;
            cur_y = cy;
            dmg *= 0.80;

            // Find nearest eligible unhit creep within 2.8 cells
            let mut next_best: Option<usize> = None;
            let mut best_d2 = 2.8_f32 * 2.8_f32;
            for (i, c) in self.creeps.iter().enumerate() {
                if !c.alive {
                    continue;
                }
                if (c.is_flying && !hits_air) || (!c.is_flying && !hits_ground) {
                    continue;
                }
                if hit_indices[..hit_count].contains(&i) {
                    continue;
                }
                let dx = c.x - cur_x;
                let dy = c.y - cur_y;
                let d2 = dx * dx + dy * dy;
                if d2 < best_d2 {
                    best_d2 = d2;
                    next_best = Some(i);
                }
            }
            cur_idx = next_best;
        }
    }

    fn update_projectiles(&mut self, dt: f32) {
        for p_idx in 0..self.projectiles.len() {
            if !self.projectiles[p_idx].alive {
                continue;
            }
            let target_id = self.projectiles[p_idx].target_id;
            let target_pos = self
                .creeps
                .iter()
                .position(|c| c.alive && c.id == target_id);

            let (tx, ty, tz) = if let Some(ci) = target_pos {
                let cx = self.creeps[ci].x;
                let cy = self.creeps[ci].y;
                let cz = self.creeps[ci].z + 0.35;
                self.projectiles[p_idx].target_x = cx;
                self.projectiles[p_idx].target_y = cy;
                self.projectiles[p_idx].target_z = cz;
                (cx, cy, cz)
            } else if self.projectiles[p_idx].splash_radius > 0.0 {
                // Target died mid-flight: splash shell continues to last known target position!
                let p = &self.projectiles[p_idx];
                (p.target_x, p.target_y, p.target_z)
            } else {
                // Single-target homing shot fizzles cleanly when target is already dead
                self.projectiles[p_idx].alive = false;
                continue;
            };

            let px = self.projectiles[p_idx].x;
            let py = self.projectiles[p_idx].y;
            let pz = self.projectiles[p_idx].z;
            let dx = tx - px;
            let dy = ty - py;
            let dz = tz - pz;
            let dist = (dx * dx + dy * dy).sqrt();
            let step = self.projectiles[p_idx].speed * dt;

            if dist <= step + 0.18 {
                let impact_x = tx;
                let impact_y = ty;
                let impact_z = tz;
                let splash = self.projectiles[p_idx].splash_radius;
                let damage = self.projectiles[p_idx].damage;
                let pierce = self.projectiles[p_idx].armor_pierce;
                let slow_f = self.projectiles[p_idx].slow_factor;
                let slow_d = self.projectiles[p_idx].slow_duration;
                let hits_air = self.projectiles[p_idx].hits_air;
                let kind = self.projectiles[p_idx].kind;
                let hit_meta = self.projectiles[p_idx].hit_meta;

                self.projectiles[p_idx].alive = false;

                if splash > 0.0 {
                    let r2 = splash * splash;
                    for ci in 0..self.creeps.len() {
                        if !self.creeps[ci].alive {
                            continue;
                        }
                        if self.creeps[ci].is_flying && !hits_air {
                            continue;
                        }
                        let cdx = self.creeps[ci].x - impact_x;
                        let cdy = self.creeps[ci].y - impact_y;
                        let d2 = cdx * cdx + cdy * cdy;
                        if d2 <= r2 {
                            let falloff = 1.0 - 0.35 * (d2.sqrt() / splash);
                            self.apply_damage_to_creep_with_meta(
                                ci,
                                damage * falloff,
                                pierce,
                                slow_f,
                                slow_d,
                                hit_meta,
                            );
                        }
                    }
                    self.vfx.push(VfxEvent {
                        kind: VfxKind::AoERing,
                        x: impact_x,
                        y: impact_y,
                        z: 0.08,
                        x2: splash,
                        y2: kind as u8 as f32,
                        ttl: 0.32,
                        max_ttl: 0.32,
                    });
                } else if let Some(ci) = target_pos {
                    self.apply_damage_to_creep_with_meta(
                        ci,
                        damage,
                        pierce,
                        slow_f,
                        slow_d,
                        hit_meta,
                    );
                    self.vfx.push(VfxEvent {
                        kind: VfxKind::Burst,
                        x: impact_x,
                        y: impact_y,
                        z: impact_z,
                        x2: kind as u8 as f32,
                        y2: 0.0,
                        ttl: 0.22,
                        max_ttl: 0.22,
                    });
                }

                // --- Phase 1 Branch / Chimera / Anomaly Impact Effects ---
                if !hit_meta.is_secondary {
                    // Briar-Spore Impaler (Ballista A): pierce line of up to 4 creeps behind impact
                    if kind == TowerKind::Ballista
                        && hit_meta.tower_branch == branches::BRANCH_A
                    {
                        let pvx = self.projectiles[p_idx].vx;
                        let pvy = self.projectiles[p_idx].vy;
                        let pvlen = (pvx * pvx + pvy * pvy).sqrt().max(0.001);
                        let ndx = pvx / pvlen;
                        let ndy = pvy / pvlen;
                        let mut pierced = 0usize;
                        let primary_id = target_pos.map(|i| self.creeps[i].id);
                        for ci in 0..self.creeps.len() {
                            if pierced >= branches::IMPALER_MAX_TARGETS {
                                break;
                            }
                            if !self.creeps[ci].alive {
                                continue;
                            }
                            if primary_id == Some(self.creeps[ci].id) {
                                continue;
                            }
                            let rx = self.creeps[ci].x - impact_x;
                            let ry = self.creeps[ci].y - impact_y;
                            let along = rx * ndx + ry * ndy;
                            let perp = (rx * -ndy + ry * ndx).abs();
                            if along > 0.0 && along <= 4.5 && perp <= 0.65 {
                                pierced += 1;
                                let sec = HitMeta {
                                    is_secondary: true,
                                    ..hit_meta
                                };
                                self.apply_damage_to_creep_with_meta(
                                    ci,
                                    damage * 0.72,
                                    pierce,
                                    slow_f,
                                    slow_d,
                                    sec,
                                );
                            }
                        }
                    }

                    // Cluster-Cinder Mortar (Siege A): 4 sub-munition explosions @ 42% dmg
                    if kind.archetype() == TowerArchetype::Siege
                        && hit_meta.tower_branch == branches::BRANCH_A
                    {
                        let offsets: [(f32, f32); branches::CLUSTER_COUNT] = [
                            (0.85, 0.0),
                            (-0.85, 0.0),
                            (0.0, 0.85),
                            (0.0, -0.85),
                        ];
                        let sub_dmg = damage * branches::CLUSTER_DMG_MULT;
                        let r2 = branches::CLUSTER_RADIUS * branches::CLUSTER_RADIUS;
                        for (ox, oy) in offsets {
                            let sx = (impact_x + ox).clamp(0.5, WORLD_WIDTH - 0.5);
                            let sy = (impact_y + oy).clamp(0.5, WORLD_HEIGHT - 0.5);
                            for ci in 0..self.creeps.len() {
                                if !self.creeps[ci].alive || self.creeps[ci].is_flying {
                                    continue;
                                }
                                let dx = self.creeps[ci].x - sx;
                                let dy = self.creeps[ci].y - sy;
                                if dx * dx + dy * dy <= r2 {
                                    let sec = HitMeta {
                                        is_secondary: true,
                                        ..hit_meta
                                    };
                                    self.apply_damage_to_creep_with_meta(
                                        ci, sub_dmg, pierce, 1.0, 0.0, sec,
                                    );
                                }
                            }
                            self.vfx.push(VfxEvent {
                                kind: VfxKind::AoERing,
                                x: sx,
                                y: sy,
                                z: 0.08,
                                x2: branches::CLUSTER_RADIUS,
                                y2: TowerKind::Cannon as u8 as f32,
                                ttl: 0.25,
                                max_ttl: 0.25,
                            });
                        }
                    }

                    // Magma-Trench Lobber (Siege B) & Bramble-Howitzer (Chimera 3): burning pool
                    if (kind.archetype() == TowerArchetype::Siege
                        && hit_meta.tower_branch == branches::BRANCH_B)
                        || hit_meta.tower_chimera == chimeras::CHIMERA_BRAMBLE_HOWITZER
                    {
                        if self.modules.hazard_pools.len() < 32 {
                            self.modules.hazard_pools.push(HazardPool {
                                x: impact_x,
                                y: impact_y,
                                radius: branches::MAGMA_POOL_RADIUS,
                                dps: (damage * branches::MAGMA_POOL_DPS_RATIO).max(6.0),
                                ttl: branches::MAGMA_POOL_TTL,
                                tower_id: hit_meta.tower_id,
                            });
                        }
                    }

                    // Flash-Brine Geyser (Slow A): every 3rd shot knocks back 0.45 in 2.4 rad
                    if kind.archetype() == TowerArchetype::Slow
                        && hit_meta.tower_branch == branches::BRANCH_A
                        && hit_meta.tower_shot_count % branches::GEYSER_CADENCE == 0
                    {
                        let r2 = branches::GEYSER_RADIUS * branches::GEYSER_RADIUS;
                        let alch_on = self.modules.enabled(MOD_ALCHEMY);
                        let mut hit_ids: Vec<u32> = Vec::new();
                        for ci in 0..self.creeps.len() {
                            if !self.creeps[ci].alive {
                                continue;
                            }
                            let dx = self.creeps[ci].x - impact_x;
                            let dy = self.creeps[ci].y - impact_y;
                            if dx * dx + dy * dy <= r2 {
                                self.push_creep_backward(ci, branches::GEYSER_KNOCKBACK);
                                if alch_on {
                                    hit_ids.push(self.creeps[ci].id);
                                }
                            }
                        }
                        for id in hit_ids {
                            self.modules.alchemy.apply_primer_only(
                                id,
                                alchemy::PRIMER_BRINE,
                                alchemy::PRIMER_DURATION,
                            );
                        }
                        self.vfx.push(VfxEvent {
                            kind: VfxKind::AoERing,
                            x: impact_x,
                            y: impact_y,
                            z: 0.12,
                            x2: branches::GEYSER_RADIUS,
                            y2: TowerKind::Frost as u8 as f32,
                            ttl: 0.36,
                            max_ttl: 0.36,
                        });
                    }

                    // Abyssal Maelstrom (Glacier A) every 3rd shot & Storm-Maelstrom (Chimera 5)
                    if (kind == TowerKind::Glacier
                        && hit_meta.tower_branch == branches::BRANCH_A
                        && hit_meta.tower_shot_count % branches::MAELSTROM_CADENCE == 0)
                        || hit_meta.tower_chimera == chimeras::CHIMERA_STORM_MAELSTROM
                    {
                        self.pull_ground_creeps_inward(
                            impact_x,
                            impact_y,
                            branches::MAELSTROM_RADIUS,
                            branches::MAELSTROM_PULL,
                        );
                    }

                    // Chimera 1: Scald-Boiler guaranteed Scalding Mist true-dmg burst
                    if hit_meta.tower_chimera == chimeras::CHIMERA_SCALD_BOILER {
                        if let Some(ci) = target_pos {
                            if self.creeps[ci].alive {
                                let burst = (damage * 0.35).max(1.0);
                                self.creeps[ci].hp -= burst;
                                if self.creeps[ci].hp <= 0.0 {
                                    let sec = HitMeta {
                                        is_secondary: true,
                                        ..hit_meta
                                    };
                                    self.apply_damage_to_creep_with_meta(ci, 1.0, 1.0, 1.0, 0.0, sec);
                                }
                            }
                        }
                        self.modules.alchemy.total_reactions += 1;
                    }

                    // Chimera 3: Bramble-Howitzer auto Wildfire Combustion (2.0 rad)
                    if hit_meta.tower_chimera == chimeras::CHIMERA_BRAMBLE_HOWITZER {
                        let r2 = alchemy::WILDFIRE_RADIUS * alchemy::WILDFIRE_RADIUS;
                        let fire_dmg = damage * 0.55;
                        for ci in 0..self.creeps.len() {
                            if !self.creeps[ci].alive {
                                continue;
                            }
                            let dx = self.creeps[ci].x - impact_x;
                            let dy = self.creeps[ci].y - impact_y;
                            if dx * dx + dy * dy <= r2 {
                                let sec = HitMeta {
                                    is_secondary: true,
                                    ..hit_meta
                                };
                                self.apply_damage_to_creep_with_meta(ci, fire_dmg, 0.25, 1.0, 0.0, sec);
                            }
                        }
                        self.modules.alchemy.total_reactions += 1;
                    }

                    // Chimera 5: Storm-Maelstrom auto Overload Shock (1.8 rad + 0.35s stun)
                    if hit_meta.tower_chimera == chimeras::CHIMERA_STORM_MAELSTROM {
                        let r2 = alchemy::OVERLOAD_RADIUS * alchemy::OVERLOAD_RADIUS;
                        let shock_dmg = damage * 0.45;
                        let mut stunned: Vec<u32> = Vec::new();
                        for ci in 0..self.creeps.len() {
                            if !self.creeps[ci].alive {
                                continue;
                            }
                            let dx = self.creeps[ci].x - impact_x;
                            let dy = self.creeps[ci].y - impact_y;
                            if dx * dx + dy * dy <= r2 {
                                stunned.push(self.creeps[ci].id);
                                let sec = HitMeta {
                                    is_secondary: true,
                                    ..hit_meta
                                };
                                self.apply_damage_to_creep_with_meta(ci, shock_dmg, 0.5, 1.0, 0.0, sec);
                            }
                        }
                        for id in stunned {
                            self.modules.alchemy.apply_stun(id, alchemy::STUN_OVERLOAD_DURATION);
                        }
                        self.modules.alchemy.total_reactions += 1;
                    }

                    // Anomaly 4: Ricochet-Shard (+2 instant bounces on non-Tesla projectiles)
                    if hit_meta.tower_anomaly == anomalies::ANOMALY_RICOCHET_SHARD {
                        let mut cur_x = impact_x;
                        let mut cur_y = impact_y;
                        let mut used: [Option<u32>; 3] = [target_pos.map(|i| self.creeps[i].id), None, None];
                        for hop in 0..2usize {
                            let mut next: Option<usize> = None;
                            let mut best_d2 = 2.8_f32 * 2.8_f32;
                            for (ci, c) in self.creeps.iter().enumerate() {
                                if !c.alive || used.contains(&Some(c.id)) {
                                    continue;
                                }
                                let dx = c.x - cur_x;
                                let dy = c.y - cur_y;
                                let d2 = dx * dx + dy * dy;
                                if d2 < best_d2 {
                                    best_d2 = d2;
                                    next = Some(ci);
                                }
                            }
                            let Some(ni) = next else {
                                break;
                            };
                            let nx = self.creeps[ni].x;
                            let ny = self.creeps[ni].y;
                            used[hop + 1] = Some(self.creeps[ni].id);
                            self.vfx.push(VfxEvent {
                                kind: VfxKind::LightningArc,
                                x: cur_x,
                                y: cur_y,
                                z: 0.45,
                                x2: nx,
                                y2: ny,
                                ttl: 0.14,
                                max_ttl: 0.14,
                            });
                            let sec = HitMeta {
                                is_secondary: true,
                                ..hit_meta
                            };
                            self.apply_damage_to_creep_with_meta(
                                ni,
                                damage * 0.65,
                                pierce,
                                1.0,
                                0.0,
                                sec,
                            );
                            cur_x = nx;
                            cur_y = ny;
                        }
                    }
                }
            } else {
                self.projectiles[p_idx].vx = (dx / dist) * self.projectiles[p_idx].speed;
                self.projectiles[p_idx].vy = (dy / dist) * self.projectiles[p_idx].speed;
                self.projectiles[p_idx].x += (dx / dist) * step;
                self.projectiles[p_idx].y += (dy / dist) * step;
                self.projectiles[p_idx].z += dz * (step / dist).min(1.0);
            }
        }
    }

    fn apply_damage_to_creep_with_meta(
        &mut self,
        creep_idx: usize,
        raw_damage: f32,
        armor_pierce: f32,
        slow_factor: f32,
        slow_duration: f32,
        meta: HitMeta,
    ) {
        let alch_on = self.modules.enabled(MOD_ALCHEMY);
        let relic_on = self.modules.enabled(MOD_RELICS);
        let vet_on = self.modules.enabled(MOD_VETERANCY);
        let mut_on = self.modules.enabled(MOD_MUTATORS);
        let asc_on = self.modules.enabled(MOD_ASCENSION);
        let mod_on = self.modules.enabled(MOD_MODIFIERS);
        let branch_on = self.modules.enabled(MOD_BRANCHES);
        let chimera_on = self.modules.enabled(MOD_CHIMERAS);
        let anomaly_on = self.modules.enabled(MOD_ANOMALIES);
        let brutal_on = self.modules.enabled(MOD_BRUTAL);
        let mutator_id = if mut_on {
            self.modules.mutators.current_id
        } else {
            mutators::MUTATOR_CLEAR_RIM
        };

        let mut split_info: Option<(f32, f32, f32)> = None;
        let mut actual_dealt = 0.0f32;
        let mut overkill_dmg = 0.0f32;
        let mut killed = false;
        let mut reaction: Option<(alchemy::ReactionKind, f32, f32, f32)> = None;
        let mut hook_pull = 0.0f32;
        let mut shatter_death: Option<(f32, f32, f32)> = None;
        let mut spore_death: Option<(f32, f32)> = None;

        {
            let c = &mut self.creeps[creep_idx];
            if !c.alive {
                return;
            }

            let mut eff_raw = raw_damage;
            let hp_ratio = (c.hp / c.max_hp).clamp(0.0, 1.0);
            if (mod_on || meta.execute_bonus > 0.0) && meta.execute_bonus > 0.0 && hp_ratio < 0.40 {
                eff_raw *= 1.0 + meta.execute_bonus;
            }
            if vet_on {
                if let Some(kind) = meta.tower_kind {
                    let cap_exec = veterancy::capstone_execute_bonus(meta.tower_rank, kind, hp_ratio);
                    if cap_exec > 0.0 {
                        eff_raw *= 1.0 + cap_exec;
                    }
                }
            }
            if relic_on && (c.skills & SKILL_BOSS) != 0 {
                eff_raw *= self.modules.relics.boss_dmg_mult();
            }
            if anomaly_on {
                eff_raw *= anomalies::cursed_execution_mult(meta.tower_anomaly, hp_ratio);
            }

            // Skill: Magic Shield absorbs raw damage before armor/HP
            let mut rem_raw = eff_raw;
            if c.shield > 0.0 {
                let shield_mult = 1.0 + meta.shield_bonus;
                let shield_dmg = rem_raw * shield_mult;
                if shield_dmg <= c.shield {
                    c.shield -= shield_dmg;
                    actual_dealt += shield_dmg;
                    rem_raw = 0.0;
                } else {
                    let absorbed_ratio = c.shield / shield_dmg;
                    actual_dealt += c.shield;
                    c.shield = 0.0;
                    rem_raw *= 1.0 - absorbed_ratio;
                }
            }

            if rem_raw > 0.0 {
                let shred = if !self.modules.alchemy.is_empty() {
                    self.modules.alchemy.armor_shred(c.id)
                } else {
                    0.0
                };
                let base_armor = (c.armor - shred).max(0.0);
                let eff_armor = base_armor * (1.0 - armor_pierce).max(0.0);
                let dmg = (rem_raw * (1.0 - eff_armor)).max(1.0);
                if dmg > c.hp && c.hp > 0.0 {
                    overkill_dmg = dmg - c.hp;
                }
                c.hp -= dmg;
                actual_dealt += dmg;
            }

            // BTD6 crosspath on-hit debuffs (armor shred, stun, knockback)
            if !meta.is_secondary {
                if meta.armor_shred_bonus > 0.0 {
                    self.modules
                        .alchemy
                        .apply_armor_shred_amount(c.id, 3.5, meta.armor_shred_bonus);
                }
                if meta.stun_dur > 0.0 && (c.skills & SKILL_BOSS) == 0 {
                    self.modules.alchemy.apply_stun(c.id, meta.stun_dur);
                }
                if meta.knockback > 0.0 && (c.skills & SKILL_BOSS) == 0 {
                    hook_pull = hook_pull.max(meta.knockback);
                }
            }

            // Branch & Chimera on-hit debuffs (non-secondary hits only)
            if !meta.is_secondary {
                if branch_on {
                    if let Some(kind) = meta.tower_kind {
                        match (kind.archetype(), kind, meta.tower_branch) {
                            (TowerArchetype::Fast, _, branches::BRANCH_B) => {
                                if (c.skills & SKILL_BOSS) == 0
                                    && self
                                        .modules
                                        .alchemy
                                        .try_consume_hook_icd(c.id, branches::HOOK_ICD)
                                {
                                    hook_pull = branches::HOOK_PULL_DIST;
                                }
                            }
                            (TowerArchetype::Slow, _, branches::BRANCH_B) => {
                                self.modules.alchemy.apply_armor_shred_amount(
                                    c.id,
                                    branches::SALT_LEECH_DURATION,
                                    branches::SALT_LEECH_SHRED,
                                );
                            }
                            (_, TowerKind::Glacier, branches::BRANCH_B)
                                if meta.tower_shot_count % branches::SHATTER_CADENCE == 0
                                    && (c.skills & SKILL_BOSS) == 0 =>
                            {
                                self.modules
                                    .alchemy
                                    .apply_frozen_shatter(c.id, branches::SHATTER_FREEZE_DURATION);
                            }
                            (_, TowerKind::Tesla, branches::BRANCH_B) => {
                                self.modules
                                    .alchemy
                                    .apply_regen_block(c.id, branches::POLARITY_REGEN_BLOCK);
                                if (c.skills & SKILL_BOSS) == 0 {
                                    hook_pull = hook_pull.max(branches::POLARITY_JOLT);
                                }
                            }
                            (_, TowerKind::Obelisk, branches::BRANCH_A)
                                if meta.tower_shot_count % branches::RIFT_CADENCE == 0
                                    && (c.skills & SKILL_BOSS) == 0 =>
                            {
                                hook_pull = hook_pull.max(branches::RIFT_TELEPORT_DIST);
                            }
                            _ => {}
                        }
                    }
                }
                if chimera_on {
                    if meta.tower_chimera == chimeras::CHIMERA_RIFT_REPEATER
                        && meta.tower_shot_count % 8 == 0
                        && (c.skills & SKILL_BOSS) == 0
                    {
                        hook_pull = hook_pull.max(branches::RIFT_TELEPORT_DIST);
                    }
                    if meta.tower_chimera == chimeras::CHIMERA_MIRE_IMPALE {
                        self.modules.alchemy.apply_armor_shred_amount(c.id, 4.0, 1.0);
                        self.modules.alchemy.apply_regen_block(c.id, 4.0);
                    }
                }
            }

            // Alchemy primer / detonation (non-secondary hits only)
            if alch_on && !meta.is_secondary && meta.primer != alchemy::PRIMER_NONE {
                if let Some(rk) = self.modules.alchemy.trigger_or_prime(c.id, meta.primer) {
                    reaction = Some((rk, c.x, c.y, c.z));
                    if rk == alchemy::ReactionKind::ScaldingMist {
                        let rx_mult = if relic_on {
                            self.modules.relics.reaction_dmg_mult()
                        } else {
                            1.0
                        };
                        let burst = (eff_raw * 0.35 * rx_mult).max(1.0);
                        c.hp -= burst;
                        actual_dealt += burst;
                    }
                }
            }

            // Skill: Haste Surge triggers +45% speed once below 50% HP
            if c.hp > 0.0
                && (c.skills & SKILL_HASTE_SURGE) != 0
                && (c.skills & SKILL_ENRAGED_ACTIVE) == 0
                && c.hp < c.max_hp * 0.5
            {
                c.skills |= SKILL_ENRAGED_ACTIVE;
                c.speed *= 1.45;
            }

            // Skill: Frost Ward reduces slow penalty by 55% (Thermal Updraft reduces slow efficacy by 15%)
            if slow_duration > 0.0 && slow_factor < 1.0 {
                let mut slow_penalty = 1.0 - slow_factor;
                if (c.skills & SKILL_FROST_WARD) != 0 {
                    slow_penalty *= 0.45;
                }
                if mut_on {
                    slow_penalty *= mutators::slow_effectiveness_mult(mutator_id);
                }
                let eff_slow = 1.0 - slow_penalty;
                if eff_slow < c.slow_factor || c.slow_timer <= 0.0 {
                    c.slow_factor = eff_slow;
                }
                if slow_duration > c.slow_timer {
                    c.slow_timer = slow_duration;
                }
            }

            if c.hp <= 0.0 {
                c.alive = false;
                killed = true;
                let killed_chilled = c.slow_timer > 0.0;
                self.kills += 1;
                if self.modules.alchemy.is_frozen_shatter(c.id) {
                    shatter_death = Some((c.x, c.y, c.max_hp));
                }
                if branch_on
                    && meta.tower_kind == Some(TowerKind::Ballista)
                    && meta.tower_branch == branches::BRANCH_A
                {
                    spore_death = Some((c.x, c.y));
                }
                let mut reward = c.bounty;
                if brutal_on {
                    reward = brutal::scale_bounty(reward);
                }
                if self.faction == FactionId::Voidspire && self.kills % 4 == 0 {
                    reward += 1;
                }
                if mod_on || meta.tithe_bonus > 0 {
                    reward += meta.tithe_bonus;
                }
                if branch_on
                    && meta.tower_kind.map(|k| k.archetype()) == Some(TowerArchetype::Slow)
                    && meta.tower_branch == branches::BRANCH_B
                    && killed_chilled
                {
                    reward += branches::SALT_LEECH_BOUNTY;
                }
                if anomaly_on {
                    reward += anomalies::bounty_bonus(meta.tower_anomaly);
                }
                if relic_on {
                    reward = ((reward as f32) * self.modules.relics.bounty_mult()).round() as u32;
                }
                if mut_on {
                    reward = ((reward as f32) * mutators::bounty_mult(mutator_id)).round() as u32;
                }
                if branch_on
                    && meta.tower_kind == Some(TowerKind::Obelisk)
                    && meta.tower_branch == branches::BRANCH_B
                    && overkill_dmg >= 5.0
                {
                    reward += ((overkill_dmg * branches::VOID_TAX_RATIO).floor() as u32).max(1);
                }
                self.gold += reward;
                let base_score = reward * 10;
                if asc_on {
                    self.score += ((base_score as f32) * self.modules.ascension.score_mult()).round() as u32;
                } else {
                    self.score += base_score;
                }
                self.vfx.push(VfxEvent {
                    kind: VfxKind::Burst,
                    x: c.x,
                    y: c.y,
                    z: c.z + 0.35,
                    x2: 9.0, // death shatter burst
                    y2: 0.0,
                    ttl: 0.28,
                    max_ttl: 0.28,
                });

                // Skill: Splitter spawns 2 fast mini-beetles on death
                if (c.skills & SKILL_SPLITTER) != 0 {
                    split_info = Some((c.x, c.y, c.max_hp));
                }
            }
        }

        // Apply pullback / teleport knockback outside creep borrow
        if hook_pull > 0.0 {
            self.push_creep_backward(creep_idx, hook_pull);
        }

        // Award Veterancy XP & per-tower kill procs (Graft-Harvester, Seal-Mender)
        if meta.tower_id != 0 && (actual_dealt > 0.0 || killed) {
            let mut seal_gain = false;
            if let Some(t) = self.towers.iter_mut().find(|t| t.id == meta.tower_id) {
                if vet_on {
                    let xp_gain = actual_dealt * veterancy::XP_PER_DAMAGE
                        + if killed { veterancy::XP_PER_KILL } else { 0.0 };
                    t.xp += xp_gain;
                    t.rank = veterancy::rank_for_xp(t.xp);
                }
                if killed {
                    t.tower_kills += 1;
                    if branch_on
                        && t.kind == TowerKind::Ballista
                        && t.branch == branches::BRANCH_B
                        && t.tower_kills % branches::GRAFT_KILLS_PER_STACK == 0
                    {
                        t.bonus_damage += branches::GRAFT_DMG_BONUS;
                    }
                    if anomaly_on
                        && t.anomaly == anomalies::ANOMALY_SEAL_MENDER
                        && t.tower_kills % anomalies::SEAL_MENDER_KILLS == 0
                    {
                        seal_gain = true;
                    }
                }
            }
            if seal_gain && self.lives < anomalies::SEAL_MENDER_CAP {
                self.lives = (self.lives + 1).min(anomalies::SEAL_MENDER_CAP);
            }
        }

        // Glacial Salt-Shatter death explosion (1.8 rad, 45% max HP capped at 320)
        if let Some((sx, sy, parent_max_hp)) = shatter_death {
            let r2 = branches::SHATTER_RADIUS * branches::SHATTER_RADIUS;
            let shatter_dmg = (parent_max_hp * branches::SHATTER_HP_RATIO)
                .min(branches::SHATTER_DMG_CAP)
                .max(10.0);
            for ci in 0..self.creeps.len() {
                if !self.creeps[ci].alive {
                    continue;
                }
                let dx = self.creeps[ci].x - sx;
                let dy = self.creeps[ci].y - sy;
                if dx * dx + dy * dy <= r2 {
                    let sec = HitMeta {
                        is_secondary: true,
                        ..meta
                    };
                    self.apply_damage_to_creep_with_meta(ci, shatter_dmg, 0.50, 1.0, 0.0, sec);
                }
            }
            self.vfx.push(VfxEvent {
                kind: VfxKind::AoERing,
                x: sx,
                y: sy,
                z: 0.14,
                x2: branches::SHATTER_RADIUS,
                y2: TowerKind::Glacier as u8 as f32,
                ttl: 0.40,
                max_ttl: 0.40,
            });
        }

        // Briar-Spore Impaler death spore burst (1.5 rad)
        if let Some((sx, sy)) = spore_death {
            let r2 = branches::IMPALER_SPORE_RADIUS * branches::IMPALER_SPORE_RADIUS;
            let spore_dmg = (raw_damage * branches::IMPALER_SPORE_DMG_MULT).max(8.0);
            for ci in 0..self.creeps.len() {
                if !self.creeps[ci].alive {
                    continue;
                }
                let dx = self.creeps[ci].x - sx;
                let dy = self.creeps[ci].y - sy;
                if dx * dx + dy * dy <= r2 {
                    let sec = HitMeta {
                        is_secondary: true,
                        ..meta
                    };
                    self.apply_damage_to_creep_with_meta(ci, spore_dmg, 0.35, 1.0, 0.0, sec);
                }
            }
            self.vfx.push(VfxEvent {
                kind: VfxKind::AoERing,
                x: sx,
                y: sy,
                z: 0.10,
                x2: branches::IMPALER_SPORE_RADIUS,
                y2: TowerKind::Ballista as u8 as f32,
                ttl: 0.34,
                max_ttl: 0.34,
            });
        }

        // Resolve secondary alchemy detonation effects outside creep borrow
        if let Some((rk, rx, ry, rz)) = reaction {
            let rx_mult = if relic_on {
                self.modules.relics.reaction_dmg_mult()
            } else {
                1.0
            };
            match rk {
                alchemy::ReactionKind::ScaldingMist => {
                    self.vfx.push(VfxEvent {
                        kind: VfxKind::Burst,
                        x: rx,
                        y: ry,
                        z: rz + 0.50,
                        x2: TowerKind::Frost as u8 as f32,
                        y2: 1.0,
                        ttl: 0.30,
                        max_ttl: 0.30,
                    });
                }
                alchemy::ReactionKind::OverloadShock => {
                    let rad = alchemy::OVERLOAD_RADIUS;
                    let r2 = rad * rad;
                    let shock_dmg = raw_damage
                        * 0.50
                        * rx_mult
                        * if mut_on {
                            mutators::surge_reaction_mult(mutator_id)
                        } else {
                            1.0
                        };
                    let mut stunned_ids: Vec<u32> = Vec::new();
                    for ci in 0..self.creeps.len() {
                        if !self.creeps[ci].alive {
                            continue;
                        }
                        let dx = self.creeps[ci].x - rx;
                        let dy = self.creeps[ci].y - ry;
                        if dx * dx + dy * dy <= r2 {
                            stunned_ids.push(self.creeps[ci].id);
                            let sec_meta = HitMeta {
                                is_secondary: true,
                                ..meta
                            };
                            self.apply_damage_to_creep_with_meta(
                                ci, shock_dmg, 0.50, 1.0, 0.0, sec_meta,
                            );
                        }
                    }
                    for id in stunned_ids {
                        self.modules
                            .alchemy
                            .apply_stun(id, alchemy::STUN_OVERLOAD_DURATION);
                    }
                    self.vfx.push(VfxEvent {
                        kind: VfxKind::AoERing,
                        x: rx,
                        y: ry,
                        z: 0.10,
                        x2: rad,
                        y2: TowerKind::Tesla as u8 as f32,
                        ttl: 0.34,
                        max_ttl: 0.34,
                    });
                }
                alchemy::ReactionKind::WildfireCombustion => {
                    let rad = alchemy::WILDFIRE_RADIUS;
                    let r2 = rad * rad;
                    let fire_dmg = raw_damage
                        * 0.65
                        * rx_mult
                        * if mut_on {
                            mutators::cinder_reaction_mult(mutator_id)
                        } else {
                            1.0
                        };
                    for ci in 0..self.creeps.len() {
                        if !self.creeps[ci].alive {
                            continue;
                        }
                        let dx = self.creeps[ci].x - rx;
                        let dy = self.creeps[ci].y - ry;
                        if dx * dx + dy * dy <= r2 {
                            let sec_meta = HitMeta {
                                is_secondary: true,
                                ..meta
                            };
                            self.apply_damage_to_creep_with_meta(
                                ci, fire_dmg, 0.25, 1.0, 0.0, sec_meta,
                            );
                        }
                    }
                    self.vfx.push(VfxEvent {
                        kind: VfxKind::AoERing,
                        x: rx,
                        y: ry,
                        z: 0.10,
                        x2: rad,
                        y2: TowerKind::Cannon as u8 as f32,
                        ttl: 0.38,
                        max_ttl: 0.38,
                    });
                }
                alchemy::ReactionKind::GroundingCircuit => {
                    self.gold += 3;
                    self.vfx.push(VfxEvent {
                        kind: VfxKind::Burst,
                        x: rx,
                        y: ry,
                        z: rz + 0.45,
                        x2: TowerKind::Ballista as u8 as f32,
                        y2: 2.0,
                        ttl: 0.28,
                        max_ttl: 0.28,
                    });
                }
            }
        }

        if let Some((sx, sy, parent_max_hp)) = split_info {
            let child_hp = (parent_max_hp * 0.22).max(15.0);
            for dx in [-0.14_f32, 0.14_f32] {
                let id = self.next_entity_id;
                self.next_entity_id += 1;
                self.creeps.push(Creep {
                    id,
                    kind: CreepKind::Beetle,
                    x: (sx + dx).clamp(0.5, WORLD_WIDTH - 0.5),
                    y: sy.clamp(0.5, WORLD_HEIGHT - 0.5),
                    z: 0.0,
                    hp: child_hp,
                    max_hp: child_hp,
                    shield: 0.0,
                    max_shield: 0.0,
                    speed: 2.05,
                    armor: 0.0,
                    regen_rate: 0.0,
                    bounty: 2,
                    slow_factor: 1.0,
                    slow_timer: 0.0,
                    heading: std::f32::consts::FRAC_PI_2,
                    is_flying: false,
                    leak_damage: 1,
                    skills: SKILL_NONE,
                    skill_timer: 0.0,
                    visual_scale: 0.62,
                    alive: true,
                });
            }
            self.pending_splits_scratch.clear();
        }
    }

    fn update_vfx(&mut self, dt: f32) {
        for ev in &mut self.vfx {
            ev.ttl -= dt;
        }
        self.vfx.retain(|ev| ev.ttl > 0.0);
    }

    /// Packs the full RenderSnapshot into `self.snapshot_buf` (flat f32 buffer for zero-GC WASM transfer).
    pub fn pack_snapshot(&mut self) -> &[f32] {
        self.snapshot_buf.clear();

        // Header (16 floats)
        self.snapshot_buf.push(self.gold as f32);
        self.snapshot_buf.push(self.lives as f32);
        self.snapshot_buf.push(self.wave as f32);
        self.snapshot_buf.push(self.state as u8 as f32);
        self.snapshot_buf.push(self.faction as u8 as f32);
        self.snapshot_buf.push(self.kills as f32);
        self.snapshot_buf.push(self.score as f32);
        self.snapshot_buf.push(self.flow.average_path_len() as f32);
        self.snapshot_buf.push(self.time_elapsed);
        self.snapshot_buf.push(self.wave_countdown);
        self.snapshot_buf.push(self.towers.len() as f32);
        self.snapshot_buf.push(self.creeps.len() as f32);
        self.snapshot_buf.push(self.projectiles.len() as f32);
        self.snapshot_buf.push(self.vfx.len() as f32);
        self.snapshot_buf.push(self.left_path_len as f32);
        self.snapshot_buf.push(self.right_path_len as f32);

        // Tiles (176 floats)
        for &t in &self.grid.tiles {
            self.snapshot_buf.push(t as f32);
        }

        // Left & right traced paths
        for i in 0..self.left_path_len {
            self.snapshot_buf.push(self.left_path_buf[i] as f32);
        }
        for i in 0..self.right_path_len {
            self.snapshot_buf.push(self.right_path_buf[i] as f32);
        }

        // Towers (TOWER_STRIDE = 11: [id, col, row, kind, visualTier, aim, cdNorm, investedGold, pathA, pathB, pathC])
        for t in &self.towers {
            let eff = compute_effective_stats(t.kind, t.path_tiers);
            let max_cd = 1.0 / (eff.fire_rate * self.faction.fire_rate_mult());
            let cd_norm = (t.cooldown / max_cd).clamp(0.0, 1.0);
            let visual_tier = visual_tier_from_paths(t.path_tiers);
            self.snapshot_buf.push(t.id as f32);
            self.snapshot_buf.push(t.col as f32);
            self.snapshot_buf.push(t.row as f32);
            self.snapshot_buf.push(t.kind as u8 as f32);
            self.snapshot_buf.push(visual_tier as f32);
            self.snapshot_buf.push(t.aim_angle);
            self.snapshot_buf.push(cd_norm);
            self.snapshot_buf.push(t.invested_gold as f32);
            self.snapshot_buf.push(t.path_tiers[0] as f32);
            self.snapshot_buf.push(t.path_tiers[1] as f32);
            self.snapshot_buf.push(t.path_tiers[2] as f32);
        }

        // Creeps (CREEP_STRIDE = 12)
        for c in &self.creeps {
            let shield_norm = if c.max_shield > 0.0 {
                (c.shield / c.max_shield).clamp(0.0, 1.0)
            } else {
                0.0
            };
            self.snapshot_buf.push(c.id as f32);
            self.snapshot_buf.push(c.x);
            self.snapshot_buf.push(c.y);
            self.snapshot_buf.push(c.z);
            self.snapshot_buf.push(c.kind as u8 as f32);
            self.snapshot_buf.push((c.hp / c.max_hp).clamp(0.0, 1.0));
            self.snapshot_buf.push(if c.slow_timer > 0.0 { 1.0 - c.slow_factor } else { 0.0 });
            self.snapshot_buf.push(c.heading);
            self.snapshot_buf.push(if c.is_flying { 1.0 } else { 0.0 });
            self.snapshot_buf.push(shield_norm);
            self.snapshot_buf.push(c.visual_scale);
            self.snapshot_buf.push(c.skills as f32);
        }

        // Projectiles (PROJ_STRIDE = 7)
        for p in &self.projectiles {
            self.snapshot_buf.push(p.x);
            self.snapshot_buf.push(p.y);
            self.snapshot_buf.push(p.z);
            self.snapshot_buf.push(p.kind as u8 as f32);
            self.snapshot_buf.push(p.vx);
            self.snapshot_buf.push(p.vy);
            self.snapshot_buf.push(p.splash_radius);
        }

        // VFX Events (VFX_STRIDE = 7)
        for ev in &self.vfx {
            self.snapshot_buf.push(ev.kind as u8 as f32);
            self.snapshot_buf.push(ev.x);
            self.snapshot_buf.push(ev.y);
            self.snapshot_buf.push(ev.z);
            self.snapshot_buf.push(ev.x2);
            self.snapshot_buf.push(ev.y2);
            self.snapshot_buf.push((ev.ttl / ev.max_ttl).clamp(0.0, 1.0));
        }

        &self.snapshot_buf
    }
}
