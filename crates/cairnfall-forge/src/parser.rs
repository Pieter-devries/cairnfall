//! Declarative Forma-Pipe / Sculta-Pipe script parser & evaluator.
//! Compatible with upstream Sculta-Pipe syntax (`box`, `cyl`, `cone`, `sphere`,
//! `| move`, `| translate`, `| rot`, `| rotate`, `| scale`, `| mat`, `| union`, `| add`,
//! `| bevel`, `at=(x,y,z)`, multi-part `--scene` assignments).
//! Owned by @art-models.

use std::collections::HashMap;

use crate::mesh::{make_box, make_cone, make_cyl, make_sphere, Material, MeshGroup};

#[derive(Debug)]
pub struct ParseError(pub String);

impl std::fmt::Display for ParseError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "Sculta-Pipe parse error: {}", self.0)
    }
}

/// Strips `#` comments outside double-quoted string literals.
fn strip_comment(line: &str) -> &str {
    let mut in_str = false;
    for (i, ch) in line.char_indices() {
        if ch == '"' {
            in_str = !in_str;
        } else if ch == '#' && !in_str {
            return &line[..i];
        }
    }
    line
}

/// Evaluates a `.sculta` script and returns all scene meshes in Y-up glTF coordinates.
pub fn eval_sculta_script(source: &str) -> Result<MeshGroup, ParseError> {
    // 1. Strip comments and join continuation lines (trailing '\' or leading '|')
    let mut logical_lines: Vec<String> = Vec::new();
    let mut pending_continuation = false;
    for raw_line in source.lines() {
        let stripped = strip_comment(raw_line).trim();
        if stripped.is_empty() {
            continue;
        }
        let has_trailing_bs = stripped.ends_with('\\');
        let piece = if has_trailing_bs {
            stripped[..stripped.len() - 1].trim_end()
        } else {
            stripped
        };
        if piece.is_empty() {
            pending_continuation = has_trailing_bs;
            continue;
        }

        if pending_continuation || piece.starts_with('|') {
            if let Some(last) = logical_lines.last_mut() {
                last.push(' ');
                last.push_str(piece);
            } else {
                return Err(ParseError("Leading '|' without expression".into()));
            }
        } else {
            logical_lines.push(piece.to_string());
        }
        pending_continuation = has_trailing_bs;
    }

    let mut env: HashMap<String, MeshGroup> = HashMap::new();
    let mut ordered_names: Vec<String> = Vec::new();
    let mut last_expr: Option<MeshGroup> = None;

    for line in logical_lines {
        if line.starts_with("units(") {
            continue;
        }

        // Check for top-level assignment `ident = expr` (ignoring `==` or kwargs inside parens)
        if let Some((lhs, rhs)) = split_top_level_assign(&line) {
            let val = eval_pipeline(rhs.trim(), &env)?;
            let name = lhs.trim().to_string();
            if !env.contains_key(&name) {
                ordered_names.push(name.clone());
            }
            env.insert(name, val);
        } else {
            last_expr = Some(eval_pipeline(&line, &env)?);
        }
    }

    let mut scene = MeshGroup::empty();
    if let Some(expr) = last_expr {
        scene.merge(expr);
    } else {
        // `--scene` export semantics: emit all named parts
        for name in ordered_names {
            if let Some(group) = env.get(&name) {
                scene.merge(group.clone());
            }
        }
    }

    if scene.meshes.is_empty() {
        return Err(ParseError("Script produced zero geometry".into()));
    }

    for m in &mut scene.meshes {
        m.z_up_to_y_up();
    }

    Ok(scene)
}

fn split_top_level_assign(line: &str) -> Option<(&str, &str)> {
    let mut depth = 0i32;
    let bytes = line.as_bytes();
    for (i, &b) in bytes.iter().enumerate() {
        match b {
            b'(' | b'[' => depth += 1,
            b')' | b']' => depth -= 1,
            b'=' if depth == 0 => {
                let prev = if i > 0 { bytes[i - 1] } else { 0 };
                let next = if i + 1 < bytes.len() { bytes[i + 1] } else { 0 };
                if prev != b'=' && prev != b'!' && next != b'=' {
                    let lhs = line[..i].trim();
                    if !lhs.is_empty() && lhs.chars().all(|c| c.is_alphanumeric() || c == '_') {
                        return Some((lhs, &line[i + 1..]));
                    }
                }
            }
            _ => {}
        }
    }
    None
}

fn split_top_level<'a>(s: &'a str, sep: char) -> Vec<&'a str> {
    let mut out = Vec::new();
    let mut depth = 0i32;
    let mut in_str = false;
    let mut start = 0usize;
    for (i, ch) in s.char_indices() {
        if ch == '"' {
            in_str = !in_str;
            continue;
        }
        if in_str {
            continue;
        }
        match ch {
            '(' | '[' => depth += 1,
            ')' | ']' => depth -= 1,
            c if c == sep && depth == 0 => {
                out.push(s[start..i].trim());
                start = i + ch.len_utf8();
            }
            _ => {}
        }
    }
    let tail = s[start..].trim();
    if !tail.is_empty() {
        out.push(tail);
    }
    out
}

fn eval_pipeline(expr: &str, env: &HashMap<String, MeshGroup>) -> Result<MeshGroup, ParseError> {
    // Support top-level `+` union first (lower precedence than `|` if no pipes wrap it,
    // or pipe stages if separated by `|`)
    let stages = split_top_level(expr, '|');
    if stages.is_empty() {
        return Err(ParseError("Empty pipeline expression".into()));
    }

    let mut current = eval_additive(stages[0], env)?;
    for stage in &stages[1..] {
        apply_stage(&mut current, stage, env)?;
    }
    Ok(current)
}

fn eval_additive(expr: &str, env: &HashMap<String, MeshGroup>) -> Result<MeshGroup, ParseError> {
    let terms = split_top_level(expr, '+');
    if terms.len() == 1 {
        return eval_atom(terms[0], env);
    }
    let mut acc = MeshGroup::empty();
    for t in terms {
        acc.merge(eval_atom(t, env)?);
    }
    Ok(acc)
}

fn eval_atom(expr: &str, env: &HashMap<String, MeshGroup>) -> Result<MeshGroup, ParseError> {
    let s = expr.trim();
    if s.starts_with('(') && s.ends_with(')') {
        return eval_pipeline(&s[1..s.len() - 1], env);
    }
    if let Some((func, args_str)) = split_call(s) {
        let (pos, kw) = parse_args(args_str)?;
        let mut group = match func {
            "box" => {
                let sx = get_f32(&pos, &kw, 0, "sx", 1.0)?;
                let sy = get_f32(&pos, &kw, 1, "sy", sx)?;
                let sz = get_f32(&pos, &kw, 2, "sz", sx)?;
                MeshGroup::single(make_box(sx, sy, sz))
            }
            "cyl" | "cylinder" => {
                let r = get_f32(&pos, &kw, 0, "radius", 0.5)?;
                let h = get_f32(&pos, &kw, 1, "height", 1.0)?;
                let segs = kw
                    .get("segs")
                    .and_then(|v| v.parse::<usize>().ok())
                    .unwrap_or(14);
                MeshGroup::single(make_cyl(r, h, segs))
            }
            "cone" => {
                let r0 = get_f32(&pos, &kw, 0, "r0", 0.5)?;
                let r1 = get_f32(&pos, &kw, 1, "r1", 0.0)?;
                let h = get_f32(&pos, &kw, 2, "h", 1.0)?;
                let segs = kw
                    .get("segs")
                    .and_then(|v| v.parse::<usize>().ok())
                    .unwrap_or(14);
                MeshGroup::single(make_cone(r0, r1, h, segs))
            }
            "sphere" => {
                let r = get_f32(&pos, &kw, 0, "r", 0.5)?;
                let segs = kw
                    .get("segs")
                    .and_then(|v| v.parse::<usize>().ok())
                    .unwrap_or(14);
                let rings = kw
                    .get("rings")
                    .and_then(|v| v.parse::<usize>().ok())
                    .unwrap_or(10);
                MeshGroup::single(make_sphere(r, segs, rings))
            }
            other => {
                return Err(ParseError(format!("Unknown primitive '{other}'")));
            }
        };

        // Optional `at=(x, y, z)` or `at=[(x1,y1,z1), (x2,y2,z2)]` keyword placement
        if let Some(at_val) = kw.get("at") {
            let offsets = parse_vec3_or_list(at_val)?;
            if offsets.len() == 1 {
                let [x, y, z] = offsets[0];
                group.translate(x, y, z);
            } else {
                let mut repeated = MeshGroup::empty();
                for [x, y, z] in offsets {
                    let mut copy = group.clone();
                    copy.translate(x, y, z);
                    repeated.merge(copy);
                }
                group = repeated;
            }
        }
        Ok(group)
    } else if let Some(val) = env.get(s) {
        Ok(val.clone())
    } else {
        Err(ParseError(format!("Unknown identifier or expression '{s}'")))
    }
}

fn apply_stage(
    target: &mut MeshGroup,
    stage: &str,
    env: &HashMap<String, MeshGroup>,
) -> Result<(), ParseError> {
    let Some((func, args_str)) = split_call(stage.trim()) else {
        return Err(ParseError(format!("Invalid pipe stage '{stage}'")));
    };

    match func {
        "move" | "translate" => {
            let (pos, kw) = parse_args(args_str)?;
            let x = get_f32(&pos, &kw, 0, "x", 0.0)?;
            let y = get_f32(&pos, &kw, 1, "y", 0.0)?;
            let z = get_f32(&pos, &kw, 2, "z", 0.0)?;
            target.translate(x, y, z);
            Ok(())
        }
        "rot" | "rotate" => {
            let (pos, kw) = parse_args(args_str)?;
            let rx = get_f32(&pos, &kw, 0, "rx", 0.0)?;
            let ry = get_f32(&pos, &kw, 1, "ry", 0.0)?;
            let rz = get_f32(&pos, &kw, 2, "rz", 0.0)?;
            target.rotate_deg(rx, ry, rz);
            Ok(())
        }
        "scale" => {
            let (pos, kw) = parse_args(args_str)?;
            let sx = get_f32(&pos, &kw, 0, "sx", 1.0)?;
            let sy = get_f32(&pos, &kw, 1, "sy", sx)?;
            let sz = get_f32(&pos, &kw, 2, "sz", sx)?;
            target.scale(sx, sy, sz);
            Ok(())
        }
        "mat" => {
            let (pos, kw) = parse_args(args_str)?;
            let name = pos
                .first()
                .map(|s| s.trim_matches('"').to_string())
                .unwrap_or_else(|| "material".to_string());
            let rgb = if let Some(c) = kw.get("color") {
                parse_vec3(c)?
            } else {
                [0.8, 0.85, 0.9]
            };
            let metallic = kw
                .get("metallic")
                .and_then(|v| v.parse::<f32>().ok())
                .unwrap_or(0.15)
                .clamp(0.0, 1.0);
            let roughness = kw
                .get("roughness")
                .and_then(|v| v.parse::<f32>().ok())
                .unwrap_or(0.55)
                .clamp(0.05, 1.0);
            target.set_material(Material {
                name,
                color: [rgb[0], rgb[1], rgb[2], 1.0],
                metallic,
                roughness,
            });
            Ok(())
        }
        "union" | "add" => {
            let other = eval_pipeline(args_str.trim(), env)?;
            target.merge(other);
            Ok(())
        }
        "bevel" => {
            // Accepted for full upstream Sculta-Pipe script compatibility;
            // upstream `sculta-3d` applies exact edge bevels while fallback keeps crisp low-poly silhouette.
            Ok(())
        }
        other => Err(ParseError(format!("Unsupported pipe operation '{other}'"))),
    }
}

fn split_call(s: &str) -> Option<(&str, &str)> {
    let open = s.find('(')?;
    if !s.ends_with(')') {
        return None;
    }
    let name = s[..open].trim();
    if name.is_empty() || !name.chars().all(|c| c.is_alphanumeric() || c == '_') {
        return None;
    }
    Some((name, &s[open + 1..s.len() - 1]))
}

fn parse_args(args_str: &str) -> Result<(Vec<String>, HashMap<String, String>), ParseError> {
    let mut pos = Vec::new();
    let mut kw = HashMap::new();
    if args_str.trim().is_empty() {
        return Ok((pos, kw));
    }
    for part in split_top_level(args_str, ',') {
        if let Some((k, v)) = split_top_level_assign(part) {
            kw.insert(k.trim().to_string(), v.trim().to_string());
        } else {
            pos.push(part.trim().to_string());
        }
    }
    Ok((pos, kw))
}

fn get_f32(
    pos: &[String],
    kw: &HashMap<String, String>,
    idx: usize,
    key: &str,
    default: f32,
) -> Result<f32, ParseError> {
    if let Some(v) = kw.get(key) {
        return v
            .parse::<f32>()
            .map_err(|_| ParseError(format!("Invalid float '{v}' for '{key}'")));
    }
    if let Some(v) = pos.get(idx) {
        return v
            .parse::<f32>()
            .map_err(|_| ParseError(format!("Invalid float '{v}' at arg {idx}")));
    }
    Ok(default)
}

fn parse_vec3_or_list(s: &str) -> Result<Vec<[f32; 3]>, ParseError> {
    let trimmed = s.trim();
    if let Some(inner) = trimmed.strip_prefix('[').and_then(|t| t.strip_suffix(']')) {
        let items = split_top_level(inner, ',');
        if items.is_empty() {
            return Err(ParseError("Empty 'at=[...]' list".into()));
        }
        let mut out = Vec::with_capacity(items.len());
        for item in items {
            out.push(parse_vec3(item)?);
        }
        return Ok(out);
    }
    Ok(vec![parse_vec3(trimmed)?])
}

fn parse_vec3(s: &str) -> Result<[f32; 3], ParseError> {
    let trimmed = s.trim();
    let inner = trimmed
        .strip_prefix('(')
        .and_then(|t| t.strip_suffix(')'))
        .ok_or_else(|| ParseError(format!("Expected tuple '(x, y, z)', got '{s}'")))?;
    let parts = split_top_level(inner, ',');
    if parts.len() != 3 {
        return Err(ParseError(format!("Expected 3 components in '{s}'")));
    }
    let x = parts[0]
        .parse::<f32>()
        .map_err(|_| ParseError(format!("Bad vec3 x '{}'", parts[0])))?;
    let y = parts[1]
        .parse::<f32>()
        .map_err(|_| ParseError(format!("Bad vec3 y '{}'", parts[1])))?;
    let z = parts[2]
        .parse::<f32>()
        .map_err(|_| ParseError(format!("Bad vec3 z '{}'", parts[2])))?;
    Ok([x, y, z])
}
