// Small copies of the heavy files for phones: every picture at half its size, the shapes untouched. npm run phone
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const pub = new URL('../public/', import.meta.url), out = new URL('phone/', pub);
const half = async (buf, mime) => { const im = sharp(buf, { limitInputPixels: false }), { width, height } = await im.metadata(), k = width > 512 ? 2 : 1; const s = im.resize(Math.round(width / k), Math.round(height / k)); return mime === 'image/png' ? s.png().toBuffer() : mime === 'image/jpeg' ? s.jpeg({ quality: 84 }).toBuffer() : s.webp({ quality: 82 }).toBuffer(); };
async function glb(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), at = 28 + n, pictures = new Map((j.images ?? []).map((i) => [i.bufferView, i.mimeType])), parts = []; let size = 0;
  const put = (o, d) => { o.byteOffset = size; o.byteLength = d.length; const pad = (4 - (d.length % 4)) % 4; parts.push(d, Buffer.alloc(pad)); size += d.length + pad; };
  for (const [i, v] of j.bufferViews.entries()) {
    // Squeezed shapes keep their bytes in the extension; the plain view beside it points at an empty buffer.
    const o = v.extensions?.EXT_meshopt_compression ?? v.extensions?.KHR_meshopt_compression ?? v; if (o.buffer !== 0) continue; const d = b.subarray(at + (o.byteOffset ?? 0), at + (o.byteOffset ?? 0) + o.byteLength); put(o, pictures.has(i) ? await half(d, pictures.get(i)) : d);
  }
  j.buffers[0].byteLength = size; let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]); const head = Buffer.alloc(20), bin = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + t.length + size, 8); head.writeUInt32LE(t.length, 12); head.writeUInt32LE(0x4e4f534a, 16); bin.writeUInt32LE(size, 0); bin.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, t, bin, ...parts]);
}
let a = 0, z = 0; const save = (name, from, d) => { const u = new URL(name, out); mkdirSync(new URL('.', u), { recursive: true }); writeFileSync(u, d); a += readFileSync(from).length; z += d.length; };
for (const dir of ['models/private/', 'models/']) for (const f of existsSync(new URL(dir, pub)) ? readdirSync(new URL(dir, pub)).filter((f) => f.endsWith('.glb') && (dir !== 'models/' || f.startsWith('guardian')) && f !== 'ade-exile.glb') : []) { const from = new URL(dir + f, pub); save(dir + f, from, await glb(from)); }
for (const f of readdirSync(new URL('textures/', pub)).filter((f) => f.endsWith('.webp'))) { const from = new URL(`textures/${f}`, pub); save(`textures/${f}`, from, await half(readFileSync(from), 'image/webp')); }
console.log(`${(a / 1e6).toFixed(1)} MB became ${(z / 1e6).toFixed(1)} MB`);
