// The bar behind the hands, on canvas: the same tiled corner boteco as Boteco Presidente, a little later at night, and
// its red steel table with the worn ring of a beer brand in the middle. Flat vector shapes with thick ink outlines.
// The still parts are drawn once into a bitmap; the lamps, the hill's lights and the beer's bubbles move on top.
// The caller has applied the stage transform.
import { STAGE, TABLE, CENTER } from './layout.js';

const INK = '#1c1613', TAU = Math.PI * 2;
const WALL = '#1d4a66', WALL_D = '#173c54', TILE = '#e9e4d2', TILE_D = '#d3ccb4', AZUL = '#2f8a66';
const RED = '#c9402f', RED_HI = '#e86a55', RED_D = '#8c2519', WOOD = '#7a4a2a';
const DOOR = { x: 292, y: 0, w: 376, h: 100 };
const BULBS = [40, 118, 196, 274, 352, 430, 508, 586, 664, 742, 820, 898];
const wire = x => 9 + Math.sin(((x % 312) / 312) * Math.PI) * 20;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function ink(c, w = 2.5) { c.lineWidth = w; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke(); }
function ell(c, x, y, a, b) { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, TAU); }
// A small fixed random sequence, so the hill's windows and the scratches stay where they are.
function dice(seed) { return () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }

const WINDOWS = (() => {
  const r = dice(41), out = [];
  for (let i = 0; i < 74; i++) { const u = r(), x = 300 + u * 230; const top = hillY(x); out.push([x, top + 5 + r() * (88 - top), r() < 0.5 ? 2.4 : 3.2, r()]); }
  return out.filter(w => w[1] < 90);
})();
function hillY(x) { const u = (x - 292) / 376; return 74 - 44 * Math.exp(-(((u - 0.2) / 0.17) ** 2)) - 26 * Math.exp(-(((u - 0.47) / 0.12) ** 2)); }

function drawStreet(c) {
  c.save(); c.beginPath(); c.rect(DOOR.x, DOOR.y, DOOR.w, DOOR.h); c.clip();
  const sky = c.createLinearGradient(0, 0, 0, 100);
  sky.addColorStop(0, '#13204a'); sky.addColorStop(0.7, '#3a3a78'); sky.addColorStop(1, '#8a4f7c');
  c.fillStyle = sky; c.fillRect(DOOR.x, 0, DOOR.w, 100);
  const r = dice(7); c.fillStyle = '#f7eed8';
  for (let i = 0; i < 26; i++) { c.globalAlpha = 0.3 + r() * 0.6; c.fillRect(296 + r() * 368, r() * 46, 1.6, 1.6); }
  c.globalAlpha = 1;
  // Moon, then the sugar loaf across the bay and the hill with its lights.
  c.beginPath(); c.arc(384, 22, 13, 0, TAU); c.fillStyle = '#f7e6b0'; c.fill(); c.fillStyle = '#e2cd8c'; c.beginPath(); c.arc(389, 25, 3, 0, TAU); c.arc(380, 18, 2, 0, TAU); c.fill();
  c.fillStyle = '#2a2a5c'; c.beginPath(); c.moveTo(520, 100); c.quadraticCurveTo(540, 74, 556, 72); c.bezierCurveTo(566, 30, 592, 30, 602, 78); c.quadraticCurveTo(640, 76, 668, 88); c.lineTo(668, 100); c.fill();
  c.fillStyle = '#1b1a38'; c.beginPath(); c.moveTo(292, 100); for (let x = 292; x <= 668; x += 6) c.lineTo(x, hillY(x)); c.lineTo(668, 100); c.fill();
  c.restore();
}

function drawWall(c) {
  c.fillStyle = WALL; c.fillRect(0, 0, 960, 540);
  c.fillStyle = WALL_D;
  for (let x = 0; x < 960; x += 64) c.fillRect(x, 0, 2, 180);
  // Azulejos from the dado rail down.
  c.fillStyle = TILE; c.fillRect(0, 150, 960, 390);
  const s = 44;
  for (let row = 0, y = 156; y < 540; row++, y += s) for (let col = 0, x = -6; x < 960; col++, x += s) {
    if (x > 180 && x < 740 && y > 110 && y < 320) continue; // under the table
    if ((row + col) % 2) { c.fillStyle = TILE_D; c.fillRect(x, y, s, s); }
    c.fillStyle = AZUL; c.globalAlpha = 0.8;
    const cx = x + s / 2, cy = y + s / 2;
    for (let k = 0; k < 4; k++) { c.save(); c.translate(cx, cy); c.rotate((k * TAU) / 4); c.beginPath(); c.moveTo(0, -3); c.quadraticCurveTo(7, -9, 0, -16); c.quadraticCurveTo(-7, -9, 0, -3); c.fill(); c.beginPath(); c.moveTo(s / 2, -s / 2); c.lineTo(s / 2 - 9, -s / 2); c.quadraticCurveTo(s / 2 - 8, -s / 2 + 8, s / 2, -s / 2 + 9); c.fill(); c.restore(); }
    c.globalAlpha = 1; c.strokeStyle = 'rgba(28,60,70,.28)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, s, s);
  }
  c.fillStyle = WOOD; c.fillRect(-4, 142, 968, 12); c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(-4, 142, 968, 12);
  c.fillStyle = 'rgba(255,220,160,.25)'; c.fillRect(0, 144, 960, 2.5);
  // Shelves with bottles, left and right of the open shutter.
  const cols = ['#2f7d4b', '#7b3f1d', '#c9a23b', '#9fc3c9', '#a33a2c', '#3f6f9b'];
  const r = dice(23);
  for (const [x0, x1] of [[16, 262], [698, 944]]) {
    for (let x = x0 + 14; x < x1 - 10; x += 23) {
      const h = 34 + r() * 16, w = 13, col = cols[Math.floor(r() * cols.length)], y = 122;
      c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h * 0.62); c.quadraticCurveTo(x - 3, y - h * 0.76, x - 3, y - h); c.lineTo(x + 3, y - h); c.quadraticCurveTo(x + 3, y - h * 0.76, x + w / 2, y - h * 0.62); c.lineTo(x + w / 2, y); c.closePath();
      c.fillStyle = col; c.fill(); ink(c, 2);
      c.fillStyle = '#f4ead0'; c.fillRect(x - w / 2 + 1, y - h * 0.44, w - 2, 9); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x - w / 2 + 2, y - h * 0.56, 2, h * 0.5);
    }
    c.fillStyle = WOOD; rr(c, x0, 122, x1 - x0, 8, 2); c.fill(); ink(c);
  }
}
function drawDoor(c) {
  c.fillStyle = '#5d6b70'; c.fillRect(DOOR.x - 8, 0, 8, 142); c.fillRect(DOOR.x + DOOR.w, 0, 8, 142);
  c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(DOOR.x - 8, -4, 8, 146); c.strokeRect(DOOR.x + DOOR.w, -4, 8, 146);
  c.fillStyle = '#4a3b57'; c.fillRect(DOOR.x, 98, DOOR.w, 46); c.strokeStyle = 'rgba(28,22,19,.4)'; c.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(DOOR.x + i * 34, 98); c.lineTo(DOOR.x + i * 34 - 12, 144); c.stroke(); }
}

function drawTable(c) {
  const { x, y, w, h, r } = TABLE;
  c.fillStyle = 'rgba(8,12,18,.5)'; rr(c, x - 8, y + 20, w + 16, h + 16, r + 6); c.fill();
  c.fillStyle = RED_D; rr(c, x, y + 12, w, h, r); c.fill(); ink(c, 3);
  c.fillStyle = RED; rr(c, x, y, w, h, r); c.fill(); ink(c, 3);
  c.save(); rr(c, x + 2, y + 2, w - 4, h - 4, r - 2); c.clip();
  // Lamp light in the middle, worn enamel at the edges.
  const g = c.createRadialGradient(480, 206, 30, 480, 206, 350);
  g.addColorStop(0, 'rgba(255,214,170,.42)'); g.addColorStop(0.5, 'rgba(255,190,140,.08)'); g.addColorStop(1, 'rgba(60,8,4,.5)');
  c.save(); c.translate(0, 80); c.scale(1, 0.62); c.fillStyle = g; c.fillRect(x - 20, y - 160, w + 40, h + 330); c.restore();
  // The brand's ring, half rubbed away by years of glasses.
  c.save(); c.translate(CENTER.x, CENTER.y); c.strokeStyle = 'rgba(255,236,214,.5)'; c.lineCap = 'butt';
  c.lineWidth = 7; c.setLineDash([64, 9, 120, 14, 38, 6]); c.beginPath(); c.arc(0, 0, 66, 0.3, 0.3 + TAU); c.stroke();
  c.lineWidth = 2.5; c.setLineDash([90, 12, 30, 8]); c.beginPath(); c.arc(0, 0, 55, 1.1, 1.1 + TAU); c.stroke();
  c.setLineDash([]); c.restore();
  const d = dice(99); c.strokeStyle = 'rgba(70,14,8,.34)'; c.lineWidth = 1.3; c.lineCap = 'round';
  for (let i = 0; i < 46; i++) { const a = x + d() * w, b = y + d() * h, l = 8 + d() * 26, t = -0.5 + d(); c.beginPath(); c.moveTo(a, b); c.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); c.stroke(); }
  // Rings left by wet glasses.
  c.strokeStyle = 'rgba(80,16,8,.32)'; c.lineWidth = 2.5; for (const [a, b, e] of [[300, 116, 15], [690, 120, 14], [742, 318, 13]]) { c.beginPath(); c.arc(a, b, e, 0.4, 5.6); c.stroke(); }
  c.restore();
  rr(c, x + 11, y + 11, w - 22, h - 22, r - 9); c.strokeStyle = RED_D; c.lineWidth = 3; c.stroke();
  rr(c, x + 13, y + 14, w - 26, h - 26, r - 10); c.strokeStyle = RED_HI; c.lineWidth = 2; c.stroke();
  // Chips in the enamel show the steel.
  c.fillStyle = '#8a7a6e'; for (const [a, b, e] of [[196, 86, 7], [768, 338, 8], [800, 146, 4]]) { ell(c, a, b, e, 2.4); c.fill(); }
}
const GLASS = { x: 346, y: 330 };
function glass(c, x, y, fill = 1) {
  c.fillStyle = 'rgba(50,8,4,.34)'; ell(c, x + 5, y + 4, 18, 6); c.fill();
  const p = () => { c.beginPath(); c.moveTo(x - 13, y - 40); c.lineTo(x - 9, y); c.quadraticCurveTo(x, y + 5, x + 9, y); c.lineTo(x + 13, y - 40); c.closePath(); };
  p(); c.fillStyle = 'rgba(236,246,244,.75)'; c.fill(); c.save(); p(); c.clip();
  c.fillStyle = '#eda11f'; c.fillRect(x - 14, y - 32 * fill, 28, 44); c.fillStyle = '#fff6de'; c.fillRect(x - 14, y - 32 * fill - 7, 28, 9);
  c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1.6; for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(x + k * 5, y - 22); c.lineTo(x + k * 3.6, y + 4); c.stroke(); }
  c.restore(); p(); ink(c);
}
function match(c, x, y, a, len = 30) {
  c.save(); c.translate(x, y); c.rotate(a); c.lineCap = 'round';
  c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(len, 0); c.stroke();
  c.strokeStyle = '#ecd49a'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(len, 0); c.stroke();
  c.fillStyle = '#d8452f'; ell(c, len, 0, 4.2, 3.6); c.fill(); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke();
  c.restore();
}
function drawProps(c) {
  glass(c, GLASS.x, GLASS.y);
  // Peanuts in a steel dish.
  c.fillStyle = 'rgba(50,8,4,.34)'; ell(c, 405, 336, 27, 9); c.fill();
  c.fillStyle = '#c9d1d0'; ell(c, 402, 330, 25, 11); c.fill(); ink(c); c.fillStyle = '#8e9a9b'; ell(c, 402, 328, 19, 7); c.fill();
  c.fillStyle = '#c98a4b'; for (const [a, b, t] of [[392, 326, 0.4], [400, 324, -0.5], [409, 326, 0.2], [397, 330, 0.1], [406, 330, -0.3]]) { c.beginPath(); c.ellipse(a, b, 5.5, 3.2, t, 0, TAU); c.fill(); c.lineWidth = 1.4; c.strokeStyle = INK; c.stroke(); }
  // The matchbox the sticks came from, and two that fell out.
  c.fillStyle = 'rgba(50,8,4,.34)'; ell(c, 598, 334, 28, 7); c.fill();
  c.save(); c.translate(594, 318); c.rotate(-0.16);
  rr(c, -24, -13, 48, 26, 3); c.fillStyle = '#f4c04b'; c.fill(); ink(c);
  c.fillStyle = '#3b2a22'; c.fillRect(-24, 8, 48, 5); c.fillStyle = '#1d4a66'; rr(c, -18, -9, 36, 14, 2); c.fill();
  c.fillStyle = '#f7eed8'; c.beginPath(); c.arc(0, -2, 4.5, 0, TAU); c.fill();
  c.restore();
  match(c, 624, 332, -0.5, 26); match(c, 560, 336, 0.25, 26);
  glass(c, 652, 332, 0.6);
}
function drawShade(c) {
  const v = c.createRadialGradient(480, 230, 300, 480, 240, 640);
  v.addColorStop(0, 'rgba(6,12,20,0)'); v.addColorStop(1, 'rgba(6,12,20,.82)'); c.fillStyle = v; c.fillRect(0, 0, 960, 540);
  const b = c.createLinearGradient(0, 345, 0, 540); b.addColorStop(0, 'rgba(6,12,20,0)'); b.addColorStop(0.3, 'rgba(6,12,20,.62)'); b.addColorStop(1, 'rgba(6,12,20,.88)');
  c.fillStyle = b; c.fillRect(0, 345, 960, 195);
}

export function createRenderer(g) {
  let still = null, scale = 0;
  function build(s) {
    scale = s;
    still = document.createElement('canvas'); still.width = Math.ceil(STAGE.w * s); still.height = Math.ceil(STAGE.h * s);
    const c = still.getContext('2d'); c.scale(s, s);
    drawWall(c); drawStreet(c); drawDoor(c); drawShade(c); drawTable(c); drawProps(c);
  }
  return {
    draw(view, now, px) {
      if (!still || px !== scale) build(px);
      g.drawImage(still, 0, 0, still.width / scale, still.height / scale);
      const k = calm() ? 0 : now;
      g.fillStyle = '#ffd98a';
      for (const w of WINDOWS) { g.globalAlpha = 0.55 + 0.4 * Math.sin(k / 1700 + w[3] * 40); g.fillRect(w[0], w[1], w[2], w[2]); }
      g.globalAlpha = 1;
      // The string of lamps.
      g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 960; x += 12) g.lineTo(x, wire(x) - 5); g.stroke();
      BULBS.forEach((x, i) => {
        const y = wire(x) + 5, glow = 0.8 + 0.2 * Math.sin(k / 900 + i * 1.9), col = ['255,206,92', '255,146,92', '150,220,150', '140,205,240'][i % 4];
        const h = g.createRadialGradient(x, y, 1, x, y, 26); h.addColorStop(0, `rgba(${col},${0.5 * glow})`); h.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = h; g.fillRect(x - 26, y - 26, 52, 52);
        g.fillStyle = INK; g.fillRect(x - 2.5, y - 10, 5, 5); g.beginPath(); g.ellipse(x, y, 4.6, 6, 0, 0, TAU); g.fillStyle = `rgb(${col})`; g.fill(); g.lineWidth = 1.8; g.stroke();
      });
      if (!calm()) { g.fillStyle = 'rgba(255,248,215,.75)'; for (let i = 0; i < 5; i++) { const u = (now / (1500 + i * 210) + i * 0.37) % 1; g.beginPath(); g.arc(GLASS.x - 6 + i * 3, GLASS.y - 3 - u * 26, 1.1, 0, TAU); g.fill(); } }
    },
  };
}
