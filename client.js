// Boteco Porrinha client: fixed 960x540 stage, screens, the table and its input.
// One session interface drives the table: local (rules run here from logic.js, for one person against the house or
// for several people passing one phone), host (rules run here, guests play over the network through src/room.js) or
// guest (views arrive from the host). The interface only ever reads a view.
import * as L from './logic.js';
import { createRenderer } from './src/render.js';
import { createAudio } from './src/audio.js';
import { SeatPlates, make } from './src/ui.js';
import { Fists, sticksIcon, CAP } from './src/hands.js';
import { createMusicPlayer } from './src/music.js';
import { createHost, createGuest, cleanName, cleanSettings, botsFor, parseRoomCode, MAX_HUMANS, MIN_SEATS } from './src/room.js';
import { seatSpots } from './src/layout.js';
import { lobbySupported, hostRoom, joinRoom, failureKey } from './src/net.js';
import { t, ord, lang, setLang } from './src/i18n.js';

const KEY = k => `boteco-porrinha.${k}`;
const SELF = 'you';
const $ = id => document.getElementById(id);
// The table repaints on every logic tick (10 Hz): write only what changed, so focus and screen readers stay put.
const setText = (el, s) => { s = String(s); if (el.textContent !== s) el.textContent = s; };
const setHidden = (el, h) => { if (el.hidden !== h) el.hidden = h; };
const setDisabled = (el, d) => { if (el.disabled !== d) el.disabled = d; };
const stage = $('stage'), canvas = $('game');
// Every frame starts with the opaque backdrop, so the canvas needs no alpha channel to blend with the page.
const g = canvas.getContext('2d', { alpha: false });

// ---------- persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(KEY(k)); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(KEY(k), JSON.stringify(v)); } catch { /* private mode: play on without saving */ } },
};
// The local table: the house rules, the computer players, and how many people share this phone (with their names).
const settings = (() => {
  const s = store.get('settings', {}) || {}, c = cleanSettings(s);
  const people = Number.isInteger(s.people) && s.people >= 1 && s.people <= L.config.maxSeats ? s.people : 1;
  const names = Array.from({ length: L.config.maxSeats }, (_, i) => cleanName(Array.isArray(s.names) ? s.names[i] : '', ''));
  return { ...c, people, names };
})();
const saveSettings = () => store.set('settings', settings);
const record = Object.assign({ games: 0, wins: 0, first: 0, hits: 0 }, store.get('record', {}));
// Seats for the computer at the local table: as chosen, within two to six seats in all.
const localBots = (people = settings.people) => Math.max(L.config.minSeats - people, Math.min(settings.bots, L.config.maxSeats - people, L.config.botRoster.length));

// ---------- words ----------
setLang(store.get('lang', /^pt/i.test(navigator.language || '') ? 'pt' : 'en'));
document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
for (const el of document.querySelectorAll('[data-a]')) el.setAttribute('aria-label', t(el.dataset.a));
// The rules. These strings carry markup from src/i18n.js only.
function paintRules() {
  const fill = (root, key, n) => { root.replaceChildren(...Array.from({ length: n }, (_, i) => { const li = document.createElement('li'); li.innerHTML = t(key + (i + 1)); return li; })); };
  fill($('intro-rules'), 'intro.', 3); fill($('how-list'), 'how.', 7);
  for (const el of document.querySelectorAll('[data-h]')) el.innerHTML = t(el.dataset.h);
}
paintRules();

// ---------- randomness for the local rules ----------
function mulberry(seed) { return () => { seed = (seed + 0x6d2b79f5) >>> 0; let x = Math.imul(seed ^ (seed >>> 15), seed | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const freshSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (performance.now() * 1000) >>> 0; } };
const ctx = { tick: 0, now: 0, random: mulberry(freshSeed()) };

// ---------- fit: crisp letterboxed stage ----------
// The stage fits inside the safe area (display cut-outs, rounded corners). While a text field has focus and an
// on-screen keyboard shrinks the viewport (the layout viewport or only the visual one), the stage keeps its size and
// slides so the field stays in view; it settles back when the keyboard closes.
let pxScale = 1, steady = null, redraw = true; // redraw: resizing cleared the canvas
const frameEl = $('frame');
const insetProbe = document.createElement('div');
insetProbe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;'
  + 'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
document.body.append(insetProbe);
const typingField = () => { const a = document.activeElement; return a instanceof HTMLInputElement && a.type === 'text' && stage.contains(a) ? a : null; };
function fit() {
  const pad = getComputedStyle(insetProbe), px = v => parseFloat(v) || 0;
  const it = px(pad.paddingTop), ir = px(pad.paddingRight), ib = px(pad.paddingBottom), il = px(pad.paddingLeft);
  const W = innerWidth, H = innerHeight, vv = window.visualViewport;
  const visTop = vv ? vv.offsetTop : 0, visH = vv ? Math.min(H - visTop, vv.height) : H;
  const field = typingField();
  const keyboard = !!field && !!steady && W === steady.w && visH < steady.h * 0.85;
  if (!keyboard) steady = { w: W, h: H };
  const aw = W - il - ir, ah = steady.h - it - ib;
  const s = Math.min(aw / 960, ah / 540);
  const x = Math.round(il + (aw - 960 * s) / 2);
  let y = Math.round(it + (ah - 540 * s) / 2);
  if (keyboard) {
    const fr = field.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = s / (sr.height / 540);
    const top = (fr.top - sr.top) * k, bottom = (fr.bottom - sr.top) * k;
    if (y + top < visTop + 8 || y + bottom > visTop + visH - 8) y = Math.round(visTop + visH / 2 - (top + bottom) / 2);
  }
  frameEl.scrollTop = 0; frameEl.scrollLeft = 0;
  stage.style.transform = `translate(${x}px,${y}px) scale(${s})`;
  Object.assign(canvas.style, { left: x + 'px', top: y + 'px', width: Math.round(960 * s) + 'px', height: Math.round(540 * s) + 'px' });
  const ps = Math.max(1, Math.min(3, s * (devicePixelRatio || 1)));
  if (ps !== pxScale || canvas.width !== Math.round(960 * ps)) { pxScale = ps; canvas.width = Math.round(960 * ps); canvas.height = Math.round(540 * ps); redraw = true; }
}
addEventListener('resize', fit);
window.visualViewport?.addEventListener('resize', fit);
window.visualViewport?.addEventListener('scroll', fit);
document.addEventListener('focusin', () => requestAnimationFrame(fit));
document.addEventListener('focusout', () => setTimeout(fit, 0));
// Focusing a field can scroll the clipped frame to reveal it; fit() places the stage instead.
frameEl.addEventListener('scroll', fit);
fit();
// A long press on a touch screen opens no menu (save image, select); text fields keep theirs.
addEventListener('contextmenu', e => { if (!(e.target instanceof HTMLInputElement) && (e.pointerType === 'touch' || matchMedia('(pointer: coarse)').matches)) e.preventDefault(); });

// ---------- modules ----------
const renderer = createRenderer(g);
const audio = createAudio();
const plates = new SeatPlates($('seats'));
const fists = new Fists($('fists'));
audio.setMuted(store.get('muted', false));
const syncMute = () => { const m = audio.isMuted(); $('mute').classList.toggle('off', m); $('mute').setAttribute('aria-label', t(m ? 'sound.off' : 'sound.on')); $('mute').setAttribute('aria-pressed', String(!m)); };
syncMute();
const ost = createMusicPlayer({ mount: $('music'), store });
ost.setMuted(audio.isMuted());
// The Android wrapper's bridge (share sheet, keep-alive for hosted rooms), absent in a browser.
const app = globalThis.BotecoHost;

// ---------- game state ----------
let state = null, view = null, lastEventId = 0, screen = 'title', sawOver = false, recorded = false, lastClockSec = -1;
// What you have picked but not yet confirmed: sticks to hide, a total to call.
let pickN = null, pickG = null, adviceShown = null, refusal = '';
// The count at the reveal: how many hands are open, the running sum, and whether the round's outcome is on the table.
let anim = null, frozen = null;
// Passing the phone: the round and player the screen was last handed to, and whether that player is peeking.
let curtainOk = '', peeking = false;
// How often you called what the waiter would have, for the result screen.
let tally = { moves: 0, same: 0 };
// A guest's own move between sending it and the host's view showing it: the controls wait.
let pending = 0;
let introDone = store.get('intro', 0) >= 1, introOpen = false;
const timers = new Set();
const later = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
const dropTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); };

// What lies over the table: null, 'menu' or 'help' (How to play, opened from the menu). The screen stays 'table'
// underneath: a local table waits, an online table plays on.
let overlay = null, closeArmed = false;

const SCREENS = ['title', 'setup', 'howto', 'result', 'lobby', 'join', 'notice'];
function setScreen(name) {
  setOverlay(null);
  screen = name; stage.dataset.screen = name;
  for (const id of SCREENS) $(id).hidden = id !== name;
  if (name !== 'table') { $('callout').hidden = true; $('bar').classList.remove('quiet'); $('curtain').hidden = true; closeIntro(); }
  if (name === 'title') { showRecord(); paintResume(); }
}

// ---------- sessions ----------
// Every session answers view(), act(action) and tickNow(frac). The local session steps its own rules from the frame
// loop; host and guest sessions are paced by a clock worker, since timers in a background page are throttled.
// At the local table `ids` are the people sharing this phone and `active` the one the screen belongs to right now.
const local = {
  kind: 'solo', ids: [SELF], active: SELF,
  view: () => (state ? L.viewFor(state, local.active, ctx) : null),
  act(action, id = local.active) {
    if (!state) return false;
    ctx.now = ctx.tick * 100;
    if (!L.validateAction(state, id, action, ctx)) return false;
    state = L.applyAction(state, id, action, ctx);
    refresh();
    return true;
  },
  tickNow: frac => (state?.tick ?? 0) + frac,
};
const hostSession = room => ({ kind: 'host', room, view: () => room.view(), act: a => room.act(a), tickNow: () => room.tickNow() });
const guestSession = room => ({ kind: 'guest', room, view: () => room.view, act: a => room.act(a), tickNow: () => room.tickNow() });
let session = local;
const inRoom = () => session.kind !== 'solo';
// Several people on one phone.
const shared = () => session === local && local.ids.length > 1;
const isLocal = i => !!state && state.seats[i].kind === 'human' && local.ids.includes(state.seats[i].id);
const localsIn = () => (state ? state.seats.filter((s, i) => isLocal(i) && s.sticks > 0 && s.place === null).length : 0);
// While more than one of them is still in, nobody's own hand may stay on the screen.
const secret = () => shared() && localsIn() > 1;
// Whose screen it is: the next person who still has to close a hand, or the one whose call it is.
function pickActive() {
  if (session !== local || !state || local.ids.length < 2) return;
  if (state.phase === 'hide') {
    const n = state.seats.length;
    for (let k = 0; k < n; k++) {
      const i = (state.opener + k) % n, s = state.seats[i];
      if (isLocal(i) && s.sticks > 0 && s.place === null && s.hold === null) { local.active = s.id; return; }
    }
  } else if (state.phase === 'guess' && state.turn >= 0 && isLocal(state.turn)) local.active = state.seats[state.turn].id;
}

let lastPeople = 1;
function startTable(people = lastPeople) {
  leaveRoom();
  lastPeople = people;
  ctx.random = mulberry(freshSeed()); ctx.tick = 0; ctx.now = 0;
  const names = {};
  local.ids = people === 1 ? [SELF] : Array.from({ length: people }, (_, i) => 'h' + i);
  if (people > 1) local.ids.forEach((id, i) => { names[id] = settings.names[i] || t('playerN', { n: i + 1 }); });
  local.active = local.ids[0];
  // At the local table nobody is on a clock.
  state = L.setup(ctx, local.ids, { bots: localBots(people), rules: { ...settings, timer: false }, names });
  enterTable();
  if (!introDone && people === 1) openIntro();
}
function logicTick() {
  ctx.tick = (state.tick || 0) + 1; ctx.now = ctx.tick * 100;
  state = L.applyAction(state, null, { type: 'tick' }, ctx);
  refresh();
}

// ---------- the solo match outlives the app ----------
// Saved whenever something happens, so leaving, or Android reclaiming the app, loses nothing: the title offers the match
// again until it is played out or a new one is started. A shared table is not kept: its hands are secrets.
const SAVE_VERSION = 1;
function saveTable() {
  if (session !== local || local.ids.length > 1 || !state) return;
  store.set('table', state.phase === 'over' ? null : { v: SAVE_VERSION, state, tally });
}
// The saved match, or null when there is none or this version cannot play it on (checked on a copy).
function savedTable() {
  const s = store.get('table', null);
  if (!s || s.v !== SAVE_VERSION || !s.tally) return null;
  try {
    const copy = JSON.parse(JSON.stringify(s.state)), c = { tick: copy.tick + 1, now: 0, random: mulberry(1) };
    const v = L.viewFor(copy, SELF, c);
    if (!['hide', 'guess', 'reveal'].includes(v.phase) || v.you < 0) return null;
    L.viewFor(L.applyAction(copy, null, { type: 'tick' }, c), SELF, c);
    return s;
  } catch { return null; }
}
function resumeTable() {
  const s = savedTable();
  if (!s) { paintResume(); return; }
  leaveRoom();
  ctx.random = mulberry(freshSeed());
  local.ids = [SELF]; local.active = SELF; lastPeople = 1;
  state = s.state; ctx.tick = state.tick; ctx.now = ctx.tick * 100;
  enterTable(true);
  tally = s.tally;
}
function paintResume() {
  const s = savedTable();
  $('resume').hidden = !s;
  if (s) $('resume').textContent = t('title.resume', { n: s.state.round });
  $('start').textContent = t(s ? 'title.new' : 'title.play');
  $('start').classList.toggle('brass', !s); $('start').classList.toggle('ghost', !!s);
}
const focusTitle = () => ($('resume').hidden ? $('start') : $('resume')).focus({ preventScroll: true });

// ---------- table menu ----------
function setOverlay(o) {
  if (overlay === o) return;
  const was = overlay;
  overlay = o; closeArmed = false;
  $('tablemenu').hidden = o !== 'menu'; $('howto').hidden = o !== 'help';
  for (const id of ['pad', 'bar', 'hud', 'curtain']) $(id).inert = !!o || introOpen;
  if (o === 'menu') {
    const k = session.kind;
    $('tm-title').textContent = t(k === 'solo' ? 'menu.solo' : 'menu.room'); $('tm-text').textContent = t(k === 'solo' ? 'menu.solo.d' : 'menu.room.d');
    $('tm-note').textContent = t(shared() ? 'menu.pass.n' : `menu.${k}.n`); $('tm-leave').textContent = t(k === 'host' ? 'menu.close' : 'menu.leave');
    (was === 'help' ? $('tm-how') : $('tm-back')).focus({ preventScroll: true });
  } else if (o === 'help') $('how-back').focus({ preventScroll: true });
}
function openMenu() { if (screen === 'table' && !introOpen) setOverlay('menu'); }
function leaveTable() {
  // Closing a hosted table ends it for everyone: ask once more, in place.
  if (session.kind === 'host' && !closeArmed) {
    closeArmed = true;
    $('tm-leave').textContent = t('menu.sure'); $('tm-note').textContent = t('menu.sure.n');
    return;
  }
  toTitle();
}
// One step back (Escape, and Back in the Android app). False when there is nowhere to go back to, or when going back
// would drop a lobby: the app then goes to the background, like Home.
function goBack() {
  if (ost.closePanel()) return true;
  if (introOpen) { closeIntro(); return true; }
  if (screen === 'table') { if (overlay === 'help') setOverlay('menu'); else if (overlay) setOverlay(null); else openMenu(); return true; }
  if (screen === 'result' && !inRoom()) { toTitle(); return true; }
  const button = { howto: 'how-back', setup: 'setup-back', join: 'join-back', notice: 'notice-ok' }[screen];
  if (button) $(button).click();
  return !!button;
}

// Shared by every session: sit down at a fresh table, or back at a saved one.
function enterTable(resumed = false) {
  dropTimers(); sawOver = false; recorded = false; pending = 0; pickN = pickG = null; adviceShown = null; refusal = ''; anim = null; frozen = null; curtainOk = ''; peeking = false;
  tally = { moves: 0, same: 0 };
  pickActive();
  view = session.view();
  if (!view) return;
  const evs = view.events || [];
  lastEventId = resumed && evs.length ? evs[evs.length - 1].id : 0;
  plates.key = ''; fists.clear();
  setScreen('table');
  audio.unlock(); ost.setScene('table'); ost.unlock();
  refresh();
}
function send(action) {
  if (!view || screen !== 'table' || pending) return false;
  const ok = session.act(action);
  // A guest's move goes over the network: the controls wait until the host's view shows it, two seconds at most.
  if (ok && session.kind === 'guest') { pending = lastEventId + 1; const mark = pending; later(2000, () => { if (pending === mark) { pending = 0; paintTable(); } }); }
  return ok;
}

// ---------- view to interface ----------
// The seat drawn at the bottom of the stage: yours, or the first one at a shared table.
const anchor = () => (shared() ? 0 : Math.max(0, view.you));
const nameOf = i => (i === view.you && !shared() ? t('you') : view.seats[i]?.name ?? '?');
// A seat's sounds come from its side of the table.
const panOf = i => { const s = seatSpots(view.seats.length, anchor())[i]; return s && !s.self ? ((s.fx - 480) / 480) * 0.8 : 0; };
function callout(text, cls = '', ms = 1800) {
  const c = $('callout');
  c.className = cls; c.textContent = text; c.hidden = false;
  // Screen readers hear it from the line that is always there.
  $('sr').textContent = text;
  c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  // The callout lies over the hint line, which steps aside and says the same a moment later.
  callout.until = performance.now() + ms; $('bar').classList.add('quiet');
  clearTimeout(callout.id); callout.id = setTimeout(() => { c.hidden = true; callout.until = 0; $('bar').classList.remove('quiet'); paintTable(); }, ms);
}
const canBuzz = !app && typeof navigator.vibrate === 'function';
function buzz(p) { if (canBuzz && !audio.isMuted()) { try { navigator.vibrate(p); } catch { /* not allowed yet */ } } }

function refresh() {
  pickActive();
  const next = session.view();
  if (!next) return;
  view = next;
  const fresh = (view.events || []).filter(e => e.id > lastEventId);
  if (fresh.length) { lastEventId = fresh[fresh.length - 1].id; pending = 0; }
  // The host refused our last move without changing the table: let go of the wait and say so.
  if (session.kind === 'guest' && session.room.nack) {
    session.room.nack = null;
    if (!fresh.length) { pending = 0; refusal = t('no.refused'); }
  }
  // After a long gap (an online table in the background) only the tail animates.
  const quiet = Math.max(0, fresh.length - 14);
  const after = [];
  fresh.forEach((e, i) => { if (i >= quiet) onEvent(e, after); else if (e.kind === 'round') newRound(); });
  paintTable();
  for (const fn of after) fn();
  if (view.phase === 'over' && session === local && !shared()) recordMatch();
  if (view.phase === 'over' && !sawOver) { sawOver = true; later(anim && !anim.settled ? 2600 : 900, showResult); }
  if (fresh.length) saveTable();
}
function newRound() { pickN = pickG = null; adviceShown = null; refusal = ''; anim = null; frozen = null; peeking = false; plates.hush(); }

// `after` collects what must wait until the table is painted (a fist has to be on the table before it can thump).
function onEvent(e, after) {
  const me = e.seat === view.you && view.you >= 0 && !shared();
  switch (e.kind) {
    case 'round':
      newRound();
      callout(e.round === 1 ? t('call.round1') : t('call.round', { n: e.round }), '', 1100);
      if (e.round > 1) audio.sfx('round');
      break;
    case 'hid':
      audio.sfx('thump', panOf(e.seat));
      after.push(() => fists.thump(e.seat));
      break;
    case 'turn':
      pickG = null; adviceShown = null; refusal = ''; peeking = false;
      if (e.seat === view.you && view.you >= 0) { audio.sfx('turn'); announceTurn(); }
      break;
    case 'guess': audio.sfx('cap', panOf(e.seat)); plates.say(e.seat, t('say.guess', { n: e.n }), '', 1300); break;
    case 'reveal': startReveal(); break;
    case 'timeout': audio.sfx('timeout'); callout(me ? t('call.timeoutYou') : t('call.timeout', { name: nameOf(e.seat) }), 'red', 1800); break;
  }
}

// ---------- the count ----------
// The hands open one by one in calling order while the total in the middle counts up, and the last hand keeps the
// table waiting a moment longer; only then does the table show who called it. Until then the plates keep the sticks
// everyone had before the round. The whole count fits well inside the time the rules leave the hands open.
const OPEN_MS = 560, FIRST_MS = 520, LAST_MS = 340, SETTLE_MS = 440;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function startReveal() {
  const r = view.reveal, round = view.round;
  if (!r) return;
  const order = view.order.filter(i => r.holds[i] >= 0), n = order.length, wait = n > 2 ? LAST_MS : 0;
  anim = { round, opened: 0, sum: 0, settled: false };
  frozen = view.seats.map((s, i) => s.sticks + (r.winner === i ? 1 : 0));
  $('callout').hidden = true; $('bar').classList.remove('quiet');
  const live = () => anim && anim.round === round && view?.reveal && screen === 'table';
  order.forEach((seat, k) => {
    const last = k === n - 1;
    if (last && wait) later(FIRST_MS + (k - 1) * OPEN_MS + 200, () => { if (live()) audio.sfx('roll', panOf(seat)); });
    later(FIRST_MS + k * OPEN_MS + (last ? wait : 0), () => {
      if (!live()) return;
      const held = r.holds[seat];
      anim.opened = k + 1; anim.sum += held;
      audio.sfx(held ? 'open' : 'lona', panOf(seat), k);
      if (!held) plates.say(seat, t('say.lona'), 'lona', 1300);
      paintTable();
      $('total').classList.remove('bump'); void $('total').offsetWidth; $('total').classList.add('bump');
    });
  });
  later(FIRST_MS + n * OPEN_MS + wait + SETTLE_MS, () => { if (live()) settle(); });
}
// A right call throws sparks: matchsticks and bottle caps from the middle of the table, more of them when it is yours.
function sparks(x, y, count, far = 150) {
  const root = $('fx');
  if (calm() || root.childElementCount > 60) return;
  for (let k = 0; k < count; k++) {
    const el = make('i', 'spark ' + ['stick', 'cap', 'dot'][k % 3]), a = ((k + Math.random() * 0.7) / count) * Math.PI * 2, d = far * (0.55 + Math.random() * 0.45);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px'); el.style.setProperty('--dy', Math.round(Math.sin(a) * d * 0.72) + 'px');
    el.style.setProperty('--turn', Math.round((Math.random() - 0.5) * 540) + 'deg'); el.style.animationDelay = Math.round(Math.random() * 90) + 'ms';
    el.addEventListener('animationend', () => el.remove());
    root.append(el);
  }
}
function settle() {
  const r = view.reveal, w = r.winner, mine = w === view.you && w >= 0 && !shared();
  anim.settled = true; anim.opened = 99; anim.sum = r.total; frozen = null;
  paintTable();
  const tot = $('total'); tot.classList.remove('bump', 'land'); void tot.offsetWidth; tot.classList.add('land');
  if (w < 0) { audio.sfx('miss'); callout(t('call.miss', { n: r.total }), '', 2000); return; }
  const s = view.seats[w];
  plates.drop(w); plates.say(w, t(s.sticks ? 'say.hit' : 'say.out'), 'out', 2200);
  fists.cheer(w);
  audio.sfx(mine ? 'hit' : 'hitOther', panOf(w));
  // At a shared table every right call is somebody's at this phone or the house's: a person's gets the full show.
  const big = mine || (shared() && isLocal(w));
  sparks(480, 214, big ? 18 : 8, big ? 190 : 120);
  if (mine) buzz(40);
  if (s.sticks > 0) { callout(mine ? t('call.hitYou', { n: r.total }) : t('call.hit', { name: nameOf(w), n: r.total }), mine ? 'good' : '', 2000); return; }
  // Out of sticks: safe, and maybe that settles the table.
  later(250, () => audio.sfx('out', panOf(w)));
  if (view.decided && view.rules.mode === 'rapida') callout(mine ? t('call.winsYou') : t('call.wins', { name: nameOf(w) }), 'good', 2600);
  else if (view.decided) {
    callout(mine ? t('call.outYou') : t('call.out', { name: nameOf(w) }), 'good', 1500);
    const l = view.loser, sad = l === view.you && !shared();
    later(1500, () => { if (screen !== 'table') return; callout(sad ? t('call.paysYou') : t('call.pays', { name: nameOf(l) }), 'red', 2400); if (sad) { audio.sfx('bad'); buzz([60, 50, 90]); } });
  } else callout(mine ? t('call.outYou') : t('call.out', { name: nameOf(w) }), 'good', 2000);
}

// ---------- what you may do now ----------
const mySeat = () => (view && view.you >= 0 ? view.seats[view.you] : null);
const myHide = () => { const s = mySeat(); return !!s && view.phase === 'hide' && s.sticks > 0 && s.place === null && !s.closed && !pending; };
const myTurn = () => !!view && view.phase === 'guess' && view.you >= 0 && view.turn === view.you && !pending;
// The phone has to change hands before this player may see the choices.
const curtainUp = () => secret() && myHide() && curtainOk !== view.round + ':' + view.selfId;
const takenBy = n => view.seats.findIndex(s => s.guess === n);
// Why you may not call n, or '' when you may.
function whyNot(n) {
  if (takenBy(n) >= 0) return t('no.taken');
  if (view.mine && (n < view.mine[0] || n > view.mine[1])) return t('no.honest');
  return '';
}
function refuse(el, text) { refusal = text; audio.sfx('bad'); paintTable(); el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); }

function tapPick(n, el) {
  if (!myHide() || overlay || introOpen) return;
  if (n < view.minHold) { refuse(el, t('no.lona')); return; }
  refusal = ''; pickN = n; audio.sfx('pick'); paintTable();
}
function tapNum(n, el) {
  if (!myTurn() || overlay || introOpen) return;
  const why = whyNot(n);
  if (why) { refuse(el, why); return; }
  refusal = ''; pickG = n; audio.sfx('pick'); paintTable();
}
function go() {
  if (overlay || introOpen) return;
  if (myHide() && pickN !== null) {
    if (send({ type: 'hide', n: pickN })) { pickN = null; refusal = ''; paintTable(); }
  } else if (myTurn() && pickG !== null) {
    const same = !!view.advice && view.advice.n === pickG;
    tally.moves++; if (same) tally.same++;
    if (!send({ type: 'guess', n: pickG })) { tally.moves--; if (same) tally.same--; return; }
    pickG = null; adviceShown = null; refusal = ''; paintTable();
  }
}
function askAdvice() {
  if (!myTurn() || !view.advice) return;
  adviceShown = view.advice; refusal = ''; pickG = view.advice.n;
  audio.sfx('click'); paintTable();
  if (!calm()) $('btn-go').animate([{ translate: '0 0' }, { translate: '0 -5px' }, { translate: '0 0' }], { duration: 300, iterations: 2 });
}
function next() {
  if (!view || view.phase !== 'reveal' || !anim?.settled) return;
  // At a shared table one tap continues for everybody on this phone.
  if (shared()) { for (const id of local.ids) local.act({ type: 'continue' }, id); return; }
  send({ type: 'continue' }); paintTable();
}

// ---------- painting the table ----------
function hintText() {
  const v = view, me = mySeat();
  if (v.you < 0) return t('hud.watch');
  if (refusal) return refusal;
  const who = { name: me.name };
  if (v.phase === 'hide') {
    if (myHide()) return shared() ? t('hint.hideFor', who) : t('hint.hide');
    if (me.sticks === 0 && !shared()) return t('hint.out');
    return me.closed && me.hold !== null && !secret() ? t('hint.hidden', { n: me.hold }) : t('hint.hiddenAll');
  }
  if (v.phase === 'guess') {
    if (v.turn === v.you && pending) return t('hint.sending');
    if (myTurn()) return shared() ? t('hint.guessFor', who) : t('hint.guess');
    return t('hint.turn', { name: nameOf(v.turn) });
  }
  if (v.reveal) {
    if (!anim?.settled) return t('hint.counting');
    if (performance.now() < (callout.until || 0)) return '';
    const w = v.reveal.winner;
    return w < 0 ? t('hint.miss', { n: v.reveal.total }) : w === v.you && !shared() ? t('hint.hitYou') : t('hint.hit', { name: nameOf(w) });
  }
  return '';
}
function paintTable() {
  if (!view || screen !== 'table') return;
  const v = view, a = anchor(), hide = myHide(), turn = myTurn(), me = mySeat(), over = v.phase === 'over';
  // A reveal that was not watched from the start (coming back to the table) is simply shown.
  if (v.reveal && (!anim || anim.round !== v.round)) { anim = { round: v.round, opened: 99, sum: v.reveal.total, settled: true }; frozen = null; }
  if (!v.reveal) { anim = null; frozen = null; }
  const inPlay = frozen ? frozen.reduce((x, y) => x + y, 0) : v.inPlay;
  setText($('hud-round'), t('hud.round', { n: v.round }));
  setText($('hud-rules'), v.you < 0 ? t('hud.watch') : t(inPlay === 1 ? 'hud.inPlay1' : 'hud.inPlay', { n: inPlay }) + ' · ' + t('mode.' + v.rules.mode));
  plates.update(v, a, frozen, session === local ? local.ids : null);
  const own = v.you >= 0 && (!secret() || (peeking && turn)) ? v.you : -1;
  fists.update(v, a, { opened: anim ? anim.opened : 0, own, settled: !!anim?.settled, before: frozen, tag: n => '+' + n });
  // The count in the middle.
  const tot = $('total');
  setHidden(tot, v.phase === 'hide');
  tot.classList.toggle('ask', v.phase === 'guess');
  tot.classList.toggle('hit', !!anim?.settled && v.reveal?.winner >= 0); tot.classList.toggle('miss', !!anim?.settled && v.reveal?.winner < 0);
  setText($('total-n'), v.phase === 'guess' ? '?' : anim ? anim.sum : '');
  setText($('total-l'), v.phase === 'guess' ? t('total.range', { a: v.range[0], b: v.range[1] }) : t('total.label'));
  // The curtain between two people sharing the phone.
  const curtain = curtainUp();
  if ($('curtain').hidden === curtain) {
    $('curtain').hidden = !curtain;
    if (curtain) { $('curtain-name').textContent = me.name; $('curtain-note').textContent = t('curtain.note', { name: me.name }); $('curtain-go').textContent = t('curtain.go', { name: me.name }); if (!overlay) $('curtain-go').focus({ preventScroll: true }); }
  }
  // Controls.
  setHidden($('bar'), over);
  $('bar').classList.toggle('mine', hide || turn);
  $('bar').classList.toggle('timed', (hide && v.hideEndsAt > 0) || (turn && v.turnEndsAt > 0));
  setText($('hint'), hintText());
  $('hint').classList.toggle('no', !!refusal && v.you >= 0);
  const cont = v.phase === 'reveal' && !!anim?.settled && v.you >= 0;
  setHidden($('pad'), over || introOpen || v.you < 0 || curtain || !(hide || turn || cont));
  setHidden($('pick'), !hide); setHidden($('nums'), !turn); setHidden($('acts'), !(hide || turn)); setHidden($('btn-continue'), !cont);
  if (hide) paintPick(me);
  if (turn) paintNums();
  setHidden($('btn-advice'), !turn); setHidden($('btn-peek'), !(turn && secret()));
  setDisabled($('btn-advice'), !v.advice);
  const adv = turn ? adviceShown : null;
  $('btn-advice').classList.toggle('said', !!adv);
  setText($('btn-advice'), adv ? t('advice.guess', { n: adv.n, p: adv.pct }) : t('btn.advice'));
  setText($('btn-peek'), peeking && me ? t('peek.is', { n: me.hold }) : t('btn.peek'));
  setText($('btn-go'), hide ? (pickN === null ? t('btn.close') : pickN === 0 ? t('btn.closeLona') : t('btn.closeN', { n: pickN })) : pickG === null ? t('btn.guess') : t('btn.guessN', { n: pickG }));
  setDisabled($('btn-go'), hide ? pickN === null : pickG === null);
  if (cont) { setText($('btn-continue'), t(v.decided ? 'btn.final' : v.ready ? 'btn.waiting' : 'btn.next')); setDisabled($('btn-continue'), v.ready && !shared()); }
}
// The sticks you may hide: one button for each amount, drawn as that many matchsticks.
function paintPick(me) {
  const root = $('pick'), key = [view.round, view.selfId, me.sticks, view.minHold].join(':');
  if (root.dataset.key !== key) {
    root.dataset.key = key;
    root.replaceChildren(...Array.from({ length: me.sticks + 1 }, (_, n) => {
      const b = make('button', 'pk'); b.type = 'button'; b.value = n;
      b.innerHTML = n ? sticksIcon(n, 0, 58) : '<span class="lona">0</span>';
      b.append(make('span', '', n ? t('pick.n', { n }) : t('pick.lona')));
      b.setAttribute('aria-label', n ? t('aria.hides', { n }) : t('pick.lona'));
      b.addEventListener('click', () => tapPick(n, b));
      return b;
    }));
  }
  for (const b of root.children) { const n = +b.value; b.classList.toggle('on', pickN === n); b.setAttribute('aria-pressed', String(pickN === n)); b.setAttribute('aria-disabled', String(n < view.minHold)); b.classList.toggle('tk', n < view.minHold); }
}
// The totals you may call. A number somebody took stays in the row, struck through.
function paintNums() {
  const root = $('nums'), [lo, hi] = view.range, key = [view.round, lo, hi].join(':');
  if (root.dataset.key !== key) {
    root.dataset.key = key;
    const count = hi - lo + 1;
    root.classList.toggle('many', count > 9); root.style.setProperty('--cols', count > 9 ? Math.ceil(count / 2) : Math.max(5, count));
    root.replaceChildren(...Array.from({ length: hi - lo + 1 }, (_, k) => {
      const n = lo + k, b = make('button', 'nb', n); b.type = 'button'; b.value = n;
      b.addEventListener('click', () => tapNum(n, b));
      return b;
    }));
  }
  for (const b of root.children) {
    const n = +b.value, why = whyNot(n);
    b.classList.toggle('on', pickG === n); b.classList.toggle('tk', !!why); b.classList.toggle('tip', adviceShown?.n === n);
    b.setAttribute('aria-pressed', String(pickG === n)); b.setAttribute('aria-disabled', String(!!why));
    b.title = why;
  }
}
function updateClock(frac) {
  const hide = myHide(), turn = myTurn();
  if (!hide && !turn) return;
  const ends = hide ? view.hideEndsAt : view.turnEndsAt, all = hide ? view.rules.hideTicks : view.rules.guessTicks;
  if (!ends) return;
  const left = Math.max(0, ends - session.tickNow(frac));
  $('clock-fill').style.transform = `scaleX(${Math.min(1, left / all)})`;
  const sec = Math.ceil(left / view.rules.tickRate);
  $('clock').classList.toggle('hurry', sec <= 6);
  if (sec !== lastClockSec) { if (sec <= 5 && sec > 0) audio.sfx('tick'); lastClockSec = sec; }
}
// Screen readers hear whose turn it is, and what has been called.
function announceTurn() {
  const said = view.seats.filter(s => s.guess !== null).map(s => `${s.name} ${s.guess}`).join(', ');
  $('sr').textContent = `${t('sr.turn')} ${t('hint.guess')} ${t('total.range', { a: view.range[0], b: view.range[1] })}. ${said}`;
}

// ---------- first table ----------
// The first match starts under a short card with the rules that matter at once; the table waits until it is closed.
function openIntro() {
  introOpen = true; $('intro').hidden = false; $('callout').hidden = true;
  for (const id of ['pad', 'bar', 'hud', 'curtain']) $(id).inert = true;
  paintChoices(); paintTable(); $('intro-go').focus({ preventScroll: true });
}
function closeIntro() {
  if (!introOpen) return;
  introOpen = false; introDone = true; $('intro').hidden = true; store.set('intro', 1);
  for (const id of ['pad', 'bar', 'hud', 'curtain']) $(id).inert = !!overlay;
  paintTable();
}

// ---------- choices shared by the setup screen, the first-table card and the lobby ----------
const CHOICES = { level: Object.keys(L.config.levels), mode: L.config.modes };
const choiceLabel = (k, v) => t(k + '.' + v);
const RULES = [['noLona', 'rule.noLona'], ['honest', 'rule.honest']];
const roomRules = () => (session.kind === 'host' ? session.room.settings : session.kind === 'guest' ? session.room.lobby?.settings : null);

for (const root of document.querySelectorAll('[data-choice]')) {
  const k = root.dataset.choice;
  root.setAttribute('role', 'radiogroup'); root.setAttribute('aria-label', t(k));
  for (const v of CHOICES[k]) {
    const b = make('button', 'stake', choiceLabel(k, v));
    b.type = 'button'; b.value = v; b.setAttribute('role', 'radio');
    b.addEventListener('click', () => choose(k, v, 'room' in root.dataset));
    root.append(b);
  }
}
function choose(k, v, room) {
  audio.sfx('pick');
  if (room) { hostSet({ [k]: v }); return; }
  if (settings[k] === v) return;
  settings[k] = v; saveSettings();
  // On the first-table card nothing has been played yet: start again at the chosen level.
  if (introOpen) startTable(1); else paintChoices();
}
function paintChoices() {
  for (const root of document.querySelectorAll('[data-choice]')) {
    const s = 'room' in root.dataset ? roomRules() : settings;
    if (s) for (const b of root.children) { const on = b.value === String(s[root.dataset.choice]); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
  }
  for (const n of document.querySelectorAll('[data-note]')) n.textContent = t(`level.${settings.level}.d`) + ' ' + t(`mode.${settings.mode}.d`);
}
function check(cls, key, on, change, note) {
  const l = make('label', cls), i = document.createElement('input');
  i.type = 'checkbox'; i.checked = on; i.addEventListener('change', () => { audio.sfx('pick'); change(i.checked); });
  l.append(i, make('span', '', t(key)));
  if (note) l.append(make('small', '', t(key + '.d')));
  return l;
}

// ---------- setup screen ----------
function showSetup() {
  $('setup-bots').replaceChildren(...L.config.botRoster.map((b, i) => {
    const el = make('button', 'botcard'); el.type = 'button';
    el.append(make('div', 'nm', b.name), make('div', 'tp', t('temper.' + b.temper)), make('div', 'ds', t('blurb.' + b.temper)));
    el.addEventListener('click', () => { const n = i + 1; settings.bots = settings.bots === n ? n - 1 : n; settings.bots = localBots(); saveSettings(); audio.sfx('pick'); paintSetup(); });
    return el;
  }));
  $('setup-toggles').replaceChildren(...RULES.map(([k, key]) => check('toggle', key, settings[k], on => { settings[k] = on; saveSettings(); }, true)));
  paintSetup();
  if (screen !== 'setup') setScreen('setup');
}
function paintSetup() {
  const p = settings.people, bots = localBots();
  $('people-val').textContent = p;
  $('people-down').disabled = p <= 1; $('people-up').disabled = p >= L.config.maxSeats;
  // Names only matter when the phone goes round.
  const names = $('setup-names');
  if (names.dataset.n !== String(p)) {
    names.dataset.n = String(p);
    names.replaceChildren(...(p > 1 ? Array.from({ length: p }, (_, i) => {
      const inp = document.createElement('input');
      inp.type = 'text'; inp.maxLength = 16; inp.spellcheck = false; inp.autocomplete = 'off'; inp.enterKeyHint = 'done';
      inp.value = settings.names[i] || ''; inp.placeholder = t('playerN', { n: i + 1 }); inp.setAttribute('aria-label', t('setup.name', { n: i + 1 }));
      inp.addEventListener('change', () => { settings.names[i] = cleanName(inp.value, ''); inp.value = settings.names[i]; saveSettings(); });
      return inp;
    }) : []));
  }
  [...$('setup-bots').children].forEach((el, i) => { const on = i < bots; el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); el.disabled = i >= L.config.maxSeats - p; });
  // A full table of people leaves no chair for the house.
  $('setup-bots').hidden = $('setup-cap').hidden = p >= L.config.maxSeats; $('setup-full').hidden = p < L.config.maxSeats;
  $('setup-go').textContent = t('setup.go', { n: p + bots });
  paintChoices();
}
function stepPeople(d) {
  const n = settings.people + d;
  if (n < 1 || n > L.config.maxSeats) return;
  settings.people = n; saveSettings(); audio.sfx('pick'); paintSetup();
}

// ---------- result ----------
// The table's tab, as the waiter would write it: everyone in finishing order, and who is left with the bill.
function resultRow(i, k) {
  const v = view, s = v.seats[i], out = s.sticks === 0, pays = v.loser === i, rapida = v.rules.mode === 'rapida';
  const li = make('li', [i === v.you && !shared() ? 'me' : '', out ? 'out' : '', pays ? 'pays' : '', k === 0 ? 'first' : ''].join(' ').trim());
  const status = pays ? t('row.pays') : out ? (rapida ? t('row.won') : t('row.out')) : t(s.sticks === 1 ? 'row.left1' : 'row.left', { n: s.sticks });
  const sk = make('span', 's'); sk.innerHTML = sticksIcon(s.sticks, v.rules.sticks - s.sticks, 24, 'rgba(20,24,26,.3)');
  li.append(make('span', 'n', ord(k + 1)), make('span', 'w', nameOf(i)), make('span', 'dots'), make('span', 't', status), sk);
  li.style.setProperty('--k', k);
  return li;
}
// The personal record counts matches against the house only. Counted as soon as the match ends, once, so leaving
// before the result card appears does not lose it.
function recordMatch() {
  if (recorded || session !== local || shared() || view?.phase !== 'over') return;
  const me = mySeat(), win = view.result === 'win';
  if (!me) return;
  recorded = true;
  record.games++; record.hits += me.hits;
  if (win) record.wins++;
  if (me.place === 1) record.first++;
  store.set('record', record);
}
function showResult() {
  if (screen !== 'table' || view?.phase !== 'over') return;
  const v = view, n = v.seats.length, me = shared() ? null : mySeat(), win = v.result === 'win', rapida = v.rules.mode === 'rapida';
  const top = nameOf(v.winner), bottom = v.loser >= 0 ? nameOf(v.loser) : '';
  const place = me ? v.ranking.indexOf(v.you) + 1 : 0;
  $('res-title').textContent = !me ? (rapida ? t('res.winsName', { name: top }) : t('res.pays', { name: bottom }))
    : win ? t(rapida || me.place === 1 ? 'res.first' : 'res.win') : rapida ? t('res.lossRapida', { name: top }) : t('res.loss');
  $('res-rank').textContent = me ? t('res.place', { p: place, o: ord(place), n }) : t('res.tableOf', { n });
  // A bottle cap for a medal: your place, or, when nobody here has a place of their own, the place of whoever
  // the headline names (the winner of a quick game, otherwise the one left with the bill).
  const medal = $('res-medal'), named = me ? place : rapida || v.loser < 0 ? 1 : v.ranking.indexOf(v.loser) + 1;
  medal.className = 'medal ' + (!me ? (named === 1 ? 'gold' : 'sad') : win ? (place === 1 ? 'gold' : 'safe') : 'sad');
  medal.innerHTML = CAP; medal.append(make('b', '', ord(named)));
  $('result').className = 'screen ' + (!me ? 'neutral' : win ? 'won' : 'lost');
  $('res-list').replaceChildren(...v.ranking.map((i, k) => resultRow(i, k)));
  $('res-rounds').textContent = t(v.round === 1 ? 'res.rounds1' : 'res.roundsN', { n: v.round });
  $('res-detail').textContent = me ? [t(me.hits === 1 ? 'res.hits1' : me.hits ? 'res.hits' : 'res.hits0', { h: me.hits }), tally.moves ? t('res.review', { a: tally.same, b: tally.moves }) : ''].join(' ').trim() : '';
  $('res-detail').hidden = !me;
  const k = session.kind;
  $('again').hidden = k === 'guest'; $('res-setup').hidden = k !== 'solo'; $('res-lobby').hidden = k !== 'host'; $('res-wait').hidden = k !== 'guest';
  $('res-title-btn').textContent = t(k === 'host' ? 'lobby.close' : k === 'guest' ? 'menu.leave' : 'res.title');
  if (me) audio.sfx(win ? 'win' : 'lose'); else audio.sfx('win');
  setScreen('result');
  if (!me || win) later(350, () => { if (screen === 'result') sparks(480, 96, place === 1 || !me ? 22 : 12, 260); });
  (k === 'guest' ? $('res-title-btn') : $('again')).focus({ preventScroll: true });
}
function showRecord() {
  $('title-record').textContent = record.games ? t('record', { g: record.games, w: record.wins, f: record.first, h: record.hits }) : '';
}

// ---------- online tables ----------
const roomParam = new URLSearchParams(location.search).get('room');
let roomCode = null, joining = false, roomNet = null, seenDeal = 0, clock = null, joinAttempt = 0, noticeRetry = null, signalDownAt = 0, signalTimer = 0;
const savedName = () => cleanName(store.get('name', ''), '');

// A worker timer keeps firing at 10 Hz in a background tab, where page timers are throttled; the host still derives
// its ticks from elapsed time, so a late timer only means a catch-up.
function startClock(fn) {
  stopClock();
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100);'], { type: 'text/javascript' }));
    const w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = fn;
    clock = { stop: () => w.terminate() };
  } catch {
    const id = setInterval(fn, 100);
    clock = { stop: () => clearInterval(id) };
  }
}
function stopClock() { if (clock) { clock.stop(); clock = null; } }

// Ends any room session (closing it for guests when hosting) and returns to solo.
function leaveRoom() {
  if (!inRoom()) return;
  const r = session.room;
  r.onChange = null;
  if (session.kind === 'host') r.close(); else if (r.status !== 'closed' && r.status !== 'refused') r.leave();
  if (roomNet) { roomNet.close(); roomNet = null; }
  stopClock(); dropTimers();
  session = local; state = null; view = null; roomCode = null; seenDeal = 0;
  clearTimeout(signalTimer); signalTimer = 0; signalDownAt = 0;
}
function toTitle() {
  leaveRoom(); joinAttempt++; joining = false; dropTimers();
  // Back at the title the invitation is spent: a reload should not rejoin.
  if (location.search) history.replaceState(null, '', location.pathname);
  ost.setScene('intro');
  view = null;
  setScreen('title'); focusTitle();
}
function showNotice(title, text, retry = null) {
  $('notice-title').textContent = title; $('notice-text').textContent = text;
  $('notice-retry').hidden = !retry; noticeRetry = retry;
  setScreen('notice');
  (retry ? $('notice-retry') : $('notice-ok')).focus();
}

async function createLobby() {
  leaveRoom();
  const room = createHost({ L, hostName: savedName() || t('lobby.host'), settings: cleanSettings(store.get('lobby', null), cleanSettings(settings)), now: () => performance.now(), random: mulberry(freshSeed()) });
  session = hostSession(room); seenDeal = 0; roomCode = null;
  room.onChange = onRoom;
  startClock(() => room.pump());
  showLobby();
  try {
    const net = await hostRoom({
      attach: ch => room.attach(ch),
      onTrouble: x => console.debug('lobby: ' + x),
      onSignal: s => {
        if (session.room !== room) return;
        signalDownAt = s === 'down' ? (signalDownAt || performance.now()) : 0;
        paintSignal();
        paintLobby();
      },
    });
    if (session.room !== room) { net.close(); return; }
    roomNet = net; roomCode = net.code;
    paintLobby();
    $('invite-copy').focus();
  } catch (e) {
    if (session.room !== room) return;
    leaveRoom();
    showNotice(t('notice.noLobby'), t(failureKey(e, 'host')), createLobby);
  }
}

async function joinLobby() {
  const r = parseRoomCode($('join-input').value);
  if (r.error) {
    $('join-status').textContent = t(r.error === 'empty' ? 'join.empty' : 'join.format');
    $('join-input').setAttribute('aria-invalid', 'true'); $('join-input').focus();
    return;
  }
  const code = r.code, name = cleanName($('join-name').value, '');
  $('join-input').value = code; $('join-input').removeAttribute('aria-invalid');
  if (!name) { $('join-status').textContent = t('join.noName'); $('join-name').focus(); return; }
  store.set('name', name);
  // The code becomes the page's invitation: a reload goes back to the same seat.
  history.replaceState(null, '', location.pathname + '?room=' + code);
  leaveRoom();
  const attempt = ++joinAttempt, saved = store.get('room', null);
  const resume = saved && saved.code === code && typeof saved.secret === 'string' ? saved.secret : undefined;
  const busy = b => { for (const id of ['join-go', 'join-name', 'join-input']) $(id).disabled = b; };
  busy(true); $('join-status').textContent = t('join.going');
  joining = true;
  let room = null;
  try {
    const ch = await joinRoom({ code, onText: x => room?.receive(x), onClose: () => room?.dropped() });
    if (attempt !== joinAttempt) { ch.close(); return; }
    room = createGuest({ channel: ch, name, resume, now: () => performance.now() });
    roomNet = ch; session = guestSession(room); seenDeal = 0; roomCode = code;
    room.onChange = onRoom;
    startClock(() => room.pulse());
    room.start();
  } catch (e) {
    if (attempt === joinAttempt) showNotice(t('notice.noJoin'), t(failureKey(e, 'guest')), () => { showJoin(code); joinLobby(); });
  } finally { if (attempt === joinAttempt) { joining = false; busy(false); } }
}

// Host and guest rooms call this whenever something changed.
function onRoom() {
  const r = session.room;
  if (!r) return;
  if (session.kind === 'guest') {
    if (r.secret && r.secret !== store.get('room', null)?.secret) store.set('room', { code: roomCode, secret: r.secret });
    if (r.status === 'refused' || r.status === 'closed') { roomEnded(r); return; }
    if (r.status === 'joining') return;
    if (screen !== 'table') r.nack = null; // about a move of a table that is gone
  }
  const table = session.kind === 'host' ? r.mode === 'table' : r.status === 'table';
  const deal = session.kind === 'host' ? r.deals : r.deal;
  if (table) {
    if (deal !== seenDeal) { seenDeal = deal; enterTable(); }
    else if (screen === 'table') refresh();
  } else if (screen !== 'lobby') showLobby();
  else paintLobby();
}
function roomEnded(r) {
  // Only the host closing the room ends the saved place; our own drop, or another room that is full, keeps it so the code rejoins.
  const code = roomCode, reason = r.reason, offline = navigator.onLine === false;
  if ((reason === 'host-left' || reason === 'closed') && !offline) store.set('room', null);
  leaveRoom();
  if (reason === 'disconnected') { showNotice(t('notice.offline'), t('notice.offline.d'), () => { showJoin(code); joinLobby(); }); return; }
  const known = { full: ['notice.full', 'notice.full.d'], replaced: ['notice.replaced', 'notice.replaced.d'], version: ['notice.version', 'notice.version.d'], lost: ['notice.noJoin', 'notice.lost.d'] };
  const [a, b] = known[reason] || (offline ? ['notice.offline', 'notice.offline.d'] : ['notice.left', 'notice.left.d']);
  showNotice(t(a), t(b));
}

// Repaints the lobby once a signalling drop has lasted ten seconds (or cancels that when it comes back).
function paintSignal() {
  clearTimeout(signalTimer); signalTimer = 0;
  if (!signalDownAt) return;
  const left = 10000 - (performance.now() - signalDownAt);
  if (left > 0) { signalTimer = setTimeout(paintSignal, left); return; }
  paintLobby();
}

function showLobby() {
  dropTimers(); ost.setScene('intro');
  view = null;
  $('lobby-name').value = savedName();
  setScreen('lobby');
  paintLobby();
}
const lobbyPeople = l => Math.min(MAX_HUMANS, l.players.filter(p => p.connected).length);
function paintLobby() {
  if (!inRoom()) return;
  const host = session.kind === 'host', r = session.room, l = host ? r.lobby() : r.lobby;
  $('lobby-title').textContent = t(host ? 'lobby.yours' : 'lobby.theirs');
  $('lobby-name').placeholder = host ? t('lobby.host') : '';
  $('lobby-code').textContent = roomCode || '\u2026';
  $('invite-copy').disabled = $('invite-share').disabled = !roomCode;
  if (!copyInvite.id) $('invite-copy').textContent = t('lobby.copy');
  $('invite-share').hidden = !canShare();
  $('lobby-start').hidden = !host; $('lobby-start').disabled = !roomCode;
  $('lobby-leave').textContent = t(host ? 'lobby.close' : 'lobby.leave');
  const signalOut = host && signalDownAt && performance.now() - signalDownAt >= 10000;
  $('lobby-status').textContent = t(!host ? 'lobby.guest.s' : signalOut ? 'lobby.reconnecting' : roomCode ? 'lobby.host.s' : 'lobby.opening');
  if (!l) return;
  $('lobby-players').replaceChildren(...l.players.map(p => {
    const li = make('li', p.connected ? '' : 'away'); li.append(make('span', 'pl-name', p.name));
    if (p.host) li.append(make('span', 'pl-tag host', t('lobby.tagHost')));
    if (p.you) li.append(make('span', 'pl-tag you', t('lobby.tagYou')));
    if (!p.connected) li.append(make('span', 'pl-tag off', t('lobby.tagAway')));
    return li;
  }));
  const people = lobbyPeople(l), bots = botsFor(people, l.settings.bots);
  $('lobby-count').textContent = t('lobby.count', { a: l.players.length, b: MAX_HUMANS });
  $('bots-val').textContent = t('lobby.bots', { n: bots });
  $('bots-down').disabled = !host || bots <= Math.max(0, MIN_SEATS - people);
  $('bots-up').disabled = !host || bots >= MAX_HUMANS - people || bots >= L.config.botRoster.length;
  const key = JSON.stringify([l.settings, host]);
  if ($('lobby-toggles').key !== key) {
    $('lobby-toggles').key = key;
    $('lobby-toggles').replaceChildren(...RULES.map(([k, rk]) => { const c = check('lb-check', rk, l.settings[k], on => hostSet({ [k]: on })); c.firstChild.disabled = !host; return c; }));
    paintChoices();
  }
  for (const root of document.querySelectorAll('[data-room]')) { root.classList.toggle('readonly', !host); for (const b of root.children) b.tabIndex = host ? 0 : -1; }
}
function hostSet(patch) {
  if (session.kind !== 'host') return;
  const s = cleanSettings({ ...session.room.settings, ...patch });
  store.set('lobby', s); session.room.setSettings(s);
}
function stepBots(d) {
  if (session.kind !== 'host') return;
  const l = session.room.lobby(), people = lobbyPeople(l), next = botsFor(people, l.settings.bots) + d;
  if (botsFor(people, next) !== next) return;
  audio.sfx('pick'); hostSet({ bots: next });
}
function commitName() {
  const name = cleanName($('lobby-name').value, '');
  $('lobby-name').value = name || savedName();
  if (!name || name === savedName()) return;
  store.set('name', name); session.room?.setName(name);
}
const invitation = () => t('invite', { code: roomCode });
async function copyInvite() {
  if (!roomCode) return;
  let ok = false;
  try { await navigator.clipboard.writeText(invitation()); ok = true; } catch {
    const box = document.createElement('textarea');
    box.value = invitation(); box.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.append(box); box.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    box.remove();
  }
  $('invite-copy').textContent = t(ok ? 'lobby.copied' : 'lobby.copyFail');
  clearTimeout(copyInvite.id); copyInvite.id = setTimeout(() => { copyInvite.id = 0; $('invite-copy').textContent = t('lobby.copy'); }, 1600);
}
// Inside the Android app the phone's share sheet; otherwise the browser's, where there is one. Copy stays either way.
const canShare = () => typeof app?.share === 'function' || typeof navigator.share === 'function';
async function shareInvite() {
  if (!roomCode) return;
  if (typeof app?.share === 'function') { app.share(invitation()); return; }
  try { await navigator.share({ title: 'Boteco Porrinha', text: invitation() }); } catch { /* dismissed: Copy still works */ }
}
function showJoin(code = '') {
  // Offer the last room this phone sat at: after a process death or crash the code is still in here.
  const s = store.get('room', null), saved = s && typeof s.secret === 'string' ? parseRoomCode(s.code).code || '' : '';
  code = code || saved;
  $('join-input').value = code; $('join-name').value = savedName(); $('join-status').textContent = '';
  $('join-input').removeAttribute('aria-invalid');
  for (const id of ['join-go', 'join-name', 'join-input']) $(id).disabled = false;
  setScreen('join');
  (code && !savedName() ? $('join-name') : $('join-input')).focus();
  if (code) $('join-input').select();
}

// ---------- buttons ----------
const on = (id, fn) => $(id).addEventListener('click', e => { audio.unlock(); audio.sfx('click'); fn(e); });
on('btn-menu', openMenu); on('tm-back', () => setOverlay(null)); on('tm-how', () => setOverlay('help')); on('tm-leave', leaveTable);
$('btn-go').addEventListener('click', go); $('btn-advice').addEventListener('click', askAdvice);
on('btn-continue', next);
on('curtain-go', () => { if (view) { curtainOk = view.round + ':' + view.selfId; paintTable(); } });
// Peeking lasts while the button is held, so the hand is never left on the screen.
const peek = on => { if (peeking === on || (on && !(myTurn() && secret()))) return; peeking = on; paintTable(); };
for (const ev of ['pointerdown', 'pointerup', 'pointerleave', 'pointercancel']) $('btn-peek').addEventListener(ev, e => { if (ev === 'pointerdown') { audio.unlock(); e.preventDefault(); } peek(ev === 'pointerdown'); });
$('btn-peek').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); peek(true); } });
$('btn-peek').addEventListener('keyup', () => peek(false)); $('btn-peek').addEventListener('blur', () => peek(false));
on('intro-go', closeIntro);
on('start', () => startTable(1)); on('resume', resumeTable); on('btn-lobby', createLobby); on('btn-join', () => showJoin());
on('btn-setup', () => { showSetup(); $('setup-go').focus({ preventScroll: true }); });
on('btn-pass', () => { if (settings.people < 2) { settings.people = 2; saveSettings(); } showSetup(); $('setup-go').focus({ preventScroll: true }); });
on('setup-go', () => startTable(settings.people)); on('setup-back', () => { setScreen('title'); focusTitle(); });
$('people-down').addEventListener('click', () => stepPeople(-1)); $('people-up').addEventListener('click', () => stepPeople(1));
on('btn-how', () => { setScreen('howto'); $('how-back').focus({ preventScroll: true }); });
on('how-back', () => { if (overlay) setOverlay('menu'); else { setScreen('title'); focusTitle(); } });
on('btn-lang', () => { store.set('lang', lang === 'pt' ? 'en' : 'pt'); location.reload(); });
on('again', () => { if (session.kind === 'host') session.room.deal(); else startTable(); });
on('res-setup', showSetup); on('res-title-btn', toTitle); on('res-lobby', () => { if (session.kind === 'host') session.room.toLobby(); });
$('bots-down').addEventListener('click', () => stepBots(-1)); $('bots-up').addEventListener('click', () => stepBots(1));
$('lobby-name').addEventListener('change', commitName);
on('invite-copy', copyInvite); on('invite-share', shareInvite);
on('lobby-start', () => { if (session.kind !== 'host') return; commitName(); session.room.deal(); }); on('lobby-leave', toTitle);
on('join-go', joinLobby); on('join-back', toTitle);
$('join-input').addEventListener('input', () => { $('join-input').removeAttribute('aria-invalid'); $('join-status').textContent = ''; });
on('notice-ok', toTitle); on('notice-retry', () => noticeRetry?.());
$('mute').addEventListener('click', e => { e.currentTarget.blur(); toggleMute(); });
function toggleMute() { audio.unlock(); audio.setMuted(!audio.isMuted()); ost.setMuted(audio.isMuted()); store.set('muted', audio.isMuted()); syncMute(); }
$('lobby-pair').hidden = !lobbySupported();
// Closing the page: the host tells guests the table is closed; a guest frees its seat for the house at once.
addEventListener('pagehide', () => { if (!inRoom()) return; if (session.kind === 'host') session.room.close(); else session.room.leave(); });

// ---------- keyboard ----------
addEventListener('keydown', e => {
  const k = e.key;
  if (typingField()) {
    if (k !== 'Enter') return;
    e.preventDefault();
    if (e.target.id === 'lobby-name') commitName();
    else if (e.target.closest('#setup-names')) e.target.blur();
    else if (e.target.id === 'join-input' && !$('join-name').value.trim()) $('join-name').focus();
    else $('join-go').click();
    return;
  }
  if (e.repeat) return;
  if (/^m$/i.test(k)) { toggleMute(); return; }
  if (/^n$/i.test(k)) { ost.next(); return; }
  if (/^p$/i.test(k)) { ost.toggle(); return; }
  if (k === 'Escape') { if (goBack()) e.preventDefault(); return; }
  if (screen !== 'table' || !view || overlay || introOpen || curtainUp()) return;
  // Digits pick sticks or a total (two digits within a second make a number above nine).
  if (/^\d$/.test(k)) {
    const d = +k, now = performance.now();
    if (myHide()) { const b = $('pick').children[d]; if (b) tapPick(d, b); }
    else if (myTurn()) {
      const two = pickG !== null && pickG >= 1 && pickG <= 9 && now - (tapNum.at || 0) < 1000 ? pickG * 10 + d : -1;
      const n = two >= view.range[0] && two <= view.range[1] ? two : d;
      const b = [...$('nums').children].find(x => +x.value === n);
      if (b) { tapNum(n, b); tapNum.at = now; }
    }
  } else if (k === 'Enter' && !document.activeElement?.closest('#pad, #curtain')) { e.preventDefault(); if (view.phase === 'reveal') next(); else go(); }
  else if (/^a$/i.test(k)) askAdvice();
});

// ---------- loop: fixed 60 Hz step, rules at meta.tickRate (local; rooms are paced by their clock) ----------
const STEP = 1000 / 60, LOGIC_EVERY = Math.round(60 / L.meta.tickRate);
// The backdrop's small movements need no more than about 30 frames a second; the hands move on their own.
const DRAW_MS = 1000 / 30 - 4;
// A local table waits under the menu, the first-table card and the curtain, and for the count to be seen.
const tableHeld = () => session === local && (!!overlay || introOpen || view?.phase === 'over' || curtainUp());
let acc = 0, last = performance.now(), steps = 0, paused = false, lastDraw = -Infinity;
document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  if (paused) { if (!inRoom()) audio.sleep(); peek(false); } else { audio.wake(); last = performance.now(); acc = 0; redraw = true; }
});
function frame(now) {
  const dt = Math.min(250, now - last); last = now;
  if (!paused) {
    acc += dt;
    while (acc >= STEP) { acc -= STEP; steps++; if (screen === 'table' && session === local && state && steps % LOGIC_EVERY === 0 && !tableHeld()) logicTick(); }
  }
  // Under reduced motion the backdrop never moves, so only redraw when the canvas was cleared or resized.
  if (redraw || (!calm() && now - lastDraw >= DRAW_MS)) {
    redraw = false; lastDraw = now;
    g.setTransform(pxScale, 0, 0, pxScale, 0, 0);
    renderer.draw(screen === 'table' ? view : null, now, pxScale);
  }
  if (view && screen === 'table') updateClock(tableHeld() ? 0 : (steps % LOGIC_EVERY) / LOGIC_EVERY);
  requestAnimationFrame(frame);
}

// ---------- hooks for the Android wrapper and the tests ----------
window.__omGame = {
  getState: () => ({ screen, overlay, phase: view?.phase ?? null, result: view?.result ?? null, curtain: !!view && screen === 'table' && curtainUp(), settled: !!anim?.settled, view: view ? JSON.parse(JSON.stringify(view)) : null }),
  // Room status: no hands, no secrets.
  getRoom: () => (inRoom() ? { kind: session.kind, code: roomCode, deal: seenDeal, status: session.kind === 'guest' ? session.room.status : session.room.mode, lobby: session.kind === 'host' ? session.room.lobby() : session.room.lobby } : { kind: 'solo', joining }),
  // The Android app's Back button: true when the page took the step itself.
  back: goBack,
  sendAction: send,
};

setScreen('title'); focusTitle();
if (roomParam !== null && lobbySupported()) {
  const code = parseRoomCode(roomParam).code || '', saved = store.get('room', null);
  showJoin(code);
  // Coming back to a table you sat at: take the seat again straight away.
  if (code && saved?.code === code && savedName()) joinLobby();
}
requestAnimationFrame(frame);
