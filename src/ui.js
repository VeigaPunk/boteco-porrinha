// The name plates round the table and the speech bubbles. Names are player-chosen text: only ever text nodes.
import { seatSpots } from './layout.js';
import { sticksIcon, cuffOf } from './hands.js';
import { t, ord } from './i18n.js';

export function make(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const put = (el, s) => { s = String(s); if (el.textContent !== s) el.textContent = s; };

export class SeatPlates {
  constructor(root) { this.root = root; this.els = []; this.key = ''; }
  build(view, anchor) {
    const key = JSON.stringify([view.seats.map(s => [s.id, s.name]), anchor]);
    if (key === this.key) return;
    this.key = key; this.root.textContent = '';
    const spots = seatSpots(view.seats.length, anchor);
    this.els = view.seats.map((s, i) => {
      const el = make('div', 'plate' + (spots[i].self ? ' self' : '') + ' at-' + spots[i].side);
      el.style.setProperty('--cuff', cuffOf(i));
      el.append(make('div', 'bubble'), make('div', 'nm', s.kind === 'human' && s.name === 'You' ? t('you') : s.name), make('div', 'tp'), make('div', 'sk'));
      el.style.left = spots[i].x + 'px'; el.style.top = spots[i].y + 'px';
      this.root.append(el);
      return el;
    });
    this.timers = this.els.map(() => 0);
  }
  // `sticks`: what each plate shows, which lags the view while the hands are still being counted.
  // `local`: the ids of the people at this phone, or null when every other seat is somewhere else.
  update(view, anchor, sticks, local) {
    this.build(view, anchor);
    view.seats.forEach((s, i) => {
      const el = this.els[i], q = c => el.querySelector(c), n = sticks ? sticks[i] : s.sticks;
      const out = n === 0, live = view.phase === 'hide' || view.phase === 'guess';
      el.classList.toggle('turn', (view.phase === 'guess' && view.turn === i) || (view.phase === 'hide' && !s.closed && !out));
      el.classList.toggle('done', out);
      el.classList.toggle('away', s.kind === 'human' && !s.connected);
      el.classList.toggle('pays', view.phase === 'over' && view.loser === i);
      const mine = local ? local.includes(s.id) : i === view.you;
      let sub;
      if (s.kind === 'human' && !s.connected) sub = t('away');
      else if (out) sub = view.rules.mode === 'rapida' ? t('row.won') : t('plate.out', { p: s.place ?? '', o: s.place ? ord(s.place) : '' });
      else if (view.phase === 'over' && view.loser === i) sub = t('plate.pays');
      else if (view.phase === 'hide') sub = s.closed ? t('plate.closed') : t('plate.hiding');
      else if (view.phase === 'guess' && view.turn === i) sub = t('plate.turn');
      else if (live && view.opener === i) sub = t('plate.opener');
      else sub = s.kind === 'bot' ? t('temper.' + s.temper) : mine && !(local && local.length > 1) ? t('yourSeat') : t('player');
      put(q('.tp'), sub);
      const key = n + '/' + view.rules.sticks;
      if (el.dataset.sk !== key) { el.dataset.sk = key; q('.sk').innerHTML = sticksIcon(n, Math.max(0, view.rules.sticks - n), 26); }
    });
  }
  say(seat, text, cls = '', ms = 1500) {
    const b = this.els[seat]?.querySelector('.bubble');
    if (!b) return;
    b.className = 'bubble ' + cls; b.textContent = text; void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.timers[seat]); this.timers[seat] = setTimeout(() => b.classList.remove('show'), ms);
  }
  drop(seat) { const el = this.els[seat]; if (!el) return; el.classList.remove('dropped'); void el.offsetWidth; el.classList.add('dropped'); }
  hush() { this.els.forEach(el => el.querySelector('.bubble').classList.remove('show')); }
}
