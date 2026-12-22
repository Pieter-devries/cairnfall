//! Integration tests for `MatchSim` (2-4 parallel passes) and 4 AI personalities.

use cairnfall_sim::ai_opponent;
use cairnfall_sim::modules::MOD_ALL;
use cairnfall_sim::multiplayer::{
    merc_spec, MatchSim, MERC_COUNT, ROSTER_HEADER_LEN, ROSTER_PLAYER_STRIDE,
};
use cairnfall_sim::towers::TowerKind;

#[test]
fn roster_contract_and_view_switching() {
    let configs = [(0, false, 0), (1, true, ai_opponent::AI_ARCHITECT), (2, true, ai_opponent::AI_BRUTAL)];
    let mut ms = MatchSim::new(&configs, MOD_ALL);
    assert!(ms.place_tower(0, 4, 6, TowerKind::HarpoonRail).is_some());
    assert!(ms.place_tower(1, 5, 5, TowerKind::Tesla).is_some());

    ms.set_view_player(0);
    assert_eq!(ms.pack_view_snapshot()[10] as usize, 1);
    assert_eq!(ms.pack_view_snapshot()[4] as u8, 0);

    ms.set_view_player(1);
    assert_eq!(ms.pack_view_snapshot()[4] as u8, 1);

    let roster = ms.pack_roster();
    assert_eq!(roster.len(), ROSTER_HEADER_LEN + 3 * ROSTER_PLAYER_STRIDE);
    assert_eq!(roster[0] as usize, 3);
    assert_eq!(roster[1] as usize, 1);
    assert_eq!(roster[2], -1.0); // winner_id ongoing
}

#[test]
fn send_merc_spawns_on_rival_and_increases_income() {
    let mut ms = MatchSim::new(&[(0, false, 0), (1, true, ai_opponent::AI_RUSHER)], 0);
    ms.players[0].sim.gold = 500;
    ms.players[1].sim.gold = 0;

    // Self-send rejected
    assert!(!ms.send_merc(0, 0, 0));
    // Invalid merc rejected
    assert!(!ms.send_merc(0, 1, MERC_COUNT as u8));

    let spec = merc_spec(0).unwrap(); // Ash-Hound Pack (25s, +3 inc, 3 wolves)
    assert!(ms.send_merc(0, 1, 0));
    assert_eq!(ms.players[0].income, spec.income);
    assert_eq!(ms.players[0].mercs_sent, 1);
    assert_eq!(ms.players[0].sim.gold, 500 - spec.cost);
    assert!(ms.players[1].sim.creeps.len() >= spec.count as usize);
}

#[test]
fn four_ai_tournament_is_deterministic_and_finite() {
    let run = || {
        let configs = [
            (0, true, ai_opponent::AI_ARCHITECT),
            (1, true, ai_opponent::AI_RUSHER),
            (2, true, ai_opponent::AI_ALCHEMIST),
            (3, true, ai_opponent::AI_BRUTAL),
        ];
        let mut ms = MatchSim::new(&configs, MOD_ALL);
        for p in 0..4 {
            ms.start_wave(p);
        }
        for _ in 0..(45 * 60) {
            ms.step(1.0 / 60.0);
        }
        let roster = ms.pack_roster().to_vec();
        assert_eq!(roster.len(), ROSTER_HEADER_LEN + 4 * ROSTER_PLAYER_STRIDE);
        assert!(roster.iter().all(|v| v.is_finite()));
        assert!(ms.pack_view_snapshot().iter().all(|v| v.is_finite()));
        roster
    };

    let r1 = run();
    let r2 = run();
    assert_eq!(r1, r2, "4-AI tournament must be strictly deterministic");
}

#[test]
fn brutal_ai_targets_air_merc_against_ground_only_rival() {
    let configs = [(0, false, 0), (1, true, ai_opponent::AI_BRUTAL)];
    let mut ms = MatchSim::new(&configs, 0);
    ms.players[0].sim.gold = 500;
    ms.players[0].sim.place_tower(8, 12, TowerKind::DepthMortar).unwrap();
    ms.players[0].sim.place_tower(16, 12, TowerKind::DepthMortar).unwrap();
    ms.players[1].sim.gold = 400;

    for _ in 0..120 {
        ms.step(1.0 / 60.0);
    }
    assert!(
        ms.players[1].mercs_sent >= 1,
        "Brutal AI with 400s should send counter-merc against ground-only rival"
    );
}

#[test]
fn elimination_sets_winner_id_cleanly() {
    let mut ms = MatchSim::new(&[(0, false, 0), (1, true, ai_opponent::AI_ARCHITECT)], 0);
    ms.players[1].sim.lives = 0;
    ms.step(1.0 / 60.0);

    assert!(!ms.players[1].alive);
    let roster = ms.pack_roster();
    assert_eq!(roster[2] as i32, 0, "Player 0 should be declared winner");
}

#[test]
fn alchemist_ai_triggers_branch_or_chimera_fusion() {
    let configs = [(0, false, 0), (1, true, ai_opponent::AI_ALCHEMIST)];
    let mut ms = MatchSim::new(&configs, MOD_ALL);
    ms.players[1].sim.gold = 3000;
    ms.start_wave(0);
    ms.start_wave(1);

    for _ in 0..(20 * 60) {
        ms.step(1.0 / 60.0);
    }

    let evolved = ms.players[1]
        .sim
        .towers
        .iter()
        .filter(|t| t.branch > 0 || t.chimera > 0)
        .count();
    assert!(
        evolved >= 1,
        "AI_ALCHEMIST with MOD_ALL and 3000s should execute at least 1 T3 Branch or Chimera Fusion (towers={})",
        ms.players[1].sim.towers.len()
    );
}
