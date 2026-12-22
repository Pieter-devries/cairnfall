//! 32 curated Cairnfall waves across 4 visual Acts, 16 enemy archetypes, 8 skills, + endless scaling.
//! Owned by @code-gameplay.

pub const CURATED_WAVES: u32 = 32;
pub const CREEP_KIND_COUNT: usize = 16;
pub const MAX_WAVE_GROUPS: usize = 3;

// Deterministic enemy skill bitmask flags (u16, packed into snapshot slot 11).
pub const SKILL_NONE: u16 = 0;
pub const SKILL_REGEN: u16 = 1 << 0; // Osteo-Knit: Continuous HP regeneration
pub const SKILL_FROST_WARD: u16 = 1 << 1; // Kiln-Warmth: 55% resistance to slow penalties
pub const SKILL_MAGIC_SHIELD: u16 = 1 << 2; // Lattice-Shell: Absorptive energy shield damaged before HP
pub const SKILL_SPLITTER: u16 = 1 << 3; // Brood-Burst: Spawns 2 fast Thornweavers on death
pub const SKILL_HASTE_SURGE: u16 = 1 << 4; // Arc-Surge: +45% speed enrage below 50% HP
pub const SKILL_AURA_HEAL: u16 = 1 << 5; // Spore-Mist: Pulses +6% max HP heal to allies within 2.2 cells every 2.5s
pub const SKILL_BOSS: u16 = 1 << 6; // Archon: Boss silhouette crown & high seal damage
pub const SKILL_ENRAGED_ACTIVE: u16 = 1 << 7; // Enraged: Runtime flag set once Arc-Surge triggers

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum CreepKind {
    // Act I — Frontier
    Scout = 0,
    Wolf = 1,
    Beetle = 2,
    Brute = 3,
    // Act II — Warband
    Hawk = 4,
    Shieldbearer = 5,
    Troll = 6,
    Shaman = 7,
    // Act III — Glacial Legion
    Berserker = 8,
    Broodmother = 9,
    Wyvern = 10,
    Golem = 11,
    // Act IV — Cataclysm
    Lich = 12,
    Seraph = 13,
    Dreadnought = 14,
    Overlord = 15,
}

impl CreepKind {
    pub const ALL: [CreepKind; CREEP_KIND_COUNT] = [
        CreepKind::Scout,
        CreepKind::Wolf,
        CreepKind::Beetle,
        CreepKind::Brute,
        CreepKind::Hawk,
        CreepKind::Shieldbearer,
        CreepKind::Troll,
        CreepKind::Shaman,
        CreepKind::Berserker,
        CreepKind::Broodmother,
        CreepKind::Wyvern,
        CreepKind::Golem,
        CreepKind::Lich,
        CreepKind::Seraph,
        CreepKind::Dreadnought,
        CreepKind::Overlord,
    ];

    pub fn from_u8(v: u8) -> Option<Self> {
        match v {
            0 => Some(Self::Scout),
            1 => Some(Self::Wolf),
            2 => Some(Self::Beetle),
            3 => Some(Self::Brute),
            4 => Some(Self::Hawk),
            5 => Some(Self::Shieldbearer),
            6 => Some(Self::Troll),
            7 => Some(Self::Shaman),
            8 => Some(Self::Berserker),
            9 => Some(Self::Broodmother),
            10 => Some(Self::Wyvern),
            11 => Some(Self::Golem),
            12 => Some(Self::Lich),
            13 => Some(Self::Seraph),
            14 => Some(Self::Dreadnought),
            15 => Some(Self::Overlord),
            _ => None,
        }
    }

    pub fn act(self) -> u8 {
        match self as u8 {
            0..=3 => 1,
            4..=7 => 2,
            8..=11 => 3,
            _ => 4,
        }
    }

    pub fn base_scale(self) -> f32 {
        match self {
            // Act I: 0.68..=0.96
            Self::Beetle => 0.68,
            Self::Scout => 0.78,
            Self::Wolf => 0.84,
            Self::Brute => 0.96,
            // Act II: 0.88..=1.04
            Self::Hawk => 0.88,
            Self::Shaman => 0.94,
            Self::Shieldbearer => 0.98,
            Self::Troll => 1.04,
            // Act III: 0.98..=1.18
            Self::Berserker => 0.98,
            Self::Broodmother => 1.06,
            Self::Wyvern => 1.12,
            Self::Golem => 1.18,
            // Act IV: 1.12..=1.48
            Self::Lich => 1.12,
            Self::Seraph => 1.22,
            Self::Dreadnought => 1.32,
            Self::Overlord => 1.48,
        }
    }

    pub fn model_key(self) -> &'static str {
        match self {
            Self::Scout => "creep_scout",
            Self::Wolf => "creep_wolf",
            Self::Beetle => "creep_beetle",
            Self::Brute => "creep_brute",
            Self::Hawk => "creep_hawk",
            Self::Shieldbearer => "creep_shieldbearer",
            Self::Troll => "creep_troll",
            Self::Shaman => "creep_shaman",
            Self::Berserker => "creep_berserker",
            Self::Broodmother => "creep_broodmother",
            Self::Wyvern => "creep_wyvern",
            Self::Golem => "creep_golem",
            Self::Lich => "creep_lich",
            Self::Seraph => "creep_seraph",
            Self::Dreadnought => "creep_dreadnought",
            Self::Overlord => "creep_overlord",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::Scout => "Vespernewt",
            Self::Wolf => "Tallowvulp",
            Self::Beetle => "Thornweaver",
            Self::Brute => "Furnax",
            Self::Hawk => "Cindrel",
            Self::Shieldbearer => "Brakkar",
            Self::Troll => "Osteophyte",
            Self::Shaman => "Mycelis",
            Self::Berserker => "Arcwinder",
            Self::Broodmother => "Siphon Broodmother",
            Self::Wyvern => "Vaporwing",
            Self::Golem => "Gargolith",
            Self::Lich => "Lodegast",
            Self::Seraph => "Fulgoray",
            Self::Dreadnought => "Calciner",
            Self::Overlord => "Archon of Cael-Tor",
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct SpawnGroup {
    pub kind: CreepKind,
    pub count: u16,
    pub hp: f32,
    pub shield: f32,
    pub speed: f32,       // grid cells / sec
    pub armor: f32,       // 0.0..=0.75 damage reduction before armor pierce
    pub regen_rate: f32,  // fraction of max_hp per sec
    pub bounty: u32,
    pub spawn_interval: f32,
    pub is_flying: bool,
    pub leak_damage: u32,
    pub skills: u16,
    pub visual_scale: f32,
}

impl SpawnGroup {
    pub const EMPTY: Self = Self {
        kind: CreepKind::Scout,
        count: 0,
        hp: 1.0,
        shield: 0.0,
        speed: 1.0,
        armor: 0.0,
        regen_rate: 0.0,
        bounty: 0,
        spawn_interval: 1.0,
        is_flying: false,
        leak_damage: 1,
        skills: SKILL_NONE,
        visual_scale: 0.78,
    };

    #[allow(clippy::too_many_arguments)]
    pub const fn new(
        kind: CreepKind,
        count: u16,
        hp: f32,
        shield: f32,
        speed: f32,
        armor: f32,
        regen_rate: f32,
        bounty: u32,
        spawn_interval: f32,
        is_flying: bool,
        leak_damage: u32,
        skills: u16,
        visual_scale: f32,
    ) -> Self {
        Self {
            kind,
            count,
            hp,
            shield,
            speed,
            armor,
            regen_rate,
            bounty,
            spawn_interval,
            is_flying,
            leak_damage,
            skills,
            visual_scale,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct WaveSpec {
    pub wave: u32,
    pub act: u8,
    pub name: &'static str,
    pub player_test: &'static str,
    pub group_count: usize,
    pub groups: [SpawnGroup; MAX_WAVE_GROUPS],
}

impl WaveSpec {
    pub fn active_groups(&self) -> &[SpawnGroup] {
        &self.groups[..self.group_count]
    }

    pub fn total_count(&self) -> u32 {
        self.active_groups().iter().map(|g| g.count as u32).sum()
    }

    pub fn total_bounty(&self) -> u32 {
        self.active_groups()
            .iter()
            .map(|g| g.count as u32 * g.bounty)
            .sum()
    }

    /// Effective HP metric factoring in partial armor mitigation and energy shields.
    pub fn total_ehp(&self) -> f32 {
        self.active_groups()
            .iter()
            .map(|g| (g.count as f32) * (g.hp / (1.0 - g.armor * 0.5) + g.shield))
            .sum()
    }

    pub fn has_flying(&self) -> bool {
        self.active_groups().iter().any(|g| g.is_flying)
    }

    pub fn has_skill(&self, flag: u16) -> bool {
        self.active_groups().iter().any(|g| (g.skills & flag) != 0)
    }

    pub fn max_visual_scale(&self) -> f32 {
        self.active_groups()
            .iter()
            .map(|g| g.visual_scale)
            .fold(0.0_f32, f32::max)
    }
}

fn w1(wave: u32, act: u8, name: &'static str, player_test: &'static str, g0: SpawnGroup) -> WaveSpec {
    WaveSpec {
        wave,
        act,
        name,
        player_test,
        group_count: 1,
        groups: [g0, SpawnGroup::EMPTY, SpawnGroup::EMPTY],
    }
}

fn w2(
    wave: u32,
    act: u8,
    name: &'static str,
    player_test: &'static str,
    g0: SpawnGroup,
    g1: SpawnGroup,
) -> WaveSpec {
    WaveSpec {
        wave,
        act,
        name,
        player_test,
        group_count: 2,
        groups: [g0, g1, SpawnGroup::EMPTY],
    }
}

fn w3(
    wave: u32,
    act: u8,
    name: &'static str,
    player_test: &'static str,
    g0: SpawnGroup,
    g1: SpawnGroup,
    g2: SpawnGroup,
) -> WaveSpec {
    WaveSpec {
        wave,
        act,
        name,
        player_test,
        group_count: 3,
        groups: [g0, g1, g2],
    }
}

#[allow(clippy::too_many_arguments)]
fn grp(
    kind: CreepKind,
    count: u16,
    hp: f32,
    shield: f32,
    speed: f32,
    armor: f32,
    regen_rate: f32,
    bounty: u32,
    spawn_interval: f32,
    is_flying: bool,
    leak_damage: u32,
    skills: u16,
    scale_override: Option<f32>,
) -> SpawnGroup {
    SpawnGroup::new(
        kind,
        count,
        hp,
        shield,
        speed,
        armor,
        regen_rate,
        bounty,
        spawn_interval,
        is_flying,
        leak_damage,
        skills,
        scale_override.unwrap_or_else(|| kind.base_scale()),
    )
}

pub fn wave_spec(wave: u32) -> WaveSpec {
    let w = wave.max(1);
    if w <= CURATED_WAVES {
        // Smooth geometric progression across 32 curated waves (~1.165x/wave base, tightened for real mazing tension).
        let b = 42.5 * (1.165_f32).powi((w - 1) as i32);
        let bn = 4 + (w / 3);
        match w {
            // ── Act I: The Rim Watch (Waves 1-8) ────────────────────────────────────
            1 => w1(1, 1, "Vespernewt Drift", "Basic placement & opening maze",
                grp(CreepKind::Scout, 10, 49.0, 0.0, 1.62, 0.00, 0.0, 4, 0.71, false, 1, SKILL_NONE, None)),
            2 => w1(2, 1, "Newt Column", "Maze extension & dual-flue coverage",
                grp(CreepKind::Scout, 15, 67.0, 0.0, 1.68, 0.05, 0.0, 4, 0.63, false, 1, SKILL_NONE, None)),
            3 => w1(3, 1, "Tallowvulp Pack", "Fast speed & corner-turn response",
                grp(CreepKind::Wolf, 15, 62.0, 0.0, 2.52, 0.00, 0.0, 5, 0.51, false, 1, SKILL_NONE, None)),
            4 => w1(4, 1, "Furnax March", "Early armor mitigation check",
                grp(CreepKind::Brute, 11, 124.0, 0.0, 1.33, 0.32, 0.0, 7, 0.77, false, 1, SKILL_NONE, None)),
            5 => w1(5, 1, "Thornweaver Swarm", "Early AoE splash & cadence check",
                grp(CreepKind::Beetle, 26, 44.0, 0.0, 1.92, 0.00, 0.0, 3, 0.27, false, 1, SKILL_NONE, None)),
            6 => w2(6, 1, "Furnax & Vulp", "Mixed-speed tank front + runner flank",
                grp(CreepKind::Brute, 7, 152.0, 0.0, 1.33, 0.30, 0.0, 8, 0.77, false, 1, SKILL_NONE, None),
                grp(CreepKind::Wolf, 14, 80.0, 0.0, 2.48, 0.05, 0.0, 5, 0.44, false, 1, SKILL_NONE, None)),
            7 => w1(7, 1, "Cindrel Updraft", "First airborne wave: anti-air coverage check",
                grp(CreepKind::Hawk, 13, 106.0, 0.0, 1.78, 0.10, 0.0, 7, 0.69, true, 1, SKILL_NONE, None)),
            8 => w2(8, 1, "Archon of the North Flue", "Act I boss DPS + regen + escort check",
                grp(CreepKind::Overlord, 1, 676.0, 0.0, 1.10, 0.22, 0.012, 55, 1.50, false, 5, SKILL_BOSS | SKILL_REGEN, Some(1.22)),
                grp(CreepKind::Scout, 10, 94.0, 0.0, 1.72, 0.05, 0.0, 5, 0.54, false, 1, SKILL_NONE, None)),

            // ── Act II: The Rusted Levy (Waves 9-16) ────────────────────────────────
            9 => w1(9, 2, "Brakkar Line", "Heavy armor: rewards pierce towers",
                grp(CreepKind::Shieldbearer, 14, b * 1.12, 0.0, 1.28, 0.45, 0.0, bn + 2, 0.70, false, 1, SKILL_NONE, None)),
            10 => w1(10, 2, "Osteophyte March", "Regen column: punishes weak chip damage",
                grp(CreepKind::Troll, 12, b * 1.22, 0.0, 1.32, 0.18, 0.025, bn + 2, 0.72, false, 1, SKILL_REGEN, None)),
            11 => w2(11, 2, "Tallowvulp & Arcwinder", "Fast pack + Arc-Surge breakers",
                grp(CreepKind::Wolf, 16, b * 0.62, 0.0, 2.50, 0.05, 0.0, bn, 0.42, false, 1, SKILL_NONE, None),
                grp(CreepKind::Berserker, 6, b * 0.90, 0.0, 1.85, 0.10, 0.0, bn + 2, 0.58, false, 1, SKILL_HASTE_SURGE, None)),
            12 => w2(12, 2, "The Mycelis Column", "Shielded Brakkar tanks backed by Mycelis healers",
                grp(CreepKind::Shieldbearer, 8, b * 1.10, 0.0, 1.30, 0.42, 0.0, bn + 2, 0.68, false, 1, SKILL_NONE, None),
                grp(CreepKind::Shaman, 6, b * 0.85, b * 0.35, 1.42, 0.12, 0.0, bn + 3, 0.85, false, 1, SKILL_AURA_HEAL | SKILL_MAGIC_SHIELD, None)),
            13 => w2(13, 2, "Vaporwing Sweep", "Upgraded anti-air vs slow-resistant Vaporwings",
                grp(CreepKind::Hawk, 14, b * 0.70, 0.0, 1.85, 0.12, 0.0, bn + 1, 0.56, true, 1, SKILL_NONE, None),
                grp(CreepKind::Wyvern, 4, b * 1.35, 0.0, 1.55, 0.22, 0.0, bn + 4, 0.95, true, 2, SKILL_FROST_WARD, Some(1.02))),
            14 => w2(14, 2, "Siphon Brood Spill", "Siphon Broodmothers: sustained post-kill AoE",
                grp(CreepKind::Beetle, 28, b * 0.34, 0.0, 1.95, 0.05, 0.0, 3, 0.24, false, 1, SKILL_NONE, None),
                grp(CreepKind::Broodmother, 4, b * 1.18, 0.0, 1.38, 0.16, 0.0, bn + 4, 0.90, false, 2, SKILL_SPLITTER, Some(1.02))),
            15 => w1(15, 2, "Arcwinder Charge", "Arc-Surge burst check: finish wounded targets",
                grp(CreepKind::Berserker, 16, b * 0.88, 0.0, 1.92, 0.14, 0.0, bn + 2, 0.48, false, 1, SKILL_HASTE_SURGE, None)),
            16 => w2(16, 2, "Twin Archons & Mycelis", "Act II boss duo guarded by Mycelis healers",
                grp(CreepKind::Overlord, 2, b * 3.10, 0.0, 1.10, 0.30, 0.014, 68, 2.20, false, 5, SKILL_BOSS | SKILL_REGEN, Some(1.34)),
                grp(CreepKind::Shaman, 4, b * 0.82, b * 0.38, 1.45, 0.12, 0.0, bn + 3, 0.95, false, 1, SKILL_AURA_HEAL | SKILL_MAGIC_SHIELD, None)),

            // ── Act III: The Kiln March (Waves 17-24) ───────────────────────────────
            17 => w1(17, 3, "Gargolith Column", "Kiln-Warmth + 55% armor: counters pure slow",
                grp(CreepKind::Golem, 14, b * 1.26, 0.0, 1.25, 0.55, 0.0, bn + 4, 0.72, false, 2, SKILL_FROST_WARD, None)),
            18 => w2(18, 3, "Siphon Hatching", "Heavy Siphon Broodmother deluge: extreme AoE test",
                grp(CreepKind::Broodmother, 10, b * 1.05, 0.0, 1.42, 0.18, 0.0, bn + 4, 0.68, false, 2, SKILL_SPLITTER, None),
                grp(CreepKind::Beetle, 16, b * 0.36, 0.0, 2.08, 0.08, 0.0, 4, 0.24, false, 1, SKILL_NONE, None)),
            19 => w1(19, 3, "Vaporwing Squadron", "Slow-resistant armored airborne squadron",
                grp(CreepKind::Wyvern, 14, b * 1.02, 0.0, 1.78, 0.25, 0.0, bn + 4, 0.62, true, 2, SKILL_FROST_WARD, None)),
            20 => w2(20, 3, "Brakkar & Lodegast", "High-armor front + shielded Lodegast binders",
                grp(CreepKind::Shieldbearer, 12, b * 1.08, 0.0, 1.34, 0.50, 0.0, bn + 3, 0.58, false, 1, SKILL_NONE, None),
                grp(CreepKind::Lich, 6, b * 0.88, b * 0.52, 1.46, 0.20, 0.0, bn + 5, 0.82, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None)),
            21 => w2(21, 3, "Gargolith & Arcwinder", "Kiln-Warmth gargoliths + enraged Arcwinders",
                grp(CreepKind::Golem, 8, b * 1.24, 0.0, 1.28, 0.52, 0.0, bn + 4, 0.78, false, 2, SKILL_FROST_WARD, None),
                grp(CreepKind::Berserker, 16, b * 0.68, 0.0, 2.02, 0.16, 0.0, bn + 2, 0.42, false, 1, SKILL_HASTE_SURGE, None)),
            22 => w2(22, 3, "Mended Siphon Brood", "Healed splitters: sustain + burst AoE check",
                grp(CreepKind::Broodmother, 12, b * 0.96, 0.0, 1.44, 0.20, 0.0, bn + 4, 0.62, false, 2, SKILL_SPLITTER, None),
                grp(CreepKind::Shaman, 6, b * 0.82, b * 0.40, 1.48, 0.15, 0.0, bn + 4, 0.82, false, 1, SKILL_AURA_HEAL | SKILL_MAGIC_SHIELD, None)),
            23 => w2(23, 3, "Gargolith & Vaporwing", "Simultaneous armored ground + airborne assault",
                grp(CreepKind::Golem, 10, b * 1.15, 0.0, 1.28, 0.54, 0.0, bn + 4, 0.72, false, 2, SKILL_FROST_WARD, None),
                grp(CreepKind::Wyvern, 10, b * 0.92, 0.0, 1.82, 0.24, 0.0, bn + 4, 0.65, true, 2, SKILL_FROST_WARD, None)),
            24 => w2(24, 3, "Cael-Tor Collapse", "Act III twin Archons with Vaporwing air escort",
                grp(CreepKind::Overlord, 2, b * 3.15, b * 0.85, 1.12, 0.36, 0.014, 92, 2.20, false, 6, SKILL_BOSS | SKILL_REGEN | SKILL_FROST_WARD, Some(1.44)),
                grp(CreepKind::Wyvern, 8, b * 0.84, 0.0, 1.84, 0.22, 0.0, bn + 4, 0.72, true, 2, SKILL_FROST_WARD, None)),

            // ── Act IV: The Cairnfall (Waves 25-32) ─────────────────────────────────
            25 => w1(25, 4, "Fulgoray Wing", "Shielded enraged flyers: peak burst anti-air",
                grp(CreepKind::Seraph, 12, b * 0.82, b * 0.46, 1.86, 0.24, 0.0, bn + 5, 0.60, true, 2, SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE, None)),
            26 => w2(26, 4, "Calciner & Lodegast", "65% armor regen Calciners + Mycelis-aura Lodegasts",
                grp(CreepKind::Dreadnought, 10, b * 1.20, 0.0, 1.24, 0.65, 0.022, bn + 6, 0.76, false, 2, SKILL_REGEN, None),
                grp(CreepKind::Lich, 6, b * 0.76, b * 0.48, 1.48, 0.22, 0.0, bn + 5, 0.84, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None)),
            27 => w2(27, 4, "Brood & Surge Deluge", "Dense Siphon Broodmother + Arcwinder deluge",
                grp(CreepKind::Broodmother, 16, b * 0.76, 0.0, 1.48, 0.24, 0.0, bn + 4, 0.50, false, 2, SKILL_SPLITTER, None),
                grp(CreepKind::Berserker, 14, b * 0.60, 0.0, 2.08, 0.18, 0.0, bn + 3, 0.42, false, 1, SKILL_HASTE_SURGE, None)),
            28 => w1(28, 4, "Calciner Phalanx", "Endgame armor check: 68% armor + Kiln-Warmth + regen",
                grp(CreepKind::Dreadnought, 14, b * 1.18, 0.0, 1.26, 0.68, 0.020, bn + 7, 0.68, false, 3, SKILL_FROST_WARD | SKILL_REGEN, None)),
            29 => w2(29, 4, "Lodegast Procession", "Shielded mixed arms: ground heal + Fulgoray strike",
                grp(CreepKind::Lich, 12, b * 0.78, b * 0.52, 1.50, 0.24, 0.0, bn + 5, 0.62, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None),
                grp(CreepKind::Seraph, 10, b * 0.72, b * 0.42, 1.90, 0.22, 0.0, bn + 5, 0.65, true, 2, SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE, None)),
            30 => w2(30, 4, "Fulgoray Sky", "Peak anti-air exam: shielded Fulgorays + Vaporwings",
                grp(CreepKind::Seraph, 18, b * 0.66, b * 0.40, 1.92, 0.24, 0.0, bn + 5, 0.48, true, 2, SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE, None),
                grp(CreepKind::Wyvern, 10, b * 0.78, 0.0, 1.88, 0.28, 0.0, bn + 4, 0.60, true, 2, SKILL_FROST_WARD, None)),
            31 => w3(31, 4, "Vanguard of Cael-Tor", "Full ground skill gauntlet before the Archons",
                grp(CreepKind::Dreadnought, 10, b * 1.02, 0.0, 1.26, 0.62, 0.018, bn + 6, 0.72, false, 2, SKILL_REGEN | SKILL_FROST_WARD, None),
                grp(CreepKind::Lich, 8, b * 0.70, b * 0.44, 1.50, 0.22, 0.0, bn + 5, 0.74, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None),
                grp(CreepKind::Broodmother, 8, b * 0.72, 0.0, 1.48, 0.22, 0.0, bn + 4, 0.66, false, 2, SKILL_SPLITTER, None)),
            _ => w3(32, 4, "Archon of Cael-Tor", "Final mastery exam: triple Archons + Fulgoray & Lodegast",
                grp(CreepKind::Overlord, 3, b * 3.18, b * 1.18, 1.15, 0.42, 0.016, 150, 2.00, false, 8,
                    SKILL_BOSS | SKILL_MAGIC_SHIELD | SKILL_REGEN | SKILL_FROST_WARD | SKILL_HASTE_SURGE, Some(1.60)),
                grp(CreepKind::Seraph, 6, b * 0.62, b * 0.36, 1.92, 0.24, 0.0, bn + 5, 0.85, true, 2, SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE, None),
                grp(CreepKind::Lich, 4, b * 0.68, b * 0.42, 1.48, 0.22, 0.0, bn + 5, 1.05, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None)),
        }
    } else {
        // Endless Cataclysm scaling beyond Wave 32.
        let extra = (w - CURATED_WAVES) as i32;
        let b = 42.5 * (1.165_f32).powi(31) * (1.22_f32).powi(extra);
        let bn = 16 + (w / 4);
        match w % 5 {
            0 => w2(w, 4, "Endless Sovereign", "Endless boss + shielded seraph escort",
                grp(CreepKind::Overlord, 3 + ((w - 32) / 10) as u16, b * 2.65, b * 0.95, 1.18, 0.46, 0.018, 175, 1.85, false, 8,
                    SKILL_BOSS | SKILL_MAGIC_SHIELD | SKILL_REGEN | SKILL_FROST_WARD | SKILL_HASTE_SURGE, Some(1.64)),
                grp(CreepKind::Seraph, 8, b * 0.68, b * 0.40, 1.95, 0.26, 0.0, bn, 0.72, true, 2, SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE, None)),
            1 => w2(w, 4, "Endless Juggernauts", "Endless ultra-armor regen wall",
                grp(CreepKind::Dreadnought, 16, b * 1.18, 0.0, 1.28, 0.70, 0.024, bn + 4, 0.62, false, 3, SKILL_FROST_WARD | SKILL_REGEN, None),
                grp(CreepKind::Lich, 6, b * 0.78, b * 0.50, 1.52, 0.24, 0.0, bn + 2, 0.80, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None)),
            2 => w1(w, 4, "Endless Skyfire", "Endless shielded air deluge",
                grp(CreepKind::Seraph, 22, b * 0.72, b * 0.44, 1.96, 0.26, 0.0, bn + 2, 0.46, true, 2, SKILL_MAGIC_SHIELD | SKILL_HASTE_SURGE | SKILL_FROST_WARD, None)),
            3 => w2(w, 4, "Endless Fracture", "Endless splitter & berserker flood",
                grp(CreepKind::Broodmother, 18, b * 0.78, 0.0, 1.52, 0.26, 0.0, bn, 0.48, false, 2, SKILL_SPLITTER, None),
                grp(CreepKind::Berserker, 16, b * 0.62, 0.0, 2.12, 0.20, 0.0, bn - 2, 0.40, false, 1, SKILL_HASTE_SURGE, None)),
            _ => w2(w, 4, "Endless Phalanx", "Endless mixed healer + frost-ward tanks",
                grp(CreepKind::Golem, 14, b * 1.12, 0.0, 1.32, 0.60, 0.0, bn + 2, 0.64, false, 2, SKILL_FROST_WARD, None),
                grp(CreepKind::Lich, 10, b * 0.78, b * 0.50, 1.54, 0.24, 0.0, bn + 2, 0.70, false, 2, SKILL_MAGIC_SHIELD | SKILL_AURA_HEAL, None)),
        }
    }
}
