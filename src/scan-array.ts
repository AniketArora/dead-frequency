import * as THREE from "three";

/** Layer order inside both scan arrays. */
export const SCAN_LAYER = { asphalt: 0, potholes: 1, slab: 2 } as const;

let reader: WebGL2RenderingContext | null | undefined;

/**
 * The image's exact bytes, bottom row first like a flipped texture. A 2D canvas would premultiply
 * the alpha, which holds roughness and height here, so the bytes are read back through WebGL instead.
 */
function bytes(image: TexImageSource, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  reader ??= document.createElement("canvas").getContext("webgl2");
  const gl = reader;
  if (gl && !gl.isContextLost()) {
    const texture = gl.createTexture(), buffer = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (complete) gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(buffer);
    gl.deleteTexture(texture);
    if (complete && gl.getError() === gl.NO_ERROR) return out;
  }
  // No WebGL 2: a 2D canvas is close enough, though faint alpha loses some colour precision.
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.translate(0, height);
  c.scale(1, -1);
  c.drawImage(image as CanvasImageSource, 0, 0, width, height);
  out.set(c.getImageData(0, 0, width, height).data);
  return out;
}

/**
 * Packs same-sized scans into one array texture, so the floor binds one texture where it bound
 * three. WebGPU allows only 16 sampled textures per shader stage on many devices.
 */
export function scanArray(maps: THREE.Texture[], color: THREE.ColorSpace, name: string): THREE.DataArrayTexture {
  const first = maps[0].image as { width: number; height: number };
  const { width, height } = first;
  const data = new Uint8Array(width * height * 4 * maps.length);
  maps.forEach((map, layer) => data.set(bytes(map.image as TexImageSource, width, height), layer * width * height * 4));
  return layered(data, width, height, maps.length, color, name);
}

/** A 1×1 array of flat colours, for a floor drawn before the scans arrive. */
export function flatArray(layers: number[][], color: THREE.ColorSpace): THREE.DataArrayTexture {
  return layered(new Uint8Array(layers.flat()), 1, 1, layers.length, color, "Flat scan stand-in");
}

function layered(data: Uint8Array, width: number, height: number, depth: number, color: THREE.ColorSpace, name: string) {
  const map = new THREE.DataArrayTexture(data, width, height, depth);
  map.name = name;
  map.colorSpace = color;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = width > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  map.generateMipmaps = width > 1;
  map.needsUpdate = true;
  return map;
}
