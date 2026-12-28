// Cuts the files the game downloads down to what it draws. Runs after optimize-models.mjs and is safe to repeat.
// Needs ffmpeg with libwebp.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ffmpeg writes the image's length last, so the output has to be a file. A pipe leaves the header unfinished.
const scratch = join(tmpdir(), `pack-${process.pid}.webp`);
function webp(input, size, quality) {
  execFileSync("ffmpeg", [
    "-loglevel", "error", "-y", "-i", "pipe:0", "-vf", `scale='min(${size},iw)':-2:flags=lanczos`,
    "-c:v", "libwebp", "-preset", "photo", "-quality", String(quality), scratch,
  ], { input });
  const image = readFileSync(scratch);
  rmSync(scratch);
  if (image.readUInt32LE(4) !== image.length - 8) throw new Error("Unfinished WebP");
  return image;
}

mkdirSync("public/textures/runtime", { recursive: true });
for (const name of ["asphalt", "yard", "dune", "fog"]) {
  writeFileSync(`public/textures/runtime/${name}.webp`, webp(readFileSync(`public/textures/${name}.jpg`), 1024, 72));
}

const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** The crowd shader reads base colour only. The operator and the bosses are lit in full.
 *  The ghost and mummy are not here: they hold one clip and no images, so there is nothing to cut. */
const CHARACTERS = {
  trooper: { clips: ["idle-a", "walk", "jog", "jump-2", "zombie-walk"], lit: true },
  zombie: { clips: ["zombie-walk", "jog", "punch-cross", "death-d"] },
  zribcage: { clips: ["Crawl"] },
  skeleton: { clips: ["walk"] },
  scorpion: { clips: ["walk"] },
};

function pack(name, { clips, lit = false }) {
  const target = `public/models/runtime/${name}.glb`;
  const source = existsSync(target) ? target : `public/models/${name}.glb`;
  const glb = readFileSync(source);
  const end = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString("utf8", 20, end));
  const bin = glb.subarray(end + 8);
  const chunks = [], views = [];
  let length = 0;
  const store = (bytes, extra = {}) => {
    const pad = (4 - (length % 4)) % 4;
    chunks.push(Buffer.alloc(pad), bytes);
    length += pad;
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...extra });
    length += bytes.length;
    return views.length - 1;
  };

  const missing = clips.filter((clip) => !doc.animations?.some((a) => a.name === clip));
  if (missing.length) throw new Error(`${source} has no ${missing.join()}. It has ${doc.animations?.map((a) => a.name)}`);
  doc.animations = doc.animations.filter((a) => clips.includes(a.name));

  // Copy each accessor out on its own, so anything no longer referenced is left behind.
  const moved = new Map(), accessors = [];
  const keep = (index, target) => {
    if (index === undefined) return undefined;
    if (moved.has(index)) return moved.get(index);
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
    if (a.sparse) throw new Error("Sparse accessors are not handled");
    const size = WIDTH[a.type] * BYTES[a.componentType], stride = view.byteStride ?? size;
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const bytes = Buffer.alloc(size * a.count);
    for (let i = 0; i < a.count; i++) bin.copy(bytes, i * size, start + i * stride, start + i * stride + size);
    const { byteOffset, ...rest } = a;
    accessors.push({ ...rest, bufferView: store(bytes, target ? { target } : {}) });
    moved.set(index, accessors.length - 1);
    return accessors.length - 1;
  };
  for (const mesh of doc.meshes) for (const part of mesh.primitives) {
    part.indices = keep(part.indices, 34963);
    for (const key of Object.keys(part.attributes)) part.attributes[key] = keep(part.attributes[key], 34962);
    for (const morph of part.targets ?? []) for (const key of Object.keys(morph)) morph[key] = keep(morph[key], 34962);
  }
  for (const skin of doc.skins ?? []) skin.inverseBindMatrices = keep(skin.inverseBindMatrices);
  for (const clip of doc.animations) for (const s of clip.samplers) {
    s.input = keep(s.input);
    s.output = keep(s.output);
  }

  const textures = [], images = [], placed = new Map();
  const place = (slot) => {
    if (!slot) return undefined;
    const texture = doc.textures[slot.index];
    const from = texture.extensions?.EXT_texture_webp?.source ?? texture.source;
    const image = doc.images[from];
    if (!placed.has(from)) {
      if (image.uri) {
        images.push({ uri: image.uri.startsWith("../") || image.uri.startsWith("data:") ? image.uri : `../${image.uri}` });
        textures.push({ ...texture, source: images.length - 1 });
      } else {
        const view = doc.bufferViews[image.bufferView];
        const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
        // The small PNGs are colour palettes, which lossy compression would smear.
        const photo = image.mimeType === "image/jpeg", mimeType = photo ? "image/webp" : image.mimeType;
        images.push({ mimeType, bufferView: store(photo ? webp(bytes, 512, 80) : bytes) });
        textures.push(mimeType === "image/webp"
          ? { sampler: texture.sampler, extensions: { EXT_texture_webp: { source: images.length - 1 } } }
          : { sampler: texture.sampler, source: images.length - 1 });
      }
      placed.set(from, textures.length - 1);
    }
    return { ...slot, index: placed.get(from) };
  };
  for (const material of doc.materials ?? []) {
    const pbr = material.pbrMetallicRoughness ?? {};
    pbr.baseColorTexture = place(pbr.baseColorTexture);
    pbr.metallicRoughnessTexture = lit ? place(pbr.metallicRoughnessTexture) : undefined;
    material.normalTexture = lit ? place(material.normalTexture) : undefined;
  }
  const embedded = images.some((i) => i.mimeType === "image/webp");
  const extensions = new Set((doc.extensionsUsed ?? []).concat(embedded ? "EXT_texture_webp" : []));
  Object.assign(doc, {
    accessors, bufferViews: views, buffers: [{ byteLength: length }],
    images: images.length ? images : undefined, textures: textures.length ? textures : undefined,
    extensionsUsed: extensions.size ? [...extensions] : undefined,
    extensionsRequired: embedded ? ["EXT_texture_webp"] : doc.extensionsRequired,
  });

  let json = Buffer.from(JSON.stringify(doc));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  let body = Buffer.concat(chunks);
  body = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + body.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(body.length, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  const out = Buffer.concat([head, json, mid, body]);
  writeFileSync(target, out);
  console.log(name.padEnd(10), glb.length, "->", out.length);
}

for (const [name, options] of Object.entries(CHARACTERS)) pack(name, options);
