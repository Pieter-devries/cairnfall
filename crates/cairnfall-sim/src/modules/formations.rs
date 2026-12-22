//! Spatial Cairn-Lines ("Metaword" grid synergies) on multi-footprint 28x40 grid.

use crate::grid::{Grid, TileKind};
use crate::sim::Tower;
use crate::towers::{TowerArchetype, TowerKind};

/// 3+ identical towers chained in an orthogonal touching cluster/line -> +18% fire rate.
pub const FORM_KILN_BATTERY: u8 = 1 << 0;
/// 2x2 block / dense cluster of 4+ mutually touching towers -> +15% dmg, +10% armor pierce.
pub const FORM_BASTION_REDOUBT: u8 = 1 << 1;
/// Adjacent Frost/Glacier + Tesla or Cannon -> +25% splash/chain efficacy (+1 chain for Tesla).
pub const FORM_CONDUIT: u8 = 1 << 2;
/// Orthogonally touching Obstacle or Goal -> +15% range.
pub const FORM_KEYSTONE_WATCH: u8 = 1 << 3;

#[derive(Clone, Debug, Default)]
pub struct FormationsState {
    pub formation_count: u32,
}

impl FormationsState {
    pub const fn new() -> Self {
        Self { formation_count: 0 }
    }

    pub fn reset(&mut self) {
        self.formation_count = 0;
    }
}

/// Recomputes `tower.formation_mask` for all towers using multi-footprint AABB adjacency.
pub fn recompute(grid: &Grid, towers: &mut [Tower], state: &mut FormationsState) {
    for t in towers.iter_mut() {
        t.formation_mask = 0;
    }

    let n = towers.len();
    let mut count = 0u32;

    // Helper closure via indexing
    let touches = |a: &Tower, b: &Tower| -> bool {
        let (aw, ah) = a.kind.footprint();
        let (bw, bh) = b.kind.footprint();
        Grid::footprints_touch(a.col, a.row, aw, ah, b.col, b.row, bw, bh)
    };

    // 1. FORM_KILN_BATTERY: connected line/group of 3+ identical towers touching along same row/col band
    let mut visited_same = vec![false; n];
    for i in 0..n {
        if visited_same[i] {
            continue;
        }
        let kind = towers[i].kind;
        let mut stack = vec![i];
        let mut group = Vec::new();
        visited_same[i] = true;
        while let Some(u) = stack.pop() {
            group.push(u);
            for v in 0..n {
                if !visited_same[v] && towers[v].kind == kind && touches(&towers[u], &towers[v]) {
                    visited_same[v] = true;
                    stack.push(v);
                }
            }
        }
        if group.len() >= 3 {
            count += 1;
            for ti in group {
                towers[ti].formation_mask |= FORM_KILN_BATTERY;
            }
        }
    }

    // 2. FORM_BASTION_REDOUBT: connected block of 4+ towers where each touches >= 2 others (2x2 footprint cluster)
    let mut adj_counts = vec![0usize; n];
    for i in 0..n {
        for j in (i + 1)..n {
            if touches(&towers[i], &towers[j]) {
                adj_counts[i] += 1;
                adj_counts[j] += 1;
            }
        }
    }
    let mut visited_blk = vec![false; n];
    for i in 0..n {
        if visited_blk[i] || adj_counts[i] < 2 {
            continue;
        }
        let mut stack = vec![i];
        let mut group = Vec::new();
        visited_blk[i] = true;
        while let Some(u) = stack.pop() {
            group.push(u);
            for v in 0..n {
                if !visited_blk[v] && adj_counts[v] >= 2 && touches(&towers[u], &towers[v]) {
                    visited_blk[v] = true;
                    stack.push(v);
                }
            }
        }
        if group.len() >= 4 {
            count += 1;
            for ti in group {
                towers[ti].formation_mask |= FORM_BASTION_REDOUBT;
            }
        }
    }

    // 3. FORM_CONDUIT: touching Frost/Glacier + Tesla or Cannon
    for i in 0..n {
        for j in (i + 1)..n {
            if !touches(&towers[i], &towers[j]) {
                continue;
            }
            let ka = towers[i].kind;
            let kb = towers[j].kind;
            let a_catalyst = ka.is_frost() || matches!(ka.archetype(), TowerArchetype::Slow);
            let b_catalyst = kb.is_frost() || matches!(kb.archetype(), TowerArchetype::Slow);
            let a_detonator = matches!(ka.archetype(), TowerArchetype::Siege)
                || matches!(ka, TowerKind::Tesla | TowerKind::SparkRepeater | TowerKind::StaticPylon | TowerKind::Fulminator);
            let b_detonator = matches!(kb.archetype(), TowerArchetype::Siege)
                || matches!(kb, TowerKind::Tesla | TowerKind::SparkRepeater | TowerKind::StaticPylon | TowerKind::Fulminator);
            let pair = (a_catalyst && b_detonator) || (b_catalyst && a_detonator);
            if pair {
                count += 1;
                towers[i].formation_mask |= FORM_CONDUIT;
                towers[j].formation_mask |= FORM_CONDUIT;
            }
        }
    }

    // 4. FORM_KEYSTONE_WATCH: footprint touches Obstacle or Goal
    for t in towers.iter_mut() {
        let (fw, fh) = t.kind.footprint();
        if grid.footprint_touches_tile(t.col, t.row, fw, fh, TileKind::Obstacle)
            || grid.footprint_touches_tile(t.col, t.row, fw, fh, TileKind::Goal)
        {
            count += 1;
            t.formation_mask |= FORM_KEYSTONE_WATCH;
        }
    }

    state.formation_count = count;
}

#[inline]
pub const fn fire_rate_mult(mask: u8) -> f32 {
    if (mask & FORM_KILN_BATTERY) != 0 {
        1.18
    } else {
        1.0
    }
}

#[inline]
pub const fn damage_mult(mask: u8, kind: TowerKind) -> f32 {
    let mut m = 1.0;
    if (mask & FORM_BASTION_REDOUBT) != 0 {
        m *= 1.15;
    }
    if (mask & FORM_CONDUIT) != 0
        && (kind.is_frost()
            || matches!(kind.archetype(), TowerArchetype::Slow | TowerArchetype::Siege)
            || matches!(kind, TowerKind::Tesla | TowerKind::SparkRepeater | TowerKind::StaticPylon | TowerKind::Fulminator))
    {
        m *= 1.25;
    }
    m
}

#[inline]
pub const fn bonus_pierce(mask: u8) -> f32 {
    if (mask & FORM_BASTION_REDOUBT) != 0 {
        0.10
    } else {
        0.0
    }
}

#[inline]
pub const fn range_mult(mask: u8) -> f32 {
    if (mask & FORM_KEYSTONE_WATCH) != 0 {
        1.15
    } else {
        1.0
    }
}

#[inline]
pub const fn splash_mult(mask: u8, kind: TowerKind) -> f32 {
    if (mask & FORM_CONDUIT) != 0
        && (kind.is_frost() || matches!(kind.archetype(), TowerArchetype::Slow | TowerArchetype::Siege))
    {
        1.25
    } else {
        1.0
    }
}

#[inline]
pub const fn bonus_chain(mask: u8, kind: TowerKind) -> u8 {
    if (mask & FORM_CONDUIT) != 0
        && matches!(kind, TowerKind::Tesla | TowerKind::SparkRepeater | TowerKind::StaticPylon)
    {
        1
    } else {
        0
    }
}
