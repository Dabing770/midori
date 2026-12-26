/* Midori: lautasten kääntö, sushisettien kisko, aukiolo tänään. Ei riippuvuuksia. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---------- Jousi: lähtee aina nykyisestä arvosta ja nopeudesta ---------- */
  const live = new Set();
  let last = 0;
  function frame(now) {
    const dt = Math.min(.034, (now - last) / 1000 || .016);
    last = now;
    for (const s of live) s.step(dt);
    if (live.size) requestAnimationFrame(frame);
  }
  class Spring {
    constructor(x, draw, eps = .001) { Object.assign(this, { x, v: 0, goal: x, draw, eps, done: null }); }
    to(goal, { damping = 1, response = .4, velocity, done = null } = {}) {
      this.goal = goal;
      this.done = done;
      if (velocity !== undefined) this.v = velocity;
      this.k = (2 * Math.PI / response) ** 2;
      this.c = 4 * Math.PI * damping / response;
      if (calm.matches) { this.x = goal; this.v = 0; this.draw(goal); done?.(); return; }
      if (!live.size) { last = performance.now(); requestAnimationFrame(frame); }
      live.add(this);
    }
    set(x) { live.delete(this); this.x = this.goal = x; this.v = 0; this.draw(x); }
    stop() { live.delete(this); this.v = 0; this.goal = this.x; }
    step(dt) {
      for (let i = 0; i < 6; i++) {
        this.v += (this.k * (this.goal - this.x) - this.c * this.v) * dt / 6;
        this.x += this.v * dt / 6;
      }
      if (Math.abs(this.goal - this.x) < this.eps && Math.abs(this.v) < this.eps * 10) {
        live.delete(this); this.x = this.goal; this.v = 0; this.draw(this.x); this.done?.();
        return;
      }
      this.draw(this.x);
    }
  }
  const project = (v, d = .998) => v / 1000 * d / (1 - d);
  const rubber = (over, size) => over * size * .55 / (size + .55 * Math.abs(over));

  /* Vaakaveto: kynnys ennen tarttumista, 1:1-seuranta, nopeus viimeisistä liikkeistä */
  function drag(el, { accept = () => true, start, move, end, threshold = 8 }) {
    let id = null, x0 = 0, held = false, trail = [];
    el.addEventListener('pointerdown', e => {
      if (id !== null || e.button !== 0 || !accept(e)) return;
      id = e.pointerId; x0 = e.clientX; held = false; trail = [[e.timeStamp, e.clientX]];
    });
    addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      if (!held) {
        if (Math.abs(e.clientX - x0) < threshold) return;
        held = true; x0 = e.clientX;
        el.setPointerCapture(id);
        start();
      }
      trail.push([e.timeStamp, e.clientX]);
      while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
      move(e.clientX - x0);
    });
    const finish = e => {
      if (e.pointerId !== id) return;
      id = null;
      if (!held) return;
      const [t, x] = trail[0], span = e.timeStamp - t;
      const still = e.timeStamp - trail.at(-1)[0] > 80;
      end(e.type === 'pointercancel' || still || span < 1 ? 0 : (trail.at(-1)[1] - x) / span * 1000);
      el.addEventListener('click', stopClick, { capture: true, once: true });
      setTimeout(() => el.removeEventListener('click', stopClick, true), 0);
    };
    const stopClick = e => { e.preventDefault(); e.stopPropagation(); };
    addEventListener('pointerup', finish);
    addEventListener('pointercancel', finish);
  }

  /* ---------- Päivä Riihimäellä ---------- */
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Helsinki', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date()).map(p => [p.type, +p.value]));
  const today = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const weekday = today.getUTCDay();
  const minutes = parts.hour * 60 + parts.minute;

  function isHoliday(d) {
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
    if (['1/1', '6/1', '1/5', '6/12', '24/12', '25/12', '26/12'].includes(`${day}/${m}`)) return true;
    if (m === 6 && d.getUTCDay() === 5 && day >= 19 && day <= 25) return true; // juhannusaatto
    if (m === 6 && d.getUTCDay() === 6 && day >= 20 && day <= 26) return true; // juhannuspäivä
    const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, k = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * k + 114;
    const easter = Date.UTC(y, (n / 31 | 0) - 1, n % 31 + 1), off = Math.round((d - easter) / 864e5);
    return [-2, 0, 1, 39].includes(off);
  }
  const holiday = isHoliday(today);

  const rows = $$('.hours [data-days]');
  const rowFor = d => rows.find(r => r.dataset.days.split(' ').includes(String(d)));
  const mins = t => { const [h, m] = t.split(':'); return +h * 60 + +m; };
  const say = t => { const [h, m] = t.split(':'); return m === '00' ? String(+h) : `${+h}.${m}`; };
  const row = rowFor(weekday);
  const status = $('[data-status]');
  if (row && status) {
    let text, state = 'closed';
    if (holiday) text = 'Tänään on pyhä, varmista aukiolo puhelimitse';
    else {
      row.classList.toggle('now', row.dataset.days.length === 1);
      const { open, close, buffet } = row.dataset;
      // Jos seuraava aukiolopäivä on pyhä, avaamista ei luvata
      const nextDay = new Date(+today + (weekday === 6 ? 2 : 1) * 864e5);
      const next = isHoliday(nextDay) ? 'varmista pyhien aukiolo puhelimitse' : weekday === 6 ? 'avataan maanantaina klo 10.30' : weekday === 5 ? 'avataan huomenna klo 11.30' : 'avataan huomenna klo 10.30';
      if (!open) text = `Tänään suljettu, ${next}`;
      else if (minutes < mins(open)) text = `Avataan tänään klo ${say(open)}`;
      else if (minutes < mins(buffet)) { text = `Avoinna klo ${say(close)} asti, buffet klo ${say(buffet)} asti`; state = 'open'; }
      else if (minutes < mins(close)) { text = `Avoinna klo ${say(close)} asti, nyt à la carte`; state = 'open'; }
      else text = `Suljettu, ${next}`;
    }
    status.textContent = text; status.dataset.state = state; status.hidden = false;
  }

  /* ---------- Buffetin hinta: lautasen toisella puolella on toinen hinta ---------- */
  const seg = $('.seg'), thumb = $('.seg-thumb'), radios = $$('input', seg), table = $('.table'), note = $('[data-note]');
  const spins = $$('.plate').map((plate, i) => {
    const spin = $('.spin', plate), shade = $('.shade', plate);
    const s = new Spring(0, x => {
      spin.style.setProperty('--ry', `${x * 180}deg`);
      shade.style.setProperty('--shade', (.15 + .85 * Math.abs(Math.cos(x * Math.PI))).toFixed(3));
    });
    s.lag = .07 * i;
    return s;
  });
  const slide = new Spring(0, x => seg.style.setProperty('--t', x.toFixed(4)));
  const mod2 = n => ((n % 2) + 2) % 2;
  const tri = a => { const m = mod2(a); return m <= 1 ? m : 2 - m; };
  let turn = 0; // lautasten kierros puolikkaina: parillinen = arki, pariton = lauantai
  const todaySide = weekday === 6 ? 1 : 0;

  function mark(side) {
    radios[side].checked = true;
    const when = side ? 'Buffet lauantaina klo 11.30–18' : 'Buffet maanantaista perjantaihin klo 10.30–18';
    note.textContent = !holiday && weekday && side === todaySide ? `Buffet tänään klo ${side ? '11.30' : '10.30'}–18` : when;
  }
  function settle(next, vTurn = 0, vThumb) {
    turn = next;
    const side = mod2(next), thrown = Math.abs(vTurn) > .3;
    spins.forEach(s => s.to(next, { damping: thrown ? .8 : 1, response: .5 + s.lag, velocity: thrown ? vTurn : undefined }));
    slide.to(side, { damping: thrown ? .85 : 1, response: .36, velocity: vThumb });
    mark(side);
  }
  const start = todaySide;
  turn = start; spins.forEach(s => s.set(start)); slide.set(start); mark(start);

  radios.forEach(r => r.addEventListener('change', () => {
    const side = +r.value;
    if (mod2(turn) !== side) settle(turn + (side ? 1 : -1));
  }));

  { // liukusäädin
    let t0 = 0, base = 0, dir = 1, t = 0;
    const width = () => thumb.offsetWidth;
    drag(seg, {
      threshold: 5,
      start() { t0 = slide.x; const m = mod2(turn); dir = 1; base = turn - m; },
      move(dx) {
        t = t0 + dx / width();
        const c = clamp(t, 0, 1), over = t - c;
        slide.set(c + rubber(over * width(), width()) / width() * .12);
        spins.forEach(s => s.to(base + dir * c, { response: .14 + s.lag }));
        radios[c > .5 ? 1 : 0].checked = true;
      },
      end(v) {
        const vt = v / width(), side = clamp(t + project(vt, .99), 0, 1) > .5 ? 1 : 0;
        settle(base + side, clamp(vt, -8, 8), clamp(vt, -8, 8));
      }
    });
  }
  { // lautasiin voi myös tarttua
    let a0 = 0, from = 0, size = 1;
    drag(table, {
      start() { a0 = spins[0].x; from = turn; size = $('.p-a').offsetWidth; table.classList.add('held'); },
      move(dx) {
        const a = a0 + dx / size;
        spins[0].set(a);
        spins.slice(1).forEach(s => s.to(a, { response: .12 + s.lag }));
        slide.set(tri(a));
        radios[Math.round(tri(a))].checked = true;
      },
      end(v) {
        table.classList.remove('held');
        const va = v / size, a = spins[0].x;
        // Yksi heitto kääntää lautasen kerran, jotta hinta vaihtuu aina odotetusti
        const near = Math.round(a), next = Math.round(a + project(va, .996));
        settle(clamp(next, Math.min(from - 1, near), Math.max(from + 1, near)), clamp(va, -9, 9));
      }
    });
    table.addEventListener('click', e => { if (e.target.closest('.plate')) settle(turn + 1); });
  }

  /* ---------- Piirrä setin palat tarjottimelle ---------- */
  const W = 316, H = 212, NS = 'http://www.w3.org/2000/svg';
  const block = (n, rows, w, h, gx, gy) => { const c = Math.ceil(n / rows); return n ? { n, c, w, h, gx, gy, bw: c * w + (c - 1) * gx, bh: rows * h + (rows - 1) * gy } : { n: 0, bw: 0, bh: 0 }; };
  $$('[data-set]').forEach(tray => {
    const list = tray.dataset.set.split(' ').flatMap(p => { const [k, n] = p.split(':'); return Array(+n).fill(k); });
    const maki = list.filter(k => k[1] === '-'), nigiri = list.filter(k => k[1] !== '-');
    let best = null;
    for (let a = 1; a <= (nigiri.length ? 5 : 1); a++) for (let b = 1; b <= (maki.length ? 5 : 1); b++) for (const side of [false, true]) {
      const N = block(nigiri.length, a, 46, 96, 4, 5), M = block(maki.length, b, 52, 54, 5, 6);
      const gap = N.n && M.n ? 14 : 0;
      const w = side ? N.bw + M.bw + gap : Math.max(N.bw, M.bw), h = side ? Math.max(N.bh, M.bh) : N.bh + M.bh + gap;
      const s = Math.min(W / w, H / h, 1.75);
      if (!best || s > best.s + .001) best = { s, w, h, N, M, side, gap };
    }
    const { s, w, h, N, M, side, gap } = best;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('aria-hidden', 'true');
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(${(W - w * s) / 2} ${(H - h * s) / 2}) scale(${s})`);
    const place = (kinds, B, ox, oy) => kinds.forEach((k, i) => {
      const r = i / B.c | 0, inRow = Math.min(B.c, B.n - r * B.c), shift = (B.c - inRow) * (B.w + B.gx) / 2;
      const u = document.createElementNS(NS, 'use');
      u.setAttribute('href', `#${k}`);
      for (const [a, v] of [['x', ox + shift + i % B.c * (B.w + B.gx)], ['y', oy + r * (B.h + B.gy)], ['width', B.w], ['height', B.h]]) u.setAttribute(a, v);
      g.append(u);
    });
    if (M.n) place(maki, M, side ? 0 : (w - M.bw) / 2, side ? (h - M.bh) / 2 : 0);
    if (N.n) place(nigiri, N, side ? M.bw + gap : (w - N.bw) / 2, side ? (h - N.bh) / 2 : M.bh + gap);
    svg.append(g); tray.append(svg);
  });

  /* ---------- Settien kisko ---------- */
  {
    const rail = $('.rail'), track = $('.rail-track'), sets = $$('.set'), chips = $$('.chip'), arrows = $$('.arrows button');
    const max = () => rail.scrollWidth - rail.clientWidth;
    const lead = () => parseFloat(getComputedStyle(track).paddingLeft);
    const at = i => clamp(sets[i].offsetLeft - lead(), 0, max());
    const nearest = x => sets.reduce((b, _, i) => Math.abs(at(i) - x) < Math.abs(at(b) - x) ? i : b, 0);
    const draw = x => {
      const c = clamp(x, 0, max());
      rail.scrollLeft = c;
      track.style.transform = x === c ? '' : `translateX(${c - x}px)`;
    };
    const glide = new Spring(0, draw, .4);
    const free = () => { rail.classList.remove('driven'); track.style.transform = ''; };
    function go(x, opts) {
      rail.classList.add('driven');
      if (!live.has(glide)) glide.x = rail.scrollLeft;
      glide.to(x, { response: .5, ...opts, done: free });
    }
    let goal = 0;
    const goTo = i => { goal = clamp(i, 0, sets.length - 1); go(at(goal)); };

    let s0 = 0;
    drag(rail, {
      accept: e => e.pointerType === 'mouse',
      start() { const x = live.has(glide) ? glide.x : rail.scrollLeft; glide.set(x); s0 = x; rail.classList.add('driven', 'held'); },
      move(dx) {
        const x = s0 - dx, c = clamp(x, 0, max());
        glide.x = c + rubber(x - c, rail.clientWidth);
        draw(glide.x);
      },
      end(v) {
        v = clamp(v, -4000, 4000);
        rail.classList.remove('held');
        goal = nearest(clamp(glide.x + project(-v), 0, max()));
        const out = glide.x < 0 || glide.x > max();
        go(at(goal), { damping: out ? 1 : .9, response: .5, velocity: -v });
      }
    });
    // Rulla, kosketus ja näppäimistö saavat keskeyttää liikkeen milloin vain
    for (const type of ['wheel', 'touchstart', 'keydown']) rail.addEventListener(type, () => { if (live.has(glide)) { glide.stop(); free(); } }, { passive: true });

    arrows.forEach(b => b.addEventListener('click', () => {
      const from = live.has(glide) ? goal : nearest(rail.scrollLeft);
      const step = Math.max(1, Math.floor((rail.clientWidth - 2 * lead()) / (sets[1].offsetLeft - sets[0].offsetLeft)));
      goTo(from + b.dataset.dir * step);
    }));
    chips.forEach(c => c.addEventListener('click', e => { e.preventDefault(); goTo(sets.findIndex(s => '#' + s.id === c.hash)); }));

    const starts = chips.map(c => sets.findIndex(s => '#' + s.id === c.hash));
    const chipBox = $('.chips');
    let shown = -1;
    const sync = () => {
      const x = rail.scrollLeft, i = nearest(x), end = x >= max() - 2;
      arrows[0].disabled = x <= 2; arrows[1].disabled = end;
      const n = end ? chips.length - 1 : starts.reduce((b, s, k) => s <= i ? k : b, 0);
      if (n === shown) return;
      shown = n;
      chips.forEach((c, k) => k === n ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current'));
      chipBox.scrollTo({ left: chips[n].offsetLeft - chipBox.clientWidth / 2 + chips[n].offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    };
    rail.addEventListener('scroll', sync, { passive: true });
    addEventListener('resize', sync);
    sync();
  }

  /* ---------- Missä kohtaa sivua ollaan ---------- */
  {
    const dock = $('.dock'), pill = $('.dock-pill'), links = $$('.dock a');
    let current = null;
    const show = a => {
      if (!a) return;
      current = a;
      pill.style.setProperty('--x', `${a.offsetLeft}px`);
      pill.style.setProperty('--w', `${a.offsetWidth}px`);
      links.forEach(l => l === a ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current'));
      dock.scrollTo({ left: a.offsetLeft - dock.clientWidth / 2 + a.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    };
    const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) show(links.find(l => l.hash === '#' + e.target.id)); }), { rootMargin: '-45% 0px -54% 0px' });
    links.forEach(l => seen.observe($(l.hash)));
    addEventListener('resize', () => show(current));
  }
})();
