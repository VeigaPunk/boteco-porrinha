// The rules of porrinha, played out by the computer. Run: node tests/rules.mjs
import assert from 'node:assert/strict';
import * as L from '../logic.js';
const rng = seed => () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
let n = 0; const ok = (name, c) => { assert.ok(c, name); n++; console.log('ok  ' + name); };
const step = (s, ctx) => { ctx.tick = s.tick + 1; return L.applyAction(s, null, { type: 'tick' }, ctx); };
const act = (s, id, a, ctx) => { assert.ok(L.validateAction(s, id, a, ctx), 'valid ' + JSON.stringify(a)); return L.applyAction(s, id, a, ctx); };

// A table of one person and three regulars.
{
  const ctx = { tick: 0, random: rng(7) };
  let s = L.setup(ctx, ['you'], { bots: 3, rules: { timer: false } });
  ok('four seats, three sticks each, twelve in play', s.seats.length === 4 && s.seats.every(x => x.sticks === 3) && L.sticksInPlay(s) === 12);
  ok('the first round has no lona', !L.validateAction(s, 'you', { type: 'hide', n: 0 }) && L.validateAction(s, 'you', { type: 'hide', n: 1 }));
  ok('nobody hides more than they have', !L.validateAction(s, 'you', { type: 'hide', n: 4 }));
  s = act(s, 'you', { type: 'hide', n: 2 }, ctx);
  ok('a closed hand stays closed', !L.validateAction(s, 'you', { type: 'hide', n: 1 }));
  for (let k = 0; k < 40 && s.phase === 'hide'; k++) s = step(s, ctx);
  ok('the calls start once every fist is on the table', s.phase === 'guess' && s.turn === s.opener && s.order.length === 4);
  const v = L.viewFor(s, 'you');
  ok('you see your own hand and nobody else\'s', v.seats[0].hold === 2 && v.seats.slice(1).every(x => x.hold === null && x.closed) && v.reveal === null);
  ok('the public range starts at one stick each', v.range[0] === 4 && v.range[1] === 12);
  while (s.phase === 'guess' && s.turn !== 0) s = step(s, ctx);
  const said = s.seats.filter(x => x.guess !== null).map(x => x.guess);
  ok('out of turn, out of range and repeated calls are refused', (said.length === 0 || !L.validateAction(s, 'you', { type: 'guess', n: said[0] })) && !L.validateAction(s, 'you', { type: 'guess', n: 13 }) && !L.validateAction(s, 'you', { type: 'guess', n: 3 }) && !L.validateAction(s, 'bot-1', { type: 'guess', n: 7 }));
  ok('the waiter has a call ready on your turn', L.viewFor(s, 'you').advice?.type === 'guess');
  s = act(s, 'you', { type: 'auto' }, ctx);
  while (s.phase === 'guess') s = step(s, ctx);
  const total = s.seats.reduce((a, x) => a + x.hold, 0);
  ok('the hands open and the total is counted', s.phase === 'reveal' && s.reveal.total === total && L.viewFor(s, 'bot-1').reveal.holds.length === 4);
  ok('no two players called the same number', new Set(s.seats.map(x => x.guess)).size === 4);
  const w = s.reveal.winner;
  ok('a right call puts one stick aside, a round nobody got changes nothing', L.sticksInPlay(s) === (w >= 0 ? 11 : 12) && (w < 0 || s.seats[w].guess === total));
  const opener = s.opener;
  s = act(s, 'you', { type: 'continue' }, ctx); s = step(s, ctx);
  ok('continuing starts the next round with the next opener', s.phase === 'hide' && s.round === 2 && s.opener === (opener + 1) % 4);
  ok('from the second round on, lona is allowed', L.validateAction(s, 'you', { type: 'hide', n: 0 }));
}

// Whole matches, in both modes and at every table size, played by the house.
for (const mode of ['conta', 'rapida']) for (let seats = 2; seats <= 6; seats++) for (const level of ['friendly', 'boteco', 'pro']) {
  const ctx = { tick: 0, random: rng(seats * 31 + level.length + (mode === 'conta' ? 5 : 9)) };
  let s = L.setup(ctx, ['you'], { bots: seats - 1, rules: { mode, level, honest: seats % 2 === 0 } });
  let guard = 0, bad = 0;
  while (s.phase !== 'over' && guard++ < 200000) {
    if (L.validateAction(s, 'you', { type: 'auto' })) s = L.applyAction(s, 'you', { type: 'auto' }, ctx);
    else if (L.validateAction(s, 'you', { type: 'continue' })) s = L.applyAction(s, 'you', { type: 'continue' }, ctx);
    s = step(s, ctx);
    if (s.phase === 'reveal') for (const x of s.seats) if (x.guess !== null && s.rules.honest && (x.guess < x.hold)) bad++;
  }
  const left = s.seats.filter(x => x.sticks > 0).length;
  assert.ok(s.phase === 'over' && bad === 0, `${mode} ${seats} ${level} ends`);
  if (mode === 'conta') assert.ok(left === 1 && s.seats[s.loser].sticks > 0 && s.ranking.length === seats && s.ranking[seats - 1] === s.loser, 'one is left to pay');
  else assert.ok(s.seats[s.winner].sticks === 0 && s.loser === -1 && s.ranking[0] === s.winner, 'the first out wins');
  n++;
}
console.log('ok  thirty matches run to the end in both modes, at every size and level');

// The computer players' reading of the table.
{
  const ctx = { tick: 0, random: rng(3) };
  const s = L.setup(ctx, ['a', 'b'], { bots: 0, rules: { timer: false, noLona: false } });
  s.seats[0].hold = 3; s.seats[1].hold = 0; s.phase = 'guess'; s.order = [0, 1]; s.turn = 0;
  const odds = L.totalOdds(s, 0, 0);
  ok('with three in hand against one unknown hand, 3 to 6 are equally likely', odds.slice(3, 7).every(x => Math.abs(x - 0.25) < 1e-9) && odds[2] === 0);
  s.seats[0].guess = 6; s.turn = 1;
  const read = L.totalOdds(s, 1, 0.8), flat = L.totalOdds(s, 1, 0);
  ok('a high call makes a full hand more likely to a player who reads it', read[3] > flat[3] && read[0] < flat[0]);
  ok('honest calls keep to what your own hand allows', (() => { s.rules.honest = true; return L.guessProblem(s, 1, 4) === 'honest' && L.guessProblem(s, 1, 3) === null && L.guessProblem(s, 1, 6) === 'taken'; })());
}
// A person who leaves is played by the house; the table still ends.
{
  const ctx = { tick: 0, random: rng(11) };
  let s = L.setup(ctx, ['a', 'b', 'c'], { bots: 0 });
  s = L.applyAction(s, null, { type: 'membership', player: 'b', connected: false }, ctx);
  s = L.applyAction(s, null, { type: 'membership', player: 'c', connected: false }, ctx);
  let guard = 0, timeouts = 0;
  while (s.phase !== 'over' && guard++ < 100000) { s = step(s, ctx); timeouts = Math.max(timeouts, s.events.filter(e => e.kind === 'timeout' && e.seat !== 0).length); }
  ok('absent players are played by the house and the clock plays for a silent one', s.phase === 'over' && timeouts === 0 && s.events.some(e => e.kind === 'over'));
}
console.log(`${n} passed`);
