//! 28x40 Cairnfall fine navigation grid (0.5 world units/cell -> 14.0x20.0 world stage).
//! Owned by @code-engine.

pub const GRID_COLS: usize = 28;
pub const GRID_ROWS: usize = 40;
pub const CELL_COUNT: usize = GRID_COLS * GRID_ROWS;

pub const NAV_CELL_SIZE: f32 = 0.5;
pub const WORLD_WIDTH: f32 = (GRID_COLS as f32) * NAV_CELL_SIZE; // 14.0
pub const WORLD_HEIGHT: f32 = (GRID_ROWS as f32) * NAV_CELL_SIZE; // 20.0

/// Dual North Flue spawns (2x2 nav-cell footprints: [6..8, 0..2] & [20..22, 0..2]).
pub const SPAWN_LEFT: (usize, usize) = (6, 0);
pub const SPAWN_RIGHT: (usize, usize) = (20, 0);
pub const SPAWN_SIZE: usize = 2;

/// Bottom-center Keystone Cairn goal (2x2 nav-cell footprint: [13..15, 38..40]).
pub const GOAL_CELL: (usize, usize) = (13, 38);
pub const GOAL_SIZE: usize = 2;

/// Symmetric 2x2 perimeter rock outcrops framing the highland pass.
pub const PERIMETER_ROCKS: [(usize, usize); 4] = [(0, 10), (26, 10), (0, 26), (26, 26)];

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TileKind {
    Empty = 0,
    Tower = 1,
    Spawn = 2,
    Goal = 3,
    Obstacle = 4,
}

#[derive(Clone, Debug)]
pub struct Grid {
    pub tiles: [u8; CELL_COUNT],
}

impl Grid {
    pub fn new() -> Self {
        let mut tiles = [TileKind::Empty as u8; CELL_COUNT];

        // 2x2 Spawns
        for dr in 0..SPAWN_SIZE {
            for dc in 0..SPAWN_SIZE {
                tiles[Self::idx(SPAWN_LEFT.0 + dc, SPAWN_LEFT.1 + dr)] = TileKind::Spawn as u8;
                tiles[Self::idx(SPAWN_RIGHT.0 + dc, SPAWN_RIGHT.1 + dr)] = TileKind::Spawn as u8;
            }
        }

        // 2x2 Goal
        for dr in 0..GOAL_SIZE {
            for dc in 0..GOAL_SIZE {
                tiles[Self::idx(GOAL_CELL.0 + dc, GOAL_CELL.1 + dr)] = TileKind::Goal as u8;
            }
        }

        // 2x2 symmetric perimeter rock outcrops
        for (c, r) in PERIMETER_ROCKS {
            for dr in 0..2 {
                for dc in 0..2 {
                    tiles[Self::idx(c + dc, r + dr)] = TileKind::Obstacle as u8;
                }
            }
        }

        Self { tiles }
    }

    #[inline]
    pub const fn in_bounds(col: i32, row: i32) -> bool {
        col >= 0 && col < GRID_COLS as i32 && row >= 0 && row < GRID_ROWS as i32
    }

    #[inline]
    pub const fn rect_in_bounds(col: i32, row: i32, fw: usize, fh: usize) -> bool {
        col >= 0
            && row >= 0
            && (col as usize) + fw <= GRID_COLS
            && (row as usize) + fh <= GRID_ROWS
    }

    #[inline]
    pub const fn idx(col: usize, row: usize) -> usize {
        row * GRID_COLS + col
    }

    #[inline]
    pub const fn coords(index: usize) -> (usize, usize) {
        (index % GRID_COLS, index / GRID_COLS)
    }

    /// World center of a single nav cell `(col, row)`.
    #[inline]
    pub const fn cell_world_center(col: usize, row: usize) -> (f32, f32) {
        (
            (col as f32 + 0.5) * NAV_CELL_SIZE,
            (row as f32 + 0.5) * NAV_CELL_SIZE,
        )
    }

    /// World center of a multi-cell building footprint anchored at top-left `(col, row)`.
    #[inline]
    pub const fn rect_world_center(col: usize, row: usize, fw: usize, fh: usize) -> (f32, f32) {
        (
            (col as f32 + fw as f32 * 0.5) * NAV_CELL_SIZE,
            (row as f32 + fh as f32 * 0.5) * NAV_CELL_SIZE,
        )
    }

    #[inline]
    pub const fn spawn_left_world() -> (f32, f32) {
        Self::rect_world_center(SPAWN_LEFT.0, SPAWN_LEFT.1, SPAWN_SIZE, SPAWN_SIZE) // (3.5, 0.5)
    }

    #[inline]
    pub const fn spawn_right_world() -> (f32, f32) {
        Self::rect_world_center(SPAWN_RIGHT.0, SPAWN_RIGHT.1, SPAWN_SIZE, SPAWN_SIZE) // (10.5, 0.5)
    }

    #[inline]
    pub const fn goal_world() -> (f32, f32) {
        Self::rect_world_center(GOAL_CELL.0, GOAL_CELL.1, GOAL_SIZE, GOAL_SIZE) // (7.0, 19.5)
    }

    #[inline]
    pub fn get(&self, col: usize, row: usize) -> TileKind {
        match self.tiles[Self::idx(col, row)] {
            1 => TileKind::Tower,
            2 => TileKind::Spawn,
            3 => TileKind::Goal,
            4 => TileKind::Obstacle,
            _ => TileKind::Empty,
        }
    }

    #[inline]
    pub fn set(&mut self, col: usize, row: usize, kind: TileKind) {
        self.tiles[Self::idx(col, row)] = kind as u8;
    }

    pub fn set_rect(&mut self, col: usize, row: usize, fw: usize, fh: usize, kind: TileKind) {
        let v = kind as u8;
        for dr in 0..fh {
            for dc in 0..fw {
                if col + dc < GRID_COLS && row + dr < GRID_ROWS {
                    self.tiles[Self::idx(col + dc, row + dr)] = v;
                }
            }
        }
    }

    #[inline]
    pub fn is_walkable(&self, col: usize, row: usize) -> bool {
        let t = self.tiles[Self::idx(col, row)];
        t == TileKind::Empty as u8 || t == TileKind::Spawn as u8 || t == TileKind::Goal as u8
    }

    #[inline]
    pub fn is_buildable_tile(&self, col: usize, row: usize) -> bool {
        self.tiles[Self::idx(col, row)] == TileKind::Empty as u8
    }

    /// Returns true if two axis-aligned footprints share an orthogonal edge (overlap on one axis, gap 0 on the other).
    #[inline]
    pub const fn footprints_touch(
        c1: usize,
        r1: usize,
        fw1: usize,
        fh1: usize,
        c2: usize,
        r2: usize,
        fw2: usize,
        fh2: usize,
    ) -> bool {
        let horiz_touch = (c1 + fw1 == c2 || c2 + fw2 == c1) && r1 < r2 + fh2 && r2 < r1 + fh1;
        let vert_touch = (r1 + fh1 == r2 || r2 + fh2 == r1) && c1 < c2 + fw2 && c2 < c1 + fw1;
        horiz_touch || vert_touch
    }

    /// Returns true if any orthogonal perimeter neighbor of `[col..col+fw, row..row+fh]` equals `target`.
    pub fn footprint_touches_tile(
        &self,
        col: usize,
        row: usize,
        fw: usize,
        fh: usize,
        target: TileKind,
    ) -> bool {
        // Top & bottom edges
        for dc in 0..fw {
            let c = col + dc;
            if row > 0 && self.get(c, row - 1) == target {
                return true;
            }
            if row + fh < GRID_ROWS && self.get(c, row + fh) == target {
                return true;
            }
        }
        // Left & right edges
        for dr in 0..fh {
            let r = row + dr;
            if col > 0 && self.get(col - 1, r) == target {
                return true;
            }
            if col + fw < GRID_COLS && self.get(col + fw, r) == target {
                return true;
            }
        }
        false
    }
}

impl Default for Grid {
    fn default() -> Self {
        Self::new()
    }
}
