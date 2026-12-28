import * as THREE from "three";

export type Row = readonly [number, number, number, number];

/**
 * Many copies of one shape in a single draw call. The shader places each copy from its own rows of four numbers, so
 * a frame uploads only those. Always instanced, because Three rebuilds a plain mesh's shader when a count leaves 1.
 */
export class Batch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private lanes: THREE.InstancedBufferAttribute[];
  private count = 0;

  constructor(scene: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, private capacity: number, lanes: string[]) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    geometry.setAttribute("position", shape.attributes.position);
    geometry.setAttribute("uv", shape.attributes.uv);
    this.lanes = lanes.map((name) => {
      const lane = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, lane);
      return lane;
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  begin() {
    this.count = 0;
  }

  /** One row per lane, in the order they were named. A full batch drops the rest. */
  add(...rows: Row[]) {
    if (this.count === this.capacity) return;
    for (let i = 0; i < rows.length; i++) this.lanes[i].setXYZW(this.count, ...rows[i]);
    this.count++;
  }

  end() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.instanceCount = this.count;
    if (!this.count) return;
    for (const lane of this.lanes) {
      lane.clearUpdateRanges();
      lane.addUpdateRange(0, this.count * 4);
      lane.needsUpdate = true;
    }
  }
}
