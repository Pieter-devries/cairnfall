//! Tower modifier sockets (2 slots per tower, 8 Caldera modifiers).

pub const MOD_EMPTY: u8 = 0;
pub const MOD_SERRATED: u8 = 1; // +22% dmg, +12% pierce, 20s
pub const MOD_QUICKSILVER: u8 = 2; // +25% fire rate, 22s
pub const MOD_FARSIGHT: u8 = 3; // +25% range, 18s
pub const MOD_VOLATILE: u8 = 4; // +0.65 splash, 28s
pub const MOD_TITHE: u8 = 5; // +2 Shards on kill, 25s
pub const MOD_CHILLING: u8 = 6; // adds 25% slow 1.5s, 24s
pub const MOD_EXECUTIONER: u8 = 7; // +40% dmg vs <35% HP, 26s
pub const MOD_SHATTERING: u8 = 8; // +50% dmg vs shield, 22s

pub const MAX_MOD_ID: u8 = 8;

/// Returns the Shard cost to install `mod_id`, or `None` if invalid.
pub const fn modifier_cost(mod_id: u8) -> Option<u32> {
    match mod_id {
        MOD_SERRATED => Some(20),
        MOD_QUICKSILVER => Some(22),
        MOD_FARSIGHT => Some(18),
        MOD_VOLATILE => Some(28),
        MOD_TITHE => Some(25),
        MOD_CHILLING => Some(24),
        MOD_EXECUTIONER => Some(26),
        MOD_SHATTERING => Some(22),
        _ => None,
    }
}

/// Aggregated stat deltas produced by a tower's 2 modifier sockets.
#[derive(Clone, Copy, Debug, Default)]
pub struct ModifierBonuses {
    pub dmg_mult: f32,
    pub fire_rate_mult: f32,
    pub range_mult: f32,
    pub bonus_pierce: f32,
    pub bonus_splash: f32,
    pub tithe_bonus: u32,
    pub has_chilling: bool,
    pub execute_bonus: f32,
    pub shield_bonus: f32,
}

impl ModifierBonuses {
    pub fn from_slots(slots: [u8; 2]) -> Self {
        let mut b = Self {
            dmg_mult: 1.0,
            fire_rate_mult: 1.0,
            range_mult: 1.0,
            bonus_pierce: 0.0,
            bonus_splash: 0.0,
            tithe_bonus: 0,
            has_chilling: false,
            execute_bonus: 0.0,
            shield_bonus: 0.0,
        };
        for m in slots {
            match m {
                MOD_SERRATED => {
                    b.dmg_mult += 0.22;
                    b.bonus_pierce += 0.12;
                }
                MOD_QUICKSILVER => {
                    b.fire_rate_mult += 0.25;
                }
                MOD_FARSIGHT => {
                    b.range_mult += 0.25;
                }
                MOD_VOLATILE => {
                    b.bonus_splash += 0.65;
                }
                MOD_TITHE => {
                    b.tithe_bonus += 2;
                }
                MOD_CHILLING => {
                    b.has_chilling = true;
                }
                MOD_EXECUTIONER => {
                    b.execute_bonus += 0.40;
                }
                MOD_SHATTERING => {
                    b.shield_bonus += 0.50;
                }
                _ => {}
            }
        }
        b
    }
}
