import * as THREE from "three";

/** Identical solids share a draw. Keep the originals for faded silhouettes and child lights. */
export class StaticProps {
  private groups = new Map<THREE.BufferGeometry, THREE.Mesh[]>();
  private batches: { mesh: THREE.InstancedMesh; sources: THREE.Mesh[]; ids: Int32Array }[] = [];

  add(source: THREE.Mesh) {
    const group = this.groups.get(source.geometry);
    if (group) group.push(source);
    else this.groups.set(source.geometry, [source]);
    return source;
  }

  build(world: THREE.Group) {
    for (const [geometry, sources] of this.groups) {
      if (sources.length < 2) continue;
      const mesh = new THREE.InstancedMesh(geometry, sources[0].material, sources.length);
      mesh.frustumCulled = false;
      mesh.count = 0;
      world.add(mesh);
      this.batches.push({ mesh, sources, ids: new Int32Array(sources.length).fill(-1) });
    }
  }

  update() {
    for (const { mesh, sources, ids } of this.batches) {
      let count = 0, changed = false;
      for (const source of sources) {
        if (!source.visible) continue;
        if (source.material !== mesh.material) {
          source.layers.enable(0);
          continue;
        }
        source.layers.disable(0);
        if (ids[count] !== source.id) {
          ids[count] = source.id;
          mesh.setMatrixAt(count, source.matrix);
          changed = true;
        }
        count++;
      }
      mesh.visible = count > 0;
      mesh.count = count;
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear() {
    for (const { mesh } of this.batches) mesh.dispose();
    this.batches.length = 0;
    this.groups.clear();
  }
}
