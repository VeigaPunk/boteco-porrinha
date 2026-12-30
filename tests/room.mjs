// The lobby protocol: a host and guests over in-memory channels, with a clock the test turns. Run: node tests/room.mjs
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { createHost, createGuest, channelPair, parseRoomCode, cleanAction, sanitizeView, botsFor, LIMITS, PROTOCOL } from '../src/room.js';
const rng = seed => () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
let t = 0, n = 0; const now = () => t;
const host = createHost({ L, hostName: 'Ana', settings: { bots: 2, mode: 'conta' }, now, random: rng(3) });
const sent = [];
function join(name, resume) {
  const [a, b] = channelPair();
  const spy = { send: x => { sent.push([name, x]); a.send(x); }, close: a.close };
  const port = host.attach(spy); a.onText = port.receive; a.onClose = port.drop;
  const g = createGuest({ channel: b, name, resume, now }); b.onText = x => g.receive(x); b.onClose = () => g.dropped();
  g.start(); return { g, wire: b };
}
const ok = (name, c) => { assert.ok(c, name); n++; console.log('ok  ' + name); };
const bia = join('Bia'), caio = join('Caio'); await flush();
ok('two guests sit in the lobby', bia.g.status === 'lobby' && host.lobby().players.length === 3);
host.deal(); await flush();
ok('the table is set: three people and two computer players', bia.g.status === 'table' && bia.g.view.seats.length === 5);
ok('names travel', bia.g.view.seats.map(s => s.name).slice(0, 3).join() === 'Ana,Bia,Caio');
ok('an online table runs the clock', bia.g.view.rules.timer === true && bia.g.view.hideEndsAt > 0);
let left = false, back = null, leaks = 0, acted = 0;
for (let k = 0; k < 30000 && host.state.phase !== 'over'; k++) {
  t += 100; host.pump(); await flush();
  host.act({ type: 'auto' }); if (host.state.phase === 'reveal') host.act({ type: 'continue' });
  for (const p of [bia, back || caio]) {
    p.g.pulse(); const v = p.g.view;
    if (!v || p.g.status !== 'table') continue;
    if (v.phase === 'reveal' && !v.ready) p.g.act({ type: 'continue' });
    if (v.phase === 'hide' || v.phase === 'guess') v.seats.forEach((s, i) => { if (i !== v.you && s.hold !== null) leaks++; });
    const me = v.seats[v.you];
    if (v.phase === 'hide' && me && me.sticks > 0 && !me.closed) { if (p.g.act({ type: 'hide', n: Math.max(v.minHold, me.sticks - 1) })) acted++; }
    if (v.advice) { if (p.g.act({ type: 'guess', n: v.advice.n })) acted++; }
  }
  await flush();
  if (!left && host.state.round === 2 && host.state.phase === 'hide') { left = true; caio.g.dropped(); caio.wire.close(); await flush(); ok('a guest who drops is played by the house', host.state.seats[2].connected === false); ok('its own drop is reported as disconnected, not host-left', caio.g.status === 'closed' && caio.g.reason === 'disconnected'); }
  if (left && !back && host.state.round === 4) { back = join('Caio', caio.g.secret); await flush(); ok('and gets the same seat back', back.g.view.you === 2 && host.state.seats[2].connected); }
}
ok(`the match is played out over the wire (${acted} guest moves)`, host.state.phase === 'over' && acted > 8);
await flush();
ok('everyone sees the same one left to pay', bia.g.view.loser === host.state.loser && (back || caio).g.view.loser === host.state.loser);
const hidden = m => m.view.seats.every((s, i) => i === m.view.you || s.hold === null) && (m.view.reveal === null || ['reveal', 'over'].includes(m.view.phase));
ok('no closed hand was ever sent', leaks === 0 && sent.every(([, x]) => { const m = JSON.parse(x); return m.t !== 'view' || hidden(m); }));
ok('actions are rebuilt from scratch', cleanAction({ type: 'guess', n: 99 }) === null && cleanAction({ type: 'tick' }) === null && JSON.stringify(cleanAction({ type: 'hide', n: 2, player: 'p0' })) === '{"type":"hide","n":2}');
ok('a hostile view is refused or cleaned', sanitizeView({}) === null && sanitizeView({ phase: 'guess', seats: [{ hold: 'x', guess: 400 }, {}], reveal: { total: 3, holds: [1] } }).reveal === null && sanitizeView({ phase: 'guess', seats: [{ hold: 'x', guess: 400 }, {}] }).seats[0].guess === null);
ok('codes are read from a bare code, a link and a pasted invitation', ['k7mp-2q', 'botecoporrinha://join?room=K7MP2Q', 'Vem jogar! Código da sala: K7MP2Q'].every(x => parseRoomCode(x).code === 'K7MP2Q') && parseRoomCode('hello').error === 'format');
ok('never fewer than two seats', botsFor(1, 0) === 1 && botsFor(2, 0) === 0 && botsFor(4, 5) === 2);
// Only an explicit close from the host is 'host-left'; silence and drops once seated are 'disconnected'.
{
  const mk = () => ({ send() {}, close() {} });
  const ga = createGuest({ channel: mk(), name: 'D', now }); ga.start(); ga.dropped();
  ok('a drop before sitting is still lost', ga.status === 'closed' && ga.reason === 'lost');
  const gb = createGuest({ channel: mk(), name: 'E', now });
  gb.receive(JSON.stringify({ v: PROTOCOL, t: 'welcome', id: 'p9', secret: 's3cr3t' }));
  t += LIMITS.silenceMs + 100; gb.pulse();
  ok('silence past the limit is disconnected and keeps the secret', gb.status === 'closed' && gb.reason === 'disconnected' && gb.secret === 's3cr3t');
  const gc = createGuest({ channel: mk(), name: 'F', now });
  gc.receive(JSON.stringify({ v: PROTOCOL, t: 'closed' }));
  ok('an explicit closed message is host-left', gc.status === 'closed' && gc.reason === 'host-left');
}
console.log(`${n} passed`);
