//! Comprehensive 20-build headless 32-wave gauntlet test suite.
//! Reuses `src/bin/gauntlet.rs` directly via `#[path]` to guarantee a single source of truth.

#[allow(dead_code)]
#[path = "../src/bin/gauntlet.rs"]
mod gauntlet;

use cairnfall_sim::factions::FactionId;
use gauntlet::{build_catalog, run_all_20_builds, run_build, BuildCategory};

#[test]
fn gauntlet_catalog_has_20_builds_five_per_faction() {
    let catalog = build_catalog();
    assert_eq!(catalog.len(), 20, "expected exactly 20 sample builds");

    for faction in [
        FactionId::Frostborn,
        FactionId::Stormforge,
        FactionId::Ironwood,
        FactionId::Voidspire,
    ] {
        let count = catalog.iter().filter(|b| b.faction == faction).count();
        assert_eq!(count, 5, "expected exactly 5 builds for {faction:?}, got {count}");
    }

    for plan in &catalog {
        for slot in &plan.slots {
            assert!(
                plan.faction.can_build(slot.kind),
                "build {} ({:?}) includes illegal cross-Order tower {:?}",
                plan.id,
                plan.faction,
                slot.kind
            );
        }
        for pivot in &plan.pivots {
            assert!(
                plan.faction.can_build(pivot.replace_with),
                "build {} ({:?}) pivot includes illegal cross-Order tower {:?}",
                plan.id,
                plan.faction,
                pivot.replace_with
            );
        }
    }

    let flawed_count = catalog
        .iter()
        .filter(|b| b.category == BuildCategory::Flawed)
        .count();
    assert_eq!(flawed_count, 4, "expected exactly 4 intentional flawed counter-builds");
}

#[test]
fn all_20_builds_are_deterministic_finite_and_panic_free() {
    let catalog = build_catalog();
    for plan in &catalog {
        let r1 = run_build(plan);
        let r2 = run_build(plan);

        assert!(r1.snapshot_ok, "{} produced non-finite or malformed snapshot", plan.id);
        assert_eq!(r1.waves_cleared, r2.waves_cleared, "{} nondeterministic waves_cleared", plan.id);
        assert_eq!(r1.lives_left, r2.lives_left, "{} nondeterministic lives_left", plan.id);
        assert_eq!(r1.kills, r2.kills, "{} nondeterministic kills", plan.id);
        assert_eq!(r1.final_gold, r2.final_gold, "{} nondeterministic final_gold", plan.id);
        assert_eq!(
            r1.deterministic_sig, r2.deterministic_sig,
            "{} nondeterministic simulation signature",
            plan.id
        );
    }
}

#[test]
fn flawed_counter_builds_fail_at_expected_pedagogical_waves() {
    let results = run_all_20_builds();
    for r in results.iter().filter(|r| r.category == BuildCategory::Flawed) {
        assert!(!r.victory, "Flawed build {} ({}) unexpectedly cleared all 32 waves!", r.id, r.name);
        let fw = r
            .failure_wave
            .unwrap_or_else(|| panic!("Flawed build {} had no failure_wave", r.id));
        if let Some((min_w, max_w)) = r.expected_fail_range {
            assert!(
                (min_w..=max_w).contains(&fw),
                "Flawed build {} ({}) failed on Wave {fw}, expected W{min_w}..=W{max_w}",
                r.id,
                r.name
            );
        }
    }
}

#[test]
fn viable_builds_clear_all_32_waves() {
    let results = run_all_20_builds();
    let failures: Vec<String> = results
        .iter()
        .filter(|r| r.category == BuildCategory::Viable && !r.victory)
        .map(|r| {
            format!(
                "{} ({}, {:?}) cleared {}/32, died on W{} ({}), path={}, towers={} (T3={}), gold_spent={}, final_gold={}",
                r.id,
                r.name,
                r.faction,
                r.waves_cleared,
                r.failure_wave.unwrap_or(0),
                r.failure_wave_name,
                r.avg_path_len,
                r.towers_built,
                r.total_t3,
                r.total_gold_spent,
                r.final_gold
            )
        })
        .collect();

    assert!(
        failures.is_empty(),
        "Viable earned-economy builds failed to clear Wave 32:\n{}",
        failures.join("\n")
    );
}
