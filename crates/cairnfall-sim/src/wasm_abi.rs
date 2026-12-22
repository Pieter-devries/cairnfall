//! Zero-dependency flat C-ABI exports for WebAssembly linear-memory interop.
//! Owned by @code-engine.

use std::cell::RefCell;

use crate::factions::FactionId;
use crate::multiplayer::MatchSim;
use crate::sim::{GameSim, PreviewPlaceResult};
use crate::towers::TowerKind;

thread_local! {
    static SIM: RefCell<GameSim> = RefCell::new(GameSim::new(FactionId::Frostborn));
    static MATCH: RefCell<Option<MatchSim>> = const { RefCell::new(None) };
}

#[no_mangle]
pub extern "C" fn sim_version() -> u32 {
    200 // v2.0.0
}

#[no_mangle]
pub extern "C" fn sim_init(faction_id: u32) {
    SIM.with(|s| {
        *s.borrow_mut() = GameSim::new(FactionId::from_u8(faction_id as u8));
    });
}

#[no_mangle]
pub extern "C" fn sim_step(dt: f32) {
    SIM.with(|s| {
        s.borrow_mut().step(dt);
    });
}

#[no_mangle]
pub extern "C" fn sim_start_wave() -> u32 {
    SIM.with(|s| if s.borrow_mut().start_wave() { 1 } else { 0 })
}

/// Returns packed i32:
/// - `>= 1000`: valid placement (`code - 1000` is signed path length delta)
/// - `-2`: blocks creep path
/// - `-3`: insufficient Shards (tile itself is valid & buildable)
/// - `-1`: invalid kind, defeat, or occupied/protected tile
#[no_mangle]
pub extern "C" fn sim_preview_place(col: i32, row: i32, kind: u32) -> i32 {
    let Some(tk) = TowerKind::from_u8(kind as u8) else {
        return -1;
    };
    SIM.with(|s| match s.borrow_mut().preview_place_detailed(col, row, tk) {
        PreviewPlaceResult::Valid { delta } => 1000 + delta,
        PreviewPlaceResult::BlocksPath => -2,
        PreviewPlaceResult::InsufficientFunds { .. } => -3,
        PreviewPlaceResult::Occupied
        | PreviewPlaceResult::Defeat
        | PreviewPlaceResult::InvalidKind => -1,
    })
}

/// Returns tower ID (>0) on success, 0 on failure.
#[no_mangle]
pub extern "C" fn sim_place_tower(col: i32, row: i32, kind: u32) -> u32 {
    let Some(tk) = TowerKind::from_u8(kind as u8) else {
        return 0;
    };
    SIM.with(|s| s.borrow_mut().place_tower(col, row, tk).unwrap_or(0))
}

#[no_mangle]
pub extern "C" fn sim_upgrade_tower(col: u32, row: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut().upgrade_tower(col as usize, row as usize) {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_upgrade_path(col: u32, row: u32, path: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut()
            .upgrade_tower_path(col as usize, row as usize, path as usize)
        {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_sell_tower(col: u32, row: u32) -> u32 {
    SIM.with(|s| {
        s.borrow_mut()
            .sell_tower(col as usize, row as usize)
            .unwrap_or(0)
    })
}

/// Packs the current frame snapshot and returns its length in f32 elements.
#[no_mangle]
pub extern "C" fn sim_pack_snapshot() -> u32 {
    SIM.with(|s| s.borrow_mut().pack_snapshot().len() as u32)
}

/// Returns pointer into linear memory for the packed f32 snapshot buffer.
#[no_mangle]
pub extern "C" fn sim_snapshot_ptr() -> *const f32 {
    SIM.with(|s| s.borrow().snapshot_buf.as_ptr())
}

// ---------------------------------------------------------------------------
// Modular Gameplay Subsystem C-ABI Exports
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn sim_set_module_flags(flags: u32) {
    SIM.with(|s| {
        s.borrow_mut().set_module_flags(flags);
    });
}

#[no_mangle]
pub extern "C" fn sim_get_module_flags() -> u32 {
    SIM.with(|s| s.borrow().get_module_flags())
}

#[no_mangle]
pub extern "C" fn sim_set_targeting(col: u32, row: u32, mode: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut()
            .set_targeting(col as usize, row as usize, mode as u8)
        {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_install_modifier(col: u32, row: u32, mod_id: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut()
            .install_modifier(col as usize, row as usize, mod_id as u8)
        {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_toggle_siphon(col: u32, row: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut().toggle_siphon(col as usize, row as usize) {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_pick_relic(choice_idx: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut().pick_relic(choice_idx as usize) {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_cast_power(power_id: u32, col: i32, row: i32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut().cast_power(power_id, col, row) {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_set_ascension(heat: u32) {
    SIM.with(|s| {
        s.borrow_mut().set_ascension(heat);
    });
}

/// Packs the current modular subsystem state and returns its length in f32 elements.
#[no_mangle]
pub extern "C" fn sim_pack_modules_state() -> u32 {
    SIM.with(|s| s.borrow_mut().pack_modules_state().len() as u32)
}

/// Returns pointer into linear memory for the packed f32 modules state buffer.
#[no_mangle]
pub extern "C" fn sim_modules_ptr() -> *const f32 {
    SIM.with(|s| s.borrow().modules.modules_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn sim_upgrade_branch(col: u32, row: u32, branch: u32) -> u32 {
    SIM.with(|s| {
        if s.borrow_mut()
            .upgrade_tower_branch(col as usize, row as usize, branch as u8)
        {
            1
        } else {
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn sim_fuse_towers(c1: u32, r1: u32, c2: u32, r2: u32) -> u32 {
    SIM.with(|s| {
        s.borrow_mut()
            .fuse_towers(c1 as usize, r1 as usize, c2 as usize, r2 as usize) as u32
    })
}

// ---------------------------------------------------------------------------
// Multiplayer Parallel-Pass (Wintermaul Wars) C-ABI Exports
// ---------------------------------------------------------------------------

#[allow(clippy::too_many_arguments)]
#[no_mangle]
pub extern "C" fn mp_init(
    f0: u32,
    ai0: u32,
    s0: u32,
    f1: u32,
    ai1: u32,
    s1: u32,
    f2: u32,
    ai2: u32,
    s2: u32,
    f3: u32,
    ai3: u32,
    s3: u32,
    count: u32,
    module_flags: u32,
) -> u32 {
    let n = (count as usize).clamp(2, 4);
    let all = [
        (f0 as u8, ai0 != 0, s0 as u8),
        (f1 as u8, ai1 != 0, s1 as u8),
        (f2 as u8, ai2 != 0, s2 as u8),
        (f3 as u8, ai3 != 0, s3 as u8),
    ];
    MATCH.with(|m| {
        *m.borrow_mut() = Some(MatchSim::new(&all[..n], module_flags));
    });
    1
}

#[no_mangle]
pub extern "C" fn mp_step(dt: f32) {
    MATCH.with(|m| {
        if let Some(ref mut match_sim) = *m.borrow_mut() {
            match_sim.step(dt);
        }
    });
}

#[no_mangle]
pub extern "C" fn mp_start_wave(player_id: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| if ms.start_wave(player_id as usize) { 1 } else { 0 })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_place_tower(player_id: u32, col: i32, row: i32, kind: u32) -> u32 {
    let Some(tk) = TowerKind::from_u8(kind as u8) else {
        return 0;
    };
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .and_then(|ms| ms.place_tower(player_id as usize, col, row, tk))
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_upgrade_tower(player_id: u32, col: u32, row: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| {
                if ms.upgrade_tower(player_id as usize, col as usize, row as usize) {
                    1
                } else {
                    0
                }
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_upgrade_path(player_id: u32, col: u32, row: u32, path: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| {
                if ms.upgrade_path(player_id as usize, col as usize, row as usize, path as usize) {
                    1
                } else {
                    0
                }
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_upgrade_branch(player_id: u32, col: u32, row: u32, branch: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| {
                if ms.upgrade_branch(player_id as usize, col as usize, row as usize, branch as u8) {
                    1
                } else {
                    0
                }
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_fuse_towers(player_id: u32, c1: u32, r1: u32, c2: u32, r2: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .and_then(|ms| {
                ms.fuse_towers(
                    player_id as usize,
                    c1 as usize,
                    r1 as usize,
                    c2 as usize,
                    r2 as usize,
                )
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_sell_tower(player_id: u32, col: u32, row: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .and_then(|ms| ms.sell_tower(player_id as usize, col as usize, row as usize))
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_send_merc(from_player: u32, to_player: u32, merc_id: u32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| {
                if ms.send_merc(from_player as usize, to_player as usize, merc_id as u8) {
                    1
                } else {
                    0
                }
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_cast_power(player_id: u32, power_id: u32, col: i32, row: i32) -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| {
                if ms.cast_power(player_id as usize, power_id, col, row) {
                    1
                } else {
                    0
                }
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_set_view_player(player_id: u32) {
    MATCH.with(|m| {
        if let Some(ref mut ms) = *m.borrow_mut() {
            ms.set_view_player(player_id as usize);
        }
    });
}

#[no_mangle]
pub extern "C" fn mp_pack_snapshot() -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| ms.pack_view_snapshot().len() as u32)
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_snapshot_ptr() -> *const f32 {
    MATCH.with(|m| {
        m.borrow()
            .as_ref()
            .and_then(|ms| {
                let idx = ms.view_player.min(ms.players.len().saturating_sub(1));
                ms.players.get(idx).map(|p| p.sim.snapshot_buf.as_ptr())
            })
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn mp_pack_roster() -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| ms.pack_roster().len() as u32)
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_roster_ptr() -> *const f32 {
    MATCH.with(|m| {
        m.borrow()
            .as_ref()
            .map(|ms| ms.roster_buf.as_ptr())
            .unwrap_or(std::ptr::null())
    })
}

#[no_mangle]
pub extern "C" fn mp_pack_modules_state() -> u32 {
    MATCH.with(|m| {
        m.borrow_mut()
            .as_mut()
            .map(|ms| {
                let idx = ms.view_player.min(ms.players.len().saturating_sub(1));
                ms.players[idx].sim.pack_modules_state().len() as u32
            })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn mp_modules_ptr() -> *const f32 {
    MATCH.with(|m| {
        m.borrow()
            .as_ref()
            .and_then(|ms| {
                let idx = ms.view_player.min(ms.players.len().saturating_sub(1));
                ms.players
                    .get(idx)
                    .map(|p| p.sim.modules.modules_buf.as_ptr())
            })
            .unwrap_or(std::ptr::null())
    })
}
