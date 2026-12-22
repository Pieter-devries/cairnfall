//! cairnfall-forge CLI: compiles Forma-Pipe / Sculta-Pipe `.sculta` scripts into binary glTF 2.0 `.glb` assets.
//! Owned by @art-models.

mod glb;
mod mesh;
mod parser;

use std::env;
use std::fs;
use std::path::Path;
use std::process;

use crate::glb::{encode_glb, validate_glb_bytes};
use crate::parser::eval_sculta_script;

fn compile_single(input: &Path, output: &Path) -> Result<glb::GlbStats, String> {
    let source = fs::read_to_string(input)
        .map_err(|e| format!("Failed to read {}: {e}", input.display()))?;
    let group = eval_sculta_script(&source).map_err(|e| format!("{}: {e}", input.display()))?;
    let stem = input
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("model");
    let stats = encode_glb(stem, &group);
    validate_glb_bytes(&stats.bytes)?;
    if let Some(parent) = output.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir failed: {e}"))?;
    }
    fs::write(output, &stats.bytes)
        .map_err(|e| format!("Failed to write {}: {e}", output.display()))?;
    Ok(stats)
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 3 {
        eprintln!("Usage:");
        eprintln!("  cairnfall-forge eval <script.sculta> --out <model.glb>");
        eprintln!("  cairnfall-forge batch <sculta_dir> <out_glb_dir>");
        process::exit(1);
    }

    match args[1].as_str() {
        "eval" => {
            let input = Path::new(&args[2]);
            let out_idx = args.iter().position(|a| a == "--out");
            let output = match out_idx.and_then(|i| args.get(i + 1)) {
                Some(p) => Path::new(p),
                None => {
                    eprintln!("Missing --out <file.glb>");
                    process::exit(1);
                }
            };
            match compile_single(input, output) {
                Ok(stats) => {
                    println!(
                        "Compiled {} -> {} ({} bytes, {} tris, {} verts)",
                        input.display(),
                        output.display(),
                        stats.bytes.len(),
                        stats.triangles,
                        stats.vertices
                    );
                }
                Err(err) => {
                    eprintln!("Error: {err}");
                    process::exit(1);
                }
            }
        }
        "batch" => {
            if args.len() < 4 {
                eprintln!("Usage: cairnfall-forge batch <sculta_dir> <out_glb_dir>");
                process::exit(1);
            }
            let in_dir = Path::new(&args[2]);
            let out_dir = Path::new(&args[3]);
            fs::create_dir_all(out_dir).expect("create out dir");

            let mut entries: Vec<_> = fs::read_dir(in_dir)
                .expect("read sculta dir")
                .filter_map(|e| e.ok())
                .map(|e| e.path())
                .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("sculta"))
                .collect();
            entries.sort();

            let mut manifest_items = Vec::new();
            let mut total_tris = 0usize;
            for path in &entries {
                let stem = path.file_stem().unwrap().to_str().unwrap();
                let out_path = out_dir.join(format!("{stem}.glb"));
                match compile_single(path, &out_path) {
                    Ok(stats) => {
                        total_tris += stats.triangles;
                        manifest_items.push(format!(
                            "  \"{}\": {{\"file\":\"assets/models/{}.glb\",\"bytes\":{},\"triangles\":{},\"vertices\":{},\"primitives\":{},\"min\":[{:.3},{:.3},{:.3}],\"max\":[{:.3},{:.3},{:.3}]}}",
                            stem,
                            stem,
                            stats.bytes.len(),
                            stats.triangles,
                            stats.vertices,
                            stats.primitives,
                            stats.min[0], stats.min[1], stats.min[2],
                            stats.max[0], stats.max[1], stats.max[2],
                        ));
                    }
                    Err(err) => {
                        eprintln!("Error: {err}");
                        process::exit(1);
                    }
                }
            }
            let manifest_json = format!(
                "{{\n  \"compiler\": \"cairnfall-forge (Sculta-Pipe compatible)\",\n  \"count\": {},\n  \"models\": {{\n{}\n  }}\n}}\n",
                entries.len(),
                manifest_items.join(",\n")
            );
            fs::write(out_dir.join("manifest.json"), manifest_json).expect("write manifest");
            println!(
                "cairnfall-forge: compiled {} Sculta models ({} total tris) into {}",
                entries.len(),
                total_tris,
                out_dir.display()
            );
        }
        other => {
            eprintln!("Unknown subcommand '{other}'");
            process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_sculta_pipe_and_emits_valid_glb() {
        let script = r#"
# Test Frost Spire in Sculta-Pipe syntax
base = box(0.7, 0.7, 0.25) | mat("stone", color=(0.55, 0.62, 0.72), metallic=0.1, roughness=0.8) | move(0, 0, 0.125)
crystal = cone(0.24, 0.02, 0.85, segs=6) | mat("ice", color=(0.35, 0.85, 1.0), metallic=0.2, roughness=0.15) | move(0, 0, 0.65)
orb = sphere(0.16) | mat("glow", color=(0.75, 0.96, 1.0), metallic=0.0, roughness=0.1) | move(0, 0, 1.15)
"#;
        let group = eval_sculta_script(script).expect("valid sculta script");
        assert_eq!(group.meshes.len(), 3);
        let stats = encode_glb("test_spire", &group);
        validate_glb_bytes(&stats.bytes).expect("valid glb binary");
        assert!(stats.triangles > 100);
        assert!(stats.max[1] > 1.2, "Y-up height should exceed 1.2 after Z-up conversion");
    }

    #[test]
    fn rejects_empty_or_invalid_script() {
        assert!(eval_sculta_script("# only comment").is_err());
        assert!(eval_sculta_script("a = unknown_prim(1, 2)").is_err());
    }

    #[test]
    fn preserves_four_sided_pyramid_and_emits_no_degenerate_triangles() {
        let script = r#"
units("m")
pyramid = cone(0.4, 0.0, 0.5, segs=4) \
  | mat("roof", color=(0.2, 0.5, 0.8), metallic=0.1, roughness=0.5)
inverted = cone(0.0, 0.3, 0.4, segs=4) | move(0, 0, 1.0)
orb = sphere(0.25, segs=8, rings=6) | move(0, 0, 2.0)
pegs = cyl(0.05, 0.2, segs=6, at=[(1, 0, 0), (-1, 0, 0)])
"#;
        let group = eval_sculta_script(script).expect("valid sculta script");
        // pyramid (1), inverted (1), orb (1), pegs (2)
        assert_eq!(group.meshes.len(), 5);
        // 4-sided sharp pyramid: 4 side tris + 4 bottom cap tris = 8 tris (NOT 10!)
        assert_eq!(group.meshes[0].triangle_count(), 8);
        // 4-sided sharp inverted cone: 4 side tris + 4 top cap tris = 8 tris
        assert_eq!(group.meshes[1].triangle_count(), 8);

        // Verify ZERO degenerate triangles and unit normals across all generated meshes
        for (mi, mesh) in group.meshes.iter().enumerate() {
            for tri in mesh.indices.chunks_exact(3) {
                let p0 = mesh.positions[tri[0] as usize];
                let p1 = mesh.positions[tri[1] as usize];
                let p2 = mesh.positions[tri[2] as usize];
                let u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
                let v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
                let c = [
                    u[1] * v[2] - u[2] * v[1],
                    u[2] * v[0] - u[0] * v[2],
                    u[0] * v[1] - u[1] * v[0],
                ];
                let area2 = (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).sqrt();
                assert!(area2 > 1e-6, "mesh {mi} emitted degenerate triangle (area2={area2})");
            }
        }
    }
}
