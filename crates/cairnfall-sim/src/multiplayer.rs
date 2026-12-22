//! Multiplayer parallel-pass match coordinator (2–4 players, Wintermaul Wars style).
//! Owned by @code-multiplayer-rust.
//!
//! Phase 2 wiring hooks (for @code-modules-core):
//! - In `crates/cairnfall-sim/src/lib.rs`: add `pub mod ai_opponent;` and `pub mod multiplayer;`
//! - In `crates/cairnfall-sim/src/wasm_abi.rs`: instantiate a `thread_local! static MATCH: RefCell<Option<MatchSim>>`
//!   and forward C-ABI exports to `MatchSim::{new, step, send_merc, place_tower, upgrade_tower,
//!   upgrade_branch, fuse_towers, sell_tower, cast_power, start_wave, set_view_player,
//!   pack_view_snapshot, pack_roster}`.

use crate::ai_opponent::{self, AiAction, RivalIntel};
use crate::factions::FactionId;
use crate::sim::{GameSim, GameState};
use crate::towers::{tower_spec, TowerKind};
use crate::waves::{
    CreepKind, SKILL_AURA_HEAL, SKILL_BOSS, SKILL_FROST_WARD, SKILL_HASTE_SURGE,
    SKILL_MAGIC_SHIELD, SKILL_NONE, SKILL_REGEN,
};

pub const MAX_PLAYERS: usize = 4;
pub const ROSTER_HEADER_LEN: usize = 3;
pub const ROSTER_PLAYER_STRIDE: usize = 13;
pub const MERC_COUNT: usize = 7;

const AI_DECISION_INTERVAL: f32 = 0.45;
const MERC_ENTITY_ID_BASE: u32 = 0x4000_0000;

/// Metadata for a Wintermaul Wars mercenary send.
#[derive(Clone, Copy, Debug)]
pub struct MercSpec {
    pub id: u8,
    pub name: &'static str,
    pub creep_kind: CreepKind,
    pub count: u16,
    pub cost: u32,
    pub income: u32,
    pub is_flying: bool,
    pub base_hp: f32,
    pub base_shield: f32,
    pub speed: f32,
    pub armor: f32,
    pub regen_rate: f32,
    pub bounty: u32,
    pub leak_damage: u32,
    pub skills: u16,
    pub visual_scale: f32,
}

/// 7 Wintermaul Wars mercenaries ordered from early-game eco runners to Cairn-Breaker boss send.
pub const MERC_CATALOG: [MercSpec; MERC_COUNT] = [
    MercSpec {
        id: 0,
        name: "Ash-Hound Pack",
        creep_kind: CreepKind::Wolf,
        count: 3,
        cost: 25,
        income: 3,
        is_flying: false,
        base_hp: 54.0,
        base_shield: 0.0,
        speed: 2.35,
        armor: 0.04,
        regen_rate: 0.0,
        bounty: 3,
        leak_damage: 1,
        skills: SKILL_NONE,
        visual_scale: 0.84,
    },
    MercSpec {
        id: 1,
        name: "Rivet-Bulwark",
        creep_kind: CreepKind::Shieldbearer,
        count: 2,
        cost: 45,
        income: 6,
        is_flying: false,
        base_hp: 135.0,
        base_shield: 0.0,
        speed: 1.32,
        armor: 0.45,
        regen_rate: 0.0,
        bounty: 5,
        leak_damage: 1,
        skills: SKILL_NONE,
        visual_scale: 0.98,
    },
    MercSpec {
        id: 2,
        name: "Censer-Bearer",
        creep_kind: CreepKind::Shaman,
        count: 2,
        cost: 65,
        income: 9,
        is_flying: false,
        base_hp: 118.0,
        base_shield: 48.0,
        speed: 1.45,
        armor: 0.14,
        regen_rate: 0.0,
        bounty: 7,
        leak_damage: 1,
        skills: SKILL_AURA_HEAL | SKILL_MAGIC_SHIELD,
        visual_scale: 0.94,
    },
    MercSpec {
        id: 3,
        name: "Kiln-Pinion Air",
        creep_kind: CreepKind::Wyvern,
        count: 2,
        cost: 90,
        income: 13,
        is_flying: true,
        base_hp: 145.0,
        base_shield: 0.0,
        speed: 1.72,
        armor: 0.22,
        regen_rate: 0.0,
        bounty: 9,
        leak_damage: 2,
        skills: SKILL_FROST_WARD,
        visual_scale: 1.08,
    },
    MercSpec {
        id: 4,
        name: "Gargolith",
        creep_kind: CreepKind::Golem,
        count: 1,
        cost: 140,
        income: 21,
        is_flying: false,
        base_hp: 460.0,
        base_shield: 0.0,
        speed: 1.24,
        armor: 0.56,
        regen_rate: 0.008,
        bounty: 14,
        leak_damage: 2,
        skills: SKILL_FROST_WARD,
        visual_scale: 1.20,
    },
    MercSpec {
        id: 5,
        name: "Glass-Harrier",
        creep_kind: CreepKind::Seraph,
        count: 2,
        cost: 200,
        income: 32,
        is_flying: true,
        base_hp: 260.0,
        base_shield: 140.0,
        speed: 1.90,
        armor: 0.24,
        regen_rate: 0.0,
        bounty: 18,
        leak_damage: 2,
        skills: SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE,
        visual_scale: 1.22,
    },
    MercSpec {
        id: 6,
        name: "Cairn-Breaker",
        creep_kind: CreepKind::Overlord,
        count: 1,
        cost: 320,
        income: 52,
        is_flying: false,
        base_hp: 1150.0,
        base_shield: 280.0,
        speed: 1.10,
        armor: 0.36,
        regen_rate: 0.014,
        bounty: 40,
        leak_damage: 5,
        skills: SKILL_BOSS | SKILL_REGEN | SKILL_MAGIC_SHIELD | SKILL_FROST_WARD,
        visual_scale: 1.48,
    },
];

#[inline]
pub fn merc_spec(merc_id: u8) -> Option<&'static MercSpec> {
    MERC_CATALOG.get(merc_id as usize)
}

/// Per-player state inside a parallel-pass multiplayer match.
pub struct PlayerSlot {
    pub id: usize,
    pub sim: GameSim,
    pub is_ai: bool,
    pub ai_style: u8,
    pub income: u32,
    pub mercs_sent: u32,
    pub alive: bool,
    pub ai_timer: f32,
    pub pending_mercs: Vec<u8>,
    last_income_wave: u32,
}

/// Parallel-pass multiplayer match orchestrator supporting 2–4 human/AI players.
pub struct MatchSim {
    pub players: Vec<PlayerSlot>,
    pub module_flags: u32,
    pub view_player: usize,
    pub winner_id: i32,
    pub tick_count: u64,
    pub roster_buf: Vec<f32>,
    next_merc_entity_id: u32,
    merc_spawn_side_toggle: bool,
}

impl MatchSim {
    /// Creates a new 2–4 player match. Each tuple is `(faction_id, is_ai, ai_style)`.
    /// If fewer than 2 entries are provided, pads with an AI architect slot; extra entries beyond
    /// `MAX_PLAYERS` (4) are truncated.
    pub fn new(player_configs: &[(u8, bool, u8)], module_flags: u32) -> Self {
        let mut configs: Vec<(u8, bool, u8)> =
            player_configs.iter().copied().take(MAX_PLAYERS).collect();
        while configs.len() < 2 {
            configs.push((configs.len() as u8 % 4, true, ai_opponent::AI_ARCHITECT));
        }

        let mut players = Vec::with_capacity(configs.len());
        for (idx, (faction_id, is_ai, ai_style)) in configs.into_iter().enumerate() {
            let mut sim = GameSim::new(FactionId::from_u8(faction_id));
            if module_flags != 0 {
                sim.set_module_flags(module_flags);
            }
            players.push(PlayerSlot {
                id: idx,
                sim,
                is_ai,
                ai_style: ai_style.min(ai_opponent::AI_BRUTAL),
                income: 0,
                mercs_sent: 0,
                alive: true,
                // Stagger initial AI timers slightly so multi-AI rooms distribute decisions evenly.
                ai_timer: AI_DECISION_INTERVAL * (0.4 + 0.15 * idx as f32),
                pending_mercs: Vec::new(),
                last_income_wave: 0,
            });
        }

        Self {
            players,
            module_flags,
            view_player: 0,
            winner_id: -1,
            tick_count: 0,
            roster_buf: Vec::with_capacity(ROSTER_HEADER_LEN + MAX_PLAYERS * ROSTER_PLAYER_STRIDE),
            next_merc_entity_id: MERC_ENTITY_ID_BASE,
            merc_spawn_side_toggle: false,
        }
    }

    #[inline]
    pub fn player_count(&self) -> usize {
        self.players.len()
    }

    #[inline]
    pub fn alive_count(&self) -> usize {
        self.players.iter().filter(|p| p.alive).count()
    }

    pub fn set_module_flags(&mut self, flags: u32) {
        self.module_flags = flags;
        for slot in &mut self.players {
            slot.sim.set_module_flags(flags);
        }
    }

    pub fn set_view_player(&mut self, player_idx: usize) -> bool {
        if player_idx >= self.players.len() {
            return false;
        }
        self.view_player = player_idx;
        true
    }

    /// Sends a mercenary pack from `from_player` directly to `to_player`'s North Flues.
    /// Awards `sender.income += merc.income` and increments `sender.mercs_sent`.
    pub fn send_merc(&mut self, from_player: usize, to_player: usize, merc_id: u8) -> bool {
        if self.winner_id >= 0 || from_player == to_player {
            return false;
        }
        if from_player >= self.players.len() || to_player >= self.players.len() {
            return false;
        }
        let Some(spec) = merc_spec(merc_id) else {
            return false;
        };
        if !self.players[from_player].alive || !self.players[to_player].alive {
            return false;
        }
        if self.players[from_player].sim.gold < spec.cost {
            return false;
        }

        self.players[from_player].sim.gold -= spec.cost;
        self.players[from_player].income += spec.income;
        self.players[from_player].mercs_sent += 1;

        Self::spawn_merc_on_sim(
            &mut self.players[to_player].sim,
            spec,
            &mut self.next_merc_entity_id,
            &mut self.merc_spawn_side_toggle,
        );
        true
    }

    /// Spawns a mercenary pack on the target player's North Flues using public `GameSim` fields.
    ///
    /// Scales HP/shield modestly with target wave so mid/late-game sends remain relevant.
    pub fn spawn_merc_on_sim(
        sim: &mut GameSim,
        spec: &MercSpec,
        _entity_id_cursor: &mut u32,
        _side_toggle: &mut bool,
    ) {
        let scale_exp = sim.wave.saturating_sub(1).min(31) as i32;
        let hp_mult = (1.11_f32).powi(scale_exp);
        for _ in 0..spec.count {
            sim.spawn_merc_creep(spec.creep_kind, hp_mult, spec.bounty);
        }
    }

    /// Advances every alive player's pass by `dt`, pays wave-clear income, ticks AI players,
    /// flushes queued mercs, and evaluates victory/elimination conditions.
    pub fn step(&mut self, dt: f32) {
        if !dt.is_finite() || dt <= 0.0 {
            return;
        }
        let dt = dt.clamp(0.0, 0.05);
        self.tick_count = self.tick_count.wrapping_add(1);

        if self.winner_id >= 0 {
            // Keep view VFX draining smoothly post-match.
            if let Some(slot) = self.players.get_mut(self.view_player) {
                slot.sim.step(dt);
            }
            return;
        }

        // 1. Step every alive pass and detect wave-clear transitions for income payouts.
        for slot in &mut self.players {
            if !slot.alive {
                continue;
            }
            let prev_countdown = slot.sim.wave_countdown;
            let prev_state = slot.sim.state;

            slot.sim.step(dt);

            if slot.sim.lives == 0 || slot.sim.state == GameState::Defeat {
                slot.alive = false;
                continue;
            }

            let just_cleared_wave = slot.sim.wave > slot.last_income_wave
                && prev_countdown == 0.0
                && prev_state != GameState::Victory
                && (slot.sim.wave_countdown > 0.0 || slot.sim.state == GameState::Victory);
            if just_cleared_wave {
                slot.sim.gold = slot.sim.gold.saturating_add(slot.income);
                slot.last_income_wave = slot.sim.wave;
            }
        }

        // 2. Drain any deferred per-player merc queues.
        let mut queued_sends: Vec<(usize, usize, u8)> = Vec::new();
        for i in 0..self.players.len() {
            if !self.players[i].alive || self.players[i].pending_mercs.is_empty() {
                continue;
            }
            let pending = std::mem::take(&mut self.players[i].pending_mercs);
            if let Some(target) = self.pick_default_rival(i) {
                for merc_id in pending {
                    queued_sends.push((i, target, merc_id));
                }
            }
        }
        for (from, to, merc_id) in queued_sends {
            self.send_merc(from, to, merc_id);
        }

        // 3. Tick AI slots every 0.45s and execute any resulting merc sends.
        let mut ai_sends: Vec<(usize, usize, u8)> = Vec::new();
        let mut intel_buf: Vec<RivalIntel> = Vec::with_capacity(MAX_PLAYERS);

        for i in 0..self.players.len() {
            if !self.players[i].alive || !self.players[i].is_ai {
                continue;
            }
            self.players[i].ai_timer -= dt;
            if self.players[i].ai_timer > 0.0 {
                continue;
            }
            self.players[i].ai_timer += AI_DECISION_INTERVAL;
            if self.players[i].ai_timer < 0.0 {
                self.players[i].ai_timer = AI_DECISION_INTERVAL;
            }

            intel_buf.clear();
            for j in 0..self.players.len() {
                if j == i || !self.players[j].alive {
                    continue;
                }
                intel_buf.push(Self::build_rival_intel(&self.players[j]));
            }

            let ai_style = self.players[i].ai_style;
            let income = self.players[i].income;
            let mercs_sent = self.players[i].mercs_sent;
            let action = ai_opponent::tick_ai(
                ai_style,
                &mut self.players[i].sim,
                income,
                mercs_sent,
                &intel_buf,
                self.tick_count,
            );

            match action {
                AiAction::SendMerc {
                    target_player,
                    merc_id,
                } => {
                    ai_sends.push((i, target_player, merc_id));
                }
                AiAction::UpgradeBranch { col, row, branch } => {
                    self.players[i].sim.upgrade_tower_branch(col, row, branch);
                }
                AiAction::FuseTowers { c1, r1, c2, r2 } => {
                    self.players[i].sim.fuse_towers(c1, r1, c2, r2);
                }
                AiAction::None => {}
            }
        }

        for (from, to, merc_id) in ai_sends {
            self.send_merc(from, to, merc_id);
        }

        // 4. Evaluate elimination / W32 completion victory.
        self.check_winner();
    }

    fn build_rival_intel(slot: &PlayerSlot) -> RivalIntel {
        let mut anti_air_count = 0usize;
        let mut high_pierce_count = 0usize;
        let bonus_pierce = slot.sim.faction.bonus_armor_pierce();

        for t in &slot.sim.towers {
            let spec = tower_spec(t.kind, t.tier);
            if spec.hits_air {
                anti_air_count += 1;
            }
            if spec.armor_pierce + bonus_pierce >= 0.55 {
                high_pierce_count += 1;
            }
        }

        let avg_path_len = slot.sim.flow.average_path_len();
        let threat_score = slot.sim.score as f32
            + slot.sim.lives as f32 * 40.0
            + slot.sim.towers.len() as f32 * 25.0;

        RivalIntel {
            player_id: slot.id,
            lives: slot.sim.lives,
            wave: slot.sim.wave,
            tower_count: slot.sim.towers.len(),
            anti_air_count,
            high_pierce_count,
            avg_path_len,
            threat_score,
        }
    }

    fn pick_default_rival(&self, from_player: usize) -> Option<usize> {
        self.players
            .iter()
            .filter(|p| p.id != from_player && p.alive)
            .min_by_key(|p| (p.sim.lives, std::cmp::Reverse(p.sim.score)))
            .map(|p| p.id)
    }

    fn check_winner(&mut self) {
        let alive_ids: Vec<usize> = self
            .players
            .iter()
            .filter(|p| p.alive)
            .map(|p| p.id)
            .collect();

        if alive_ids.len() == 1 {
            self.winner_id = alive_ids[0] as i32;
            return;
        }

        if alive_ids.is_empty() {
            if let Some(best) = self.players.iter().max_by_key(|p| {
                (
                    p.sim.wave,
                    p.sim.score,
                    p.sim.lives,
                    p.income,
                    std::cmp::Reverse(p.id),
                )
            }) {
                self.winner_id = best.id as i32;
            }
            return;
        }

        let all_cleared_w32 = alive_ids
            .iter()
            .all(|&id| self.players[id].sim.state == GameState::Victory);
        if all_cleared_w32 {
            if let Some(best) = alive_ids.iter().copied().max_by_key(|&id| {
                let p = &self.players[id];
                (
                    p.sim.score,
                    p.sim.lives,
                    p.sim.kills,
                    p.income,
                    std::cmp::Reverse(p.id),
                )
            }) {
                self.winner_id = best as i32;
            }
        }
    }

    // -----------------------------------------------------------------------
    // Phase 2 C-ABI Action Methods
    // -----------------------------------------------------------------------

    pub fn place_tower(
        &mut self,
        player_idx: usize,
        col: i32,
        row: i32,
        kind: TowerKind,
    ) -> Option<u32> {
        let slot = self.players.get_mut(player_idx)?;
        if !slot.alive || self.winner_id >= 0 {
            return None;
        }
        slot.sim.place_tower(col, row, kind)
    }

    pub fn upgrade_tower(&mut self, player_idx: usize, col: usize, row: usize) -> bool {
        let Some(slot) = self.players.get_mut(player_idx) else {
            return false;
        };
        if !slot.alive || self.winner_id >= 0 {
            return false;
        }
        slot.sim.upgrade_tower(col, row)
    }

    pub fn upgrade_path(
        &mut self,
        player_idx: usize,
        col: usize,
        row: usize,
        path: usize,
    ) -> bool {
        let Some(slot) = self.players.get_mut(player_idx) else {
            return false;
        };
        if !slot.alive || self.winner_id >= 0 {
            return false;
        }
        slot.sim.upgrade_tower_path(col, row, path)
    }

    pub fn upgrade_branch(
        &mut self,
        player_idx: usize,
        col: usize,
        row: usize,
        branch: u8,
    ) -> bool {
        let Some(slot) = self.players.get_mut(player_idx) else {
            return false;
        };
        if !slot.alive || self.winner_id >= 0 {
            return false;
        }
        slot.sim.upgrade_tower_branch(col, row, branch)
    }

    pub fn fuse_towers(
        &mut self,
        player_idx: usize,
        c1: usize,
        r1: usize,
        c2: usize,
        r2: usize,
    ) -> Option<u32> {
        let slot = self.players.get_mut(player_idx)?;
        if !slot.alive || self.winner_id >= 0 {
            return None;
        }
        let cid = slot.sim.fuse_towers(c1, r1, c2, r2);
        (cid > 0).then_some(cid as u32)
    }

    pub fn sell_tower(&mut self, player_idx: usize, col: usize, row: usize) -> Option<u32> {
        let slot = self.players.get_mut(player_idx)?;
        if !slot.alive || self.winner_id >= 0 {
            return None;
        }
        slot.sim.sell_tower(col, row)
    }

    pub fn cast_power(&mut self, player_idx: usize, power_id: u32, col: i32, row: i32) -> bool {
        let Some(slot) = self.players.get_mut(player_idx) else {
            return false;
        };
        if !slot.alive || self.winner_id >= 0 {
            return false;
        }
        slot.sim.cast_power(power_id, col, row)
    }

    pub fn start_wave(&mut self, player_idx: usize) -> bool {
        let Some(slot) = self.players.get_mut(player_idx) else {
            return false;
        };
        if !slot.alive || self.winner_id >= 0 {
            return false;
        }
        slot.sim.start_wave()
    }

    pub fn pack_view_snapshot(&mut self) -> &[f32] {
        let idx = self.view_player.min(self.players.len().saturating_sub(1));
        self.players[idx].sim.pack_snapshot()
    }

    /// Packs the compact multiplayer roster buffer:
    /// - Header (`ROSTER_HEADER_LEN = 3`): `[player_count, view_player, winner_id]`
    /// - Per player (`ROSTER_PLAYER_STRIDE = 13`):
    ///   `[player_id, faction_id, is_ai, ai_style, alive, gold, lives, wave, income, kills, mercs_sent, avg_path_len, score]`
    pub fn pack_roster(&mut self) -> &[f32] {
        self.roster_buf.clear();
        self.roster_buf
            .reserve(ROSTER_HEADER_LEN + self.players.len() * ROSTER_PLAYER_STRIDE);

        self.roster_buf.push(self.players.len() as f32);
        self.roster_buf.push(self.view_player as f32);
        self.roster_buf.push(self.winner_id as f32);

        for slot in &self.players {
            self.roster_buf.push(slot.id as f32);
            self.roster_buf.push(slot.sim.faction as u8 as f32);
            self.roster_buf.push(if slot.is_ai { 1.0 } else { 0.0 });
            self.roster_buf.push(slot.ai_style as f32);
            self.roster_buf.push(if slot.alive { 1.0 } else { 0.0 });
            self.roster_buf.push(slot.sim.gold as f32);
            self.roster_buf.push(slot.sim.lives as f32);
            self.roster_buf.push(slot.sim.wave as f32);
            self.roster_buf.push(slot.income as f32);
            self.roster_buf.push(slot.sim.kills as f32);
            self.roster_buf.push(slot.mercs_sent as f32);
            self.roster_buf.push(slot.sim.flow.average_path_len() as f32);
            self.roster_buf.push(slot.sim.score as f32);
        }

        &self.roster_buf
    }
}
