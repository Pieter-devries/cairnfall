//! Manifold 3D primitive mesh generator and transforms (Z-up Sculta convention).
//! Owned by @art-models.

use std::f32::consts::PI;

#[derive(Clone, Debug)]
pub struct Material {
    pub name: String,
    pub color: [f32; 4],
    pub metallic: f32,
    pub roughness: f32,
}

impl Default for Material {
    fn default() -> Self {
        Self {
            name: "frost_stone".to_string(),
            color: [0.78, 0.85, 0.92, 1.0],
            metallic: 0.1,
            roughness: 0.65,
        }
    }
}

#[derive(Clone, Debug)]
pub struct SubMesh {
    pub material: Material,
    pub positions: Vec<[f32; 3]>,
    pub normals: Vec<[f32; 3]>,
    pub indices: Vec<u32>,
}

impl SubMesh {
    pub fn new(material: Material) -> Self {
        Self {
            material,
            positions: Vec::new(),
            normals: Vec::new(),
            indices: Vec::new(),
        }
    }

    pub fn translate(&mut self, dx: f32, dy: f32, dz: f32) {
        for p in &mut self.positions {
            p[0] += dx;
            p[1] += dy;
            p[2] += dz;
        }
    }

    pub fn scale(&mut self, sx: f32, sy: f32, sz: f32) {
        let isx = if sx.abs() > 1e-6 { 1.0 / sx } else { 1.0 };
        let isy = if sy.abs() > 1e-6 { 1.0 / sy } else { 1.0 };
        let isz = if sz.abs() > 1e-6 { 1.0 / sz } else { 1.0 };
        for p in &mut self.positions {
            p[0] *= sx;
            p[1] *= sy;
            p[2] *= sz;
        }
        for n in &mut self.normals {
            let nx = n[0] * isx;
            let ny = n[1] * isy;
            let nz = n[2] * isz;
            let len = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-6);
            n[0] = nx / len;
            n[1] = ny / len;
            n[2] = nz / len;
        }
        // Flip winding if negative parity scale
        if sx * sy * sz < 0.0 {
            for tri in self.indices.chunks_exact_mut(3) {
                tri.swap(1, 2);
            }
        }
    }

    pub fn rotate_deg(&mut self, rx_deg: f32, ry_deg: f32, rz_deg: f32) {
        let (sx, cx) = (rx_deg.to_radians().sin(), rx_deg.to_radians().cos());
        let (sy, cy) = (ry_deg.to_radians().sin(), ry_deg.to_radians().cos());
        let (sz, cz) = (rz_deg.to_radians().sin(), rz_deg.to_radians().cos());

        let rot_vec = |v: [f32; 3]| -> [f32; 3] {
            // Intrinsic X -> Y -> Z rotation
            let y1 = v[1] * cx - v[2] * sx;
            let z1 = v[1] * sx + v[2] * cx;
            let x1 = v[0];

            let x2 = x1 * cy + z1 * sy;
            let z2 = -x1 * sy + z1 * cy;
            let y2 = y1;

            let x3 = x2 * cz - y2 * sz;
            let y3 = x2 * sz + y2 * cz;
            let z3 = z2;
            [x3, y3, z3]
        };

        for p in &mut self.positions {
            *p = rot_vec(*p);
        }
        for n in &mut self.normals {
            let r = rot_vec(*n);
            let len = (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]).sqrt().max(1e-6);
            *n = [r[0] / len, r[1] / len, r[2] / len];
        }
    }

    /// Converts Z-up Sculta coordinates to Y-up glTF 2.0 coordinates: (x, y, z) -> (x, z, -y).
    /// Determinant of this basis change is +1, preserving outward CCW winding.
    pub fn z_up_to_y_up(&mut self) {
        for p in &mut self.positions {
            let [x, y, z] = *p;
            *p = [x, z, -y];
        }
        for n in &mut self.normals {
            let [x, y, z] = *n;
            *n = [x, z, -y];
        }
    }

    pub fn triangle_count(&self) -> usize {
        self.indices.len() / 3
    }
}

#[derive(Clone, Debug)]
pub struct MeshGroup {
    pub meshes: Vec<SubMesh>,
}

impl MeshGroup {
    pub fn single(mesh: SubMesh) -> Self {
        Self { meshes: vec![mesh] }
    }

    pub fn empty() -> Self {
        Self { meshes: Vec::new() }
    }

    pub fn merge(&mut self, other: MeshGroup) {
        self.meshes.extend(other.meshes);
    }

    pub fn translate(&mut self, dx: f32, dy: f32, dz: f32) {
        for m in &mut self.meshes {
            m.translate(dx, dy, dz);
        }
    }

    pub fn scale(&mut self, sx: f32, sy: f32, sz: f32) {
        for m in &mut self.meshes {
            m.scale(sx, sy, sz);
        }
    }

    pub fn rotate_deg(&mut self, rx: f32, ry: f32, rz: f32) {
        for m in &mut self.meshes {
            m.rotate_deg(rx, ry, rz);
        }
    }

    pub fn set_material(&mut self, mat: Material) {
        for m in &mut self.meshes {
            m.material = mat.clone();
        }
    }
}

fn push_quad(
    positions: &mut Vec<[f32; 3]>,
    normals: &mut Vec<[f32; 3]>,
    indices: &mut Vec<u32>,
    p0: [f32; 3],
    p1: [f32; 3],
    p2: [f32; 3],
    p3: [f32; 3],
    n: [f32; 3],
) {
    let base = positions.len() as u32;
    positions.extend_from_slice(&[p0, p1, p2, p3]);
    normals.extend_from_slice(&[n, n, n, n]);
    indices.extend_from_slice(&[base, base + 1, base + 2, base, base + 2, base + 3]);
}

/// Axis-aligned box centered at origin with dimensions (sx, sy, sz).
pub fn make_box(sx: f32, sy: f32, sz: f32) -> SubMesh {
    let hx = sx * 0.5;
    let hy = sy * 0.5;
    let hz = sz * 0.5;
    let mut m = SubMesh::new(Material::default());

    // +Z top
    push_quad(&mut m.positions, &mut m.normals, &mut m.indices, [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], [0.0, 0.0, 1.0]);
    // -Z bottom
    push_quad(&mut m.positions, &mut m.normals, &mut m.indices, [-hx, hy, -hz], [hx, hy, -hz], [hx, -hy, -hz], [-hx, -hy, -hz], [0.0, 0.0, -1.0]);
    // +X right
    push_quad(&mut m.positions, &mut m.normals, &mut m.indices, [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz], [1.0, 0.0, 0.0]);
    // -X left
    push_quad(&mut m.positions, &mut m.normals, &mut m.indices, [-hx, hy, -hz], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-1.0, 0.0, 0.0]);
    // +Y back
    push_quad(&mut m.positions, &mut m.normals, &mut m.indices, [hx, hy, -hz], [-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [0.0, 1.0, 0.0]);
    // -Y front
    push_quad(&mut m.positions, &mut m.normals, &mut m.indices, [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], [0.0, -1.0, 0.0]);

    m
}

/// Closed cylinder along Z axis from -h/2 to +h/2.
pub fn make_cyl(radius: f32, height: f32, segs: usize) -> SubMesh {
    make_cone(radius, radius, height, segs)
}

/// Closed frustum/cone along Z axis: bottom radius r0 at -h/2, top radius r1 at +h/2.
pub fn make_cone(r0: f32, r1: f32, height: f32, segs: usize) -> SubMesh {
    let segs = segs.max(3);
    let hz = height * 0.5;
    let mut m = SubMesh::new(Material::default());

    // Side surface
    let slope = (r0 - r1) / height.max(1e-5);
    let nz_len = (1.0 + slope * slope).sqrt();
    let nz = slope / nz_len;
    let nr = 1.0 / nz_len;

    for i in 0..segs {
        let a0 = (i as f32 / segs as f32) * 2.0 * PI;
        let a1 = ((i + 1) as f32 / segs as f32) * 2.0 * PI;
        let (c0, s0) = (a0.cos(), a0.sin());
        let (c1, s1) = (a1.cos(), a1.sin());

        let b0 = [r0 * c0, r0 * s0, -hz];
        let b1 = [r0 * c1, r0 * s1, -hz];
        let t1 = [r1 * c1, r1 * s1, hz];
        let t0 = [r1 * c0, r1 * s0, hz];

        let n0 = [c0 * nr, s0 * nr, nz];
        let n1 = [c1 * nr, s1 * nr, nz];

        if r1 <= 1e-5 && r0 > 1e-5 {
            // Sharp top apex cone triangle
            let base = m.positions.len() as u32;
            let am = (a0 + a1) * 0.5;
            let nm = [am.cos() * nr, am.sin() * nr, nz];
            m.positions.extend_from_slice(&[b0, b1, [0.0, 0.0, hz]]);
            m.normals.extend_from_slice(&[n0, n1, nm]);
            m.indices.extend_from_slice(&[base, base + 1, base + 2]);
        } else if r0 <= 1e-5 && r1 > 1e-5 {
            // Sharp bottom apex inverted cone triangle
            let base = m.positions.len() as u32;
            let am = (a0 + a1) * 0.5;
            let nm = [am.cos() * nr, am.sin() * nr, nz];
            m.positions.extend_from_slice(&[[0.0, 0.0, -hz], t1, t0]);
            m.normals.extend_from_slice(&[nm, n1, n0]);
            m.indices.extend_from_slice(&[base, base + 1, base + 2]);
        } else if r0 > 1e-5 && r1 > 1e-5 {
            let base = m.positions.len() as u32;
            m.positions.extend_from_slice(&[b0, b1, t1, t0]);
            m.normals.extend_from_slice(&[n0, n1, n1, n0]);
            m.indices
                .extend_from_slice(&[base, base + 1, base + 2, base, base + 2, base + 3]);
        }
    }

    // Bottom cap (-Z)
    if r0 > 1e-5 {
        let center_idx = m.positions.len() as u32;
        m.positions.push([0.0, 0.0, -hz]);
        m.normals.push([0.0, 0.0, -1.0]);
        for i in 0..segs {
            let a = (i as f32 / segs as f32) * 2.0 * PI;
            m.positions.push([r0 * a.cos(), r0 * a.sin(), -hz]);
            m.normals.push([0.0, 0.0, -1.0]);
        }
        for i in 0..segs {
            let cur = center_idx + 1 + i as u32;
            let nxt = center_idx + 1 + ((i + 1) % segs) as u32;
            m.indices.extend_from_slice(&[center_idx, nxt, cur]);
        }
    }

    // Top cap (+Z)
    if r1 > 1e-5 {
        let center_idx = m.positions.len() as u32;
        m.positions.push([0.0, 0.0, hz]);
        m.normals.push([0.0, 0.0, 1.0]);
        for i in 0..segs {
            let a = (i as f32 / segs as f32) * 2.0 * PI;
            m.positions.push([r1 * a.cos(), r1 * a.sin(), hz]);
            m.normals.push([0.0, 0.0, 1.0]);
        }
        for i in 0..segs {
            let cur = center_idx + 1 + i as u32;
            let nxt = center_idx + 1 + ((i + 1) % segs) as u32;
            m.indices.extend_from_slice(&[center_idx, cur, nxt]);
        }
    }

    m
}

/// UV sphere centered at origin.
pub fn make_sphere(radius: f32, segs: usize, rings: usize) -> SubMesh {
    let segs = segs.max(8);
    let rings = rings.max(6);
    let mut m = SubMesh::new(Material::default());

    for r in 0..=rings {
        let phi = (r as f32 / rings as f32) * PI; // 0 (+Z pole) .. PI (-Z pole)
        let sin_p = phi.sin();
        let cos_p = phi.cos();
        for s in 0..=segs {
            let theta = (s as f32 / segs as f32) * 2.0 * PI;
            let nx = sin_p * theta.cos();
            let ny = sin_p * theta.sin();
            let nz = cos_p;
            m.positions.push([radius * nx, radius * ny, radius * nz]);
            m.normals.push([nx, ny, nz]);
        }
    }

    let stride = (segs + 1) as u32;
    let rings_u = rings as u32;
    for r in 0..rings_u {
        for s in 0..segs as u32 {
            let a = r * stride + s;
            let b = (r + 1) * stride + s;
            let c = (r + 1) * stride + (s + 1);
            let d = r * stride + (s + 1);
            // Skip degenerate zero-area pole triangles at r == 0 (a == d) and r == rings - 1 (b == c)
            if r < rings_u - 1 {
                m.indices.extend_from_slice(&[a, b, c]);
            }
            if r > 0 {
                m.indices.extend_from_slice(&[a, c, d]);
            }
        }
    }

    m
}
