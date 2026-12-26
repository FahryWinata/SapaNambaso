'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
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
    const rowStart = y * stride;
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function insideRoundedRect(x, y, rx, ry, rw, rh, rad) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + rad, Math.min(x, rx + rw - rad));
  const cy = Math.max(ry + rad, Math.min(y, ry + rh - rad));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  const dx = px - (x1 + t * vx);
  const dy = py - (y1 + t * vy);
  return Math.sqrt(dx * dx + dy * dy);
}

function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 512;

  for (let y = 0; y < size; y += 1) {
    const t = y / Math.max(1, size - 1);
    const bgR = Math.round(12 + (7 - 12) * t);
    const bgG = Math.round(61 + (89 - 61) * t);
    const bgB = Math.round(125 + (133 - 125) * t);

    for (let x = 0; x < size; x += 1) {
      let r = bgR;
      let g = bgG;
      let b = bgB;
      const a = 255;

      // White inner card inside safe zone
      if (insideRoundedRect(x, y, 88 * s, 96 * s, 336 * s, 320 * s, 38 * s)) {
        r = 255;
        g = 255;
        b = 255;

        // Gold accent bar at top of card
        if (insideRoundedRect(x, y, 120 * s, 132 * s, 176 * s, 28 * s, 14 * s)) {
          r = 255;
          g = 182;
          b = 56;
        } else if (
          insideRoundedRect(x, y, 120 * s, 188 * s, 148 * s, 22 * s, 11 * s) ||
          insideRoundedRect(x, y, 120 * s, 234 * s, 112 * s, 22 * s, 11 * s) ||
          insideRoundedRect(x, y, 120 * s, 280 * s, 128 * s, 22 * s, 11 * s)
        ) {
          r = 186;
          g = 230;
          b = 253;
        }

        // Bold magnifying glass symbol on lower-right of card
        const cx = 316 * s;
        const cy = 286 * s;
        const dist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
        const inRing = dist >= 42 * s && dist <= 64 * s;
        const inHandle = distToSegment(x, y, 354 * s, 324 * s, 392 * s, 362 * s) <= 13 * s;
        if (inRing || inHandle) {
          r = 12;
          g = 61;
          b = 125;
        }
      }

      const idx = (y * size + x) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = a;
    }
  }
  return buf;
}

const outDir = path.join(__dirname, '..', 'public', 'assets', 'pwa');
fs.mkdirSync(outDir, { recursive: true });

for (const size of [192, 512]) {
  const rgba = renderIconRgba(size);
  const png = encodePng(size, size, rgba);
  const outPath = path.join(outDir, `cek-pajak-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
