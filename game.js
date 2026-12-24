// Job Invaders: the game, its screens, and the lists around it.
{
  const D = globalThis.JobData;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const W = 480, H = 560, SHIP_Y = H - 48, COLS = 8;

  // ---------- Sprites: # is the body, o is a light detail ----------
  const SPRITES = {
    waiting: { color: '#a9a3cf', art: ['..#..#..', '.######.', '##o##o##', '########', '.#.##.#.', '#......#'] },
    overdue: { color: '#ff9b3d', art: ['#..##..#', '########', '#oo##oo#', '########', '..####..', '.##..##.'] },
    ack: { color: '#4fc9ff', art: ['...##...', '..####..', '.######.', '##o##o##', '########', '.#.##.#.'] },
    closed: { color: '#ff5470', art: ['#......#', '.#.##.#.', '.######.', '##o##o##', '########', '#.#..#.#'] },
    interview: { color: '#ffd84d', art: ['..######..', '.########.', '##oo##oo##', '##########', '###.##.###', '.########.', '..#....#..', '.##....##.'] },
    offer: { color: '#6df0a0', art: ['.....####.....', '...########...', '..##########..', '.##o##oo##o##.', '##############', '..###.##.###..', '...#......#...'] },
    ship: { color: '#ffffff', art: ['....#....', '...###...', '...#o#...', '.#######.', '#########', '##.###.##'] },
  };
  const LEGEND = [
    ['waiting', 'Waiting', 'Applied less than 14 days ago. Stays in formation. 10 points.'],
    ['overdue', 'Overdue', 'No reply for 14 days or more. Dives at you. Hit it to add the job to your follow-up list. 30 points.'],
    ['ack', 'Acknowledged', 'They have your application. The shield takes two hits. 20 points.'],
    ['closed', 'Closed', 'Not selected or withdrawn. Drops bombs, and leaves an XP coin. 25 points.'],
    ['interview', 'Interview boss', 'Shortlisted or interviewing. Takes several hits, then drops a power-up. 200 points.'],
    ['offer', 'Offer mothership', 'The one you came for. 1,000 points.'],
  ];
  const GROUP_NAME = { waiting: 'Waiting', overdue: 'Overdue', ack: 'Acknowledged', closed: 'Closed', interview: 'Interviewing', offer: 'Offer' };
  const POWERS = { referral: ['Referral', 'Double shot', '#6df0a0'], cv: ['Tailored CV', 'Shots pass through', '#4fc9ff'], coffee: ['Coffee', 'Slows everyone else', '#ff9b3d'] };
  const kind = j => (j.overdue ? 'overdue' : j.group);

  const sized = name => { const a = SPRITES[name].art; return [a[0].length, a.length]; };
  function svg(name) {
    const { color, art } = SPRITES[name], [w, h] = sized(name);
    const cells = art.flatMap((r, y) => [...r].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c === 'o' ? '#1d1145' : color}"/>`)));
    return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${cells.join('')}</svg>`;
  }
  const baked = {};
  for (const [name, { color, art }] of Object.entries(SPRITES)) {
    baked[name] = [color, '#ffffff'].map(fill => {
      const c = document.createElement('canvas'); [c.width, c.height] = sized(name);
      const x = c.getContext('2d');
      art.forEach((r, j) => [...r].forEach((p, i) => { if (p !== '.') { x.fillStyle = p === 'o' ? '#1d1145' : fill; x.fillRect(i, j, 1, 1); } }));
      return c;
    });
  }

  // ---------- State ----------
  const canvas = $('game'), ctx = canvas.getContext('2d');
  let jobs = [], waves = [], isSample = true, unknown = 0;
  let tagged = new Set();
  let shown = 50, lastHit = null;
  let mode = 'menu'; // menu, play, pause, card, clear, over
  let sound = false, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let best = 0;
  try { best = +localStorage.getItem('job-invaders-best') || 0; } catch {}
  const keys = new Set();
  let drag = null;
  const stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 1 + Math.random() * 2 }));
  let g = fresh();

  function fresh() {
    return { wave: 0, score: 0, lives: 3, hits: 0, foes: [], total: 1, fx: 0, fy: 0, dir: 1, queue: [], boss: null, shots: [], bombs: [], drops: [], bits: [], notes: [], ship: { x: W / 2 }, power: {}, safe: 0, cool: 0, dive: 2, bomb: 1.5, done: 0, waveStart: 0, shake: 0, t: 0 };
  }

  // ---------- Sound ----------
  let audio;
  function beep(from, to, time = .1, type = 'square', vol = .05) {
    if (!sound) return;
    try {
      audio ||= new AudioContext();
      const o = audio.createOscillator(), v = audio.createGain(), n = audio.currentTime;
      o.type = type; o.frequency.setValueAtTime(from, n); o.frequency.exponentialRampToValueAtTime(to, n + time);
      v.gain.setValueAtTime(vol, n); v.gain.exponentialRampToValueAtTime(.0001, n + time);
      o.connect(v).connect(audio.destination); o.start(); o.stop(n + time);
    } catch { sound = false; }
  }

  // ---------- Waves ----------
  function startWave(i) {
    const list = waves[i].jobs;
    const small = list.filter(j => j.group !== 'interview' && j.group !== 'offer');
    const rows = Math.ceil(small.length / COLS);
    Object.assign(g, {
      wave: i, waveStart: g.score, fx: 0, fy: 0, dir: 1, boss: null, done: 0, shots: [], bombs: [], drops: [], bits: [], notes: [], dive: 2, bomb: 1.5, safe: 1.5,
      queue: [...list.filter(j => j.group === 'interview'), ...list.filter(j => j.group === 'offer')],
      total: small.length || 1,
      foes: small.map((job, k) => {
        const row = Math.floor(k / COLS), inRow = row === rows - 1 ? small.length - row * COLS : COLS;
        return { job, kind: kind(job), hp: job.group === 'ack' ? 2 : 1, hx: W / 2 + (k % COLS - (inRow - 1) / 2) * 50, hy: 48 + row * 38, x: 0, y: 0, flash: 0, diving: null };
      }),
    });
    setMode('play');
    document.querySelector('.screen').scrollIntoView({ block: 'nearest' });
  }

  const box = f => {
    const [w, h] = sized(f.kind), k = f.scale || 4;
    return { l: f.x - w * k / 2, r: f.x + w * k / 2, t: f.y - h * k / 2, b: f.y + h * k / 2 };
  };
  const inside = (p, b, m = 0) => p.x > b.l - m && p.x < b.r + m && p.y > b.t - m && p.y < b.b + m;
  const shipBox = () => ({ l: g.ship.x - 16, r: g.ship.x + 16, t: SHIP_Y - 10, b: SHIP_Y + 12 });

  function burst(x, y, color, n = 12) {
    for (let i = 0; i < (calm ? 4 : n); i++) g.bits.push({ x, y, vx: (Math.random() - .5) * 220, vy: (Math.random() - .5) * 220, life: .5, color });
  }
  const note = (x, y, text, color = '#fff') => g.notes.push({ x: Math.max(60, Math.min(W - 60, x)), y, text, color, life: 1.2 });

  function hurt() {
    if (g.safe > 0) return;
    g.lives--; g.safe = 2.2; g.shake = .3; g.bombs = [];
    burst(g.ship.x, SHIP_Y, '#ffffff', 24); beep(200, 40, .4, 'sawtooth', .08);
    if (g.lives <= 0) endRound(false);
  }

  function hit(f) {
    f.hp--; f.flash = .1;
    if (f.hp > 0) { beep(500, 300, .05); return; }
    const j = f.job, c = SPRITES[f.kind].color;
    const pts = { waiting: 10, overdue: 30, ack: 20, closed: 25, interview: 200, offer: 1000 }[f.kind];
    g.score += pts; g.hits++; lastHit = j;
    burst(f.x, f.y, c, f.scale ? 40 : 12); beep(300, 90, .14); note(f.x, f.y, '+' + pts, c);
    if (f.kind === 'overdue') { tagged.add(j.id); drawFollow(); }
    if (f.kind === 'closed') g.drops.push({ x: f.x, y: f.y, type: 'coin' });
    if (f.kind === 'interview') g.drops.push({ x: f.x, y: f.y, type: Object.keys(POWERS)[j.id % 3] });
    $('ticker').disabled = false;
    $('ticker').textContent = `${j.company}, ${j.role}`;
    if (f.scale) { g.boss = null; g.bombs = []; showCard(j, f.kind === 'offer' ? 'You got the offer' : 'Interview boss beaten'); }
  }

  // ---------- One step of the game ----------
  function update(dt) {
    g.t += dt;
    const pace = (calm ? .6 : 1) * (g.power.coffee > 0 ? .45 : 1) * (1 + Math.min(g.wave, 8) * .06);
    for (const p in g.power) g.power[p] -= dt;
    g.safe -= dt; g.shake -= dt; g.cool -= dt;

    // Ship
    const move = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    g.ship.x = Math.max(20, Math.min(W - 20, g.ship.x + move * 300 * dt));
    if ((keys.has('Space') || drag) && g.cool <= 0) {
      g.cool = .27; beep(900, 400, .06, 'square', .03);
      const guns = g.power.referral > 0 ? [-10, 10] : [0];
      for (const o of guns) g.shots.push({ x: g.ship.x + o, y: SHIP_Y - 16, pierce: g.power.cv > 0, seen: new Set() });
    }

    // Formation
    const held = g.foes.filter(f => !f.diving);
    if (held.length) {
      const speed = (18 + 55 * (1 - g.foes.length / g.total)) * pace;
      g.fx += g.dir * speed * dt;
      const xs = held.map(f => f.hx + g.fx);
      if ((g.dir > 0 && Math.max(...xs) > W - 22) || (g.dir < 0 && Math.min(...xs) < 22)) { g.dir *= -1; g.fy += 10; }
      if (Math.max(...held.map(f => f.hy)) + g.fy > SHIP_Y - 40) { g.fy = 0; hurt(); if (mode !== 'play') return; }
    }
    for (const f of g.foes) {
      f.flash -= dt;
      if (f.diving) {
        f.diving += dt;
        f.y += 170 * pace * dt;
        f.x += (Math.sin(f.diving * 4) * 90 + Math.sign(g.ship.x - f.x) * 45) * pace * dt;
        f.x = Math.max(18, Math.min(W - 18, f.x));
        if (f.y > H + 20) f.diving = null;
      } else { f.x = f.hx + g.fx; f.y = f.hy + g.fy; }
    }
    g.dive -= dt * pace;
    if (g.dive <= 0) {
      const ready = held.filter(f => f.kind === 'overdue');
      if (ready.length) { ready[Math.floor(Math.random() * ready.length)].diving = .01; beep(700, 250, .3, 'triangle'); }
      g.dive = 1.6 + Math.random() * 1.8;
    }
    g.bomb -= dt * pace;
    if (g.bomb <= 0) {
      const armed = g.foes.filter(f => f.kind === 'closed' && !f.diving);
      if (armed.length) { const f = armed[Math.floor(Math.random() * armed.length)]; g.bombs.push({ x: f.x, y: f.y + 14, vx: 0, vy: 150 }); }
      g.bomb = .8 + Math.random() * 1.3;
    }

    // Bosses arrive once the formation is cleared
    if (!g.foes.length && !g.boss && g.queue.length) {
      const job = g.queue.shift(), offer = job.group === 'offer';
      g.boss = { job, kind: job.group, hp: offer ? 18 : 10, max: offer ? 18 : 10, scale: 8, x: W / 2, y: -40, t: 0, gun: 1.5, flash: 0 };
      $('ticker').textContent = `${offer ? 'Offer' : 'Boss'}: ${job.company}, ${job.role}`; beep(120, 480, .5, 'sawtooth');
    }
    if (g.boss) {
      const b = g.boss; b.t += dt * pace; b.flash -= dt;
      b.y = Math.min(100, b.y + 90 * dt); b.x = W / 2 + Math.sin(b.t * 1.1) * 165;
      if ((b.gun -= dt * pace) <= 0) { for (const vx of [-70, 0, 70]) g.bombs.push({ x: b.x, y: b.y + 34, vx, vy: 165 }); b.gun = 1.5; }
    }

    // Shots
    for (const s of g.shots) {
      s.y -= 480 * dt;
      for (const f of g.boss ? [g.boss] : g.foes) {
        if (s.dead || s.seen.has(f) || f.hp <= 0 || !inside(s, box(f), 3)) continue;
        s.seen.add(f); if (!s.pierce) s.dead = true;
        hit(f);
      }
    }
    g.shots = g.shots.filter(s => !s.dead && s.y > -10);
    g.foes = g.foes.filter(f => f.hp > 0);
    if (mode !== 'play') return;

    // Things that fall
    const me = shipBox();
    for (const b of g.bombs) { b.x += b.vx * pace * dt; b.y += b.vy * pace * dt; if (g.safe <= 0 && inside(b, me, 3)) { hurt(); break; } }
    if (mode !== 'play') return;
    g.bombs = g.bombs.filter(b => b.y < H + 10);
    for (const f of g.foes) if (f.diving && g.safe <= 0 && inside({ x: g.ship.x, y: SHIP_Y }, box(f), 12)) { hurt(); f.diving = null; }
    if (mode !== 'play') return;
    for (const d of g.drops) {
      d.y += 105 * dt;
      if (!inside(d, me, 12)) continue;
      d.dead = true; beep(600, 1200, .12, 'triangle');
      if (d.type === 'coin') { g.score += 15; note(d.x, d.y - 20, '+15 XP', '#ffd84d'); }
      else { g.power[d.type] = 12; note(d.x, d.y - 20, POWERS[d.type][0], POWERS[d.type][2]); }
    }
    g.drops = g.drops.filter(d => !d.dead && d.y < H + 10);
    fade(dt);

    if (!g.foes.length && !g.boss && !g.queue.length && (g.done += dt) > .8 && (!g.drops.length || g.done > 5)) {
      if (g.wave + 1 >= waves.length) endRound(true); else showClear();
    }
  }
  function fade(dt) {
    for (const p of g.bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    for (const n of g.notes) { n.y -= 30 * dt; n.life -= dt; }
    g.bits = g.bits.filter(p => p.life > 0); g.notes = g.notes.filter(n => n.life > 0);
  }

  // ---------- Drawing ----------
  function sprite(name, x, y, k, white) {
    const img = baked[name][white ? 1 : 0];
    ctx.drawImage(img, Math.round(x - img.width * k / 2), Math.round(y - img.height * k / 2), img.width * k, img.height * k);
  }
  function text(s, x, y, color, size = 16) { ctx.font = `${size}px Silkscreen, monospace`; ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.fillText(s, x, y); }

  function draw() {
    ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0c0820'; ctx.fillRect(0, 0, W, H);
    if (g.shake > 0 && !calm) ctx.translate((Math.random() - .5) * 8, (Math.random() - .5) * 8);
    ctx.fillStyle = '#6a5fa8'; for (const s of stars) ctx.fillRect(s.x, s.y, s.s, s.s);
    ctx.fillStyle = '#33206b'; ctx.fillRect(0, SHIP_Y + 20, W, 60);
    ctx.fillStyle = '#4a3290'; for (let i = 0; i < 16; i++) ctx.fillRect(i * 32 + 4, SHIP_Y + 20, 18, 5);

    if (mode === 'menu') { // a parade behind the start screen
      ['waiting', 'overdue', 'ack', 'closed'].forEach((k, r) => { for (let i = 0; i < 8; i++) sprite(k, 60 + i * 52, 50 + r * 42, 4); });
      sprite('ship', W / 2, SHIP_Y, 4); return;
    }
    for (const f of g.foes) {
      const bob = calm ? 0 : Math.round(Math.sin(g.t * 5 + f.hx) * 1.5);
      sprite(f.kind, f.x, f.y + bob, 4, f.flash > 0);
      if (f.kind === 'ack' && f.hp > 1) { ctx.strokeStyle = '#bfeaff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y + bob, 20, Math.PI * .1, Math.PI * .9); ctx.stroke(); }
    }
    if (g.boss) {
      const b = g.boss; sprite(b.kind, b.x, b.y, b.scale, b.flash > 0);
      ctx.fillStyle = '#33206b'; ctx.fillRect(90, 18, 300, 10);
      ctx.fillStyle = SPRITES[b.kind].color; ctx.fillRect(90, 18, 300 * b.hp / b.max, 10);
    }
    for (const s of g.shots) { ctx.fillStyle = s.pierce ? '#4fc9ff' : '#ffffff'; ctx.fillRect(s.x - 2, s.y - 8, 4, 14); }
    ctx.fillStyle = '#ff5470'; for (const b of g.bombs) { ctx.fillRect(b.x - 3, b.y - 6, 6, 12); ctx.fillRect(b.x - 5, b.y - 2, 10, 4); }
    for (const d of g.drops) {
      if (d.type === 'coin') { ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(d.x, d.y, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#9a6b00'; ctx.fillRect(d.x - 1.5, d.y - 5, 3, 10); }
      else { ctx.fillStyle = POWERS[d.type][2]; ctx.fillRect(d.x - 13, d.y - 13, 26, 26); text(POWERS[d.type][0][0], d.x, d.y + 7, '#1d1145', 20); }
    }
    if (mode !== 'over' && (g.safe <= 0 || calm || Math.floor(g.t * 10) % 2)) sprite('ship', g.ship.x, SHIP_Y, 4);
    for (const p of g.bits) { ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    for (const n of g.notes) text(n.text, n.x, n.y, n.color);
    Object.keys(g.power).filter(p => g.power[p] > 0).forEach((p, i) => {
      text(`${POWERS[p][1]} ${Math.ceil(g.power[p])}`, W / 2, H - 8 - i * 18, POWERS[p][2]);
    });
  }

  let hudWas = '';
  function hud() {
    const now = [g.score, g.wave, g.lives, waves.length].join();
    if (now === hudWas) return; hudWas = now;
    $('score').textContent = g.score.toLocaleString();
    $('wave').textContent = `Wave ${g.wave + 1} of ${waves.length}`;
    $('lives').innerHTML = svg('ship').repeat(Math.max(0, g.lives));
    $('lives').setAttribute('aria-label', plural(Math.max(0, g.lives), 'life').replace('lifes', 'lives'));
  }

  let then = 0;
  function frame(now) {
    const dt = Math.min(.04, (now - then) / 1000 || 0); then = now;
    if (!calm) for (const s of stars) { s.y += s.s * 9 * dt; if (s.y > H) s.y = 0; }
    if (mode === 'play') update(dt); else fade(dt);
    draw(); hud();
    requestAnimationFrame(frame);
  }

  // ---------- Screens ----------
  function setMode(m) {
    mode = m; keys.clear(); drag = null;
    const playing = m === 'play';
    document.body.classList.toggle('playing', playing);
    $('overlay').hidden = playing;
    $('pause').disabled = !playing;
    if (playing) canvas.focus({ preventScroll: true });
  }
  function screen(m, html, focus = true) {
    setMode(m);
    $('overlay').className = m;
    $('overlay').innerHTML = `<div>${html}</div>`; $('overlay').scrollTop = 0;
    if (focus) $('overlay').focus({ preventScroll: true });
  }
  const waveOptions = () => waves.map((w, i) => `<option value="${i}">${i + 1}. ${esc(w.name)} (${w.jobs.length})</option>`).join('');

  function showMenu(focus) {
    g = fresh();
    screen('menu', `<h2>${isSample ? 'Sample season' : 'Your job search'}</h2>
      <p>${plural(jobs.length, 'application')} in ${plural(waves.length, 'wave')}. ${best ? 'Best score ' + best.toLocaleString() + '.' : ''}</p>
      <label for="from">Start at<select id="from">${waveOptions()}</select></label>
      <div class="row"><button class="main" data-act="start">Start</button><button data-act="pick">Load your CSV</button></div>
      <p>Move with the arrow keys and shoot with Space. On a phone, drag to move and the ship shoots by itself.</p>`, focus);
  }
  function jobFacts(j) {
    const wait = j.group !== 'waiting' ? '' : j.days === null ? 'Date unknown' : plural(j.days, 'day');
    return [['Role', j.role], ['Status', j.status], ['Applied', j.date ? D.long(j.date) : 'Not dated'], ['Waiting', wait], ['Platform', j.platform], ['Location', j.location]]
      .filter(r => r[1]).map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('');
  }
  function showCard(j, title) {
    screen('card', `${title ? `<p>${title}</p>` : ''}<h2>${esc(j.company)}</h2><dl>${jobFacts(j)}</dl>
      <div class="row"><button class="main" data-act="resume">Keep playing</button></div>`);
  }
  function showPause() {
    screen('pause', `<h2>Paused</h2><div class="row"><button class="main" data-act="resume">Keep playing</button>
      <button data-act="end">End and see stats</button><button data-act="menu">Restart</button></div>`);
  }
  const replies = list => { const s = D.stats(list); return `<dt>Applied</dt><dd>${s.total}</dd><dt>Replies</dt><dd>${s.total - s.waiting}</dd><dt>Overdue</dt><dd>${s.overdue}</dd><dt>Interviews</dt><dd>${s.interviews}</dd>`; };
  function showClear() {
    beep(400, 1200, .4, 'triangle');
    const w = waves[g.wave], next = waves[g.wave + 1];
    screen('clear', `<h2>Wave cleared</h2><p>${esc(w.name)}</p><dl>${replies(w.jobs)}<dt>Points</dt><dd>${(g.score - g.waveStart).toLocaleString()}</dd></dl>
      <p>Next: ${esc(next.name)}, ${plural(next.jobs.length, 'application')}.</p>
      <div class="row"><button class="main" data-act="next">Next wave</button><button data-act="end">End and see stats</button></div>`);
  }
  function badges(s) {
    return [[s.total >= 50, '50 applications'], [s.closed >= 10, 'Survived 10 rejections'], [tagged.size >= 5, '5 follow-ups lined up'], [s.streak >= 4, plural(s.streak, 'week') + ' in a row'], [s.offers > 0, 'Offer landed']]
      .filter(b => b[0]).map(b => b[1]);
  }
  function endRound(won) {
    const record = g.score > best;
    if (record) { best = g.score; try { localStorage.setItem('job-invaders-best', best); } catch {} }
    const s = D.stats(jobs), b = badges(s);
    screen('over', `<h2>${won ? 'All waves cleared' : 'Round over'}</h2>
      <p>${g.score.toLocaleString()} points${record ? ', your best yet' : ''}. Here is the search behind them.</p>
      <dl><dt>Applications</dt><dd>${s.total}</dd><dt>Had a reply</dt><dd>${s.rate}%</dd><dt>Interviews</dt><dd>${s.interviews}</dd><dt>To chase</dt><dd>${s.overdue}</dd>
      ${s.best ? `<dt>Best replies</dt><dd>${esc(s.best.name)}, ${s.best.replied} of ${s.best.n}</dd>` : ''}<dt>Longest streak</dt><dd>${plural(s.streak, 'week')}</dd>${b.length ? `<dt>Badges</dt><dd>${b.join('<br>')}</dd>` : ''}</dl>
      <div class="row"><button class="main" data-act="menu">Play again</button><button data-act="share">Make share card</button></div><div id="share"></div>`);
  }
  async function shareCard() {
    try { await Promise.all([document.fonts.load('80px Silkscreen'), document.fonts.load('700 34px "Chakra Petch"')]); } catch {}
    const s = D.stats(jobs), c = document.createElement('canvas'); c.width = 1200; c.height = 630;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.fillStyle = '#33206b'; x.fillRect(0, 0, 1200, 630); x.fillStyle = '#ff6b57'; x.fillRect(0, 470, 1200, 160);
    ['waiting', 'overdue', 'ack', 'closed', 'interview'].forEach((k, i) => { const m = baked[k][0]; x.drawImage(m, 60 + i * 130, 490, m.width * 11, m.height * 11); });
    const put = (t, px, py, size, color, font = 'Silkscreen, monospace') => { x.font = `${size}px ${font}`; x.fillStyle = color; x.fillText(t, px, py); };
    put('Job Invaders', 60, 120, 80, '#ffd84d');
    [[s.total, 'applications'], [s.rate + '%', 'had a reply'], [s.interviews, 'interviews'], [g.score.toLocaleString(), 'points']].forEach(([n, l], i) => {
      put(n, 60 + i * 280, 300, 72, '#ffffff'); x.font = '700 34px "Chakra Petch", sans-serif'; x.fillText(l, 60 + i * 280, 350);
    });
    put('Game over? Insert coin.', 60, 430, 34, '#ffd84d');
    const box = $('share'); if (!box) return;
    const img = new Image(); img.alt = `Share card: ${s.total} applications, ${s.rate}% had a reply, ${s.interviews} interviews, ${g.score} points`; img.src = c.toDataURL('image/png');
    const p = document.createElement('p'); p.textContent = 'Right-click or press and hold to save it. It shows totals only, no company names.';
    box.replaceChildren(img, p); await img.decode?.().catch(() => {}); box.scrollIntoView({ block: 'nearest' });
  }

  // ---------- Lists around the game ----------
  function drawFollow() {
    const list = jobs.filter(j => tagged.has(j.id)).sort((a, b) => (b.days ?? 1e9) - (a.days ?? 1e9));
    const all = jobs.filter(j => j.overdue).length;
    $('followNote').textContent = all ? `${plural(all, 'application')} had no reply for ${D.CHASE_AFTER} days or more. Shoot the orange ones, or add them all.` : 'Nothing is overdue. Applications appear here after 14 days without a reply.';
    $('addAll').disabled = tagged.size >= all; $('copyList').disabled = !list.length;
    $('follow').innerHTML = list.map(j => `<li><b>${esc(j.company)}</b><span>${esc(j.role)}, ${j.days === null ? 'date unknown' : plural(j.days, 'day')}</span>
      <div class="row"><button data-act="message" data-id="${j.id}">Copy message</button><button data-act="untag" data-id="${j.id}" aria-label="Remove ${esc(j.company)}">Remove</button></div></li>`).join('') || (all ? `<li class="none">${svg('overdue')}<span>Your list is empty. Orange aliens are the jobs to chase.</span></li>` : '');
  }
  function drawTable() {
    const q = $('search').value.trim().toLowerCase(), f = $('filter').value;
    const list = jobs.filter(j => (!f || kind(j) === f) && (!q || (j.company + ' ' + j.role).toLowerCase().includes(q)));
    const cell = (l, v) => `<td data-l="${l}">${esc(v)}</td>`;
    $('rows').innerHTML = list.slice(0, shown).map(j => '<tr>' + cell('Company', j.company) + cell('Role', j.role) + cell('Status', GROUP_NAME[kind(j)]) + cell('Applied', j.date ? D.long(j.date) : 'Not dated') + cell('Waiting', j.group === 'waiting' ? (j.days === null ? 'Unknown' : plural(j.days, 'day')) : 'Answered') + '</tr>').join('') || '<tr><td colspan="5">No applications match.</td></tr>';
    $('more').hidden = list.length <= shown;
  }
  function drawSource(undated) {
    $('source').textContent = isSample ? 'Sample data. The companies are invented.' : `${plural(jobs.length, 'application')} from your file.` + (undated ? ` ${undated} without an exact date.` : '') + (unknown ? ` ${unknown} had a status this page doesn't recognise, so they count as waiting.` : '');
  }

  // ---------- Loading ----------
  let rawText = '';
  function useCSV(text, sample, focus) {
    const r = D.load(text); // throws with a readable message, before anything changes
    jobs = r.jobs; unknown = r.unknown; isSample = sample; rawText = sample ? '' : text;
    waves = D.makeWaves(jobs); tagged = new Set(); shown = 50; lastHit = null;
    $('ticker').disabled = true; $('ticker').textContent = 'Hit an alien to see the job';
    $('search').value = ''; $('filter').value = '';
    drawFollow(); drawTable(); drawSource(r.undated); showMenu(focus);
  }
  async function readFile(file) {
    if (!file) return;
    try {
      if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) throw new Error('That is a spreadsheet file. Export it as CSV first.');
      useCSV(await file.text(), false, true);
      $('loadMsg').textContent = `Loaded ${plural(jobs.length, 'application')}.`;
      document.querySelector('.cabinet').scrollIntoView({ block: 'start' });
    } catch (e) {
      $('loadMsg').textContent = e.message;
      if (mode === 'menu') { let p = $('menuErr'); if (!p) { p = document.createElement('p'); p.id = 'menuErr'; p.setAttribute('role', 'alert'); $('overlay').firstChild.prepend(p); } p.textContent = e.message; }
    }
  }
  async function copy(text, button) {
    const was = button.dataset.was ||= button.textContent;
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy blocked'; }
    setTimeout(() => { button.textContent = was; }, 1500);
  }

  // ---------- Input ----------
  const acts = {
    start() { const i = +$('from').value; g = fresh(); startWave(i); },
    next() { startWave(g.wave + 1); },
    resume() { setMode('play'); g.safe = Math.max(g.safe, 1); },
    pause() { if (mode === 'play') showPause(); },
    menu() { showMenu(true); },
    end() { endRound(false); },
    share: shareCard,
    card() { if (lastHit && mode === 'play') showCard(lastHit); },
    pick() { $('file').value = ''; $('file').click(); },
    sample() { useCSV(D.sampleCSV(), true, true); $('loadMsg').textContent = 'Sample data loaded.'; },
    sound(b) { sound = !sound; b.textContent = sound ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', sound); beep(400, 800, .1); if (mode === 'play') canvas.focus(); },
    calm() { calm = !calm; drawCalm(); if (mode === 'play') canvas.focus(); },
    addAll() { jobs.forEach(j => j.overdue && tagged.add(j.id)); drawFollow(); },
    untag(b) { tagged.delete(+b.dataset.id); drawFollow(); },
    copyList(b) { copy(jobs.filter(j => tagged.has(j.id)).map(j => `${j.company} | ${j.role} | ${j.date ? 'applied ' + D.long(j.date) : 'not dated'}`).join('\n'), b); },
    message(b) {
      const j = jobs[+b.dataset.id];
      copy(`Hello,\n\nI applied for the ${j.role} role at ${j.company}${j.date ? ' on ' + D.long(j.date) : ''} and wanted to ask whether there is any update. I'm still very interested, and happy to send anything else that would help.\n\nThank you`, b);
    },
    more() { shown += 50; drawTable(); },
  };
  function drawCalm() { $('calm').textContent = calm ? 'Calm mode on' : 'Calm mode off'; $('calm').setAttribute('aria-pressed', calm); }

  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act](b); });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'KeyP' && !e.repeat) { if (mode === 'play') return showPause(); if (mode === 'pause') return acts.resume(); }
    if (mode !== 'play') return;
    if (e.code === 'KeyC') return acts.card();
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space'].includes(e.code)) {
      if (e.code === 'Space' && e.target.tagName === 'BUTTON') return;
      e.preventDefault(); keys.add(e.code);
    }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); if (mode === 'play') showPause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') showPause(); });
  canvas.addEventListener('pointerdown', e => { if (mode === 'play') { drag = { x: e.clientX, from: g.ship.x }; try { canvas.setPointerCapture(e.pointerId); } catch {} } });
  canvas.addEventListener('pointermove', e => { if (drag) g.ship.x = Math.max(20, Math.min(W - 20, drag.from + (e.clientX - drag.x) * W / canvas.clientWidth * 1.2)); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
  $('file').addEventListener('change', e => readFile(e.target.files[0]));
  $('search').addEventListener('input', () => { shown = 50; drawTable(); });
  $('filter').addEventListener('change', () => { shown = 50; drawTable(); });
  for (const n of ['dragover', 'dragleave', 'drop']) document.addEventListener(n, e => {
    e.preventDefault(); $('drop').classList.toggle('over', n === 'dragover');
    if (n === 'drop') readFile(e.dataTransfer.files[0]);
  });

  // ---------- Start ----------
  $('legend').innerHTML = LEGEND.map(([k, name, what]) => `<li>${svg(k)}<div><b>${name}</b>${what}</div></li>`).join('');
  $('filter').innerHTML = '<option value="">All</option>' + Object.entries(GROUP_NAME).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  drawCalm();
  function boot(saved = {}) {
    try { useCSV(saved.csv || D.sampleCSV(), !saved.csv, false); } catch { useCSV(D.sampleCSV(), true, false); }
    (saved.tagged || []).forEach(id => tagged.add(id)); drawFollow();
    requestAnimationFrame(frame);
  }
  // When this page runs as a Claude artifact, a new version keeps the loaded file and follow-up list.
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ csv: rawText, tagged: [...tagged] }));
  if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});

  // For tests and tinkering in the console.
  window.jobInvaders = { get g() { return g; }, get mode() { return mode; }, get waves() { return waves; }, step: update, draw, hud, useCSV, hit };
}
