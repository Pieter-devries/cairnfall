//! Zero-allocation WC3 octile (8-way, no corner cutting) flow-field pathfinding
//! and multi-footprint anti-blocking validator on the 28x40 fine nav grid.
//! Owned by @code-engine.

use crate::grid::{
    Grid, TileKind, CELL_COUNT, GOAL_CELL, GOAL_SIZE, GRID_COLS, GRID_ROWS, NAV_CELL_SIZE,
    SPAWN_LEFT, SPAWN_RIGHT,
};

pub const DIST_UNREACHABLE: u16 = u16::MAX;
pub const NEXT_NONE: u16 = u16::MAX;

/// Octile step costs (10 = cardinal 0.5u, 14 = diagonal 0.707u; 20 = 1.0 world unit).
pub const COST_CARDINAL: u16 = 10;
pub const COST_DIAGONAL: u16 = 14;

/// Optional simulated rectangular footprint `(col, row, fw, fh)` for zero-mutation placement checks.
pub type BlockRect = (usize, usize, usize, usize);

#[inline]
fn rect_contains(rect: Option<BlockRect>, c: usize, r: usize) -> bool {
    if let Some((rc, rr, rw, rh)) = rect {
        c >= rc && c < rc + rw && r >= rr && r < rr + rh
    } else {
        false
    }
}

/// Fixed-capacity binary min-heap on `(dist, idx)` for deterministic zero-alloc Dijkstra.
struct MinHeap {
    dists: [u16; 2048],
    cells: [u16; 2048],
    len: usize,
}

impl MinHeap {
    const fn new() -> Self {
        Self {
            dists: [0; 2048],
            cells: [0; 2048],
            len: 0,
        }
    }

    #[inline]
    fn less(&self, a: usize, b: usize) -> bool {
        self.dists[a] < self.dists[b]
            || (self.dists[a] == self.dists[b] && self.cells[a] < self.cells[b])
    }

    #[inline]
    fn swap(&mut self, a: usize, b: usize) {
        self.dists.swap(a, b);
        self.cells.swap(a, b);
    }

    #[inline]
    fn push(&mut self, dist: u16, cell: u16) {
        if self.len >= self.dists.len() {
            return;
        }
        let mut i = self.len;
        self.dists[i] = dist;
        self.cells[i] = cell;
        self.len += 1;
        while i > 0 {
            let p = (i - 1) / 2;
            if self.less(i, p) {
                self.swap(i, p);
                i = p;
            } else {
                break;
            }
        }
    }

    #[inline]
    fn pop(&mut self) -> Option<(u16, usize)> {
        if self.len == 0 {
            return None;
        }
        let out = (self.dists[0], self.cells[0] as usize);
        self.len -= 1;
        if self.len > 0 {
            self.dists[0] = self.dists[self.len];
            self.cells[0] = self.cells[self.len];
            let mut i = 0;
            loop {
                let l = 2 * i + 1;
                let r = l + 1;
                let mut smallest = i;
                if l < self.len && self.less(l, smallest) {
                    smallest = l;
                }
                if r < self.len && self.less(r, smallest) {
                    smallest = r;
                }
                if smallest == i {
                    break;
                }
                self.swap(i, smallest);
                i = smallest;
            }
        }
        Some(out)
    }
}

/// Precomputed octile flow field on fixed arrays: zero heap allocations per recompute!
#[derive(Clone, Debug)]
pub struct FlowField {
    pub dist: [u16; CELL_COUNT],
    pub next_cell: [u16; CELL_COUNT],
}

impl FlowField {
    pub fn new() -> Self {
        Self {
            dist: [DIST_UNREACHABLE; CELL_COUNT],
            next_cell: [NEXT_NONE; CELL_COUNT],
        }
    }

    /// Runs an 8-way WC3 octile Dijkstra flow field seeded from ALL 4 cells of the Keystone Cairn.
    /// Strict no-corner-cutting: diagonal `(dc, dr)` is allowed ONLY IF both `(c+dc, r)` and `(c, r+dr)` are walkable.
    pub fn compute(&mut self, grid: &Grid, extra_blocked: Option<usize>) {
        let rect = extra_blocked.map(|idx| {
            let (c, r) = Grid::coords(idx);
            (c, r, 1, 1)
        });
        self.compute_rect(grid, rect);
    }

    pub fn compute_rect(&mut self, grid: &Grid, extra_blocked: Option<BlockRect>) {
        self.dist = [DIST_UNREACHABLE; CELL_COUNT];
        self.next_cell = [NEXT_NONE; CELL_COUNT];

        let mut heap = MinHeap::new();

        for dr in 0..GOAL_SIZE {
            for dc in 0..GOAL_SIZE {
                let gc = GOAL_CELL.0 + dc;
                let gr = GOAL_CELL.1 + dr;
                if rect_contains(extra_blocked, gc, gr) {
                    continue;
                }
                let gidx = Grid::idx(gc, gr);
                self.dist[gidx] = 0;
                self.next_cell[gidx] = gidx as u16;
                heap.push(0, gidx as u16);
            }
        }

        // Deterministic neighbor order: 4 cardinals then 4 diagonals
        const DIRS: [(i32, i32, u16); 8] = [
            (0, 1, COST_CARDINAL),
            (0, -1, COST_CARDINAL),
            (-1, 0, COST_CARDINAL),
            (1, 0, COST_CARDINAL),
            (-1, 1, COST_DIAGONAL),
            (1, 1, COST_DIAGONAL),
            (-1, -1, COST_DIAGONAL),
            (1, -1, COST_DIAGONAL),
        ];

        while let Some((cur_dist, cur)) = heap.pop() {
            if cur_dist != self.dist[cur] {
                continue;
            }
            let (cc, cr) = Grid::coords(cur);

            for (dc, dr, step_cost) in DIRS {
                let nc = cc as i32 + dc;
                let nr = cr as i32 + dr;
                if !Grid::in_bounds(nc, nr) {
                    continue;
                }
                let ncu = nc as usize;
                let nru = nr as usize;
                if rect_contains(extra_blocked, ncu, nru) || !grid.is_walkable(ncu, nru) {
                    continue;
                }

                // Strict WC3 no-corner-cutting rule for diagonals!
                if dc != 0 && dr != 0 {
                    let ax = (cc as i32 + dc) as usize;
                    let ay = cr;
                    let bx = cc;
                    let by = (cr as i32 + dr) as usize;
                    if rect_contains(extra_blocked, ax, ay)
                        || !grid.is_walkable(ax, ay)
                        || rect_contains(extra_blocked, bx, by)
                        || !grid.is_walkable(bx, by)
                    {
                        continue;
                    }
                }

                let nidx = Grid::idx(ncu, nru);
                let nd = cur_dist.saturating_add(step_cost);
                if nd < self.dist[nidx] {
                    self.dist[nidx] = nd;
                    self.next_cell[nidx] = cur as u16;
                    heap.push(nd, nidx as u16);
                }
            }
        }
    }

    #[inline]
    pub fn spawn_left_dist(&self) -> u16 {
        self.dist[Grid::idx(SPAWN_LEFT.0, SPAWN_LEFT.1)]
    }

    #[inline]
    pub fn spawn_right_dist(&self) -> u16 {
        self.dist[Grid::idx(SPAWN_RIGHT.0, SPAWN_RIGHT.1)]
    }

    #[inline]
    pub fn spawns_reachable(&self) -> bool {
        self.spawn_left_dist() != DIST_UNREACHABLE && self.spawn_right_dist() != DIST_UNREACHABLE
    }

    /// World-unit equivalent average path length (`avg_octile_dist / 20`, initial `~20`).
    pub fn average_path_len(&self) -> u16 {
        let l = self.spawn_left_dist();
        let r = self.spawn_right_dist();
        if l == DIST_UNREACHABLE || r == DIST_UNREACHABLE {
            return DIST_UNREACHABLE;
        }
        (((l as u32 + r as u32) / 2) / 20) as u16
    }

    /// Traces the shortest path from a given start cell to a goal cell into `out`.
    pub fn trace_path(&self, start_col: usize, start_row: usize, out: &mut [u16; CELL_COUNT]) -> usize {
        let mut cur = Grid::idx(start_col, start_row);
        if self.dist[cur] == DIST_UNREACHABLE {
            return 0;
        }
        let mut len = 0usize;
        while len < CELL_COUNT {
            out[len] = cur as u16;
            len += 1;
            if self.dist[cur] == 0 {
                break;
            }
            let next = self.next_cell[cur];
            if next == NEXT_NONE || next as usize == cur {
                break;
            }
            cur = next as usize;
        }
        len
    }
}

impl Default for FlowField {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlaceCheck {
    Valid { new_avg_path: u16 },
    OutOfBounds,
    TileOccupied,
    CreepOnTile,
    BlocksPath,
}

/// Strict multi-footprint anti-blocking validator (`fw x fh` nav cells anchored at top-left `(col, row)`).
pub fn validate_footprint_placement(
    grid: &Grid,
    col: i32,
    row: i32,
    fw: usize,
    fh: usize,
    ground_creep_cells: &[usize],
    scratch_field: &mut FlowField,
) -> PlaceCheck {
    if !Grid::rect_in_bounds(col, row, fw, fh) {
        return PlaceCheck::OutOfBounds;
    }
    let c = col as usize;
    let r = row as usize;

    for dr in 0..fh {
        for dc in 0..fw {
            if grid.get(c + dc, r + dr) != TileKind::Empty {
                return PlaceCheck::TileOccupied;
            }
        }
    }

    for &cell in ground_creep_cells {
        let (cc, cr) = Grid::coords(cell);
        if cc >= c && cc < c + fw && cr >= r && cr < r + fh {
            return PlaceCheck::CreepOnTile;
        }
    }

    scratch_field.compute_rect(grid, Some((c, r, fw, fh)));
    if !scratch_field.spawns_reachable() {
        return PlaceCheck::BlocksPath;
    }

    for &cell in ground_creep_cells {
        if cell < CELL_COUNT && scratch_field.dist[cell] == DIST_UNREACHABLE {
            return PlaceCheck::BlocksPath;
        }
    }

    PlaceCheck::Valid {
        new_avg_path: scratch_field.average_path_len(),
    }
}

/// Backward-compatible 1x1 placement validator wrapper.
pub fn validate_tower_placement(
    grid: &Grid,
    col: i32,
    row: i32,
    ground_creep_cells: &[usize],
    scratch_field: &mut FlowField,
) -> PlaceCheck {
    validate_footprint_placement(grid, col, row, 1, 1, ground_creep_cells, scratch_field)
}

/// Converts continuous world coordinates (`x` in `0..14.0`, `y` in `0..20.0`) to a fine nav-cell index.
#[inline]
pub fn world_to_cell_idx(x: f32, y: f32) -> usize {
    let c = ((x / NAV_CELL_SIZE).floor() as i32).clamp(0, (GRID_COLS - 1) as i32) as usize;
    let r = ((y / NAV_CELL_SIZE).floor() as i32).clamp(0, (GRID_ROWS - 1) as i32) as usize;
    Grid::idx(c, r)
}
