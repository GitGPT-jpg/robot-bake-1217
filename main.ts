// A friendly kitchen robot, dusted in flour, proudly holding a hilariously
// lopsided sourdough loaf. Pure Node raster drawing, own PNG encoder,
// writes $MAKEFUN_OUTPUT_DIR/entry.png (1024x1024, default /output).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type RGB = number[];
const W = 1024, H = 1024;
const px = new Uint8Array(W * H * 3);
function set(x: number, y: number, c: RGB, a = 1): void {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] += (c[0] - px[i]) * a;
  px[i + 1] += (c[1] - px[i + 1]) * a;
  px[i + 2] += (c[2] - px[i + 2]) * a;
}
function rect(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 1): void {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) set(x, y, c, a);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1, rot = 0): void {
  const cos = Math.cos(rot), sin = Math.sin(rot), R = Math.max(rx, ry) + 1;
  for (let y = Math.floor(cy - R); y <= cy + R; y++)
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const dx = x - cx, dy = y - cy;
      const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
      const d = u * u + v * v;
      if (d <= 1) set(x, y, c, a * (d > 0.92 ? 0.65 : 1));
    }
}
function rrect(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB, a = 1): void {
  for (let y = Math.floor(y0); y < y1; y++)
    for (let x = Math.floor(x0); x < x1; x++) {
      const qx = Math.max(x0 + r - x, 0, x - (x1 - r));
      const qy = Math.max(y0 + r - y, 0, y - (y1 - r));
      if (qx * qx + qy * qy <= r * r) set(x, y, c, a);
    }
}
function line(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB, a = 1): void {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ellipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w / 2, w / 2, c, a);
  }
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: RGB, a = 1): void {
  for (let t = a0; t <= a1; t += 0.008) ellipse(cx + r * Math.cos(t), cy + r * Math.sin(t), w / 2, w / 2, c, a);
}
function poly(pts: number[][], c: RGB, a = 1): void {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) rect(xs[i], y, xs[i + 1], y + 1, c, a);
  }
}
let seed = 987654321;
const rnd = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
function star(cx: number, cy: number, r: number, c: RGB): void {
  poly([[cx, cy - r], [cx + r * 0.22, cy - r * 0.22], [cx + r, cy], [cx + r * 0.22, cy + r * 0.22],
        [cx, cy + r], [cx - r * 0.22, cy + r * 0.22], [cx - r, cy], [cx - r * 0.22, cy - r * 0.22]], c, 0.95);
}
// Tiny 5x7 bitmap font for the banner.
const FONT: Record<string, string[]> = {
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};
function text(s: string, cx: number, y: number, scale: number, c: RGB): void {
  const w = s.length * 6 * scale - scale;
  let x = cx - w / 2;
  for (const ch of s) {
    const g = FONT[ch];
    if (g) for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++)
      if (g[r][col] === "1") rrect(x + col * scale, y + r * scale, x + (col + 1) * scale - 1, y + (r + 1) * scale - 1, scale / 3, c);
    x += 6 * scale;
  }
}
const C = {
  wallT: [255, 240, 214], wallB: [250, 214, 170], tile: [243, 196, 150],
  counter: [172, 112, 70], counterD: [138, 84, 48], wood: [206, 152, 96],
  bot: [92, 196, 196], botD: [52, 138, 146], botL: [176, 232, 226],
  cream: [255, 252, 243], flour: [255, 255, 255],
  crust: [202, 124, 54], crustD: [152, 82, 34], crumb: [248, 210, 146],
  cheek: [252, 152, 142], ink: [54, 44, 50], glow: [255, 216, 96],
  red: [216, 86, 76], leaf: [108, 172, 102], sky: [190, 228, 242],
};
// --- warm kitchen wall with faint tiles ---
for (let y = 0; y < H; y++) {
  const t = y / H;
  rect(0, y, W, y + 1, C.wallT.map((v, i) => v + (C.wallB[i] - v) * t));
}
for (let x = 0; x <= W; x += 128) rect(x, 0, x + 3, 830, C.tile, 0.35);
for (let y = 0; y <= 830; y += 128) rect(0, y, W, y + 3, C.tile, 0.35);
// arched window, morning sun, left
rrect(56, 96, 292, 470, 112, C.cream);
rrect(78, 118, 270, 448, 94, C.sky);
ellipse(208, 196, 44, 44, [255, 226, 128]);
ellipse(208, 196, 66, 66, [255, 226, 128], 0.25);
rect(166, 118, 182, 448, C.cream); rect(78, 272, 270, 288, C.cream);
ellipse(118, 424, 64, 28, C.leaf, 0.85); ellipse(238, 436, 58, 24, C.leaf, 0.85);
ellipse(140, 400, 16, 16, C.red); ellipse(224, 406, 13, 13, C.red);
// shelf with jars and a plant, right
rect(716, 292, 976, 314, C.wood); rect(716, 468, 976, 490, C.wood);
for (const [jx, jc] of [[736, C.red], [812, C.glow], [888, C.bot]] as [number, RGB][]) {
  rrect(jx, 216, jx + 58, 292, 12, jc, 0.9);
  rect(jx + 4, 202, jx + 54, 218, C.wood);
  ellipse(jx + 18, 244, 8, 14, C.cream, 0.55);
}
rrect(756, 408, 824, 468, 10, C.red);
for (let i = 0; i < 7; i++) {
  const a = -Math.PI / 2 + (i - 3) * 0.42;
  line(790, 412, 790 + 58 * Math.cos(a), 412 + 58 * Math.sin(a), 11, C.leaf);
}
ellipse(902, 432, 40, 36, C.crust); ellipse(902, 420, 30, 20, C.crumb);
// hanging lamp + warm pool of light
line(512, 0, 512, 58, 6, C.ink);
poly([[446, 122], [578, 122], [542, 56], [482, 56]], C.red);
ellipse(512, 134, 28, 18, C.glow);
ellipse(512, 470, 470, 430, [255, 242, 204], 0.16);
// bunting across the top corners
for (let i = 0; i < 9; i++) {
  const x = 24 + i * 62, y = 26 + Math.sin(i / 8 * Math.PI) * 34;
  poly([[x, y], [x + 44, y + 4], [x + 22, y + 52]], [C.red, C.glow, C.bot, C.leaf][i % 4], 0.92);
  const x2 = 1024 - 24 - (i + 1) * 62;
  poly([[x2, y], [x2 + 44, y + 4], [x2 + 22, y + 52]], [C.bot, C.leaf, C.red, C.glow][i % 4], 0.92);
}
// counter
rect(0, 826, W, H, C.counter); rect(0, 826, W, 852, C.counterD);
for (let i = 0; i < 6; i++) rect(0, 886 + i * 24, W, 888 + i * 24, C.counterD, 0.35);
// flour sack + rolling pin + eggs on the counter
rrect(96, 700, 236, 852, 26, [238, 224, 196]);
rrect(96, 700, 236, 748, 22, [222, 202, 168]);
ellipse(166, 792, 42, 34, C.cream);
ellipse(150, 786, 10, 16, C.glow, 1, -0.5); ellipse(182, 786, 10, 16, C.glow, 1, 0.5);
line(166, 762, 166, 822, 6, C.crustD);
line(742, 812, 940, 776, 30, C.wood);
ellipse(742, 812, 16, 16, C.counterD); ellipse(940, 776, 16, 16, C.counterD);
for (const [ex, ey] of [[300, 812], [346, 820], [690, 818]] as number[][]) {
  ellipse(ex, ey, 26, 20, C.cream); ellipse(ex, ey - 4, 12, 9, C.glow);
}
// --- the robot: small body, huge proud head, arms up holding the board ---
const bx = 512;
// legs / feet peeking below the counter line of its body
rrect(bx - 96, 742, bx - 30, 826, 20, C.botD);
rrect(bx + 30, 742, bx + 96, 826, 20, C.botD);
ellipse(bx - 70, 832, 52, 18, C.ink); ellipse(bx + 70, 832, 52, 18, C.ink);
// body with apron
rrect(bx - 148, 566, bx + 148, 790, 64, C.bot);
rrect(bx - 148, 566, bx + 148, 790, 64, C.botL, 0.0);
poly([[bx - 104, 600], [bx + 104, 600], [bx + 128, 784], [bx - 128, 784]], C.cream);
rect(bx - 104, 600, bx + 104, 626, C.red);
ellipse(bx, 700, 44, 34, [246, 238, 220]);
line(bx - 44, 688, bx + 44, 688, 5, C.tile);
ellipse(bx, 650, 13, 13, C.red); // apron button heart-ish dot
// arms raised high, slightly wobbly with effort
line(bx - 132, 606, bx - 236, 452, 46, C.bot);
line(bx + 132, 606, bx + 236, 452, 46, C.bot);
line(bx - 236, 452, bx - 262, 372, 40, C.bot);
line(bx + 236, 452, bx + 262, 372, 40, C.bot);
ellipse(bx - 132, 606, 34, 34, C.botD); ellipse(bx + 132, 606, 34, 34, C.botD);
// oven mitts gripping the board
ellipse(bx - 266, 356, 44, 50, C.red, 1, 0.4);
ellipse(bx + 266, 356, 44, 50, C.red, 1, -0.4);
ellipse(bx - 282, 330, 20, 24, C.red, 1, 0.5);
ellipse(bx + 282, 330, 20, 24, C.red, 1, -0.5);
// head
rrect(bx - 176, 372, bx + 176, 600, 84, C.bot);
ellipse(bx - 196, 486, 30, 52, C.botD); ellipse(bx + 196, 486, 30, 52, C.botD);
ellipse(bx - 196, 486, 15, 30, C.glow); ellipse(bx + 196, 486, 15, 30, C.glow);
rrect(bx - 140, 408, bx + 140, 566, 64, [44, 58, 72]);
// big earnest eyes looking up at the loaf
ellipse(bx - 62, 472, 34, 42, C.cream); ellipse(bx + 62, 472, 34, 42, C.cream);
ellipse(bx - 62, 456, 19, 24, C.ink); ellipse(bx + 62, 456, 19, 24, C.ink);
ellipse(bx - 69, 446, 7, 9, C.flour); ellipse(bx + 55, 446, 7, 9, C.flour);
// raised happy brows, open proud smile, cheeks
arc(bx - 62, 446, 40, Math.PI * 1.15, Math.PI * 1.85, 9, C.glow);
arc(bx + 62, 446, 40, Math.PI * 1.15, Math.PI * 1.85, 9, C.glow);
ellipse(bx, 528, 34, 22, C.ink);
ellipse(bx, 540, 20, 10, C.cheek);
ellipse(bx - 112, 520, 26, 16, C.cheek, 0.85); ellipse(bx + 112, 520, 26, 16, C.cheek, 0.85);
// antenna with a tiny wheat sprig, chef hat tilted from the effort
line(bx + 120, 386, bx + 168, 316, 10, C.botD);
ellipse(bx + 172, 308, 15, 15, C.glow);
for (let i = 0; i < 5; i++) ellipse(bx + 150 + i * 9, 332 - i * 7, 12, 6, C.glow, 1, -0.7);
ellipse(bx - 96, 352, 104, 62, C.cream, 1, -0.18);
ellipse(bx - 150, 322, 56, 44, C.cream, 1, -0.3);
ellipse(bx - 44, 316, 58, 46, C.cream, 1, -0.1);
rrect(bx - 196, 362, bx + 6, 404, 18, [240, 234, 220]);
// --- the board and the gloriously lopsided loaf ---
rrect(bx - 300, 330, bx + 300, 360, 14, C.wood);
rect(bx - 300, 348, bx + 300, 360, C.counterD, 0.5);
// loaf: one side ballooned, the other slumped, leaning hard to the right
ellipse(bx + 36, 252, 238, 108, C.crust, 1, -0.13);
ellipse(bx - 128, 292, 118, 62, C.crust, 1, -0.1);
ellipse(bx + 188, 196, 104, 92, C.crust, 1, -0.2);
ellipse(bx + 30, 228, 205, 82, [216, 144, 70], 0.75, -0.13);
ellipse(bx + 196, 176, 66, 52, [226, 158, 80], 0.8, -0.2);
// scoring slashes, drifting further apart as the loaf leans
for (let i = 0; i < 4; i++) {
  const sx = bx - 128 + i * 92, sy = 262 - i * 26;
  line(sx - 34, sy + 16, sx + 38, sy - 20, 17, C.crumb);
  line(sx - 34, sy + 16, sx + 38, sy - 20, 7, C.cream);
}
// a slice already cut, flopping over the board's edge
ellipse(bx - 252, 318, 52, 66, C.crumb, 1, 0.5);
ellipse(bx - 252, 318, 52, 66, C.crust, 0.0, 0.5);
arc(bx - 252, 318, 56, Math.PI * 0.6, Math.PI * 1.7, 13, C.crust);
// steam curls + sparkles of triumph
for (const sx of [bx - 90, bx + 40, bx + 170]) {
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    ellipse(sx + Math.sin(t * 9) * 16, 150 - t * 74, 7 + t * 6, 7 + t * 6, C.flour, 0.5 * (1 - t));
  }
}
for (const [sx, sy, sr] of [[196, 250, 26], [836, 210, 30], [760, 372, 20], [250, 520, 18], [812, 560, 22]] as number[][])
  star(sx, sy, sr, C.glow);
// flour dusted everywhere: head, shoulders, apron, board, air
for (let i = 0; i < 260; i++) {
  const zones = [[bx, 400, 190, 90], [bx, 660, 150, 110], [bx, 330, 300, 26], [bx, 500, 430, 330]];
  const [zx, zy, zrx, zry] = zones[i % zones.length];
  const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
  ellipse(zx + Math.cos(a) * zrx * d, zy + Math.sin(a) * zry * d, 2 + rnd() * 6, 2 + rnd() * 4, C.flour, 0.35 + rnd() * 0.5);
}
ellipse(bx - 120, 392, 52, 20, C.flour, 0.75, -0.2);
ellipse(bx + 96, 588, 44, 16, C.flour, 0.7, 0.15);
// banner
rrect(292, 896, 732, 986, 26, C.red);
rrect(306, 908, 718, 974, 18, [232, 108, 94]);
text("IT'S BREAD!", 512, 922, 6, C.cream);
// soft vignette
for (let i = 0; i < 60; i++) {
  const a = i / 60;
  rect(0, i, W, i + 1, C.ink, 0.05 * (1 - a));
  rect(0, H - i - 1, W, H - i, C.ink, 0.07 * (1 - a));
}

// --- PNG encoder (CRC32 + zlib deflate, filter 0 rows) ---
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolor
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
if (png.length > 1048576) throw new Error(`png ${png.length} bytes over 1MiB`);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote entry.png ${W}x${H} ${png.length} bytes`);

