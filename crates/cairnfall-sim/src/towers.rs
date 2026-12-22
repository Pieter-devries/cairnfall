//! 20 Exclusive Faction Towers (4 Orders x 5, zero overlap) with multi-footprint sizes
//! (`[2,2]` / `[3,3]` nav cells) and BTD6 3-Path Crosspath Upgrades
//! (`4-2-0` rule: 20 x 3 x 4 = 240 handcrafted upgrades).
//! Owned by @code-gameplay.

pub const TOWER_KIND_COUNT: usize = 20;

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TowerArchetype {
    Fast = 0,
    Slow = 1,
    Siege = 2,
    Pierce = 3,
    Signature = 4,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TowerElement {
    Brine = 0, // Order 0: Drowned Oath (Frostborn)
    Surge = 1, // Order 1: Arc-Saints (Stormforge)
    Briar = 2, // Order 2: Briar-Graft (Ironwood)
    Glass = 3, // Order 3: Black-Glass (Voidspire)
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TowerKind {
    // Existing IDs 0..=7 preserved for binary/snapshot compatibility:
    Arrow = 0,         // Briar-Graft Fast:   Crowbow [2x2, 25s]
    Frost = 1,         // Drowned Oath Slow:  Brinewell [2x2, 35s]
    Cannon = 2,        // Arc-Saints Siege:   Slag-Bombard [3x3, 50s]
    Arcane = 3,        // Black-Glass Pierce: Quartz-Lance [2x2, 55s]
    Glacier = 4,       // Drowned Oath Sig:   Tide-Cauldron [3x3, 65s]
    Tesla = 5,         // Arc-Saints Sig:     Arc-Crown [2x2, 70s]
    Ballista = 6,      // Briar-Graft Sig:    Thorn-Scorpion [2x2, 65s]
    Obelisk = 7,       // Black-Glass Sig:    Obsidian Oculum [2x2, 75s]
    // 12 new Order-exclusive towers (8..=19):
    DepthMortar = 8,   // Drowned Oath Siege: Depth-Mortar [3x3, 50s]
    SiphonSpire = 9,   // Drowned Oath Pierce: Siphon-Spire [2x2, 55s]
    SparkRepeater = 10,// Arc-Saints Fast:    Spark-Repeater [2x2, 25s]
    StaticPylon = 11,  // Arc-Saints Slow:    Static-Pylon [2x2, 35s]
    Fulminator = 12,   // Arc-Saints Pierce:  Fulminator [2x2, 55s]
    HarpoonRail = 13,  // Drowned Oath Fast:  Harpoon-Rail [2x2, 25s]
    SporeCenser = 14,  // Briar-Graft Slow:   Spore-Censer [2x2, 35s]
    RootCatapult = 15, // Briar-Graft Siege:  Root-Catapult [3x3, 50s]
    NeedleBough = 16,  // Briar-Graft Pierce: Needle-Bough [2x2, 55s]
    SplinterPrism = 17,// Black-Glass Fast:   Splinter-Prism [2x2, 25s]
    RimeLens = 18,     // Black-Glass Slow:   Rime-Lens [2x2, 35s]
    BasaltLobber = 19, // Black-Glass Siege:  Basalt-Lobber [3x3, 50s]
}

impl TowerKind {
    pub fn from_u8(v: u8) -> Option<Self> {
        match v {
            0 => Some(Self::Arrow),
            1 => Some(Self::Frost),
            2 => Some(Self::Cannon),
            3 => Some(Self::Arcane),
            4 => Some(Self::Glacier),
            5 => Some(Self::Tesla),
            6 => Some(Self::Ballista),
            7 => Some(Self::Obelisk),
            8 => Some(Self::DepthMortar),
            9 => Some(Self::SiphonSpire),
            10 => Some(Self::SparkRepeater),
            11 => Some(Self::StaticPylon),
            12 => Some(Self::Fulminator),
            13 => Some(Self::HarpoonRail),
            14 => Some(Self::SporeCenser),
            15 => Some(Self::RootCatapult),
            16 => Some(Self::NeedleBough),
            17 => Some(Self::SplinterPrism),
            18 => Some(Self::RimeLens),
            19 => Some(Self::BasaltLobber),
            _ => None,
        }
    }

    pub const fn archetype(self) -> TowerArchetype {
        match self {
            Self::Arrow | Self::SparkRepeater | Self::HarpoonRail | Self::SplinterPrism => {
                TowerArchetype::Fast
            }
            Self::Frost | Self::StaticPylon | Self::SporeCenser | Self::RimeLens => {
                TowerArchetype::Slow
            }
            Self::Cannon | Self::DepthMortar | Self::RootCatapult | Self::BasaltLobber => {
                TowerArchetype::Siege
            }
            Self::Arcane | Self::SiphonSpire | Self::Fulminator | Self::NeedleBough => {
                TowerArchetype::Pierce
            }
            Self::Glacier | Self::Tesla | Self::Ballista | Self::Obelisk => {
                TowerArchetype::Signature
            }
        }
    }

    pub const fn element(self) -> TowerElement {
        match self {
            Self::HarpoonRail
            | Self::Frost
            | Self::DepthMortar
            | Self::SiphonSpire
            | Self::Glacier => TowerElement::Brine,
            Self::SparkRepeater
            | Self::StaticPylon
            | Self::Cannon
            | Self::Fulminator
            | Self::Tesla => TowerElement::Surge,
            Self::Arrow
            | Self::SporeCenser
            | Self::RootCatapult
            | Self::NeedleBough
            | Self::Ballista => TowerElement::Briar,
            Self::SplinterPrism
            | Self::RimeLens
            | Self::BasaltLobber
            | Self::Arcane
            | Self::Obelisk => TowerElement::Glass,
        }
    }

    pub const fn is_frost(self) -> bool {
        matches!(
            self,
            Self::Frost
                | Self::Glacier
                | Self::HarpoonRail
                | Self::DepthMortar
                | Self::SiphonSpire
                | Self::RimeLens
        )
    }

    /// Building footprint `[fw, fh]` in fine `0.5`-unit nav cells.
    pub const fn footprint(self) -> (usize, usize) {
        match self {
            Self::Cannon
            | Self::Glacier
            | Self::DepthMortar
            | Self::RootCatapult
            | Self::BasaltLobber => (3, 3),
            _ => (2, 2),
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct TowerTierSpec {
    pub cost: u32,
    pub damage: f32,
    pub fire_rate: f32, // shots per second
    pub range: f32,     // in world units
    pub proj_speed: f32,
    pub splash_radius: f32,
    pub slow_factor: f32,   // e.g. 0.65 means 35% slow
    pub slow_duration: f32, // seconds
    pub chain_targets: u8,
    pub armor_pierce: f32,  // 0.0..=1.0 ignores that fraction of armor
    pub hits_air: bool,
    pub hits_ground: bool,
}

/// Base (0-0-0) tower stats tuned for the spacious 14.0x20.0 world stage.
pub const fn tower_spec(kind: TowerKind, tier: u8) -> TowerTierSpec {
    let t = if tier <= 1 {
        0
    } else if tier == 2 {
        1
    } else {
        2
    };

    match kind {
        // 0: Briar-Graft Fast — Crowbow [2x2]
        TowerKind::Arrow => [
            TowerTierSpec { cost: 25, damage: 15.0, fire_rate: 1.50, range: 4.0, proj_speed: 16.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.10, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 35, damage: 30.0, fire_rate: 1.75, range: 4.4, proj_speed: 18.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.20, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 70, damage: 66.0, fire_rate: 2.10, range: 4.9, proj_speed: 20.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.30, hits_air: true, hits_ground: true },
        ][t],
        // 1: Drowned Oath Slow — Brinewell [2x2]
        TowerKind::Frost => [
            TowerTierSpec { cost: 35, damage: 13.0, fire_rate: 1.00, range: 3.8, proj_speed: 12.0, splash_radius: 1.25, slow_factor: 0.66, slow_duration: 2.4, chain_targets: 0, armor_pierce: 0.25, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 50, damage: 28.0, fire_rate: 1.15, range: 4.2, proj_speed: 13.0, splash_radius: 1.55, slow_factor: 0.56, slow_duration: 3.0, chain_targets: 0, armor_pierce: 0.35, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 95, damage: 58.0, fire_rate: 1.30, range: 4.6, proj_speed: 14.0, splash_radius: 1.85, slow_factor: 0.46, slow_duration: 3.6, chain_targets: 0, armor_pierce: 0.50, hits_air: true, hits_ground: true },
        ][t],
        // 2: Arc-Saints Siege — Slag-Bombard [3x3]
        TowerKind::Cannon => [
            TowerTierSpec { cost: 50, damage: 44.0, fire_rate: 0.65, range: 4.2, proj_speed: 10.5, splash_radius: 1.70, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.15, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 75, damage: 92.0, fire_rate: 0.76, range: 4.6, proj_speed: 11.5, splash_radius: 2.05, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.25, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 135, damage: 195.0, fire_rate: 0.90, range: 5.1, proj_speed: 12.5, splash_radius: 2.40, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.35, hits_air: false, hits_ground: true },
        ][t],
        // 3: Black-Glass Pierce — Quartz-Lance [2x2]
        TowerKind::Arcane => [
            TowerTierSpec { cost: 55, damage: 34.0, fire_rate: 1.08, range: 4.6, proj_speed: 17.5, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.80, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 85, damage: 74.0, fire_rate: 1.24, range: 5.1, proj_speed: 19.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.90, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 155, damage: 164.0, fire_rate: 1.44, range: 5.6, proj_speed: 21.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 1.00, hits_air: true, hits_ground: true },
        ][t],
        // 4: Drowned Oath Signature — Tide-Cauldron [3x3]
        TowerKind::Glacier => [
            TowerTierSpec { cost: 65, damage: 34.0, fire_rate: 0.84, range: 4.2, proj_speed: 12.5, splash_radius: 2.10, slow_factor: 0.54, slow_duration: 3.1, chain_targets: 0, armor_pierce: 0.42, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 100, damage: 76.0, fire_rate: 0.96, range: 4.6, proj_speed: 13.5, splash_radius: 2.45, slow_factor: 0.44, slow_duration: 3.7, chain_targets: 0, armor_pierce: 0.56, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 175, damage: 168.0, fire_rate: 1.12, range: 5.0, proj_speed: 14.5, splash_radius: 2.85, slow_factor: 0.36, slow_duration: 4.4, chain_targets: 0, armor_pierce: 0.72, hits_air: true, hits_ground: true },
        ][t],
        // 5: Arc-Saints Signature — Arc-Crown [2x2]
        TowerKind::Tesla => [
            TowerTierSpec { cost: 70, damage: 30.0, fire_rate: 1.18, range: 4.4, proj_speed: 26.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 3, armor_pierce: 0.52, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 105, damage: 64.0, fire_rate: 1.35, range: 4.8, proj_speed: 28.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 4, armor_pierce: 0.66, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 185, damage: 145.0, fire_rate: 1.54, range: 5.3, proj_speed: 30.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 6, armor_pierce: 0.82, hits_air: true, hits_ground: true },
        ][t],
        // 6: Briar-Graft Signature — Thorn-Scorpion [2x2]
        TowerKind::Ballista => [
            TowerTierSpec { cost: 65, damage: 58.0, fire_rate: 0.82, range: 6.0, proj_speed: 22.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.68, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 95, damage: 132.0, fire_rate: 0.94, range: 6.6, proj_speed: 24.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.82, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 170, damage: 295.0, fire_rate: 1.08, range: 7.4, proj_speed: 26.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.96, hits_air: true, hits_ground: true },
        ][t],
        // 7: Black-Glass Signature — Obsidian Oculum [2x2]
        TowerKind::Obelisk => [
            TowerTierSpec { cost: 75, damage: 44.0, fire_rate: 1.12, range: 4.9, proj_speed: 22.0, splash_radius: 0.95, slow_factor: 0.84, slow_duration: 1.3, chain_targets: 0, armor_pierce: 1.00, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 115, damage: 96.0, fire_rate: 1.28, range: 5.4, proj_speed: 24.0, splash_radius: 1.20, slow_factor: 0.78, slow_duration: 1.6, chain_targets: 0, armor_pierce: 1.00, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 200, damage: 215.0, fire_rate: 1.48, range: 6.1, proj_speed: 26.0, splash_radius: 1.45, slow_factor: 0.72, slow_duration: 2.0, chain_targets: 0, armor_pierce: 1.00, hits_air: true, hits_ground: true },
        ][t],
        // 8: Drowned Oath Siege — Depth-Mortar [3x3] (ground AoE + slow)
        TowerKind::DepthMortar => [
            TowerTierSpec { cost: 50, damage: 38.0, fire_rate: 0.66, range: 4.3, proj_speed: 10.5, splash_radius: 1.75, slow_factor: 0.76, slow_duration: 2.0, chain_targets: 0, armor_pierce: 0.22, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 75, damage: 82.0, fire_rate: 0.78, range: 4.7, proj_speed: 11.5, splash_radius: 2.10, slow_factor: 0.68, slow_duration: 2.5, chain_targets: 0, armor_pierce: 0.32, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 135, damage: 174.0, fire_rate: 0.92, range: 5.2, proj_speed: 12.5, splash_radius: 2.45, slow_factor: 0.60, slow_duration: 3.0, chain_targets: 0, armor_pierce: 0.44, hits_air: false, hits_ground: true },
        ][t],
        // 9: Drowned Oath Pierce — Siphon-Spire [2x2] (air+ground high-pierce water jet)
        TowerKind::SiphonSpire => [
            TowerTierSpec { cost: 55, damage: 32.0, fire_rate: 1.12, range: 4.5, proj_speed: 18.0, splash_radius: 0.0, slow_factor: 0.86, slow_duration: 1.5, chain_targets: 0, armor_pierce: 0.78, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 85, damage: 70.0, fire_rate: 1.28, range: 5.0, proj_speed: 19.5, splash_radius: 0.0, slow_factor: 0.80, slow_duration: 1.9, chain_targets: 0, armor_pierce: 0.88, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 155, damage: 154.0, fire_rate: 1.48, range: 5.5, proj_speed: 21.0, splash_radius: 0.0, slow_factor: 0.74, slow_duration: 2.4, chain_targets: 0, armor_pierce: 0.98, hits_air: true, hits_ground: true },
        ][t],
        // 10: Arc-Saints Fast — Spark-Repeater [2x2] (air+ground, 2-chain mini-arc)
        TowerKind::SparkRepeater => [
            TowerTierSpec { cost: 25, damage: 12.0, fire_rate: 1.45, range: 3.9, proj_speed: 22.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 2, armor_pierce: 0.14, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 35, damage: 25.0, fire_rate: 1.68, range: 4.3, proj_speed: 24.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 2, armor_pierce: 0.24, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 70, damage: 55.0, fire_rate: 1.98, range: 4.8, proj_speed: 26.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 3, armor_pierce: 0.34, hits_air: true, hits_ground: true },
        ][t],
        // 11: Arc-Saints Slow — Static-Pylon [2x2] (air+ground, shock slow+chain)
        TowerKind::StaticPylon => [
            TowerTierSpec { cost: 35, damage: 13.0, fire_rate: 1.04, range: 3.9, proj_speed: 24.0, splash_radius: 0.0, slow_factor: 0.72, slow_duration: 2.0, chain_targets: 2, armor_pierce: 0.25, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 50, damage: 28.0, fire_rate: 1.18, range: 4.3, proj_speed: 25.5, splash_radius: 0.0, slow_factor: 0.62, slow_duration: 2.5, chain_targets: 3, armor_pierce: 0.36, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 95, damage: 58.0, fire_rate: 1.34, range: 4.7, proj_speed: 27.0, splash_radius: 0.0, slow_factor: 0.52, slow_duration: 3.1, chain_targets: 4, armor_pierce: 0.48, hits_air: true, hits_ground: true },
        ][t],
        // 12: Arc-Saints Pierce — Fulminator [2x2] (air+ground high-pierce rail)
        TowerKind::Fulminator => [
            TowerTierSpec { cost: 55, damage: 36.0, fire_rate: 1.02, range: 4.7, proj_speed: 25.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.76, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 85, damage: 78.0, fire_rate: 1.18, range: 5.2, proj_speed: 27.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.88, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 155, damage: 172.0, fire_rate: 1.36, range: 5.7, proj_speed: 29.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.98, hits_air: true, hits_ground: true },
        ][t],
        // 13: Drowned Oath Fast — Harpoon-Rail [2x2] (air+ground, light chill)
        TowerKind::HarpoonRail => [
            TowerTierSpec { cost: 25, damage: 14.0, fire_rate: 1.44, range: 4.0, proj_speed: 17.0, splash_radius: 0.0, slow_factor: 0.86, slow_duration: 1.2, chain_targets: 0, armor_pierce: 0.14, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 35, damage: 29.0, fire_rate: 1.68, range: 4.4, proj_speed: 18.5, splash_radius: 0.0, slow_factor: 0.80, slow_duration: 1.6, chain_targets: 0, armor_pierce: 0.24, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 70, damage: 64.0, fire_rate: 2.00, range: 4.9, proj_speed: 20.5, splash_radius: 0.0, slow_factor: 0.74, slow_duration: 2.0, chain_targets: 0, armor_pierce: 0.34, hits_air: true, hits_ground: true },
        ][t],
        // 14: Briar-Graft Slow — Spore-Censer [2x2] (air+ground, bramble-spore AoE slow)
        TowerKind::SporeCenser => [
            TowerTierSpec { cost: 35, damage: 14.0, fire_rate: 0.96, range: 3.9, proj_speed: 12.5, splash_radius: 1.35, slow_factor: 0.68, slow_duration: 2.3, chain_targets: 0, armor_pierce: 0.28, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 50, damage: 30.0, fire_rate: 1.12, range: 4.3, proj_speed: 13.5, splash_radius: 1.65, slow_factor: 0.58, slow_duration: 2.9, chain_targets: 0, armor_pierce: 0.40, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 95, damage: 62.0, fire_rate: 1.28, range: 4.7, proj_speed: 14.5, splash_radius: 1.95, slow_factor: 0.48, slow_duration: 3.5, chain_targets: 0, armor_pierce: 0.54, hits_air: true, hits_ground: true },
        ][t],
        // 15: Briar-Graft Siege — Root-Catapult [3x3] (ground AoE + slow)
        TowerKind::RootCatapult => [
            TowerTierSpec { cost: 50, damage: 42.0, fire_rate: 0.64, range: 4.3, proj_speed: 11.0, splash_radius: 1.72, slow_factor: 0.78, slow_duration: 1.8, chain_targets: 0, armor_pierce: 0.20, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 75, damage: 88.0, fire_rate: 0.75, range: 4.7, proj_speed: 12.0, splash_radius: 2.08, slow_factor: 0.70, slow_duration: 2.3, chain_targets: 0, armor_pierce: 0.30, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 135, damage: 186.0, fire_rate: 0.88, range: 5.2, proj_speed: 13.0, splash_radius: 2.42, slow_factor: 0.62, slow_duration: 2.8, chain_targets: 0, armor_pierce: 0.42, hits_air: false, hits_ground: true },
        ][t],
        // 16: Briar-Graft Pierce — Needle-Bough [2x2] (air+ground fast high-pierce)
        TowerKind::NeedleBough => [
            TowerTierSpec { cost: 55, damage: 30.0, fire_rate: 1.22, range: 4.8, proj_speed: 20.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.74, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 85, damage: 66.0, fire_rate: 1.40, range: 5.3, proj_speed: 22.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.86, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 155, damage: 148.0, fire_rate: 1.62, range: 5.9, proj_speed: 24.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.96, hits_air: true, hits_ground: true },
        ][t],
        // 17: Black-Glass Fast — Splinter-Prism [2x2] (air+ground long-range pierce)
        TowerKind::SplinterPrism => [
            TowerTierSpec { cost: 25, damage: 14.0, fire_rate: 1.42, range: 4.3, proj_speed: 19.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.24, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 35, damage: 28.0, fire_rate: 1.64, range: 4.7, proj_speed: 21.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.36, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 70, damage: 62.0, fire_rate: 1.94, range: 5.2, proj_speed: 23.0, splash_radius: 0.0, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.48, hits_air: true, hits_ground: true },
        ][t],
        // 18: Black-Glass Slow — Rime-Lens [2x2] (air+ground splash slow+pierce)
        TowerKind::RimeLens => [
            TowerTierSpec { cost: 35, damage: 14.0, fire_rate: 0.98, range: 4.0, proj_speed: 16.0, splash_radius: 1.15, slow_factor: 0.68, slow_duration: 2.2, chain_targets: 0, armor_pierce: 0.48, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 50, damage: 30.0, fire_rate: 1.14, range: 4.4, proj_speed: 17.5, splash_radius: 1.45, slow_factor: 0.58, slow_duration: 2.7, chain_targets: 0, armor_pierce: 0.62, hits_air: true, hits_ground: true },
            TowerTierSpec { cost: 95, damage: 64.0, fire_rate: 1.30, range: 4.9, proj_speed: 19.0, splash_radius: 1.75, slow_factor: 0.48, slow_duration: 3.2, chain_targets: 0, armor_pierce: 0.78, hits_air: true, hits_ground: true },
        ][t],
        // 19: Black-Glass Siege — Basalt-Lobber [3x3] (ground cluster mortar)
        TowerKind::BasaltLobber => [
            TowerTierSpec { cost: 50, damage: 46.0, fire_rate: 0.62, range: 4.4, proj_speed: 11.0, splash_radius: 1.65, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.30, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 75, damage: 96.0, fire_rate: 0.74, range: 4.8, proj_speed: 12.0, splash_radius: 2.00, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.42, hits_air: false, hits_ground: true },
            TowerTierSpec { cost: 135, damage: 204.0, fire_rate: 0.86, range: 5.3, proj_speed: 13.0, splash_radius: 2.35, slow_factor: 1.0, slow_duration: 0.0, chain_targets: 0, armor_pierce: 0.54, hits_air: false, hits_ground: true },
        ][t],
    }
}

// ---------------------------------------------------------------------------
// BTD6 3-Path Crosspath Upgrade System (4-2-0 Rule: 20 x 3 x 4 = 240 Upgrades)
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, Debug)]
pub struct PathUpgradeSpec {
    pub name: &'static str,
    pub desc: &'static str,
    pub cost: u32,
    pub dmg_add: f32,
    pub dmg_mult: f32,
    pub fire_rate_mult: f32,
    pub range_add: f32,
    pub splash_add: f32,
    pub pierce_add: f32,
    pub slow_bonus: f32,
    pub slow_dur_add: f32,
    pub chain_add: u8,
    pub multi_shot_add: u8,
    pub anti_air: bool,
    pub armor_shred: f32,
    pub burn_dps: f32,
    pub stun_dur: f32,
    pub knockback: f32,
    pub bounty_add: u32,
    pub execute_bonus: f32,
    pub shield_mult: f32,
}

const fn upg(
    name: &'static str,
    desc: &'static str,
    cost: u32,
    dmg_add: f32,
    dmg_mult: f32,
    fire_rate_mult: f32,
    range_add: f32,
    splash_add: f32,
    pierce_add: f32,
    slow_bonus: f32,
    slow_dur_add: f32,
    chain_add: u8,
    multi_shot_add: u8,
    anti_air: bool,
    armor_shred: f32,
    burn_dps: f32,
    stun_dur: f32,
    knockback: f32,
    bounty_add: u32,
    execute_bonus: f32,
    shield_mult: f32,
) -> PathUpgradeSpec {
    PathUpgradeSpec {
        name,
        desc,
        cost,
        dmg_add,
        dmg_mult,
        fire_rate_mult,
        range_add,
        splash_add,
        pierce_add,
        slow_bonus,
        slow_dur_add,
        chain_add,
        multi_shot_add,
        anti_air,
        armor_shred,
        burn_dps,
        stun_dur,
        knockback,
        bounty_add,
        execute_bonus,
        shield_mult,
    }
}

/// Enforces the BTD6 `4-2-0` rule:
/// - Max 2 distinct paths may have tier > 0 (3rd path locked once 2 invested).
/// - Max 1 path may exceed tier 2 (primary caps at 4, crosspath caps at 2).
#[inline]
pub const fn can_upgrade_path(path_tiers: [u8; 3], path: usize) -> bool {
    if path >= 3 {
        return false;
    }
    let cur = path_tiers[path];
    if cur >= 4 {
        return false;
    }
    let mut active_paths = 0u8;
    let mut other_high = false;
    let mut i = 0;
    while i < 3 {
        if i != path {
            if path_tiers[i] > 0 {
                active_paths += 1;
            }
            if path_tiers[i] > 2 {
                other_high = true;
            }
        }
        i += 1;
    }
    if cur == 0 && active_paths >= 2 {
        return false;
    }
    if cur >= 2 && other_high {
        return false;
    }
    true
}

#[inline]
pub const fn visual_tier_from_paths(path_tiers: [u8; 3]) -> u8 {
    let mut m = path_tiers[0];
    if path_tiers[1] > m {
        m = path_tiers[1];
    }
    if path_tiers[2] > m {
        m = path_tiers[2];
    }
    1 + m
}

/// All 240 handcrafted path upgrades (`[kind_id 0..20][path 0..3][tier 0..4]`).
pub const PATH_UPGRADES: [[[PathUpgradeSpec; 4]; 3]; TOWER_KIND_COUNT] = [
    // ── 0: Crowbow (Briar-Graft Fast) ─────────────────────────────────────────
    [
        [
            upg("Twin Fletcher", "+1 quarrel per volley", 30, 4.0, 1.0, 1.08, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Barbed Fans", "+10 dmg, +15% pierce", 55, 10.0, 1.0, 1.12, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Triple Flock", "+1 quarrel, +28% speed", 105, 14.0, 1.0, 1.28, 0.0, 0.0, 0.10, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Sky-Reaper Battery", "5-bolt hail, +35% dmg", 185, 22.0, 1.35, 1.25, 0.4, 0.0, 0.20, 0.0, 0.0, 0, 2, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Bodkin Tips", "+12 dmg, +20% pierce", 30, 12.0, 1.0, 1.0, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Serrated Quills", "+12 burn/bleed DPS", 55, 10.0, 1.0, 1.0, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.10, 12.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Hook-Chain Bolt", "Yanks foes back, +40% exec", 100, 26.0, 1.0, 1.05, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.15, 16.0, 0.0, 0.35, 0, 0.40, 0.0),
            upg("Ironwood Executioner", "+65% dmg, shreds armor", 180, 42.0, 1.65, 1.15, 0.3, 0.0, 0.25, 0.0, 0.0, 0, 0, false, 0.25, 22.0, 0.0, 0.45, 0, 0.60, 0.0),
        ],
        [
            upg("Spyglass Sight", "+1.0 range, +10% rate", 28, 3.0, 1.0, 1.10, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Tithe Quarrels", "+1 Shard/kill, +0.6 range", 52, 8.0, 1.0, 1.0, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Wind-Piercer", "+1.1 range, +35% speed", 98, 22.0, 1.0, 1.35, 1.1, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Hawk-Eyed Warden", "+1.4 range, +3s bounty", 175, 46.0, 1.40, 1.25, 1.4, 0.0, 0.25, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 3, 0.25, 0.0),
        ],
    ],
    // ── 1: Brinewell (Drowned Oath Slow) ──────────────────────────────────────
    [
        [
            upg("Cold Brine", "+8% slow, +0.6s dur", 35, 5.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Glacial Snap", "0.25s freeze, +0.35 rad", 60, 12.0, 1.0, 1.05, 0.0, 0.35, 0.10, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.25, 0.0, 0, 0.0, 0.0),
            upg("Permafrost Well", "0.55s freeze, +0.45 rad", 110, 26.0, 1.0, 1.12, 0.3, 0.45, 0.15, 0.10, 0.8, 0, 0, false, 0.0, 0.0, 0.55, 0.0, 0, 0.0, 0.0),
            upg("Absolute Zero", "0.90s freeze nova, +50% dmg", 190, 48.0, 1.50, 1.18, 0.6, 0.65, 0.20, 0.10, 1.2, 0, 0, false, 0.0, 0.0, 0.90, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Caustic Salt", "15% armor shred on hit", 35, 6.0, 1.0, 1.0, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.15, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Brittle Crust", "+30% shield dmg, 25% shred", 62, 14.0, 1.0, 1.08, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.25, 0.0, 0.0, 0.0, 0, 0.0, 0.30),
            upg("Salt-Leech Mire", "+2s kill bounty, 35% shred", 112, 28.0, 1.20, 1.12, 0.2, 0.35, 0.20, 0.0, 0.0, 0, 0, false, 0.35, 14.0, 0.0, 0.0, 2, 0.0, 0.40),
            upg("Acidic Deluge", "50% shred, +60% shield dmg", 195, 52.0, 1.45, 1.22, 0.4, 0.55, 0.25, 0.0, 0.0, 0, 0, false, 0.50, 24.0, 0.0, 0.0, 2, 0.0, 0.60),
        ],
        [
            upg("Wide Nozzle", "+0.8 range, +0.35 splash", 32, 4.0, 1.0, 1.08, 0.8, 0.35, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Brine Surge", "Knockback 0.28u, +18% rate", 58, 10.0, 1.0, 1.18, 0.5, 0.30, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.28, 0, 0.0, 0.0),
            upg("Flash Geyser", "Strong 0.55u knockback", 105, 22.0, 1.18, 1.20, 0.7, 0.45, 0.0, 0.05, 0.4, 0, 0, false, 0.0, 0.0, 0.0, 0.55, 0, 0.0, 0.0),
            upg("Tidal Monsoon", "Massive splash & pushback", 185, 42.0, 1.40, 1.28, 1.0, 0.75, 0.15, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.75, 0, 0.0, 0.0),
        ],
    ],
    // ── 2: Slag-Bombard (Arc-Saints Siege) [3x3] ──────────────────────────────
    [
        [
            upg("Heavy Powder", "+32 dmg, +0.40 splash", 40, 32.0, 1.0, 1.0, 0.0, 0.40, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Cluster Shells", "+48 dmg, +0.55 splash", 72, 48.0, 1.0, 1.08, 0.2, 0.55, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Catapult Mortar", "+85 dmg, 0.3s shell stun", 130, 85.0, 1.25, 1.12, 0.4, 0.65, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.30, 0.0, 0, 0.0, 0.0),
            upg("Caldera Obliterator", "+160 dmg, massive blast", 230, 160.0, 1.55, 1.15, 0.6, 0.90, 0.25, 0.0, 0.0, 0, 0, false, 0.15, 24.0, 0.45, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Slag Pitch", "20 burn DPS on impact", 38, 16.0, 1.0, 1.05, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 20.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Molten Shrapnel", "Shreds 20% armor, +30 burn", 70, 32.0, 1.0, 1.12, 0.0, 0.25, 0.20, 0.0, 0.0, 0, 0, false, 0.20, 30.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Magma Trench", "42 burn DPS, +35% dmg", 128, 56.0, 1.35, 1.15, 0.3, 0.45, 0.25, 0.0, 0.0, 0, 0, false, 0.30, 42.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Pyroclast Core", "65 burn DPS, 45% shred", 220, 110.0, 1.50, 1.22, 0.5, 0.60, 0.35, 0.0, 0.0, 0, 0, false, 0.45, 65.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Flak Fuse", "Unlocks anti-air flak!", 42, 14.0, 1.0, 1.12, 0.5, 0.20, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Fast Breech", "+28% fire rate, +0.6 rng", 72, 24.0, 1.0, 1.28, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Twin-Tube Battery", "Fires 2 shells per volley", 132, 30.0, 1.10, 1.20, 0.5, 0.30, 0.10, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Sky-Breaker Flak", "3 shells, massive AA reach", 225, 58.0, 1.38, 1.30, 1.1, 0.55, 0.20, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.20, 0.0, 0, 0.0, 0.25),
        ],
    ],
    // ── 3: Quartz-Lance (Black-Glass Pierce) ──────────────────────────────────
    [
        [
            upg("Focused Prism", "+28 dmg, +10% pierce", 42, 28.0, 1.0, 1.0, 0.0, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Vitriol Beam", "+48 dmg, +30% execute", 76, 48.0, 1.0, 1.10, 0.3, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.30, 0.0),
            upg("Thermal Lance", "+90 dmg, +40% shield dmg", 135, 90.0, 1.25, 1.18, 0.5, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.20, 0.0, 0.0, 0.0, 0, 0.35, 0.40),
            upg("Sun-Eater Beam", "+180 dmg, true meltdown", 240, 180.0, 1.60, 1.24, 0.8, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.35, 30.0, 0.0, 0.0, 0, 0.55, 0.60),
        ],
        [
            upg("Split Facet", "Refracts to +2 targets", 42, 12.0, 1.0, 1.05, 0.0, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Crystal Echo", "+2 chain, +18% fire rate", 74, 24.0, 1.0, 1.18, 0.2, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Prism Cascade", "+2 chain, +35% dmg", 132, 42.0, 1.35, 1.15, 0.4, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.20),
            upg("Solar Lattice", "+3 chain, rapid prism arc", 230, 82.0, 1.50, 1.28, 0.6, 0.0, 0.10, 0.0, 0.0, 3, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.35),
        ],
        [
            upg("Long Aperture", "+1.0 range, +25% shield", 38, 10.0, 1.0, 1.06, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.25),
            upg("Dispel Flare", "+45% shield, 20% shred", 68, 20.0, 1.0, 1.12, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.20, 0.0, 0.0, 0.0, 0, 0.0, 0.45),
            upg("Shatter Pulse", "0.35s stun, +2s bounty", 125, 42.0, 1.22, 1.15, 0.8, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.30, 0.0, 0.35, 0.0, 2, 0.0, 0.60),
            upg("Astral Regulator", "+1.2 rng, heavy shield break", 215, 78.0, 1.45, 1.25, 1.2, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.45, 0.0, 0.50, 0.0, 3, 0.30, 0.80),
        ],
    ],
    // ── 4: Tide-Cauldron (Drowned Oath Signature) [3x3] ───────────────────────
    [
        [
            upg("Deep Basin", "+0.45 splash, +8% slow", 45, 14.0, 1.0, 1.06, 0.0, 0.45, 0.10, 0.08, 0.5, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Riptide Pull", "+0.45 rad, 0.35u slow knock", 80, 28.0, 1.0, 1.12, 0.3, 0.45, 0.10, 0.06, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.35, 0, 0.0, 0.0),
            upg("Vortex Surge", "+0.60 rad, 0.45s freeze", 142, 58.0, 1.25, 1.15, 0.4, 0.60, 0.15, 0.08, 0.8, 0, 0, false, 0.0, 0.0, 0.45, 0.45, 0, 0.0, 0.0),
            upg("Abyssal Maelstrom", "Massive freeze vortex", 250, 110.0, 1.50, 1.22, 0.7, 0.85, 0.20, 0.08, 1.2, 0, 0, false, 0.0, 0.0, 0.85, 0.65, 0, 0.0, 0.0),
        ],
        [
            upg("Boiling Steam", "22 burn DPS, +20% pierce", 44, 18.0, 1.0, 1.05, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.15, 22.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Scald Plume", "+42 dmg, 30% armor shred", 78, 42.0, 1.0, 1.10, 0.0, 0.30, 0.15, 0.0, 0.0, 0, 0, false, 0.30, 32.0, 0.0, 0.0, 0, 0.0, 0.30),
            upg("Acidic Geyser", "48 burn DPS, +40% dmg", 138, 72.0, 1.40, 1.16, 0.3, 0.40, 0.20, 0.0, 0.0, 0, 0, false, 0.40, 48.0, 0.0, 0.0, 0, 0.0, 0.45),
            upg("Caldera Cauldron", "72 burn DPS, 55% shred", 240, 130.0, 1.55, 1.25, 0.5, 0.60, 0.25, 0.0, 0.0, 0, 0, false, 0.55, 72.0, 0.0, 0.0, 0, 0.0, 0.60),
        ],
        [
            upg("Frost Shards", "+0.8 range, +18% rate", 42, 12.0, 1.0, 1.18, 0.8, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Rime Tithe", "+2 Shards/kill, +0.5 rng", 75, 24.0, 1.0, 1.14, 0.5, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 2, 0.0, 0.0),
            upg("Glacial Execute", "+45% exec vs <40% HP", 135, 50.0, 1.25, 1.20, 0.6, 0.30, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.30, 0.0, 2, 0.45, 0.0),
            upg("Oath-Keeper's Vat", "+3s bounty, 0.6s shatter", 230, 96.0, 1.48, 1.28, 1.0, 0.55, 0.20, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.60, 0.0, 3, 0.65, 0.0),
        ],
    ],
    // ── 5: Arc-Crown (Arc-Saints Signature) ───────────────────────────────────
    [
        [
            upg("Copper Coils", "+2 chain targets, +12 dmg", 45, 12.0, 1.0, 1.05, 0.0, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Forked Arc", "+2 chain, +18% fire rate", 82, 26.0, 1.0, 1.18, 0.2, 0.0, 0.10, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Overload Relay", "+2 chain, +38% dmg", 145, 50.0, 1.38, 1.18, 0.4, 0.0, 0.15, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Tempest Crown", "12-target storm spire", 255, 92.0, 1.60, 1.25, 0.6, 0.0, 0.25, 0.0, 0.0, 3, 0, false, 0.0, 0.0, 0.20, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Arc Disruptor", "+40% dmg vs shields", 42, 14.0, 1.0, 1.05, 0.0, 0.0, 0.12, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.40),
            upg("Stun Pulse", "0.22s stun, +15% shred", 78, 28.0, 1.0, 1.12, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.15, 0.0, 0.22, 0.0, 0, 0.0, 0.40),
            upg("Polarity Reverser", "0.40s stun, knockback", 140, 52.0, 1.25, 1.15, 0.3, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.25, 0.0, 0.40, 0.22, 0, 0.0, 0.60),
            upg("Ion Cataclysm", "Heavy stun & shield melt", 240, 98.0, 1.48, 1.22, 0.5, 0.0, 0.25, 0.0, 0.0, 1, 0, false, 0.40, 0.0, 0.60, 0.35, 0, 0.0, 0.90),
        ],
        [
            upg("Capacitor Bank", "+22% fire rate, +0.6 rng", 40, 8.0, 1.0, 1.22, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Surge Tithe", "+2s bounty, +18% rate", 75, 18.0, 1.0, 1.18, 0.4, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 2, 0.0, 0.0),
            upg("Dynamo Loop", "+30% rate, +0.8 range", 136, 42.0, 1.22, 1.30, 0.8, 0.0, 0.15, 0.0, 0.0, 1, 0, false, 0.0, 0.0, 0.0, 0.0, 2, 0.0, 0.0),
            upg("Perpetual Coil", "Hyper-rate arc torrent", 235, 84.0, 1.45, 1.40, 1.0, 0.0, 0.20, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 3, 0.0, 0.0),
        ],
    ],
    // ── 6: Thorn-Scorpion (Briar-Graft Signature) ─────────────────────────────
    [
        [
            upg("Heavy Limb", "+42 dmg, +10% pierce", 44, 42.0, 1.0, 1.0, 0.4, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Heartseeker", "+78 dmg, +35% execute", 80, 78.0, 1.0, 1.08, 0.6, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.35, 0.0),
            upg("Titanic Harpoon", "+140 dmg, +50% execute", 145, 140.0, 1.28, 1.12, 0.8, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.15, 0.0, 0.25, 0.0, 0, 0.50, 0.0),
            upg("Leviathan Slayer", "+260 dmg, Boss wrecker", 255, 260.0, 1.60, 1.18, 1.2, 0.0, 0.30, 0.0, 0.0, 0, 0, false, 0.30, 0.0, 0.40, 0.0, 0, 0.75, 0.30),
        ],
        [
            upg("Thorn Barbs", "22 burn/poison DPS", 42, 22.0, 1.0, 1.06, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 22.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Spore Pod", "+0.85 splash burst", 76, 36.0, 1.0, 1.10, 0.0, 0.85, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 32.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Bramble Piercer", "+2 chain pierce, 42 DPS", 136, 65.0, 1.28, 1.14, 0.4, 0.45, 0.15, 0.0, 0.0, 2, 0, false, 0.15, 42.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Verdant Plague", "+3 chain, massive spore AoE", 238, 120.0, 1.50, 1.22, 0.6, 0.70, 0.20, 0.0, 0.0, 3, 0, false, 0.25, 65.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Fast Winch", "+26% fire rate", 40, 12.0, 1.0, 1.26, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Twin Bolts", "+1 bolt/volley, +1s bounty", 78, 22.0, 1.0, 1.15, 0.3, 0.0, 0.0, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Rapid Auto-Bow", "+32% rate, +0.9 range", 138, 48.0, 1.20, 1.32, 0.9, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 2, 0.0, 0.0),
            upg("Graft-Harvester", "3-bolt siege gatling", 235, 92.0, 1.42, 1.35, 1.0, 0.0, 0.15, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 3, 0.25, 0.0),
        ],
    ],
    // ── 7: Obsidian Oculum (Black-Glass Signature) ────────────────────────────
    [
        [
            upg("Void Pull", "0.35u knockback, +22 dmg", 48, 22.0, 1.0, 1.06, 0.0, 0.25, 0.0, 0.06, 0.4, 0, 0, false, 0.0, 0.0, 0.0, 0.35, 0, 0.0, 0.0),
            upg("Singularity Lens", "0.60u pull-back, +0.4 rad", 86, 46.0, 1.0, 1.12, 0.4, 0.40, 0.0, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.20, 0.60, 0, 0.0, 0.0),
            upg("Rift Warp", "0.95u warp-back, 0.45s stun", 150, 88.0, 1.32, 1.18, 0.5, 0.50, 0.0, 0.08, 0.8, 0, 0, false, 0.0, 0.0, 0.45, 0.95, 0, 0.0, 0.0),
            upg("Event Horizon", "Huge warp-back & true AoE", 260, 165.0, 1.55, 1.25, 0.8, 0.70, 0.0, 0.10, 1.0, 0, 0, false, 0.0, 0.0, 0.75, 1.35, 0, 0.0, 0.0),
        ],
        [
            upg("Obsidian Tithe", "+2s kill bounty, +18 dmg", 45, 18.0, 1.0, 1.05, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 2, 0.0, 0.0),
            upg("Glass Fracture", "+45% shield, 24 burn DPS", 84, 38.0, 1.0, 1.10, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 24.0, 0.0, 0.0, 2, 0.0, 0.45),
            upg("Void Siphon", "+4s bounty, +42% exec", 148, 72.0, 1.30, 1.18, 0.4, 0.30, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 36.0, 0.0, 0.0, 4, 0.42, 0.55),
            upg("Black-Glass Monarch", "+6s bounty, huge void dmg", 255, 145.0, 1.58, 1.25, 0.7, 0.55, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 52.0, 0.0, 0.0, 6, 0.65, 0.80),
        ],
        [
            upg("Mirror Halo", "+0.9 range, +18% rate", 44, 14.0, 1.0, 1.18, 0.9, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Prism Split", "+2 chain arcs, +0.6 rng", 82, 28.0, 1.0, 1.16, 0.6, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Hyper-Oculum", "+32% rate, +0.9 range", 145, 58.0, 1.25, 1.32, 0.9, 0.0, 0.0, 0.0, 0.0, 1, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Omniscient Eye", "Full-map rapid true beam", 250, 118.0, 1.50, 1.38, 1.5, 0.40, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.25, 0.35),
        ],
    ],
    // ── 8: Depth-Mortar (Drowned Oath Siege) [3x3] ────────────────────────────
    [
        [
            upg("Brine Shells", "+30 dmg, +0.40 splash", 40, 30.0, 1.0, 1.0, 0.0, 0.40, 0.12, 0.06, 0.5, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Tidal Crash", "+46 dmg, +0.55 splash", 72, 46.0, 1.0, 1.08, 0.2, 0.55, 0.12, 0.06, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.30, 0, 0.0, 0.0),
            upg("Abyssal Lob", "+80 dmg, 0.35s shell stun", 130, 80.0, 1.25, 1.12, 0.4, 0.65, 0.16, 0.08, 0.8, 0, 0, false, 0.0, 0.0, 0.35, 0.45, 0, 0.0, 0.0),
            upg("Maelstrom Battery", "+150 dmg, huge chill blast", 230, 150.0, 1.52, 1.16, 0.6, 0.90, 0.25, 0.10, 1.0, 0, 0, false, 0.15, 0.0, 0.55, 0.65, 0, 0.0, 0.0),
        ],
        [
            upg("Salt Charge", "15% shred, +20 dmg", 38, 20.0, 1.0, 1.05, 0.0, 0.0, 0.16, 0.0, 0.0, 0, 0, false, 0.15, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Acid Foam", "25% shred, +30 shield dmg", 70, 34.0, 1.0, 1.12, 0.0, 0.25, 0.20, 0.0, 0.0, 0, 0, false, 0.25, 18.0, 0.0, 0.0, 0, 0.0, 0.30),
            upg("Bilge Deluge", "38% shred, +35% dmg", 128, 58.0, 1.35, 1.16, 0.3, 0.45, 0.25, 0.0, 0.0, 0, 0, false, 0.38, 30.0, 0.0, 0.0, 0, 0.0, 0.45),
            upg("Hadal Corrosion", "52% shred, +65% shield", 220, 108.0, 1.50, 1.22, 0.5, 0.60, 0.35, 0.0, 0.0, 0, 0, false, 0.52, 48.0, 0.0, 0.0, 0, 0.0, 0.65),
        ],
        [
            upg("Sky-Spout Fuse", "Unlocks anti-air flak!", 42, 14.0, 1.0, 1.12, 0.5, 0.20, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Pressure Pump", "+28% fire rate, +0.6 rng", 72, 24.0, 1.0, 1.28, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Twin Spouts", "Fires 2 shells per volley", 132, 30.0, 1.10, 1.20, 0.5, 0.30, 0.10, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Squall Bombard", "3 shells, air-burst chill", 225, 56.0, 1.38, 1.30, 1.1, 0.55, 0.20, 0.06, 0.5, 0, 1, true, 0.0, 0.0, 0.22, 0.0, 0, 0.0, 0.25),
        ],
    ],
    // ── 9: Siphon-Spire (Drowned Oath Pierce) ─────────────────────────────────
    [
        [
            upg("Hydro Cutter", "+26 dmg, +10% pierce", 42, 26.0, 1.0, 1.02, 0.0, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Frost Stream", "+44 dmg, +28% execute", 76, 44.0, 1.0, 1.10, 0.3, 0.0, 0.10, 0.06, 0.5, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.28, 0.0),
            upg("Trench Lance", "+86 dmg, +40% shield dmg", 135, 86.0, 1.25, 1.18, 0.5, 0.0, 0.12, 0.08, 0.6, 0, 0, false, 0.20, 0.0, 0.0, 0.0, 0, 0.35, 0.40),
            upg("Riptide Beam", "+172 dmg, deep armor melt", 240, 172.0, 1.58, 1.24, 0.8, 0.0, 0.15, 0.08, 0.9, 0, 0, false, 0.35, 0.0, 0.30, 0.0, 0, 0.55, 0.60),
        ],
        [
            upg("Forked Jet", "Splits to +2 targets", 42, 12.0, 1.0, 1.05, 0.0, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Mist Cascade", "+2 chain, +18% fire rate", 74, 22.0, 1.0, 1.18, 0.2, 0.0, 0.0, 0.04, 0.4, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Undertow Arc", "+2 chain, +35% dmg", 132, 40.0, 1.35, 1.16, 0.4, 0.0, 0.05, 0.05, 0.4, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.20),
            upg("Siren Conduit", "+3 chain, rapid water arc", 230, 78.0, 1.50, 1.28, 0.6, 0.0, 0.10, 0.06, 0.6, 3, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.35),
        ],
        [
            upg("Deep Sight", "+1.0 range, +25% shield", 38, 10.0, 1.0, 1.06, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.25),
            upg("Salt Tithe", "+2s bounty, 20% shred", 68, 20.0, 1.0, 1.12, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.20, 0.0, 0.0, 0.0, 2, 0.0, 0.40),
            upg("Surge Knock", "0.35u knockback, +0.8 rng", 125, 42.0, 1.22, 1.15, 0.8, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.30, 0.0, 0.25, 0.35, 2, 0.0, 0.55),
            upg("Tide Regulator", "+1.2 rng, heavy shield break", 215, 76.0, 1.45, 1.25, 1.2, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.45, 0.0, 0.45, 0.50, 3, 0.30, 0.75),
        ],
    ],
    // ── 10: Spark-Repeater (Arc-Saints Fast) ──────────────────────────────────
    [
        [
            upg("Twin Spark", "+1 bolt per volley", 30, 4.0, 1.0, 1.08, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Wired Coils", "+1 chain, +15% pierce", 55, 8.0, 1.0, 1.12, 0.0, 0.0, 0.15, 0.0, 0.0, 1, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Voltaic Burst", "+1 bolt, +26% rate", 105, 12.0, 1.0, 1.26, 0.0, 0.0, 0.10, 0.0, 0.0, 1, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Arc-Storm Array", "3-bolt chaining hail", 185, 20.0, 1.35, 1.25, 0.4, 0.0, 0.20, 0.0, 0.0, 2, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Charged Tips", "+10 dmg, +20% pierce", 30, 10.0, 1.0, 1.0, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Static Breaker", "+30% shield, 10% shred", 55, 10.0, 1.0, 1.05, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.10, 0.0, 0.0, 0.0, 0, 0.0, 0.30),
            upg("Jolt Lance", "0.22s stun, +35% exec", 100, 22.0, 1.0, 1.08, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.18, 0.0, 0.22, 0.0, 0, 0.35, 0.45),
            upg("Overvolt Needle", "+60% dmg, shield melt", 180, 38.0, 1.60, 1.16, 0.3, 0.0, 0.25, 0.0, 0.0, 1, 0, false, 0.28, 0.0, 0.35, 0.0, 0, 0.55, 0.65),
        ],
        [
            upg("Coil Antenna", "+1.0 range, +12% rate", 28, 3.0, 1.0, 1.12, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Copper Tithe", "+1s bounty, +0.6 range", 52, 7.0, 1.0, 1.04, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Quick Relay", "+1.0 range, +32% speed", 98, 18.0, 1.0, 1.32, 1.0, 0.0, 0.15, 0.0, 0.0, 1, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Tesla Sentry", "+1.3 range, +3s bounty", 175, 40.0, 1.38, 1.25, 1.3, 0.0, 0.25, 0.0, 0.0, 1, 0, false, 0.0, 0.0, 0.0, 0.0, 3, 0.25, 0.0),
        ],
    ],
    // ── 11: Static-Pylon (Arc-Saints Slow) ────────────────────────────────────
    [
        [
            upg("Static Field", "+8% slow, +0.6s dur", 35, 5.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Arc Lock", "0.25s stun, +1 chain", 60, 12.0, 1.0, 1.06, 0.0, 0.0, 0.10, 0.08, 0.6, 1, 0, false, 0.0, 0.0, 0.25, 0.0, 0, 0.0, 0.0),
            upg("Stasis Coil", "0.52s stun, +1 chain", 110, 26.0, 1.0, 1.12, 0.3, 0.0, 0.15, 0.10, 0.8, 1, 0, false, 0.0, 0.0, 0.52, 0.0, 0, 0.0, 0.0),
            upg("EMP Obelisk", "0.85s chain stun, +50% dmg", 190, 48.0, 1.50, 1.18, 0.6, 0.0, 0.20, 0.10, 1.1, 2, 0, false, 0.0, 0.0, 0.85, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Ozone Shred", "15% armor shred on hit", 35, 6.0, 1.0, 1.0, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.15, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Shield Drain", "+35% shield, 25% shred", 62, 14.0, 1.0, 1.08, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.25, 0.0, 0.0, 0.0, 0, 0.0, 0.35),
            upg("Magnetize", "+2s bounty, 35% shred", 112, 28.0, 1.20, 1.12, 0.2, 0.0, 0.20, 0.0, 0.0, 1, 0, false, 0.35, 0.0, 0.0, 0.0, 2, 0.0, 0.50),
            upg("Sunder Grid", "50% shred, +70% shield", 195, 52.0, 1.45, 1.22, 0.4, 0.0, 0.25, 0.0, 0.0, 2, 0, false, 0.50, 0.0, 0.0, 0.0, 2, 0.0, 0.70),
        ],
        [
            upg("Tall Mast", "+0.8 range, +1 chain", 32, 4.0, 1.0, 1.08, 0.8, 0.0, 0.0, 0.0, 0.0, 1, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Pulse Surge", "0.25u knockback, +18% rate", 58, 10.0, 1.0, 1.18, 0.5, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.25, 0, 0.0, 0.0),
            upg("Repulsor Arc", "0.50u knockback, +1 chain", 105, 22.0, 1.18, 1.20, 0.7, 0.0, 0.0, 0.05, 0.4, 1, 0, false, 0.0, 0.0, 0.0, 0.50, 0, 0.0, 0.0),
            upg("Storm Beacon", "Wide knockback chain web", 185, 42.0, 1.40, 1.28, 1.0, 0.0, 0.15, 0.08, 0.6, 2, 0, false, 0.0, 0.0, 0.0, 0.70, 0, 0.0, 0.0),
        ],
    ],
    // ── 12: Fulminator (Arc-Saints Pierce) ────────────────────────────────────
    [
        [
            upg("Rail Capacitor", "+30 dmg, +10% pierce", 42, 30.0, 1.0, 1.0, 0.0, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Gauss Slug", "+52 dmg, +30% execute", 76, 52.0, 1.0, 1.10, 0.3, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.15, 0.0, 0, 0.30, 0.0),
            upg("Thunder Rail", "+96 dmg, +40% shield", 135, 96.0, 1.25, 1.18, 0.5, 0.0, 0.12, 0.0, 0.0, 0, 0, false, 0.22, 0.0, 0.25, 0.0, 0, 0.38, 0.40),
            upg("Fulminant Core", "+190 dmg, 0.4s stun rail", 240, 190.0, 1.60, 1.24, 0.8, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.38, 0.0, 0.40, 0.0, 0, 0.58, 0.60),
        ],
        [
            upg("Arc Splitter", "Chains to +2 targets", 42, 12.0, 1.0, 1.05, 0.0, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Coil Bounce", "+2 chain, +18% rate", 74, 24.0, 1.0, 1.18, 0.2, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Surge Cascade", "+2 chain, +35% dmg", 132, 44.0, 1.35, 1.15, 0.4, 0.0, 0.0, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.25),
            upg("Ion Stormrail", "+3 chain, rapid arc rail", 230, 84.0, 1.50, 1.28, 0.6, 0.0, 0.10, 0.0, 0.0, 3, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.40),
        ],
        [
            upg("Long Barrel", "+1.0 range, +25% shield", 38, 10.0, 1.0, 1.06, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.25),
            upg("Breaker Shot", "+45% shield, 20% shred", 68, 22.0, 1.0, 1.12, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.20, 0.0, 0.0, 0.0, 0, 0.0, 0.45),
            upg("Bounty Slug", "+2s bounty, 0.35s stun", 125, 44.0, 1.22, 1.15, 0.8, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.30, 0.0, 0.35, 0.0, 2, 0.0, 0.60),
            upg("Saint's Cannon", "+1.2 rng, massive pierce", 215, 80.0, 1.45, 1.25, 1.2, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.45, 0.0, 0.50, 0.0, 3, 0.30, 0.80),
        ],
    ],
    // ── 13: Harpoon-Rail (Drowned Oath Fast) ──────────────────────────────────
    [
        [
            upg("Twin Harpoons", "+1 harpoon per volley", 30, 4.0, 1.0, 1.08, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Barbed Flukes", "+10 dmg, +15% pierce", 55, 10.0, 1.0, 1.12, 0.0, 0.0, 0.15, 0.04, 0.4, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Triple Salvo", "+1 harpoon, +26% speed", 105, 14.0, 1.0, 1.26, 0.0, 0.0, 0.10, 0.04, 0.4, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Whaler's Battery", "5-spear chill volley", 185, 22.0, 1.35, 1.25, 0.4, 0.0, 0.20, 0.06, 0.6, 0, 2, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Rime Barbs", "+10 dmg, +20% pierce", 30, 10.0, 1.0, 1.0, 0.0, 0.0, 0.20, 0.06, 0.5, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Ice Anchors", "0.28u pull, 12% shred", 55, 10.0, 1.0, 1.02, 0.0, 0.0, 0.15, 0.04, 0.4, 0, 0, false, 0.12, 0.0, 0.0, 0.28, 0, 0.0, 0.0),
            upg("Drag Chain", "0.42u pull, +40% exec", 100, 26.0, 1.0, 1.06, 0.0, 0.0, 0.20, 0.04, 0.4, 0, 0, false, 0.18, 0.0, 0.0, 0.42, 0, 0.40, 0.0),
            upg("Kraken Tether", "+65% dmg, heavy yank", 180, 42.0, 1.65, 1.15, 0.3, 0.0, 0.25, 0.06, 0.6, 0, 0, false, 0.28, 0.0, 0.25, 0.58, 0, 0.58, 0.0),
        ],
        [
            upg("Brine Sight", "+1.0 range, +10% rate", 28, 3.0, 1.0, 1.10, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Salvage Lines", "+1s bounty, +0.6 range", 52, 8.0, 1.0, 1.0, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Gale Rail", "+1.1 range, +35% speed", 98, 22.0, 1.0, 1.35, 1.1, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Oath-Rail Warden", "+1.4 range, +3s bounty", 175, 44.0, 1.40, 1.25, 1.4, 0.0, 0.25, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 3, 0.25, 0.0),
        ],
    ],
    // ── 14: Spore-Censer (Briar-Graft Slow) ───────────────────────────────────
    [
        [
            upg("Thick Spores", "+8% slow, +0.6s dur", 35, 5.0, 1.0, 1.0, 0.0, 0.25, 0.0, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Snare Vines", "0.22s root, +0.35 rad", 60, 12.0, 1.0, 1.05, 0.0, 0.35, 0.10, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.22, 0.0, 0, 0.0, 0.0),
            upg("Bramble Bloom", "0.48s root, +0.45 rad", 110, 26.0, 1.0, 1.12, 0.3, 0.45, 0.15, 0.10, 0.8, 0, 0, false, 0.0, 0.0, 0.48, 0.0, 0, 0.0, 0.0),
            upg("Overgrowth Cloud", "0.80s root nova, +50% dmg", 190, 48.0, 1.50, 1.18, 0.6, 0.65, 0.20, 0.10, 1.2, 0, 0, false, 0.0, 0.0, 0.80, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Rot Powder", "15% shred, 12 poison DPS", 35, 6.0, 1.0, 1.0, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.15, 12.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Blight Haze", "25% shred, 22 poison DPS", 62, 14.0, 1.0, 1.08, 0.0, 0.20, 0.15, 0.0, 0.0, 0, 0, false, 0.25, 22.0, 0.0, 0.0, 0, 0.0, 0.25),
            upg("Spore Tax", "+2s bounty, 35% shred", 112, 28.0, 1.20, 1.12, 0.2, 0.35, 0.20, 0.0, 0.0, 0, 0, false, 0.35, 34.0, 0.0, 0.0, 2, 0.0, 0.35),
            upg("Mycelial Plague", "50% shred, heavy poison", 195, 52.0, 1.45, 1.22, 0.4, 0.55, 0.25, 0.0, 0.0, 0, 0, false, 0.50, 52.0, 0.0, 0.0, 2, 0.0, 0.55),
        ],
        [
            upg("Wide Fume", "+0.8 range, +0.35 splash", 32, 4.0, 1.0, 1.08, 0.8, 0.35, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Briar Gust", "0.26u push, +18% rate", 58, 10.0, 1.0, 1.18, 0.5, 0.30, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.26, 0, 0.0, 0.0),
            upg("Gale Censer", "0.52u push, +0.45 splash", 105, 22.0, 1.18, 1.20, 0.7, 0.45, 0.0, 0.05, 0.4, 0, 0, false, 0.0, 0.0, 0.0, 0.52, 0, 0.0, 0.0),
            upg("Forest Tempest", "Massive spore knockback", 185, 42.0, 1.40, 1.28, 1.0, 0.75, 0.15, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.72, 0, 0.0, 0.0),
        ],
    ],
    // ── 15: Root-Catapult (Briar-Graft Siege) [3x3] ───────────────────────────
    [
        [
            upg("Ironwood Rocks", "+32 dmg, +0.40 splash", 40, 32.0, 1.0, 1.0, 0.0, 0.40, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Bramble Pods", "+48 dmg, +0.55 splash", 72, 48.0, 1.0, 1.08, 0.2, 0.55, 0.12, 0.05, 0.5, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Timber Breaker", "+84 dmg, 0.35s root stun", 130, 84.0, 1.25, 1.12, 0.4, 0.65, 0.18, 0.06, 0.6, 0, 0, false, 0.0, 0.0, 0.35, 0.0, 0, 0.0, 0.0),
            upg("Elder Trebuchet", "+158 dmg, massive snare", 230, 158.0, 1.55, 1.15, 0.6, 0.90, 0.25, 0.08, 0.9, 0, 0, false, 0.18, 0.0, 0.55, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Thorn Pitch", "20 poison DPS on impact", 38, 16.0, 1.0, 1.05, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 20.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Sap Shrapnel", "20% shred, +30 poison", 70, 32.0, 1.0, 1.12, 0.0, 0.25, 0.20, 0.0, 0.0, 0, 0, false, 0.20, 30.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Rot Trench", "42 poison DPS, +35% dmg", 128, 56.0, 1.35, 1.15, 0.3, 0.45, 0.25, 0.0, 0.0, 0, 0, false, 0.32, 42.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Plague Heart", "64 poison DPS, 45% shred", 220, 108.0, 1.50, 1.22, 0.5, 0.60, 0.35, 0.0, 0.0, 0, 0, false, 0.45, 64.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Canopy Fuse", "Unlocks anti-air pods!", 42, 14.0, 1.0, 1.12, 0.5, 0.20, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Spring Arm", "+28% fire rate, +0.6 rng", 72, 24.0, 1.0, 1.28, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Twin Slings", "Fires 2 pods per volley", 132, 30.0, 1.10, 1.20, 0.5, 0.30, 0.10, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Briar Flak", "3 pods, sweeping AA reach", 225, 58.0, 1.38, 1.30, 1.1, 0.55, 0.20, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.22, 0.0, 0, 0.0, 0.25),
        ],
    ],
    // ── 16: Needle-Bough (Briar-Graft Pierce) ─────────────────────────────────
    [
        [
            upg("Heartwood Thorns", "+24 dmg, +10% pierce", 42, 24.0, 1.0, 1.04, 0.0, 0.0, 0.10, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Venom Tip", "+42 dmg, +32% execute", 76, 42.0, 1.0, 1.12, 0.3, 0.0, 0.12, 0.0, 0.0, 0, 0, false, 0.0, 16.0, 0.0, 0.0, 0, 0.32, 0.0),
            upg("Graft Lance", "+80 dmg, +40% shield", 135, 80.0, 1.25, 1.20, 0.5, 0.0, 0.12, 0.0, 0.0, 0, 0, false, 0.22, 24.0, 0.0, 0.0, 0, 0.40, 0.40),
            upg("Apex Thorn", "+165 dmg, lethal execute", 240, 165.0, 1.58, 1.26, 0.8, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.35, 36.0, 0.0, 0.0, 0, 0.65, 0.55),
        ],
        [
            upg("Split Needles", "+1 needle per volley", 42, 10.0, 1.0, 1.06, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Bough Echo", "+2 chain, +16% rate", 74, 20.0, 1.0, 1.16, 0.2, 0.0, 0.05, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Briar Cascade", "+2 chain, +35% dmg", 132, 36.0, 1.35, 1.15, 0.4, 0.0, 0.08, 0.0, 0.0, 2, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.20),
            upg("Thorn Lattice", "+3 chain, multi-needle", 230, 72.0, 1.48, 1.26, 0.6, 0.0, 0.12, 0.0, 0.0, 3, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.30),
        ],
        [
            upg("Keen Bark", "+1.0 range, +25% shield", 38, 10.0, 1.0, 1.06, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.25),
            upg("Sap Tithe", "+2s bounty, 20% shred", 68, 18.0, 1.0, 1.14, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.20, 0.0, 0.0, 0.0, 2, 0.0, 0.40),
            upg("Snare Spine", "0.30s stun, +0.8 range", 125, 38.0, 1.22, 1.18, 0.8, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.30, 0.0, 0.30, 0.0, 2, 0.0, 0.55),
            upg("Briar Warden", "+1.2 rng, high-rate pierce", 215, 70.0, 1.45, 1.28, 1.2, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.42, 0.0, 0.45, 0.0, 3, 0.30, 0.70),
        ],
    ],
    // ── 17: Splinter-Prism (Black-Glass Fast) ─────────────────────────────────
    [
        [
            upg("Double Shard", "+1 shard per volley", 30, 4.0, 1.0, 1.08, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Razor Glass", "+10 dmg, +20% pierce", 55, 10.0, 1.0, 1.12, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Mirror Volley", "+1 shard, +28% speed", 105, 14.0, 1.0, 1.28, 0.2, 0.0, 0.15, 0.0, 0.0, 0, 1, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Glass-Hail Spire", "5-shard true pierce hail", 185, 22.0, 1.35, 1.25, 0.5, 0.0, 0.25, 0.0, 0.0, 0, 2, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Void Edge", "+12 dmg, +25% pierce", 30, 12.0, 1.0, 1.0, 0.0, 0.0, 0.25, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Fracture Burn", "+35% shield, 12 burn", 55, 10.0, 1.0, 1.04, 0.0, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.10, 12.0, 0.0, 0.0, 0, 0.0, 0.35),
            upg("Obsidian Fang", "+26 dmg, +40% execute", 100, 26.0, 1.0, 1.06, 0.2, 0.0, 0.20, 0.0, 0.0, 0, 0, false, 0.15, 18.0, 0.0, 0.0, 0, 0.40, 0.45),
            upg("Shatter-Execution", "+65% dmg, true cutter", 180, 42.0, 1.65, 1.15, 0.4, 0.0, 0.25, 0.0, 0.0, 0, 0, false, 0.25, 24.0, 0.0, 0.0, 0, 0.60, 0.65),
        ],
        [
            upg("Clear Optic", "+1.0 range, +10% rate", 28, 3.0, 1.0, 1.10, 1.0, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Glass Tithe", "+1s bounty, +0.6 range", 52, 8.0, 1.0, 1.0, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Horizon Lens", "+1.2 range, +34% rate", 98, 22.0, 1.0, 1.34, 1.2, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 1, 0.0, 0.0),
            upg("Black-Glass Eye", "+1.5 range, +3s bounty", 175, 44.0, 1.40, 1.25, 1.5, 0.0, 0.25, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 3, 0.25, 0.0),
        ],
    ],
    // ── 18: Rime-Lens (Black-Glass Slow) ──────────────────────────────────────
    [
        [
            upg("Frosted Glass", "+8% slow, +0.6s dur", 35, 5.0, 1.0, 1.0, 0.0, 0.0, 0.08, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Cryo Prism", "0.28s freeze, +0.35 rad", 60, 12.0, 1.0, 1.06, 0.0, 0.35, 0.12, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.28, 0.0, 0, 0.0, 0.0),
            upg("Void Winter", "0.58s freeze, +0.45 rad", 110, 26.0, 1.0, 1.12, 0.3, 0.45, 0.16, 0.10, 0.8, 0, 0, false, 0.0, 0.0, 0.58, 0.0, 0, 0.0, 0.0),
            upg("Stillness Lens", "0.95s freeze nova, +50% dmg", 190, 50.0, 1.50, 1.18, 0.6, 0.65, 0.22, 0.10, 1.2, 0, 0, false, 0.0, 0.0, 0.95, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("True Frost", "15% shred, +15% pierce", 35, 6.0, 1.0, 1.0, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.15, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Prism Break", "+35% shield, 25% shred", 62, 15.0, 1.0, 1.08, 0.0, 0.0, 0.15, 0.0, 0.0, 0, 0, false, 0.25, 0.0, 0.0, 0.0, 0, 0.0, 0.35),
            upg("Shatter Tax", "+2s bounty, 35% shred", 112, 30.0, 1.20, 1.12, 0.2, 0.35, 0.20, 0.0, 0.0, 0, 0, false, 0.35, 16.0, 0.0, 0.0, 2, 0.0, 0.48),
            upg("Glass-Rime Ruin", "50% shred, +70% shield", 195, 54.0, 1.46, 1.22, 0.4, 0.55, 0.25, 0.0, 0.0, 0, 0, false, 0.50, 28.0, 0.0, 0.0, 2, 0.0, 0.70),
        ],
        [
            upg("Wide Aperture", "+0.8 range, +0.35 splash", 32, 4.0, 1.0, 1.08, 0.8, 0.35, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Rift Push", "0.30u knockback, +18% rate", 58, 10.0, 1.0, 1.18, 0.5, 0.30, 0.0, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.30, 0, 0.0, 0.0),
            upg("Mirror Gale", "0.58u knockback, +0.45 rad", 105, 22.0, 1.18, 1.20, 0.7, 0.45, 0.0, 0.05, 0.4, 0, 0, false, 0.0, 0.0, 0.0, 0.58, 0, 0.0, 0.0),
            upg("Event Frost", "Massive true-pierce wave", 185, 44.0, 1.40, 1.28, 1.0, 0.75, 0.15, 0.08, 0.6, 0, 0, false, 0.0, 0.0, 0.0, 0.80, 0, 0.0, 0.0),
        ],
    ],
    // ── 19: Basalt-Lobber (Black-Glass Siege) [3x3] ───────────────────────────
    [
        [
            upg("Dense Core", "+34 dmg, +0.40 splash", 40, 34.0, 1.0, 1.0, 0.0, 0.40, 0.12, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Basalt Cluster", "+50 dmg, +0.55 splash", 72, 50.0, 1.0, 1.08, 0.2, 0.55, 0.12, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Glass Meteor", "+90 dmg, 0.32s stun", 130, 90.0, 1.25, 1.12, 0.4, 0.65, 0.16, 0.0, 0.0, 0, 0, false, 0.0, 0.0, 0.32, 0.0, 0, 0.0, 0.0),
            upg("Obsidian Impact", "+170 dmg, huge blast", 230, 170.0, 1.56, 1.15, 0.6, 0.90, 0.24, 0.0, 0.0, 0, 0, false, 0.20, 20.0, 0.48, 0.0, 0, 0.0, 0.0),
        ],
        [
            upg("Glass Shrapnel", "22 burn DPS, +18% pierce", 38, 18.0, 1.0, 1.05, 0.0, 0.0, 0.18, 0.0, 0.0, 0, 0, false, 0.0, 22.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Void Ash", "22% shred, +32 burn", 70, 34.0, 1.0, 1.12, 0.0, 0.25, 0.20, 0.0, 0.0, 0, 0, false, 0.22, 32.0, 0.0, 0.0, 0, 0.0, 0.30),
            upg("Caldera Slag", "44 burn DPS, +35% dmg", 128, 60.0, 1.35, 1.15, 0.3, 0.45, 0.22, 0.0, 0.0, 0, 0, false, 0.32, 44.0, 0.0, 0.0, 0, 0.0, 0.45),
            upg("Vitrified Core", "68 burn DPS, 48% shred", 220, 114.0, 1.52, 1.22, 0.5, 0.60, 0.30, 0.0, 0.0, 0, 0, false, 0.48, 68.0, 0.0, 0.0, 0, 0.0, 0.60),
        ],
        [
            upg("Shard Flak", "Unlocks anti-air flak!", 42, 14.0, 1.0, 1.12, 0.5, 0.20, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Swift Loader", "+28% fire rate, +0.6 rng", 72, 24.0, 1.0, 1.28, 0.6, 0.0, 0.0, 0.0, 0.0, 0, 0, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Dual Crater", "Fires 2 boulders/volley", 132, 32.0, 1.10, 1.20, 0.5, 0.30, 0.10, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0.0),
            upg("Sky-Shatter", "3 boulders, huge AA reach", 225, 60.0, 1.38, 1.30, 1.1, 0.55, 0.20, 0.0, 0.0, 0, 1, true, 0.0, 0.0, 0.22, 0.0, 0, 0.0, 0.25),
        ],
    ],
];

/// Returns the spec for upgrading `kind` along `path` (0..3) to `target_tier` (1..=4).
#[inline]
pub const fn path_upgrade_spec(kind: TowerKind, path: usize, target_tier: u8) -> Option<PathUpgradeSpec> {
    if path >= 3 || target_tier < 1 || target_tier > 4 {
        return None;
    }
    Some(PATH_UPGRADES[kind as usize][path][(target_tier - 1) as usize])
}

/// Aggregated effective tower stats from base (0-0-0) plus all invested crosspath tiers.
#[derive(Clone, Copy, Debug)]
pub struct EffectiveTowerStats {
    pub damage: f32,
    pub fire_rate: f32,
    pub range: f32,
    pub proj_speed: f32,
    pub splash_radius: f32,
    pub slow_factor: f32,
    pub slow_duration: f32,
    pub chain_targets: u8,
    pub armor_pierce: f32,
    pub hits_air: bool,
    pub hits_ground: bool,
    pub multi_shot: u8,
    pub armor_shred: f32,
    pub burn_dps: f32,
    pub stun_dur: f32,
    pub knockback: f32,
    pub bounty_add: u32,
    pub execute_bonus: f32,
    pub shield_mult: f32,
}

pub fn compute_effective_stats(kind: TowerKind, path_tiers: [u8; 3]) -> EffectiveTowerStats {
    let base = tower_spec(kind, 1);
    let mut s = EffectiveTowerStats {
        damage: base.damage,
        fire_rate: base.fire_rate,
        range: base.range,
        proj_speed: base.proj_speed,
        splash_radius: base.splash_radius,
        slow_factor: base.slow_factor,
        slow_duration: base.slow_duration,
        chain_targets: base.chain_targets,
        armor_pierce: base.armor_pierce,
        hits_air: base.hits_air,
        hits_ground: base.hits_ground,
        multi_shot: 1,
        armor_shred: 0.0,
        burn_dps: 0.0,
        stun_dur: 0.0,
        knockback: 0.0,
        bounty_add: 0,
        execute_bonus: 0.0,
        shield_mult: 0.0,
    };

    for path in 0..3 {
        let cap = (path_tiers[path] as usize).min(4);
        for t in 0..cap {
            let u = PATH_UPGRADES[kind as usize][path][t];
            s.damage = (s.damage + u.dmg_add) * u.dmg_mult;
            s.fire_rate *= u.fire_rate_mult;
            s.range += u.range_add;
            s.splash_radius += u.splash_add;
            s.armor_pierce = (s.armor_pierce + u.pierce_add).min(1.0);
            if u.slow_bonus > 0.0 {
                s.slow_factor = (s.slow_factor - u.slow_bonus).max(0.22);
            }
            s.slow_duration += u.slow_dur_add;
            s.chain_targets = s.chain_targets.saturating_add(u.chain_add);
            s.multi_shot = s.multi_shot.saturating_add(u.multi_shot_add);
            if u.anti_air {
                s.hits_air = true;
            }
            if u.armor_shred > s.armor_shred {
                s.armor_shred = u.armor_shred;
            }
            if u.burn_dps > s.burn_dps {
                s.burn_dps = u.burn_dps;
            }
            if u.stun_dur > s.stun_dur {
                s.stun_dur = u.stun_dur;
            }
            if u.knockback > s.knockback {
                s.knockback = u.knockback;
            }
            s.bounty_add = s.bounty_add.saturating_add(u.bounty_add);
            s.execute_bonus += u.execute_bonus;
            s.shield_mult += u.shield_mult;
        }
    }

    s
}
