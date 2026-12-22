//! Spec-compliant glTF 2.0 binary (.glb) encoder & validator.
//! Zero external crates. Owned by @art-models.

use crate::mesh::MeshGroup;

pub const GLB_MAGIC: u32 = 0x46546C67; // "glTF"
pub const GLB_VERSION: u32 = 2;
pub const CHUNK_JSON: u32 = 0x4E4F534A; // "JSON"
pub const CHUNK_BIN: u32 = 0x004E4942; // "BIN\0"

pub struct GlbStats {
    pub bytes: Vec<u8>,
    pub primitives: usize,
    pub vertices: usize,
    pub triangles: usize,
    pub min: [f32; 3],
    pub max: [f32; 3],
}

fn escape_json(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

/// Encodes a `MeshGroup` into a valid glTF 2.0 binary `.glb` buffer.
pub fn encode_glb(name: &str, group: &MeshGroup) -> GlbStats {
    let mut bin: Vec<u8> = Vec::new();
    let mut buffer_views_json: Vec<String> = Vec::new();
    let mut accessors_json: Vec<String> = Vec::new();
    let mut materials_json: Vec<String> = Vec::new();
    let mut primitives_json: Vec<String> = Vec::new();

    let mut total_verts = 0usize;
    let mut total_tris = 0usize;
    let mut global_min = [f32::MAX; 3];
    let mut global_max = [f32::MIN; 3];

    for (mi, mesh) in group.meshes.iter().enumerate() {
        if mesh.positions.is_empty() || mesh.indices.is_empty() {
            continue;
        }
        total_verts += mesh.positions.len();
        total_tris += mesh.triangle_count();

        // Pad BIN to 4-byte alignment
        while bin.len() % 4 != 0 {
            bin.push(0);
        }

        // 1. POSITION buffer view + accessor
        let pos_offset = bin.len();
        let mut pmin = [f32::MAX; 3];
        let mut pmax = [f32::MIN; 3];
        for p in &mesh.positions {
            for k in 0..3 {
                pmin[k] = pmin[k].min(p[k]);
                pmax[k] = pmax[k].max(p[k]);
                global_min[k] = global_min[k].min(p[k]);
                global_max[k] = global_max[k].max(p[k]);
                bin.extend_from_slice(&p[k].to_le_bytes());
            }
        }
        let pos_len = bin.len() - pos_offset;
        let pos_bv_idx = buffer_views_json.len();
        buffer_views_json.push(format!(
            "{{\"buffer\":0,\"byteOffset\":{pos_offset},\"byteLength\":{pos_len},\"target\":34962}}"
        ));
        let pos_acc_idx = accessors_json.len();
        accessors_json.push(format!(
            "{{\"bufferView\":{pos_bv_idx},\"componentType\":5126,\"count\":{},\"type\":\"VEC3\",\"min\":[{:.6},{:.6},{:.6}],\"max\":[{:.6},{:.6},{:.6}]}}",
            mesh.positions.len(),
            pmin[0], pmin[1], pmin[2],
            pmax[0], pmax[1], pmax[2]
        ));

        // 2. NORMAL buffer view + accessor
        let norm_offset = bin.len();
        for n in &mesh.normals {
            for k in 0..3 {
                bin.extend_from_slice(&n[k].to_le_bytes());
            }
        }
        let norm_len = bin.len() - norm_offset;
        let norm_bv_idx = buffer_views_json.len();
        buffer_views_json.push(format!(
            "{{\"buffer\":0,\"byteOffset\":{norm_offset},\"byteLength\":{norm_len},\"target\":34962}}"
        ));
        let norm_acc_idx = accessors_json.len();
        accessors_json.push(format!(
            "{{\"bufferView\":{norm_bv_idx},\"componentType\":5126,\"count\":{},\"type\":\"VEC3\"}}",
            mesh.normals.len()
        ));

        // 3. INDICES buffer view + accessor (UNSIGNED_INT 5125)
        let idx_offset = bin.len();
        for &idx in &mesh.indices {
            bin.extend_from_slice(&idx.to_le_bytes());
        }
        let idx_len = bin.len() - idx_offset;
        let idx_bv_idx = buffer_views_json.len();
        buffer_views_json.push(format!(
            "{{\"buffer\":0,\"byteOffset\":{idx_offset},\"byteLength\":{idx_len},\"target\":34963}}"
        ));
        let idx_acc_idx = accessors_json.len();
        accessors_json.push(format!(
            "{{\"bufferView\":{idx_bv_idx},\"componentType\":5125,\"count\":{},\"type\":\"SCALAR\"}}",
            mesh.indices.len()
        ));

        // 4. PBR Material
        let mat_idx = materials_json.len();
        let mat = &mesh.material;
        materials_json.push(format!(
            "{{\"name\":\"{}\",\"pbrMetallicRoughness\":{{\"baseColorFactor\":[{:.4},{:.4},{:.4},{:.4}],\"metallicFactor\":{:.4},\"roughnessFactor\":{:.4}}}}}",
            escape_json(&format!("{}_{}", mat.name, mi)),
            mat.color[0], mat.color[1], mat.color[2], mat.color[3],
            mat.metallic, mat.roughness
        ));

        primitives_json.push(format!(
            "{{\"attributes\":{{\"POSITION\":{pos_acc_idx},\"NORMAL\":{norm_acc_idx}}},\"indices\":{idx_acc_idx},\"material\":{mat_idx},\"mode\":4}}"
        ));
    }

    while bin.len() % 4 != 0 {
        bin.push(0);
    }

    let json_str = format!(
        "{{\"asset\":{{\"version\":\"2.0\",\"generator\":\"cairnfall-forge 2.0 (Sculta-Pipe)\"}},\"scene\":0,\"scenes\":[{{\"nodes\":[0]}}],\"nodes\":[{{\"name\":\"{}\",\"mesh\":0}}],\"meshes\":[{{\"name\":\"{}\",\"primitives\":[{}]}}],\"materials\":[{}],\"accessors\":[{}],\"bufferViews\":[{}],\"buffers\":[{{\"byteLength\":{}}}]}}",
        escape_json(name),
        escape_json(name),
        primitives_json.join(","),
        materials_json.join(","),
        accessors_json.join(","),
        buffer_views_json.join(","),
        bin.len()
    );

    let mut json_bytes = json_str.into_bytes();
    while json_bytes.len() % 4 != 0 {
        json_bytes.push(b' ');
    }

    let total_len = 12 + 8 + json_bytes.len() + 8 + bin.len();
    let mut out = Vec::with_capacity(total_len);

    // Header
    out.extend_from_slice(&GLB_MAGIC.to_le_bytes());
    out.extend_from_slice(&GLB_VERSION.to_le_bytes());
    out.extend_from_slice(&(total_len as u32).to_le_bytes());

    // JSON chunk
    out.extend_from_slice(&(json_bytes.len() as u32).to_le_bytes());
    out.extend_from_slice(&CHUNK_JSON.to_le_bytes());
    out.extend_from_slice(&json_bytes);

    // BIN chunk
    out.extend_from_slice(&(bin.len() as u32).to_le_bytes());
    out.extend_from_slice(&CHUNK_BIN.to_le_bytes());
    out.extend_from_slice(&bin);

    if global_min[0] == f32::MAX {
        global_min = [0.0; 3];
        global_max = [0.0; 3];
    }

    GlbStats {
        bytes: out,
        primitives: primitives_json.len(),
        vertices: total_verts,
        triangles: total_tris,
        min: global_min,
        max: global_max,
    }
}

/// Validates binary GLB structure (magic, version, total length, chunk types, alignment).
pub fn validate_glb_bytes(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() < 28 {
        return Err("GLB too short".into());
    }
    let magic = u32::from_le_bytes(bytes[0..4].try_into().unwrap());
    let version = u32::from_le_bytes(bytes[4..8].try_into().unwrap());
    let length = u32::from_le_bytes(bytes[8..12].try_into().unwrap()) as usize;
    if magic != GLB_MAGIC {
        return Err(format!("Bad GLB magic: 0x{magic:08x}"));
    }
    if version != GLB_VERSION {
        return Err(format!("Bad GLB version: {version}"));
    }
    if length != bytes.len() {
        return Err(format!("GLB length mismatch: header={length} actual={}", bytes.len()));
    }
    let json_len = u32::from_le_bytes(bytes[12..16].try_into().unwrap()) as usize;
    let json_type = u32::from_le_bytes(bytes[16..20].try_into().unwrap());
    if json_type != CHUNK_JSON || json_len % 4 != 0 || 20 + json_len + 8 > bytes.len() {
        return Err("Invalid JSON chunk".into());
    }
    let bin_hdr = 20 + json_len;
    let bin_len = u32::from_le_bytes(bytes[bin_hdr..bin_hdr + 4].try_into().unwrap()) as usize;
    let bin_type = u32::from_le_bytes(bytes[bin_hdr + 4..bin_hdr + 8].try_into().unwrap());
    if bin_type != CHUNK_BIN || bin_len % 4 != 0 || bin_hdr + 8 + bin_len != bytes.len() {
        return Err("Invalid BIN chunk".into());
    }
    Ok(())
}
