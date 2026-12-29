/// <reference types="@webgpu/types" />
import { Box3, Matrix4, Vector3 } from "three";
import source from "./visibility.wgsl?raw";

function pack(target: Float32Array, index: number, box: Box3, pad: number) {
  const { min, max } = box;
  target.set([min.x-pad,min.y-pad,min.z-pad,0,max.x+pad,max.y+pad,max.z+pad,0], index*8);
}

const limit = 32;

/** Cache a visibility mask for stationary views. Moving views always use the CPU frustum. */
export class Visibility {
  private buffers: GPUBuffer[] = [];
  private passes;
  private readback;
  private matrix = new Matrix4();
  private inverse = new Matrix4();
  private data = new Float32Array(36);
  private solids = new Float32Array(limit*8);
  private previous: Box3[] = [];
  private epoch = 0;
  private stable = 0;
  private pending = false;
  private mask?: Uint32Array;
  private closed = false;

  constructor(private device: GPUDevice, private boxes: Box3[]) {
    const buffer = (size: number, usage: number) => {
      const result = device.createBuffer({size, usage});
      this.buffers.push(result);
      return result;
    };
    const { STORAGE, COPY_DST, COPY_SRC, MAP_READ, UNIFORM } = GPUBufferUsage;
    const input = new Float32Array(boxes.length * 8);
    boxes.forEach((box,i) => pack(input,i,box,.12));
    const bytes = boxes.length * 4;
    const bindings = [
      buffer(this.data.byteLength, UNIFORM|COPY_DST),
      buffer(this.solids.byteLength, STORAGE|COPY_DST),
      buffer(input.byteLength, STORAGE|COPY_DST),
      buffer((2048+128)*4, STORAGE),
      buffer(bytes, STORAGE|COPY_SRC),
    ];
    device.queue.writeBuffer(bindings[2],0,input);
    this.readback = buffer(bytes, MAP_READ|COPY_DST);
    const module = device.createShaderModule({code:source});
    const layout = device.createBindGroupLayout({entries: bindings.map((_,binding) => ({
      binding, visibility: GPUShaderStage.COMPUTE, buffer: {type: binding === 0 ? "uniform" : binding < 3 ? "read-only-storage" : "storage"},
    }))});
    const group = device.createBindGroup({layout, entries: bindings.map((buffer,binding)=>({binding,resource:{buffer}}))});
    const pipelineLayout = device.createPipelineLayout({bindGroupLayouts:[layout]});
    this.passes = ["raster","reduce","cull"].map(entryPoint => ({
      group, pipeline:device.createComputePipeline({layout:pipelineLayout,compute:{module,entryPoint}}),
    }));
  }

  update(matrix: Matrix4, eye: Vector3, cover: Box3[]) {
    if (this.closed) return;
    const coverChanged = this.previous.length !== cover.length || cover.some((box,i)=>box !== this.previous[i]);
    if (coverChanged || matrix.elements.some((value, i) => Math.abs(value-this.matrix.elements[i]) > 1e-6)) {
      this.epoch++;
      if (coverChanged) this.previous = cover.slice();
      this.matrix.copy(matrix);
      this.stable = 0;
      this.mask = undefined;
    }
    if (this.mask || this.pending || ++this.stable < 4) return this.mask;
    this.pending = true;
    const count = Math.min(cover.length, limit);
    const nearest = cover.slice().sort((a,b) => a.distanceToPoint(eye)-b.distanceToPoint(eye));
    for (let i=0;i<count;i++) pack(this.solids,i,nearest[i],-.05);
    matrix.toArray(this.data);
    this.inverse.copy(matrix).invert().toArray(this.data,16);
    eye.toArray(this.data,32);
    this.data[35] = count;
    const {device,readback} = this;
    device.queue.writeBuffer(this.buffers[0],0,this.data);
    device.queue.writeBuffer(this.buffers[1],0,this.solids);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    for (const [i,{pipeline,group}] of this.passes.entries()) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0,group);
      if (i===0) pass.dispatchWorkgroups(8,4);
      else if (i===1) pass.dispatchWorkgroups(2,1);
      else pass.dispatchWorkgroups(Math.ceil(this.boxes.length/64));
    }
    pass.end();
    encoder.copyBufferToBuffer(this.buffers[4],0,readback,0,readback.size);
    device.queue.submit([encoder.finish()]);
    const submitted = this.epoch;
    readback.mapAsync(GPUMapMode.READ).then(() => {
      if (!this.closed && this.epoch === submitted) {
        const mask = new Uint32Array(readback.getMappedRange().slice(0));
        if (mask.some(Boolean)) this.mask = mask;
        else this.closed = true;
      }
      readback.unmap();
    }).catch(() => this.dispose()).finally(() => { this.pending = false; });
  }

  dispose() {
    this.closed = true;
    for (const buffer of this.buffers) buffer.destroy();
  }
}
