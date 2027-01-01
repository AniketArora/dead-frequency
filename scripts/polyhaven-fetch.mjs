// Downloads the CC0 Poly Haven models listed in assets/polyhaven.json at 1k into assets/.cache/polyhaven.
// Then run: blender -b -P scripts/polyhaven-props.py   (reduces and exports each to public/models/ph/)
import { mkdir, writeFile, readFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";

const list = JSON.parse(await readFile("assets/polyhaven.json", "utf8"));
for (const { id } of list) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const gltf = files.gltf["1k"].gltf;
  const root = join("assets/.cache/polyhaven", id);
  const jobs = [[`${id}.gltf`, gltf.url], ...Object.entries(gltf.include).map(([path, { url }]) => [path, url])];
  for (const [path, url] of jobs) {
    const out = join(root, path);
    try { await access(out); continue; } catch {}
    await mkdir(dirname(out), { recursive: true });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    await writeFile(out, Buffer.from(await res.arrayBuffer()));
  }
  console.log(id, jobs.length, "files");
}
