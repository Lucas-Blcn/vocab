// Génère les icônes PNG de l'app (aucune dépendance) : croissant de lune ambré sur fond nuit.
// Usage : node scripts/icones.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

function icone(S) {
  const px = Buffer.alloc(S * (S * 3 + 1));
  const bg1 = [0x2a, 0x22, 0x33], bg2 = [0x15, 0x13, 0x1c], or = [0xe8, 0xb4, 0x6c];
  const cx = 0.5 * S, cy = 0.5 * S, R = 0.27 * S;           // lune
  const ox = cx + 0.12 * S, oy = cy - 0.1 * S, R2 = 0.23 * S; // disque qui la creuse
  const ss = 4; // sur-échantillonnage pour l'anti-crénelage
  for (let y = 0; y < S; y++) {
    px[y * (S * 3 + 1)] = 0;
    for (let x = 0; x < S; x++) {
      const t = Math.min(1, Math.hypot(x - cx, y - S * 0.1) / (S * 0.95));
      const bg = bg1.map((v, i) => v + (bg2[i] - v) * t);
      let cov = 0, halo = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const X = x + (sx + 0.5) / ss, Y = y + (sy + 0.5) / ss;
        if (Math.hypot(X - cx, Y - cy) < R && Math.hypot(X - ox, Y - oy) > R2) cov++;
      }
      cov /= ss * ss;
      const d = Math.hypot(x - cx, y - cy);
      halo = Math.max(0, 1 - d / (S * 0.42)) ** 2 * 0.16;
      // petite étoile
      const sxs = cx + 0.17 * S, sys = cy - 0.2 * S, ds = Math.hypot(x - sxs, y - sys);
      const etoile = Math.max(0, 1 - ds / (S * 0.022));
      const a = Math.min(1, cov + etoile);
      const o = y * (S * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) {
        const b = bg[i] + (or[i] - bg[i]) * halo;
        px[o + i] = Math.round(b + (or[i] - b) * a);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}

const out = new URL('../icons/', import.meta.url);
for (const [nom, S] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) writeFileSync(new URL(nom, out), icone(S));
