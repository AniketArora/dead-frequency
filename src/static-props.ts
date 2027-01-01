import * as THREE from "three";

/** Identical solids share a draw. Keep the originals for faded silhouettes and child lights. */
export class StaticProps {
  private groups = new Map<THREE.BufferGeometry, THREE.Mesh[]>();
  private batches: { mesh: THREE.InstancedMesh; sources: THREE.Mesh[]; ids: Int32Array; distant: boolean }[] = [];

  add(source: THREE.Mesh) {
    const group = this.groups.get(source.geometry);
    if (group) group.push(source);
    else this.groups.set(source.geometry, [source]);
    return source;
  }

  build(world: THREE.Group) {
    for (const [geometry, sources] of this.groups) {
      if (sources.length < 2) continue;
      const addBatch = (shape: THREE.BufferGeometry, distant: boolean) => {
        const mesh = new THREE.InstancedMesh(shape, sources[0].material, sources.length);
        mesh.frustumCulled = false;
        mesh.count = 0;
        world.add(mesh);
        this.batches.push({ mesh, sources, ids: new Int32Array(sources.length).fill(-1), distant });
      };
      addBatch(geometry, false);
      if (sources[0].userData.distant) addBatch(sources[0].userData.distant, true);
    }
  }

  update(camera?: THREE.Vector3, lean = false) {
    for (const { mesh, sources, ids, distant } of this.batches) {
      let count = 0, first = Infinity, end = 0;
      for (const source of sources) {
        if (!source.visible) continue;
        if (source.material !== mesh.material) {
          source.layers.enable(0);
          continue;
        }
        source.layers.disable(0);
        if (source.userData.distant && camera) {
          const threshold = (lean ? 32 : 50) - (source.userData.far ? 6 : 0);
          source.userData.far = source.position.distanceToSquared(camera) > threshold ** 2;
          if (distant !== source.userData.far) continue;
        } else if (distant) continue;
        if (ids[count] !== source.id) {
          ids[count] = source.id;
          mesh.setMatrixAt(count, source.matrix);
          first = Math.min(first, count);
          end = count + 1;
        }
        count++;
      }
      mesh.visible = count > 0;
      mesh.count = count;
      if (end) {
        mesh.instanceMatrix.addUpdateRange(first * 16, (end - first) * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  clear() {
    for (const { mesh } of this.batches) mesh.dispose();
    this.batches.length = 0;
    this.groups.clear();
  }
}
