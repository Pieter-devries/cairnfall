//! Rim Orders (factions) and exclusive 5-tower rosters (4 Orders x 5 = 20 unique towers).
//! Owned by @code-gameplay.

use crate::towers::TowerKind;

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FactionId {
    Frostborn = 0,  // Drowned Oath (Brine)
    Stormforge = 1, // Arc-Saints (Surge)
    Ironwood = 2,   // Briar-Graft (Briar)
    Voidspire = 3,  // Black-Glass (Glass)
}

impl FactionId {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => FactionId::Stormforge,
            2 => FactionId::Ironwood,
            3 => FactionId::Voidspire,
            _ => FactionId::Frostborn,
        }
    }

    pub const fn fast_tower(self) -> TowerKind {
        match self {
            FactionId::Frostborn => TowerKind::HarpoonRail,
            FactionId::Stormforge => TowerKind::SparkRepeater,
            FactionId::Ironwood => TowerKind::Arrow,
            FactionId::Voidspire => TowerKind::SplinterPrism,
        }
    }

    pub const fn slow_tower(self) -> TowerKind {
        match self {
            FactionId::Frostborn => TowerKind::Frost,
            FactionId::Stormforge => TowerKind::StaticPylon,
            FactionId::Ironwood => TowerKind::SporeCenser,
            FactionId::Voidspire => TowerKind::RimeLens,
        }
    }

    pub const fn siege_tower(self) -> TowerKind {
        match self {
            FactionId::Frostborn => TowerKind::DepthMortar,
            FactionId::Stormforge => TowerKind::Cannon,
            FactionId::Ironwood => TowerKind::RootCatapult,
            FactionId::Voidspire => TowerKind::BasaltLobber,
        }
    }

    pub const fn pierce_tower(self) -> TowerKind {
        match self {
            FactionId::Frostborn => TowerKind::SiphonSpire,
            FactionId::Stormforge => TowerKind::Fulminator,
            FactionId::Ironwood => TowerKind::NeedleBough,
            FactionId::Voidspire => TowerKind::Arcane,
        }
    }

    pub const fn signature_tower(self) -> TowerKind {
        match self {
            FactionId::Frostborn => TowerKind::Glacier,
            FactionId::Stormforge => TowerKind::Tesla,
            FactionId::Ironwood => TowerKind::Ballista,
            FactionId::Voidspire => TowerKind::Obelisk,
        }
    }

    /// Returns this Order's 5 exclusive towers in dock slot order `[Fast, Slow, Siege, Pierce, Signature]`.
    pub const fn roster(self) -> [TowerKind; 5] {
        [
            self.fast_tower(),
            self.slow_tower(),
            self.siege_tower(),
            self.pierce_tower(),
            self.signature_tower(),
        ]
    }

    pub const fn sell_refund_rate(self) -> f32 {
        match self {
            FactionId::Ironwood => 0.85,
            _ => 0.75,
        }
    }

    pub const fn fire_rate_mult(self) -> f32 {
        match self {
            FactionId::Stormforge => 1.12,
            _ => 1.0,
        }
    }

    pub const fn range_mult(self) -> f32 {
        match self {
            FactionId::Voidspire => 1.15,
            _ => 1.0,
        }
    }

    pub const fn slow_duration_mult(self) -> f32 {
        match self {
            FactionId::Frostborn => 1.25,
            _ => 1.0,
        }
    }

    pub const fn frost_damage_mult(self) -> f32 {
        match self {
            FactionId::Frostborn => 1.12,
            _ => 1.0,
        }
    }

    pub const fn bonus_armor_pierce(self) -> f32 {
        match self {
            FactionId::Ironwood => 0.15,
            _ => 0.0,
        }
    }

    /// Strictly returns `true` ONLY for this Order's 5 exclusive towers (zero overlap across Orders).
    pub const fn can_build(self, kind: TowerKind) -> bool {
        match self {
            FactionId::Frostborn => matches!(
                kind,
                TowerKind::HarpoonRail
                    | TowerKind::Frost
                    | TowerKind::DepthMortar
                    | TowerKind::SiphonSpire
                    | TowerKind::Glacier
            ),
            FactionId::Stormforge => matches!(
                kind,
                TowerKind::SparkRepeater
                    | TowerKind::StaticPylon
                    | TowerKind::Cannon
                    | TowerKind::Fulminator
                    | TowerKind::Tesla
            ),
            FactionId::Ironwood => matches!(
                kind,
                TowerKind::Arrow
                    | TowerKind::SporeCenser
                    | TowerKind::RootCatapult
                    | TowerKind::NeedleBough
                    | TowerKind::Ballista
            ),
            FactionId::Voidspire => matches!(
                kind,
                TowerKind::SplinterPrism
                    | TowerKind::RimeLens
                    | TowerKind::BasaltLobber
                    | TowerKind::Arcane
                    | TowerKind::Obelisk
            ),
        }
    }
}
