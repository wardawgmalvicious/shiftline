'use strict';
// Draws the web app's icons as PNGs with Node alone: the cube form as ui.js
// draws it (drawForm, mode 0) above a cream floor line, on the ink field.
// Shapes are signed-distance tests, 4x4 samples a pixel for the edges.
// The pixels depend only on this file; the PNG bytes also on Node's zlib.
const zlib = require('zlib');

const INK = [0x12, 0x0c, 0x2b], PAPER = [0xff, 0xf1, 0xd6], CORAL = [0xff, 0x5a, 0x3c], SUN = [0xff, 0xc5, 0x31];
const SS = 4;

// The colour at (x, y), in icon units: the icon spans -0.5..0.5, y down.
function colourAt(x, y) {
  let c = INK;
  if (Math.abs(x) <= 0.36 && y >= 0.27 && y <= 0.31) c = PAPER;
  // The cube, side 0.5, centred above the floor; u, v in cube units.
  const s = 0.5, u = x / s, v = (y + 0.04) / s, lw = 0.075, r = 0.14;
  const qx = Math.abs(u) - 0.5 + r, qy = Math.abs(v) - 0.5 + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  const box = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
  if (box <= lw / 2) c = box <= -lw / 2 ? SUN : INK;
  const diamond = (Math.abs(u) + Math.abs(v) - 0.28) / Math.SQRT2;
  if (diamond <= lw / 2) c = diamond <= -lw / 2 ? CORAL : INK;
  if (Math.abs(u) <= 0.06 && Math.abs(v) <= 0.06) c = INK;
  return c;
}

// RGB rows, or opaque RGBA, each led by PNG's filter byte 0. A maskable icon
// shrinks the art to 80%, inside the circle Android's masks keep.
function pixels(size, maskable, alpha) {
  const k = maskable ? 0.8 : 1, bytes = alpha ? 4 : 3, row = 1 + size * bytes, out = Buffer.alloc(row * size, 255);
  for (let py = 0; py < size; py++) {
    out[py * row] = 0;
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = colourAt(((px + (sx + 0.5) / SS) / size - 0.5) / k, ((py + (sy + 0.5) / SS) / size - 0.5) / k);
          r += c[0]; g += c[1]; b += c[2];
        }
      }
      const at = py * row + 1 + px * bytes, n = SS * SS;
      out[at] = Math.round(r / n); out[at + 1] = Math.round(g / n); out[at + 2] = Math.round(b / n);
    }
  }
  return out;
}

// zlib.crc32 arrived in Node 22.2, and package.json promises 22.0.
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8), tail = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

function png(size, maskable, alpha) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = alpha ? 6 : 2;  // colour type: RGBA or RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(pixels(size, maskable, alpha), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

module.exports = { png };
