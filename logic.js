// Boteco Porrinha: the matchstick guessing game of Brazilian bars (porrinha, purrinha, jogo de palitinhos).
// Pure JSON state. Randomness comes only from ctx.random(); time comes only from ctx.tick.
//
// Everyone starts with three sticks. Each round every player hides some of them in a closed fist (none at all is
// "lona"), then each in turn calls the total in all fists; no number is called twice. Whoever calls it right puts one
// stick aside. Out of sticks, you are safe. The last one still holding sticks pays the round.

export const meta = { minPlayers: 1, maxPlayers: 6, tickRate: 10, serverTick: true };

export const config = {
  minSeats: 2, maxSeats: 6, defaultSeats: 4,
  sticks: 3,                  // each player's sticks at the start
  hideTicks: 200,             // 20 s to close your hand
  guessTicks: 200,            // 20 s to call a number
  botHideTicks: [7, 24],      // computer players close their hands after this many ticks ...
  botThinkTicks: [10, 19],    // ... and call a number after this many
  fastTicks: [3, 6],          // both, once no connected person is still in
  revealTicks: 44,            // the open hands stay on the table this long, plus ...
  revealSeatTicks: 6,         // ... this much for every hand that opens
  modes: ['conta', 'rapida'], // conta: play until one is left to pay. rapida: the first one out of sticks wins.
  // How each regular likes to close the hand: the weight of hiding few sticks, about half, or all of them.
  temperaments: {
    cautious: { low: 1.7, mid: 1.0, high: 0.5 },
    steady:   { low: 1.0, mid: 1.0, high: 1.0 },
    sly:      { low: 1.5, mid: 0.4, high: 1.5 },
    bold:     { low: 0.5, mid: 1.0, high: 1.7 },
    reckless: { low: 0.3, mid: 0.7, high: 2.4 },
  },
  botRoster: [
    { name: 'Dona Nair', temper: 'cautious' },
    { name: 'Seu Bigode', temper: 'bold' },
    { name: 'Juju', temper: 'sly' },
    { name: 'Tonho', temper: 'steady' },
    { name: 'Faísca', temper: 'reckless' },
  ],
  // Table level. noise: how loosely a call is picked among the likely totals. read: how much a computer player
  // trusts that the calls made before its own give away what those players hold.
  levels: { friendly: { noise: 0.22, read: 0 }, boteco: { noise: 0.05, read: 0.35 }, pro: { noise: 0.008, read: 0.8 } },
  adviceRead: 0.8,
};

const MAX_EVENTS = 40;

// ---------- small utilities ----------

function randomFloat(ctx) {
  if (!ctx || typeof ctx.random !== 'function') return 0.5;
  const r = ctx.random();
  if (typeof r !== 'number' || !isFinite(r)) return 0.5;
  return r <= 0 ? 0 : r >= 1 ? 0.999999999 : r;
}
const between = (ctx, [lo, hi]) => lo + Math.floor(randomFloat(ctx) * (hi - lo + 1));
function event(state, kind, extra) {
  state.serial = (state.serial || 0) + 1;
  state.events.push({ id: state.serial, kind, tick: state.tick, ...extra });
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}
function seatIndexById(state, playerId) {
  return state.seats.findIndex((s) => s.id === playerId && s.kind === 'human');
}
const isIn = (s) => s.sticks > 0 && s.place === null;
const inSeats = (state) => state.seats.map((s, i) => (isIn(s) ? i : -1)).filter((i) => i >= 0);
const drives = (s) => s.kind === 'human' && s.connected; // a person who is here decides for this seat
const peopleDone = (state) => !state.seats.some((s) => drives(s) && isIn(s));

// ---------- what may be hidden and called ----------

// The first round is played without lona when the house says so: nobody may come with an empty hand.
export const minHold = (state) => (state.rules.noLona && state.round === 1 ? 1 : 0);
export const sticksInPlay = (state) => state.seats.reduce((n, s) => n + (isIn(s) ? s.sticks : 0), 0);
// The totals anybody at the table knows to be possible.
export function publicRange(state) {
  return [inSeats(state).length * minHold(state), sticksInPlay(state)];
}
// The totals a seat may call: the public range, or under "honest calls" only what its own hand allows.
export function guessRange(state, seat) {
  const [lo, hi] = publicRange(state), s = state.seats[seat];
  if (!state.rules.honest || !s || s.hold === null) return [lo, hi];
  return [lo - minHold(state) + s.hold, hi - s.sticks + s.hold];
}
const taken = (state) => state.seats.filter((s) => s.guess !== null).map((s) => s.guess);
// Why a call is not allowed, or null when it is. The client words the reason.
export function guessProblem(state, seat, n) {
  if (!Number.isInteger(n)) return 'none';
  const [pl, ph] = publicRange(state);
  if (n < pl || n > ph) return 'range';
  if (taken(state).includes(n)) return 'taken';
  const [lo, hi] = guessRange(state, seat);
  if (n < lo || n > hi) return 'honest';
  return null;
}
export function holdProblem(state, seat, n) {
  const s = state.seats[seat];
  if (!Number.isInteger(n) || n < 0 || n > s.sticks) return 'none';
  if (n < minHold(state)) return 'lona';
  return null;
}

// ---------- what a player can work out ----------
// Each hand is a distribution over 0..sticks. Nothing here reads another seat's hold.

function prior(state, j) {
  const s = state.seats[j], lo = minHold(state), p = new Array(s.sticks + 1).fill(0);
  for (let h = lo; h <= s.sticks; h++) p[h] = 1 / (s.sticks - lo + 1);
  return p;
}
function convolve(a, b) {
  const r = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) if (a[i]) for (let j = 0; j < b.length; j++) r[i + j] += a[i] * b[j];
  return r;
}
const sumOf = (list) => list.reduce(convolve, [1]);
// How likely each total is for `seat`, which knows its own hand. With read > 0, a call made earlier this round shifts
// the belief about its caller's hand: people tend to call what their own hand makes likely.
export function totalOdds(state, seat, read) {
  const ins = inSeats(state), pri = {};
  for (const j of ins) pri[j] = prior(state, j);
  const others = ins.filter((j) => j !== seat).map((j) => {
    const g = state.seats[j].guess;
    if (!(read > 0) || g === null) return pri[j];
    const rest = sumOf(ins.filter((k) => k !== j).map((k) => pri[k]));
    const q = pri[j].map((x, h) => x * ((1 - read) / rest.length + read * (rest[g - h] || 0)));
    const z = q.reduce((a, b) => a + b, 0);
    return z > 0 ? q.map((x) => x / z) : pri[j];
  });
  const own = state.seats[seat].hold || 0, rest = sumOf(others), out = new Array(own + rest.length).fill(0);
  rest.forEach((x, k) => { out[own + k] = x; });
  return out;
}
function bestGuess(state, seat, read, noise, ctx) {
  const odds = totalOdds(state, seat, read), [lo, hi] = publicRange(state);
  let best = -1, top = -Infinity;
  for (let n = lo; n <= hi; n++) {
    if (guessProblem(state, seat, n)) continue;
    const v = (odds[n] || 0) + (noise ? randomFloat(ctx) * noise : 0);
    if (v > top) { top = v; best = n; }
  }
  return best;
}
function botHold(state, seat, ctx) {
  const s = state.seats[seat], lo = minHold(state), t = config.temperaments[s.temper] || config.temperaments.steady;
  const w = [];
  for (let h = lo; h <= s.sticks; h++) w.push(h === s.sticks && h > lo ? t.high : h === lo ? t.low : t.mid);
  // On a friendly table the regulars are easy to read: they lean harder on their habit.
  const lean = state.rules.level === 'friendly' ? 2 : 1;
  const ws = w.map((x) => x ** lean);
  let r = randomFloat(ctx) * ws.reduce((a, b) => a + b, 0);
  for (let k = 0; k < ws.length; k++) { r -= ws[k]; if (r < 0) return lo + k; }
  return s.sticks;
}
function adviceFor(state, seat) {
  if (state.phase !== 'guess' || state.turn !== seat) return null;
  const n = bestGuess(state, seat, config.adviceRead, 0, null);
  if (n < 0) return null;
  const odds = totalOdds(state, seat, config.adviceRead);
  return { type: 'guess', n, pct: Math.round((odds[n] || 0) * 100) };
}

// ---------- the round ----------

function startRound(state, ctx) {
  state.round++;
  for (const s of state.seats) { s.hold = null; s.guess = null; s.actAt = 0; }
  state.phase = 'hide'; state.turn = -1; state.order = []; state.reveal = null; state.ready = [];
  state.turnEndsAt = 0; state.revealEndsAt = 0;
  state.hideEndsAt = state.rules.timer ? state.tick + config.hideTicks : 0;
  const quick = peopleDone(state);
  for (const i of inSeats(state)) state.seats[i].actAt = state.tick + between(ctx, quick ? config.fastTicks : config.botHideTicks);
  event(state, 'round', { round: state.round, seat: state.opener, count: sticksInPlay(state) });
}
function doHide(state, seat, n, ctx) {
  state.seats[seat].hold = n;
  event(state, 'hid', { seat });
  const ins = inSeats(state);
  if (ins.some((i) => state.seats[i].hold === null)) return;
  // Everyone's fist is on the table: the calls go round from the opener.
  const at = ins.indexOf(state.opener);
  state.order = ins.slice(at).concat(ins.slice(0, at));
  state.phase = 'guess'; state.hideEndsAt = 0;
  toTurn(state, state.order[0], ctx);
}
function toTurn(state, seat, ctx) {
  state.turn = seat;
  state.turnEndsAt = state.rules.timer ? state.tick + config.guessTicks : 0;
  state.botActAt = state.tick + between(ctx, peopleDone(state) ? config.fastTicks : config.botThinkTicks);
  event(state, 'turn', { seat });
}
function doGuess(state, seat, n, ctx) {
  state.seats[seat].guess = n;
  event(state, 'guess', { seat, n });
  const next = state.order[state.order.indexOf(seat) + 1];
  if (next !== undefined) { toTurn(state, next, ctx); return; }
  openHands(state);
}
function openHands(state) {
  const ins = inSeats(state);
  const total = ins.reduce((n, i) => n + state.seats[i].hold, 0);
  const winner = ins.find((i) => state.seats[i].guess === total) ?? -1;
  state.reveal = { total, winner, holds: state.seats.map((s, i) => (ins.includes(i) ? s.hold : -1)), guesses: state.seats.map((s, i) => (ins.includes(i) ? s.guess : -1)) };
  state.phase = 'reveal'; state.turn = -1; state.turnEndsAt = 0; state.ready = [];
  state.revealEndsAt = state.tick + config.revealTicks + config.revealSeatTicks * ins.length;
  event(state, 'reveal', { total, seat: winner, count: ins.length });
  if (winner < 0) return;
  const w = state.seats[winner];
  w.sticks--; w.hits++;
  event(state, 'drop', { seat: winner, left: w.sticks });
  if (w.sticks > 0) return;
  state.finish.push(winner); w.place = state.finish.length;
  event(state, 'out', { seat: winner, place: w.place });
  const left = inSeats(state);
  if (state.rules.mode === 'rapida') endGame(state, winner, -1);
  else if (left.length === 1) endGame(state, state.finish[0], left[0]);
}
// The table is decided; the open hands stay up until the reveal runs out.
function endGame(state, winner, loser) {
  state.winner = winner; state.loser = loser;
  // Final order: those who got out, in that order, then the rest by sticks left (fewer is better), then by seat.
  const rest = state.seats.map((s, i) => i).filter((i) => !state.finish.includes(i))
    .sort((a, b) => state.seats[a].sticks - state.seats[b].sticks || state.seats[b].hits - state.seats[a].hits || a - b);
  state.ranking = state.finish.concat(rest);
  state.decided = true;
}
function afterReveal(state, ctx) {
  if (state.decided) {
    state.phase = 'over'; state.revealEndsAt = 0;
    event(state, 'over', { seat: state.loser >= 0 ? state.loser : state.winner });
    return;
  }
  // The next one still in opens the next round.
  const n = state.seats.length;
  for (let k = 1; k <= n; k++) { const j = (state.opener + k) % n; if (isIn(state.seats[j])) { state.opener = j; break; } }
  startRound(state, ctx);
}

function tick(state, ctx) {
  if (state.phase === 'hide') {
    const late = state.hideEndsAt && state.tick >= state.hideEndsAt;
    for (const i of inSeats(state)) {
      const s = state.seats[i];
      if (state.phase !== 'hide' || s.hold !== null) continue;
      if (drives(s)) { if (late) { event(state, 'timeout', { seat: i }); doHide(state, i, botHold(state, i, ctx), ctx); } }
      else if (state.tick >= s.actAt) doHide(state, i, botHold(state, i, ctx), ctx);
    }
  } else if (state.phase === 'guess') {
    const i = state.turn, s = state.seats[i], lv = config.levels[state.rules.level];
    if (drives(s)) {
      if (state.turnEndsAt && state.tick >= state.turnEndsAt) { event(state, 'timeout', { seat: i }); doGuess(state, i, bestGuess(state, i, 0, 0.1, ctx), ctx); }
    } else if (state.tick >= state.botActAt) doGuess(state, i, bestGuess(state, i, lv.read, lv.noise, ctx), ctx);
  } else if (state.phase === 'reveal') {
    const people = state.seats.filter(drives);
    const all = people.length > 0 && people.every((s) => state.ready.includes(s.id));
    if (state.tick >= state.revealEndsAt || all) afterReveal(state, ctx);
  }
}

// ---------- setup ----------

export function cleanRules(o, base) {
  const b = base || { mode: 'conta', noLona: true, honest: false, timer: true, level: 'boteco' };
  const s = o && typeof o === 'object' ? o : {};
  const bool = (k) => (typeof s[k] === 'boolean' ? s[k] : b[k]);
  return {
    mode: config.modes.includes(s.mode) ? s.mode : b.mode,
    noLona: bool('noLona'), honest: bool('honest'), timer: bool('timer'),
    level: typeof s.level === 'string' && Object.prototype.hasOwnProperty.call(config.levels, s.level) ? s.level : b.level,
  };
}
function makeSeat(id, name, kind, temper = null) {
  return { id, name, kind, temper, connected: true, sticks: config.sticks, hold: null, guess: null, place: null, hits: 0, actAt: 0 };
}
export function setup(ctx, players, options) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const o = options && typeof options === 'object' ? options : {};
  let ids = (Array.isArray(players) ? players : []).filter((id) => typeof id === 'string' && id.length > 0);
  ids = ids.filter((id, i) => ids.indexOf(id) === i).slice(0, config.maxSeats);
  if (!ids.length) ids = ['player-1'];
  const names = o.names && typeof o.names === 'object' ? o.names : {};
  const seats = ids.map((id, i) => {
    const given = typeof names[id] === 'string' ? names[id].trim().slice(0, 16) : '';
    return makeSeat(id, given || (ids.length === 1 ? 'You' : 'Player ' + (i + 1)), 'human');
  });
  let bots = Number.isInteger(o.bots) ? Math.max(0, o.bots) : Math.max(0, config.defaultSeats - seats.length);
  bots = Math.min(Math.max(bots, config.minSeats - seats.length), config.maxSeats - seats.length, config.botRoster.length);
  for (let i = 0; i < bots; i++) {
    let id = 'bot-' + (i + 1);
    while (ids.includes(id)) id += 'x';
    const b = config.botRoster[i];
    seats.push(makeSeat(id, b.name, 'bot', b.temper));
  }
  const state = {
    selfId: ids[0], tick: Number.isFinite(c.tick) ? c.tick : 0, serial: 0, round: 0,
    rules: cleanRules(o.rules), seats, phase: 'hide', opener: Math.floor(randomFloat(c) * seats.length), turn: -1, order: [],
    reveal: null, hideEndsAt: 0, turnEndsAt: 0, botActAt: 0, revealEndsAt: 0, ready: [],
    finish: [], ranking: null, winner: null, loser: null, decided: false, events: [],
  };
  startRound(state, c);
  return state;
}

// ---------- actions ----------

export function validateAction(state, playerId, action) {
  if (!state || !action || typeof action !== 'object') return false;
  if (action.type === 'tick') return playerId === null && state.phase !== 'over';
  if (action.type === 'membership') {
    return playerId === null && typeof action.connected === 'boolean' && seatIndexById(state, action.player) >= 0;
  }
  const i = seatIndexById(state, playerId);
  if (i < 0) return false;
  const s = state.seats[i];
  switch (action.type) {
    case 'hide': return state.phase === 'hide' && isIn(s) && s.hold === null && holdProblem(state, i, action.n) === null;
    case 'guess': return state.phase === 'guess' && state.turn === i && guessProblem(state, i, action.n) === null;
    case 'auto': return (state.phase === 'hide' && isIn(s) && s.hold === null) || (state.phase === 'guess' && state.turn === i);
    case 'continue': return state.phase === 'reveal' && !state.ready.includes(playerId);
    default: return false;
  }
}

export function applyAction(state, playerId, action, ctx) {
  if (!validateAction(state, playerId, action)) return state;
  if (action.type === 'tick') { state.tick = Number.isFinite(ctx && ctx.tick) ? ctx.tick : state.tick + 1; tick(state, ctx); return state; }
  if (action.type === 'membership') {
    const s = state.seats[seatIndexById(state, action.player)];
    s.connected = action.connected;
    // The house takes over an absent player's seat at once.
    if (!s.connected) { s.actAt = state.tick + 4; if (state.turn === state.seats.indexOf(s)) state.botActAt = state.tick + 6; }
    return state;
  }
  const i = seatIndexById(state, playerId);
  switch (action.type) {
    case 'hide': doHide(state, i, action.n, ctx); break;
    case 'guess': doGuess(state, i, action.n, ctx); break;
    case 'auto':
      if (state.phase === 'hide') doHide(state, i, botHold(state, i, ctx), ctx);
      else doGuess(state, i, bestGuess(state, i, config.adviceRead, 0, ctx), ctx);
      break;
    case 'continue': state.ready.push(playerId); break;
  }
  return state;
}

export function isGameOver(state) {
  if (!state || state.phase !== 'over') return { over: false };
  return { over: true, winner: state.seats[state.winner]?.id ?? null, loser: state.loser >= 0 ? state.seats[state.loser].id : null };
}

// What one player may see. Nobody's fist is open before the reveal: `hold` is only ever your own.
export function viewFor(state, playerId) {
  const you = seatIndexById(state, playerId);
  const open = state.phase === 'reveal' || state.phase === 'over';
  const players = {};
  for (const s of state.seats) if (s.kind === 'human') players[s.id] = { connected: s.connected };
  const me = you >= 0 ? state.seats[you] : null;
  let result = null;
  if (state.phase === 'over' && you >= 0) result = state.rules.mode === 'rapida' ? (state.winner === you ? 'win' : 'loss') : (state.loser === you ? 'loss' : 'win');
  return {
    selfId: playerId, you, phase: state.phase, round: state.round, tick: state.tick, result,
    rules: { ...state.rules, hideTicks: config.hideTicks, guessTicks: config.guessTicks, tickRate: meta.tickRate, sticks: config.sticks },
    seats: state.seats.map((s, i) => ({
      id: s.id, name: s.name, kind: s.kind, temper: s.temper, connected: s.connected, sticks: s.sticks,
      closed: s.hold !== null, hold: i === you && !open ? s.hold : null, guess: s.guess, place: s.place, hits: s.hits,
    })),
    opener: state.opener, turn: state.turn, order: state.order.slice(),
    inPlay: sticksInPlay(state), range: publicRange(state), minHold: minHold(state),
    mine: me && state.phase === 'guess' && me.hold !== null ? guessRange(state, you) : null,
    reveal: open && state.reveal ? { total: state.reveal.total, winner: state.reveal.winner, holds: state.reveal.holds.slice(), guesses: state.reveal.guesses.slice() } : null,
    hideEndsAt: state.hideEndsAt, turnEndsAt: state.turnEndsAt, revealEndsAt: state.revealEndsAt,
    finish: state.finish.slice(), ranking: state.ranking ? state.ranking.slice() : null, winner: state.winner, loser: state.loser,
    decided: state.decided, ready: you >= 0 && state.ready.includes(playerId),
    advice: you >= 0 ? adviceFor(state, you) : null,
    players, events: state.events.map((e) => ({ ...e })),
  };
}
