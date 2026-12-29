struct Bounds { lo: vec4f, hi: vec4f }
struct View { vp: mat4x4f, inverseVP: mat4x4f, eye: vec4f }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> cover: array<Bounds>;
@group(0) @binding(2) var<storage, read> objects: array<Bounds>;
@group(0) @binding(3) var<storage, read_write> depth: array<f32>;
@group(0) @binding(4) var<storage, read_write> visible: array<u32>;

fn hit(box: Bounds, ray: vec3f) -> f32 {
  let a = (box.lo.xyz - view.eye.xyz) / ray;
  let b = (box.hi.xyz - view.eye.xyz) / ray;
  let entry = min(a,b);
  let exit = max(a,b);
  let first = max(max(entry.x, entry.y), entry.z);
  let last = min(min(exit.x, exit.y), exit.z);
  return select(1e6, first, first > 0.2 && first < last);
}

// A tile is covered only when all four rays enter the same convex solid.
// Ray lengths are in camera-forward metres (clip w).
@compute @workgroup_size(8,8)
fn raster(@builtin(global_invocation_id) id: vec3u) {
  var rays: array<vec3f,4>;
  for (var k=0u; k<4u; k++) {
    let uv = (vec2f(id.xy) + vec2f(f32(k&1u),f32(k>>1u))) / vec2f(32,16) - 1;
    let world = view.inverseVP * vec4f(uv, 0.5, 1);
    rays[k] = world.xyz - view.eye.xyz * world.w;
  }
  var nearest = 1e6;
  for (var i=0u; i<u32(view.eye.w); i++) {
    let box = cover[i];
    let d = max(max(hit(box,rays[0]),hit(box,rays[1])),max(hit(box,rays[2]),hit(box,rays[3])));
    nearest = min(nearest, d);
  }
  depth[id.y*64u+id.x] = nearest;
}

@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id: vec3u) {
  var farthest = 0.0;
  let start = id.y*256u+id.x*4u;
  for (var i=0u; i<16u; i++) {
    farthest = max(farthest, depth[start + (i/4u)*64u + i%4u]);
  }
  depth[2048u + id.y*16u + id.x] = farthest;
}

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&objects)) { return; }
  let box = objects[id.x];
  var lo = vec2f(1e6);
  var hi = vec2f(-1e6);
  var front = 1e6;
  var back = -1e6;
  visible[id.x] = 1u;
  for (var i=0u; i<8u; i++) {
    let corner = select(box.lo.xyz,box.hi.xyz,(vec3u(i) & vec3u(1,2,4)) != vec3u(0));
    let p = view.vp * vec4f(corner,1);
    back = max(back,p.w);
    front = min(front,p.w);
    if (p.w < 0.2) { continue; }
    lo = min(lo,p.xy/p.w);
    hi = max(hi,p.xy/p.w);
  }
  if (back < 0.0) { visible[id.x] = 0u; return; }
  if (front < 0.2) { return; }
  if (any(lo > vec2f(1.01)) || any(hi < vec2f(-1.01))) { visible[id.x] = 0u; return; }
  if (any(lo < vec2f(-1)) || any(hi > vec2f(1))) { return; }
  let large = any((hi-lo)*vec2f(32,16) > vec2f(4));
  let size = select(vec2f(32,16),vec2f(8,4),large);
  let a = vec2u((lo+1)*size);
  let b = min(vec2u((hi+1)*size),vec2u(size*2)-1u);
  for (var y=a.y; y<=b.y; y++) {
    for (var x=a.x; x<=b.x; x++) {
      if (depth[select(y*64u+x,2048u+y*16u+x,large)] + 0.1 >= front) { return; }
    }
  }
  visible[id.x] = 0u;
}
