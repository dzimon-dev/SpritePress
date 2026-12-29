import * as T from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';

export const imagePattern = /\.(png|jpe?g|webp|bmp|tga)$/i;
export const fileKey = name => name.normalize('NFC').toLowerCase();

function basename(path) {
  let name = path.split(/[?#]/)[0];
  try { name = decodeURIComponent(name); } catch { /* Literal percent sign. */ }
  return name.split(/[/\\]/).pop();
}

async function decode(blob, tga) {
  if (tga) {
    const bytes = await blob.arrayBuffer();
    const header = new DataView(bytes);
    if (header.getUint16(12,true) * header.getUint16(14,true) > 4096 * 4096) throw Error('Oversized TGA');
    const { data, width, height } = new TGALoader().parse(bytes);
    return { data, width, height };
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

// FBXLoader constructs materials synchronously. Return each slot immediately so
// its color space, wrapping and UV transforms survive asynchronous decoding.
export async function readFBX(bytes, files, overrides = new Map(), decodeImage = decode) {
  const manager = new T.LoadingManager();
  const sources = new Map(), objects = new Set(), decoded = new Map(), used = new Set();
  const missing = new Set(), failed = new Set();
  let totalBytes = bytes.byteLength;
  const local = new T.Loader(manager);
  local.load = path => {
    const texture = new T.Texture();
    sources.set(texture,path);
    if (path.startsWith('blob:')) objects.add(path);
    return texture;
  };
  manager.addHandler(/.*/, local);
  manager.setURLModifier(() => { throw Error('FBX files can only use local resources'); });

  async function image(path, fileKeyOverride) {
    const embedded = /^(blob:|data:image\/)/i.test(path);
    const key = fileKeyOverride ?? (embedded ? path : fileKey(basename(path)));
    if (!decoded.has(key)) {
      decoded.set(key, (async () => {
        let blob, tga;
        if (embedded) {
          try {
            const response = await fetch(path);
            if (!response.ok) throw Error('Unreadable embedded image');
            blob = await response.blob();
          } catch { failed.add('embedded image'); return null; }
          tga = blob.type === 'image/tga';
        } else {
          blob = files.get(key);
          if (!blob) {
            missing.add(basename(path));
            return null;
          }
          // Count only referenced sidecars. A CLI input folder may contain other models' images.
          totalBytes += blob.size;
          if (totalBytes > 50000000) throw Error('FBX and linked textures exceed 50 MB');
          used.add(key);
          tga = /\.tga$/i.test(blob.name);
        }
        try { return { image: await decodeImage(blob,tga), tga }; }
        catch { failed.add(embedded ? 'embedded image' : blob.name); return null; }
      })());
    }
    return decoded.get(key);
  }

  try {
    const model = new FBXLoader(manager).parse(bytes,'');
    const materials = new Map();
    model.traverse(node => {
      if (!node.isMesh) return;
      for (const mat of [node.material].flat()) {
        if (!materials.has(mat)) materials.set(mat, {name: mat.name || 'Material '+(materials.size+1), uv:false});
        if (node.geometry.attributes.uv) materials.get(mat).uv = true;
      }
    });
    const details = [...materials.values()];
    // An override changes only the base color. Linked normal/alpha maps stay intact.
    let index = 0;
    for (const [mat,detail] of materials) {
      const override = overrides.get(index++);
      const ref = sources.get(mat.map);
      detail.original = ref ? (/^(blob:|data:)/i.test(ref) ? 'Embedded' : basename(ref)) : 'Material color';
      if (override && detail.uv && files.has(override)) {
        const texture = mat.map?.clone() || new T.Texture();
        texture.source = new T.Source(); // A cloned texture otherwise shares the previous image.
        texture.colorSpace = T.SRGBColorSpace;
        mat.color.set(0xffffff);
        mat.map = texture;
        sources.set(texture,files.get(override).name);
        detail.override = override;
      }
    }
    const jobs = [];
    let loaded = 0;
    for (const [mat,detail] of materials) {
      for (const [slot,texture] of Object.entries(mat)) {
        if (!texture?.isTexture) continue;
        const path = sources.get(texture);
        if (!path) { mat[slot] = null; failed.add(texture.name || 'unnamed image'); continue; }
        jobs.push((async () => {
          const result = await image(path,slot==='map' ? detail.override : undefined);
          if (!result) { mat[slot] = null; return; }
          if (result.tga) {
            texture.isDataTexture = true;
            texture.unpackAlignment = 1;
          }
          texture.image = result.image;
          texture.needsUpdate = true;
          loaded++;
        })());
      }
    }
    await Promise.all(jobs);
    const unused = [...files.keys()].filter(k=>!used.has(k));
    return {model, details, loaded, missing:[...missing], failed:[...failed], unused};
  } finally {
    for (const path of objects) URL.revokeObjectURL(path);
  }
}
