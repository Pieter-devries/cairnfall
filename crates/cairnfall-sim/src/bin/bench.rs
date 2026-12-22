//! Native Rust performance benchmark for Cairnfall simulation & BFS anti-blocking.
//! Run via: cargo run --release -p cairnfall-sim --bin bench

use std::time::Instant;

use cairnfall_sim::factions::FactionId;
use cairnfall_sim::grid::Grid;
use cairnfall_sim::pathfinding::FlowField;
use cairnfall_sim::sim::GameSim;
use cairnfall_sim::towers::TowerKind;

fn main() {
    // 1. BFS Flow-Field Benchmark
    let grid = Grid::new();
    let mut flow = FlowField::new();
    let bfs_iters = 50_000u32;
    let t0 = Instant::now();
    let mut checksum = 0u64;
    for _ in 0..bfs_iters {
        flow.compute(&grid, None);
        checksum += flow.average_path_len() as u64;
    }
    let bfs_elapsed = t0.elapsed();
    let bfs_us = bfs_elapsed.as_secs_f64() * 1e6 / bfs_iters as f64;

    // 2. Heavy Combat Simulation Benchmark (40 towers + dense swarm + snapshot packing)
    let mut sim = GameSim::new(FactionId::Stormforge);
    sim.gold = 100_000;
    let kinds = [
        TowerKind::Arrow,
        TowerKind::Frost,
        TowerKind::Cannon,
        TowerKind::Arcane,
        TowerKind::Tesla,
    ];
    let mut placed = 0usize;
    for r in [3, 6, 9, 12] {
        for c in 1..10 {
            if (r == 3 || r == 9) && c == 9 {
                continue;
            }
            if (r == 6 || r == 12) && c == 1 {
                continue;
            }
            let kind = kinds[placed % kinds.len()];
            if sim.place_tower(c as i32, r as i32, kind).is_some() {
                sim.upgrade_tower(c, r);
                placed += 1;
            }
        }
    }

    sim.wave = 17; // Next wave is 18 (38-creep high-speed swarm)
    sim.start_wave();

    let ticks = 3_600u32; // 60 full seconds of 60Hz gameplay
    let t1 = Instant::now();
    let mut snap_floats = 0usize;
    for _ in 0..ticks {
        sim.step(1.0 / 60.0);
        snap_floats += sim.pack_snapshot().len();
    }
    let sim_elapsed = t1.elapsed();
    let tick_us = sim_elapsed.as_secs_f64() * 1e6 / ticks as f64;

    println!("=== Cairnfall Rust Simulation Benchmark ===");
    println!("BFS flow-field (11x16): {:.2} us/recompute ({:.0} recomputes/sec) [checksum={}]", bfs_us, 1e6 / bfs_us, checksum);
    println!("Combat sim ({} towers, Wave 18 swarm + snapshot pack): {:.2} us/tick ({:.0} ticks/sec, {:.1}x realtime @ 60Hz)", placed, tick_us, 1e6 / tick_us, (16_666.7 / tick_us));
    println!("Total snapshot floats packed: {} | Kills: {} | Lives: {}", snap_floats, sim.kills, sim.lives);
}
