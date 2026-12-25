import { mkdir, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

function isInArrow(nx, ny) {
  if (Math.abs(nx - 0.5) <= 0.068 && ny >= 0.23 && ny <= 0.65) return true;
  if (ny >= 0.48 && ny <= 0.72) {
    const dist = Math.abs(nx - 0.5);
    const target = 0.72 - ny;
    if (Math.abs(dist - target) <= 0.072 && dist <= 0.24) return true;
  }
  return Math.abs(nx - 0.5) <= 0.25 && ny >= 0.77 && ny <= 0.84;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const r = size * 0.24;
  const min = size * 0.04;
  const max = size - min;
  const samples = 4;
  const total = samples * samples;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let covBg = 0;
      let covFg = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          const cx = Math.max(min + r, Math.min(max - r, px));
          const cy = Math.max(min + r, Math.min(max - r, py));
          if (Math.hypot(px - cx, py - cy) <= r) {
            covBg += 1;
            if (isInArrow(px / size, py / size)) covFg += 1;
          }
        }
      }
      const aBg = covBg / total;
      const blend = aBg > 0 ? covFg / total / aBg : 0;
      const t = (x + y) / (2 * size);
      const br = Math.round(10 * (1 - t));
      const bg = Math.round(132 + (113 - 132) * t);
      const bb = Math.round(255 + (227 - 255) * t);
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(br * (1 - blend) + 255 * blend);
      rgba[idx + 1] = Math.round(bg * (1 - blend) + 255 * blend);
      rgba[idx + 2] = Math.round(bb * (1 - blend) + 255 * blend);
      rgba[idx + 3] = Math.round(aBg * 255);
    }
  }
  return encodePng(size, size, rgba);
}

export async function generateIcons(targetDir) {
  await mkdir(targetDir, { recursive: true });
  for (const size of [16, 48, 128]) {
    await writeFile(`${targetDir}/icon-${size}.png`, renderIcon(size));
  }
}
