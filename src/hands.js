// The fists on the table, the sticks in them and the bottle caps with each player's call. Drawn as inline SVG in the
// same flat ink style as the canvas backdrop. Nothing here knows a hidden hand: a fist only opens with the holds the
// view carries at the reveal.
import { seatSpots } from './layout.js';

const INK = '#1c1613';
const SKIN = [['#f1c7a0', '#d9a57c'], ['#c68e62', '#a8724a'], ['#8f5c3d', '#74462c'], ['#e7b48d', '#cb9169'], ['#ad774f', '#8d5c3a'], ['#643f2a', '#4c2e1d']];
const CUFF = ['#f4c04b', '#d8452f', '#3f9d77', '#8a68c4', '#e8873a', '#3d8fc4'];
export const cuffOf = (i) => CUFF[i % CUFF.length];

// One matchstick lying from (x, y) to the right, `len` long: wood with an ink edge and a red head.
export function stickPath(x, y, len = 32, tilt = 0) {
  return `<g transform="rotate(${tilt} ${x + len / 2} ${y})"><path d="M${x} ${y}h${len}" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`
    + `<path d="M${x} ${y}h${len}" stroke="#ecd49a" stroke-width="3.6" stroke-linecap="round"/><path d="M${x + 2} ${y - 0.9}h${len - 8}" stroke="#fff3cf" stroke-width="1" stroke-linecap="round" opacity=".7"/>`
    + `<ellipse cx="${x + len}" cy="${y}" rx="4.6" ry="4" fill="#d8452f" stroke="${INK}" stroke-width="2"/></g>`;
}
// A row of n upright matchsticks, for buttons and plates. `lost` more are drawn as faint outlines.
export function sticksIcon(n, lost = 0, h = 30) {
  const w = 12, total = n + lost, W = Math.max(1, total) * w;
  let s = `<svg viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" aria-hidden="true">`;
  for (let k = 0; k < total; k++) {
    const x = k * w + w / 2, gone = k >= n;
    s += gone
      ? `<path d="M${x} ${h - 3}V7" stroke="rgba(251,244,226,.28)" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 4"/>`
      : `<path d="M${x} ${h - 3}V8" stroke="${INK}" stroke-width="6.4" stroke-linecap="round"/><path d="M${x} ${h - 3}V8" stroke="#ecd49a" stroke-width="3.2" stroke-linecap="round"/>`
        + `<ellipse cx="${x}" cy="6" rx="3.9" ry="4.4" fill="#d8452f" stroke="${INK}" stroke-width="1.8"/>`;
  }
  return s + '</svg>';
}

const ARM = (skin, shade, cuff) => `<path d="M24 76h24v34H24z" fill="${skin}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
  + `<path d="M17 92h38a3 3 0 0 1 3 3v22H14V95a3 3 0 0 1 3-3z" fill="${cuff}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M17 99h38" stroke="rgba(0,0,0,.22)" stroke-width="2.5"/>`;
function fistSvg(i) {
  const [skin, shade] = SKIN[i % SKIN.length], cuff = cuffOf(i);
  const closed = `<g class="f-closed">${ARM(skin, shade, cuff)}`
    + `<path d="M11 40c0-17 6-25 14-27 3-6 19-6 22 0 8 2 14 10 14 27v14c0 16-10 27-25 27S11 70 11 54z" fill="${skin}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M24.5 15v17M36 11.5v19M47.5 15v17" stroke="${shade}" stroke-width="2.6" stroke-linecap="round"/>`
    + `<path d="M17 34q7 5 19 5t19-5" fill="none" stroke="${shade}" stroke-width="2.4" stroke-linecap="round"/>`
    + `<path d="M8 55c-2-9 3-15 11-14 10 1 19 6 25 13 3 4 1 9-4 10-9 2-21 1-28-2-2-1-3-3-4-7z" fill="${skin}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M31 51q5 3 8 7" fill="none" stroke="${shade}" stroke-width="2.2" stroke-linecap="round"/></g>`;
  const finger = (x, y) => `<rect x="${x}" y="${y}" width="11.5" height="${50 - y}" rx="5.7" fill="${skin}" stroke="${INK}" stroke-width="3"/>`;
  const open = `<g class="f-open">${ARM(skin, shade, cuff)}`
    + `<rect x="-3" y="40" width="13" height="31" rx="6.5" transform="rotate(-42 4 66)" fill="${skin}" stroke="${INK}" stroke-width="3"/>`
    + finger(11.5, 13) + finger(24, 5) + finger(36.5, 7) + finger(49, 16)
    + `<path d="M10 44h52v17c0 13-11 23-26 23S10 74 10 61z" fill="${skin}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M13 45h46" stroke="${skin}" stroke-width="5"/>`
    + `<path d="M17 60q10-9 26-5M24 74q12-3 24-12" fill="none" stroke="${shade}" stroke-width="2.2" stroke-linecap="round"/><g class="f-sticks"></g></g>`;
  return `<svg viewBox="-8 0 88 118" aria-hidden="true">${closed}${open}</svg>`;
}
// A bottle cap seen from above: crimped steel edge, cream lining for the number.
const CAP = (() => {
  let d = '';
  for (let k = 0; k < 42; k++) { const a = (k / 42) * Math.PI * 2, r = k % 2 ? 23.5 : 20.6; d += `${k ? 'L' : 'M'}${(25 + Math.cos(a) * r).toFixed(1)} ${(25 + Math.sin(a) * r).toFixed(1)}`; }
  return `<svg viewBox="0 0 50 50" aria-hidden="true"><path d="${d}Z" fill="#f4c04b" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="25" cy="25" r="16.5" fill="#fbf4e2" stroke="#b67a1c" stroke-width="2"/></svg>`;
})();
const STICK_ROWS = { 0: [], 1: [[63, -8]], 2: [[57, -10], [68, 6]], 3: [[54, -12], [63, 4], [72, -5]] };
const sticksOnPalm = (n) => (STICK_ROWS[Math.min(3, n)] || []).map(([y, tilt]) => stickPath(18, y, 34, tilt)).join('');

export class Fists {
  constructor(root) { this.root = root; this.key = ''; this.els = []; this.caps = []; this.badge = null; }
  clear() { this.root.textContent = ''; this.key = ''; this.els = []; this.caps = []; }
  build(view, anchor) {
    const key = view.seats.map((s) => s.id).join('|') + '@' + anchor;
    if (key === this.key) return;
    this.key = key; this.root.textContent = '';
    const spots = seatSpots(view.seats.length, anchor);
    this.els = view.seats.map((s, i) => {
      const el = document.createElement('div');
      el.className = 'fist away'; el.innerHTML = fistSvg(i);
      el.style.left = spots[i].fx + 'px'; el.style.top = spots[i].fy + 'px'; el.style.setProperty('--rot', spots[i].a + 'deg');
      this.root.append(el);
      return el;
    });
    this.caps = view.seats.map((s, i) => {
      const el = document.createElement('div');
      el.className = 'cap'; el.style.left = spots[i].cx + 'px'; el.style.top = spots[i].cy + 'px';
      el.style.setProperty('--tilt', ((i * 37) % 21) - 10 + 'deg');
      el.innerHTML = CAP; el.append(document.createElement('b'));
      this.root.append(el);
      return el;
    });
    this.badge = document.createElement('div'); this.badge.className = 'own'; this.badge.hidden = true;
    this.root.append(this.badge);
    this.spots = spots;
  }
  // `opened`: how many hands of view.order are open so far at the reveal (all of them once the count is done).
  // `own`: the seat whose own hold may be shown next to its closed fist, or -1.
  update(view, anchor, { opened = 0, own = -1, settled = true } = {}) {
    this.build(view, anchor);
    const reveal = view.reveal, order = view.order || [];
    view.seats.forEach((s, i) => {
      const el = this.els[i], cap = this.caps[i];
      const inRound = reveal ? reveal.holds[i] >= 0 : s.sticks > 0 && s.place === null;
      const isOpen = !!reveal && inRound && order.indexOf(i) < opened && order.indexOf(i) >= 0;
      const onTable = inRound && (view.phase !== 'hide' || s.closed);
      el.classList.toggle('away', !onTable);
      el.classList.toggle('open', isOpen);
      el.classList.toggle('turn', view.phase === 'guess' && view.turn === i);
      el.classList.toggle('lona', isOpen && reveal.holds[i] === 0);
      el.classList.toggle('win', !!reveal && settled && reveal.winner === i);
      if (isOpen && el.dataset.n !== String(reveal.holds[i])) { el.dataset.n = String(reveal.holds[i]); el.querySelector('.f-sticks').innerHTML = sticksOnPalm(reveal.holds[i]); }
      if (!isOpen && el.dataset.n) { delete el.dataset.n; }
      const g = reveal ? reveal.guesses[i] : s.guess;
      const has = inRound && g !== null && g >= 0 && view.phase !== 'hide';
      cap.classList.toggle('show', has);
      if (has && cap.lastChild.textContent !== String(g)) cap.lastChild.textContent = String(g);
      cap.classList.toggle('hit', !!reveal && settled && reveal.winner === i);
      cap.classList.toggle('miss', !!reveal && settled && reveal.winner !== i);
    });
    const me = own >= 0 ? view.seats[own] : null, show = !!me && me.hold !== null && !reveal;
    this.badge.hidden = !show;
    if (show) {
      const p = this.spots[own], html = String(me.hold);
      if (this.badge.dataset.v !== html) { this.badge.dataset.v = html; this.badge.textContent = html; }
      const r = (p.a * Math.PI) / 180;
      this.badge.style.left = p.fx - Math.cos(r) * 52 + 'px'; this.badge.style.top = p.fy - Math.sin(r) * 52 - 6 + 'px';
    }
  }
  // The middle of a seat's fist, for sounds and flying sticks.
  at(i) { const p = this.spots?.[i]; return p ? { x: p.fx, y: p.fy } : { x: 480, y: 214 }; }
  thump(i) { const el = this.els[i]; if (!el) return; el.classList.remove('thump'); void el.offsetWidth; el.classList.add('thump'); }
}
