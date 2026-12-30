/* Temazos en el tiempo — pantalla (host) + mandos móviles (player) conectados con PeerJS */
{
const SONGS = window.SONGS;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const qs = new URLSearchParams(location.search);
const BASE = location.origin + location.pathname;
const PREFIX = 'temazos-mx-v1-';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const MAXF = 5;
const coins = n => `<span class="coins" aria-label="${n} fichas">${'<i></i>'.repeat(n)}</span>`;
const card = k => ({y: SONGS[k].y, t: SONGS[k].t, a: SONGS[k].a});
const cardHTML = (c, cls = '') => `<div class="card ${cls}"><div class="y">${c.y}</div><div><div class="t">${esc(c.t)}</div><div class="a">${esc(c.a)}</div></div></div>`;
const newCode = () => Array.from({length: 4}, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
const store = {get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* ---------- efectos: toasts, confeti, sonidos ---------- */
function toast(text) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = text;
  $('toasts').appendChild(d); setTimeout(() => d.remove(), 3800);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function confetti() {
  if (reduce) return;
  const cv = $('confetti'), cx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#ffc21a','#00a19a','#ff4fa3','#ffffff','#7b2cbf','#2fbf4a'];
  const ps = Array.from({length: 160}, () => ({x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .5, vx: (Math.random() - .5) * 4, vy: 2 + Math.random() * 4, r: Math.random() * 6.3, s: 6 + Math.random() * 8, c: cols[Math.floor(Math.random() * cols.length)]}));
  let t = 0;
  const step = () => {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += .05; p.r += .1; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); }
    if (++t < 200) requestAnimationFrame(step); else cx.clearRect(0, 0, cv.width, cv.height);
  };
  step();
}
let actx = null;
function beep(kind) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = kind === 'good' ? [523, 659, 784, 1046] : kind === 'bad' ? [330, 247] : kind === 'coin' ? [988, 1319] : [660];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = kind === 'bad' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      const t0 = actx.currentTime + i * .11;
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.18, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + .22);
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + .25);
    });
  } catch (e) {}
}

/* ---------- comparar respuestas (sin tildes, con pequeñas erratas) ---------- */
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' y ')
  .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|el|la|los|las) /, '');
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({length: n + 1}, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function matches(guess, target) {
  const t = norm(target), g = norm(guess);
  if (!t || !g) return false;
  const allow = t.length <= 3 ? 0 : t.length <= 6 ? 1 : Math.floor(t.length * .2);
  if (lev(g.replace(/ /g, ''), t.replace(/ /g, '')) <= allow) return true;
  const tw = t.split(' ').length, gw = g.split(' ');
  for (let k = Math.max(1, tw - 1); k <= tw + 1; k++)
    for (let i = 0; i + k <= gw.length; i++) {
      const w = gw.slice(i, i + k).join(' ');
      if (lev(w, t) <= allow || lev(w.replace(/ /g, ''), t.replace(/ /g, '')) <= allow) return true;
    }
  return false;
}
const titlesOf = s => { const b = s.t.replace(/\(.*?\)/g, ' ').replace(/^\.+/, ''); const out = [b, ...(s.alt || [])]; if (b.includes(':')) out.push(...b.split(':')); return out.filter(x => norm(x).length > 1); };
const artistsOf = s => s.a.split(/\s*(?:,|&| y | ft\. | feat\. | x )\s*/i).filter(x => norm(x).length > 1);

/* ======================= INICIO ======================= */
function Home() {
  $('home').classList.remove('hide');
  $('create').onclick = () => { location.search = '?host=' + newCode(); };
  $('joinForm').onsubmit = e => { e.preventDefault(); const c = $('joinCode').value.trim().toUpperCase(); location.search = c ? '?sala=' + c : '?sala='; };
}

/* ======================= PANTALLA (ORDENADOR) ======================= */
function Host(code) {
  const KEY = 'temazos-host-' + code;
  const fresh = () => ({code, settings: {target: 10, mix: 'mx', era: 'all', timer: 40, guessing: true, mode: 'classic'}, players: [], deck: [], cur: 0,
    phase: 'lobby', card: null, slot: null, steals: [], bets: {}, pivot: 1995, guess: {title: null, artist: null}, tries: {}, result: null, deadline: null});
  let H = store.get(KEY) || fresh();
  H.settings = Object.assign({mode: 'classic'}, H.settings);
  H.players.forEach(p => { p.online = false; });
  if (H.phase === 'turn' && H.deadline) H.deadline = Date.now() + H.settings.timer * 1000;
  const conns = {};
  let peer = null, net = 'connecting', retries = 0, built = '';
  const root = $('host'); root.classList.remove('hide');
  const joinUrl = BASE + '?sala=' + code;
  const P = pid => H.players.find(p => p.pid === pid);
  const nameOf = pid => (P(pid) || {}).name || '¿?';
  const active = () => H.players[H.cur];

  /* --- red --- */
  function open() {
    if (!window.Peer) { net = 'err'; render(); return; }
    peer = new Peer(PREFIX + code, {debug: 1});
    peer.on('open', () => { net = 'ok'; retries = 0; render(); });
    peer.on('connection', c => {
      c.on('data', d => onMsg(c, d));
      c.on('close', () => { const p = P(c._pid); if (p && conns[p.pid] === c) { delete conns[p.pid]; p.online = false; commit(); } });
    });
    peer.on('disconnected', () => { net = 'connecting'; render(); setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 1500); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && retries++ < 30) { try { peer.destroy(); } catch (x) {} setTimeout(open, 3000); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { net = 'err'; render(); setTimeout(() => { try { peer.reconnect(); } catch (x) {} }, 3000); }
    });
  }
  const send = (pid, o) => { const c = conns[pid]; if (c && c.open) try { c.send(o); } catch (e) {} };
  function view(p) {
    const a = active(), A = aState === 'ready' ? (playing ? 'playing' : 'ready') : aState;
    return {phase: H.phase, code, target: H.settings.target, guessing: H.settings.guessing, mode: H.settings.mode, left: H.phase === 'turn' && H.deadline ? Math.max(0, H.deadline - Date.now()) : null, me: {pid: p.pid, name: p.name, f: p.f, tl: p.tl.map(card)},
      isActive: !!a && a.pid === p.pid, players: H.players.map(q => ({name: q.name, n: q.tl.length, f: q.f, online: q.online})),
      active: a ? {name: a.name, tl: a.tl.map(card)} : null, slot: H.slot,
      steals: H.steals.map(s => ({slot: s.slot, name: nameOf(s.pid), mine: s.pid === p.pid})),
      pivot: H.pivot, myBet: H.bets[p.pid] || null, tries: H.tries[p.pid] || 0,
      guess: {title: H.guess.title ? nameOf(H.guess.title) : null, artist: H.guess.artist ? nameOf(H.guess.artist) : null, titleAct: !!a && H.guess.title === a.pid, artistAct: !!a && H.guess.artist === a.pid},
      paused: !!H.paused,
      audio: A, result: H.phase === 'reveal' ? {card: card(H.card), art: H.result.art || null, lines: H.result.lines, mine: H.result.per[p.pid] || []} : null,
      ranking: H.phase === 'end' ? ranking().map(q => ({name: q.name, n: q.tl.length})) : null};
  }
  const broadcast = () => H.players.forEach(p => send(p.pid, {t: 'state', v: view(p)}));
  function save() { store.set(KEY, H); }
  function commit() { save(); render(); broadcast(); }

  function onMsg(c, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hello') {
      const pid = String(d.pid || '').slice(0, 40); if (!pid) return;
      let name = String(d.name || '').trim().slice(0, 16) || 'Jugador';
      let p = P(pid);
      if (!p) {
        if (H.players.length >= 10) { try { c.send({t: 'full'}); } catch (e) {} return; }
        let base = name, i = 2; while (H.players.some(q => q.name.toLowerCase() === name.toLowerCase())) name = base + ' ' + i++;
        p = {pid, name, tl: [], f: 2, online: true, isNew: true};
        if (H.phase !== 'lobby' && H.deck.length) p.tl.push(H.deck.pop());
        H.players.push(p);
        toast(name + ' se ha unido'); beep('coin');
      }
      c._pid = pid; conns[pid] = c; p.online = true; commit(); return;
    }
    const p = P(c._pid); if (!p) return;
    const isAct = active() && active().pid === p.pid;
    if (H.paused) return;
    switch (d.t) {
      case 'place': if (isAct && H.phase === 'turn' && !H.steals.length) { const s = +d.slot; if (s >= 0 && s <= p.tl.length) { H.slot = s; commit(); } } break;
      case 'music': if (isAct) music(d.a); break;
      case 'reveal': if (isAct && H.phase === 'turn' && H.slot != null) reveal(); break;
      case 'skip': if (isAct && H.phase === 'turn' && p.f >= 1 && H.slot == null && !H.steals.length) { p.f--; refundBets(); toast(p.name + ' salta la canción'); startTurn(); } break;
      case 'steal': {
        const s = +d.slot, a = active();
        if (H.settings.mode === 'party' && !isAct && H.phase === 'turn' && H.slot != null && p.f >= 1 && s >= 0 && s <= a.tl.length && s !== H.slot && !H.steals.some(x => x.pid === p.pid || x.slot === s)) {
          p.f--; H.steals.push({pid: p.pid, slot: s, ts: Date.now()}); toast('¡' + p.name + ' intenta robar!'); beep(); commit();
        } break;
      }
      case 'bet': if (H.settings.mode === 'party' && !isAct && H.phase === 'turn' && p.f >= 1 && !H.bets[p.pid] && (d.side === 'before' || d.side === 'after')) { p.f--; H.bets[p.pid] = d.side; toast(p.name + ' ha apostado'); commit(); } break;
      case 'guess': {
        if (H.phase !== 'turn' || !H.settings.guessing || (H.settings.mode === 'classic' && !isAct)) return;
        H.tries[p.pid] = (H.tries[p.pid] || 0) + 1; if (H.tries[p.pid] > 12) return;
        // el jugador del turno tiene prioridad: si lo acierta, gana aunque otro lo escribiera antes
        const s = SONGS[H.card], txt = String(d.text || '').slice(0, 120), got = [], act = active();
        const can = k => !H.guess[k] || (isAct && H.guess[k] !== act.pid);
        if (can('title') && titlesOf(s).some(t => matches(txt, t))) { H.guess.title = p.pid; got.push('el título'); }
        if (can('artist') && artistsOf(s).some(t => matches(txt, t))) { H.guess.artist = p.pid; got.push('el artista'); }
        send(p.pid, {t: 'guessRes', ok: got.length > 0, what: got, pending: !isAct, act: act.name});
        if (got.length) { toast('¡' + p.name + ' ha acertado ' + got.join(' y ') + '!' + (isAct ? '' : ' Si ' + act.name + ' no lo acierta, la ficha es suya.')); beep('coin'); }
        commit(); break;
      }
    }
  }

  /* --- audio: fragmentos de 30 s del catálogo de iTunes México --- */
  const audio = new Audio(); audio.preload = 'auto';
  const cache = {}; let aState = 'idle', aFor = null, playing = false;
  function jsonp(url) {
    return new Promise((res, rej) => {
      const cb = 'cb' + Math.random().toString(36).slice(2), s = document.createElement('script');
      const done = () => { clearTimeout(to); delete window[cb]; s.remove(); };
      const to = setTimeout(() => { done(); rej(new Error('timeout')); }, 8000);
      window[cb] = d => { done(); res(d); }; s.onerror = () => { done(); rej(new Error('blocked')); };
      s.src = url + '&callback=' + cb; document.head.appendChild(s);
    });
  }
  async function findPreview(k) {
    if (k in cache) return cache[k];
    const s = SONGS[k], a = s.a.split(/ ft\. | & | y |, /)[0], t = s.t.replace(/\(.*?\)/g, ' ');
    const n = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    let url = null, art = null;
    try {
      const d = await jsonp('https://itunes.apple.com/search?term=' + encodeURIComponent(n(a + ' ' + t)) + '&media=music&entity=song&limit=20&country=' + (H.settings.mix === 'es' ? 'ES' : 'MX'));
      const r = (d && d.results) || [], na = n(a), nt = n(t).split(' ').slice(0, 3).join(' ');
      const ok = x => n(x.artistName || '').includes(na) && n(x.trackName || '').includes(nt) && x.previewUrl;
      const bad = x => /karaoke|tribute|cover|instrumental/i.test((x.trackName || '') + (x.collectionName || ''));
      const pick = r.find(x => ok(x) && !bad(x)) || r.find(ok);
      url = pick ? pick.previewUrl : null;
      art = pick && pick.artworkUrl100 ? pick.artworkUrl100.replace(/\d+x\d+bb/, '600x600bb') : null;
    } catch (e) { url = null; }
    return (cache[k] = {url, art});
  }
  async function prepare(k, autoplay) {
    audio.pause(); playing = false; aFor = k; aState = 'loading'; updAudio();
    const {url} = await findPreview(k);
    if (aFor !== k) return;
    if (url) { audio.src = url; aState = 'ready'; if (autoplay) music('play'); } else aState = 'none';
    if (H.phase === 'turn' && H.card === k && H.settings.timer && !H.deadline && !H.paused && H.remain == null) { H.deadline = Date.now() + H.settings.timer * 1000; save(); render(); }
    updAudio(); broadcast();
  }
  function music(a) {
    if (aState !== 'ready') return;
    if (a === 'replay') { audio.currentTime = 0; a = 'play'; }
    if (a === 'play') audio.play().then(() => { playing = true; updAudio(); broadcast(); }).catch(() => { playing = false; updAudio(); });
    else { audio.pause(); playing = false; updAudio(); broadcast(); }
  }
  audio.addEventListener('ended', () => { playing = false; updAudio(); broadcast(); });
  function updAudio() {
    const d = $('hdisc'); if (!d) return;
    d.classList.toggle('on', playing);
    $('hplay').textContent = playing ? 'Pausa' : '▶ Escuchar';
    $('hplay').disabled = $('hrep').disabled = aState !== 'ready';
    const q = encodeURIComponent(SONGS[H.card].t + ' ' + SONGS[H.card].a);
    $('hstat').innerHTML = aState === 'loading' ? 'Buscando el temazo…' : aState === 'none'
      ? `Esta canción no se puede reproducir aquí. Que alguien que no juegue este turno la abra en <a href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener">Spotify</a> o <a href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">YouTube</a>.`
      : playing ? 'Sonando…' : 'Lista para sonar.';
  }

  /* --- reglas --- */
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fits = (tl, i, y) => { const v = tl.map(k => SONGS[k].y); return i != null && (i === 0 || v[i - 1] <= y) && (i === v.length || v[i] >= y); };
  const insert = (tl, k) => { tl.push(k); tl.sort((a, b) => SONGS[a].y - SONGS[b].y); };
  const ranking = () => [...H.players].sort((a, b) => b.tl.length - a.tl.length || b.f - a.f);
  function refundBets() { for (const pid in H.bets) { const q = P(pid); if (q) q.f++; } H.bets = {}; }

  function startGame() {
    const st = H.settings;
    let pool = SONGS.map((s, i) => ({s, i})).filter(({s}) =>
      (st.mix === 'mx' ? s.g !== 'esx' : st.mix === 'es' ? s.g !== 'mx' : st.mix === 'mxonly' ? s.g === 'mx' : s.g === 'en') &&
      (st.era === 'all' || (st.era === 'old' ? s.y < 1990 : s.y >= 1990))).map(o => o.i);
    if (pool.length < H.players.length * (st.target + 2)) pool = SONGS.map((_, i) => i);
    H.deck = shuffle(pool);
    H.players.forEach(p => { p.tl = [H.deck.pop()]; p.f = 2; });
    H.cur = Math.floor(Math.random() * H.players.length);
    startTurn();
  }
  function startTurn() {
    if (!H.deck.length) { H.phase = 'end'; commit(); return; }
    H.paused = false; H.remain = null; H.card = H.deck.pop(); H.slot = null; H.steals = []; H.bets = {}; H.guess = {title: null, artist: null}; H.tries = {}; H.result = null;
    const opts = [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015];
    H.pivot = opts[Math.floor(Math.random() * opts.length)];
    H.deadline = null;
    H.phase = 'turn'; built = ''; commit(); prepare(H.card, true);
  }
  function reveal(bought) {
    if (H.phase !== 'turn') return;
    const a = active(), s = SONGS[H.card], y = s.y, lines = [], per = {};
    const add = (pid, txt, good) => { (per[pid] = per[pid] || []).push({txt, good}); };
    let won = false;
    if (bought) { insert(a.tl, H.card); lines.push({txt: a.name + ' compra la carta con 3 fichas.', good: true}); add(a.pid, 'Has comprado la carta.', true); won = true; }
    else if (fits(a.tl, H.slot, y)) { insert(a.tl, H.card); lines.push({txt: '¡' + a.name + ' la ha colocado bien!', good: true}); add(a.pid, '¡Bien colocada! Te la quedas.', true); won = true; }
    else {
      lines.push({txt: H.slot == null ? a.name + ' no la colocó a tiempo.' : a.name + ' ha fallado.', good: false}); add(a.pid, 'Fallaste: la carta no entra.', false);
      const thief = [...H.steals].sort((x, z) => x.ts - z.ts).find(st => fits(a.tl, st.slot, y));
      if (thief) { const q = P(thief.pid); insert(q.tl, H.card); lines.push({txt: '¡' + q.name + ' roba la carta!', good: true}); add(q.pid, '¡Robo conseguido! La carta es tuya.', true); won = true; }
    }
    H.steals.forEach(st => { if (!(per[st.pid] || []).some(x => x.good)) add(st.pid, 'Tu robo no salió: pierdes la ficha.', false); });
    const side = y < H.pivot ? 'before' : 'after';
    for (const pid in H.bets) {
      const q = P(pid); if (!q) continue;
      if (H.bets[pid] === side) { q.f = Math.min(MAXF, q.f + 2); add(pid, 'Apuesta ganada: +1 ficha.', true); lines.push({txt: q.name + ' gana su apuesta.', good: true}); }
      else add(pid, 'Apuesta perdida: pierdes la ficha.', false);
    }
    for (const k of ['title', 'artist']) { const q = P(H.guess[k]); if (q) q.f = Math.min(MAXF, q.f + 1); }
    if (H.guess.title) { lines.push({txt: nameOf(H.guess.title) + ' acertó el título (+1 ficha).', good: true}); add(H.guess.title, 'Acertaste el título: +1 ficha.', true); }
    if (H.guess.artist) { lines.push({txt: nameOf(H.guess.artist) + ' acertó el artista (+1 ficha).', good: true}); add(H.guess.artist, 'Acertaste el artista: +1 ficha.', true); }
    H.result = {lines, per, won, art: (cache[H.card] || {}).art || null}; H.phase = 'reveal'; H.deadline = null; built = '';
    commit();
    setTimeout(() => { if (won) { confetti(); beep('good'); } else beep('bad'); }, 700);
  }
  function tools() {
    $('hpause').onclick = () => H.paused ? resume() : pause();
    let armed = false, tmr = null;
    $('hlobby').onclick = e => {
      const b = e.currentTarget;
      if (!armed) { armed = true; b.textContent = '¿Seguro? Pulsa otra vez'; tmr = setTimeout(() => { armed = false; b.textContent = 'Volver a la sala'; }, 4000); return; }
      clearTimeout(tmr); toLobby();
    };
  }
  function pause() {
    if (H.phase !== 'turn' && H.phase !== 'reveal') return;
    H.paused = true;
    if (H.deadline) { H.remain = Math.max(0, H.deadline - Date.now()); H.deadline = null; }
    audio.pause(); playing = false; updAudio(); commit();
  }
  function resume() {
    H.paused = false;
    if (H.remain != null) { H.deadline = Date.now() + H.remain; H.remain = null; }
    commit(); if (H.phase === 'turn') music('play');
  }
  function toLobby() {
    const ov = $('pauseov'); if (ov) ov.remove();
    audio.pause(); playing = false; H.paused = false; H.remain = null; H.deadline = null; H.phase = 'lobby'; built = ''; commit();
  }
  function next() {
    if (H.players.some(p => p.tl.length >= H.settings.target)) { H.phase = 'end'; audio.pause(); playing = false; built = ''; commit(); confetti(); beep('good'); return; }
    H.cur = (H.cur + 1) % H.players.length; startTurn();
  }
  function award(kind, pid) {
    if (H.phase !== 'reveal' || H.guess[kind]) return;
    const q = P(pid); if (!q) return;
    H.guess[kind] = pid; q.f = Math.min(MAXF, q.f + 1);
    H.result.lines.push({txt: q.name + ' acertó ' + (kind === 'title' ? 'el título' : 'el artista') + ' (+1 ficha).', good: true});
    (H.result.per[pid] = H.result.per[pid] || []).push({txt: 'Acertaste ' + (kind === 'title' ? 'el título' : 'el artista') + ': +1 ficha.', good: true});
    beep('coin'); commit();
  }

  /* --- pintado --- */
  const RULES = [
    ['1', 'Entra desde tu móvil', 'Escanea el código QR o abre el enlace y escribe el código de la sala. Cada jugador empieza con una canción descubierta y 2 fichas.'],
    ['2', 'Suena un temazo', 'La música suena en esta pantalla. El jugador del turno coloca la canción en su línea del tiempo desde su móvil: a la IZQUIERDA si crees que es más antigua y a la DERECHA si crees que es más nueva.'],
    ['3', 'Contra el reloj', 'En el modo clásico tienes un tiempo limitado para colocarla y para escribir el título y el artista. Cada acierto de título o artista da 1 ficha. Si se acaba el tiempo, se revela la carta.'],
    ['4', 'Modo fiesta', 'En el modo fiesta todos participan: cualquiera puede adivinar el título y el artista, apostar si es de antes o de después de un año, o robar la carta eligiendo otro hueco.'],
    ['5', 'Revela la carta', 'La carta se da la vuelta y enseña la portada, el año, el título y el artista. Si está bien colocada, te la quedas.'],
    ['6', 'Usa tus fichas', 'Con 1 ficha puedes saltar una canción que no conozcas. En el modo fiesta también sirven para apostar y robar. Máximo 5 fichas. Gana quien junte primero las cartas acordadas.'],
  ];
  function chips() {
    return H.players.map((p, i) => `<div class="chip ${H.phase !== 'lobby' && i === H.cur ? 'on' : ''}"><span class="dot ${p.online ? '' : 'off'}"></span>${esc(p.name)} <span>${p.tl.length}/${H.settings.target}</span>${coins(p.f)}</div>`).join('');
  }
  function tlHTML(a) {
    const out = [];
    for (let i = 0; i <= a.tl.length; i++) {
      if (H.phase === 'turn') {
        const st = H.steals.find(s => s.slot === i);
        if (H.slot === i) out.push(`<div class="card q">?<small>${esc(a.name)}</small></div>`);
        else if (st) out.push(`<div class="card q st">?<small>${esc(nameOf(st.pid))}</small></div>`);
        else out.push('<span class="slot" aria-hidden="true" style="display:flex;align-items:center;justify-content:center">+</span>');
      }
      if (i < a.tl.length) out.push(cardHTML(card(a.tl[i]), H.phase === 'reveal' && a.tl[i] === H.card ? 'new' : ''));
    }
    return out.join('');
  }
  function render() {
    const scr = H.phase === 'lobby' ? 'lobby' : H.phase === 'end' ? 'end' : H.phase + ':' + H.card;
    if (built !== scr) { built = scr; build(); }
    update();
  }
  function build() {
    if (H.phase === 'lobby') {
      root.innerHTML = `<div class="lobby">
        <div class="panel"><h3>Entrad desde el móvil</h3><div class="qr" id="qr"></div><div class="mut">Código de la sala</div><div class="code">${code}</div><div class="url mut">${esc(joinUrl)}</div><p class="small mut" id="net"></p></div>
        <div class="panel"><h3>Jugadores</h3><div class="plist" id="plist"></div><p class="small mut" style="margin-top:12px">Mínimo 2 jugadores, máximo 10. Si alguien entra tarde, se suma con una carta.</p></div>
        <div class="panel"><h3>Partida</h3>
          <label for="sMode">Modo de juego</label><select id="sMode">${[['classic', 'Clásico: por turnos, los demás miran'], ['party', 'Fiesta: todos apuestan, roban y adivinan']].map(([v, l]) => `<option value="${v}" ${v === H.settings.mode ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <label for="sTarget">Cartas para ganar</label><select id="sTarget">${[5, 8, 10, 12].map(n => `<option ${n === H.settings.target ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <label for="sMix">Música</label><select id="sMix">${[['mx', 'Modo México'], ['es', 'Modo España'], ['mxonly', 'Solo artistas mexicanos'], ['en', 'Solo en inglés']].map(([v, l]) => `<option value="${v}" ${v === H.settings.mix ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <label for="sEra">Época</label><select id="sEra">${[['all', 'Todas'], ['old', 'Hasta 1989'], ['new', 'Desde 1990']].map(([v, l]) => `<option value="${v}" ${v === H.settings.era ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <label for="sTimer">Tiempo por turno</label><select id="sTimer">${[[30, '30 segundos'], [40, '40 segundos'], [60, '60 segundos'], [0, 'Sin límite']].map(([v, l]) => `<option value="${v}" ${v === H.settings.timer ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <label for="sGuess">Título y artista</label><select id="sGuess"><option value="1" ${H.settings.guessing ? 'selected' : ''}>Se escriben en el móvil</option><option value="0" ${H.settings.guessing ? '' : 'selected'}>Se dicen en voz alta</option></select>
          <p></p><button class="pri xl wide" id="go">Empezar partida</button></div>
      </div>
      <div class="panel rules"><h2>Cómo se juega</h2><div class="slides" id="slides">${RULES.map(([n, h, p]) => `<div class="slide"><div class="n">${n}</div><div><h3>${h}</h3><p>${p}</p></div></div>`).join('')}</div><div class="dots" id="dots">${RULES.map((_, i) => `<button aria-label="Norma ${i + 1}" data-dot="${i}"></button>`).join('')}</div></div>`;
      try { new QRCode($('qr'), {text: joinUrl, width: 200, height: 200, colorDark: '#22101a', colorLight: '#ffffff'}); } catch (e) { $('qr').textContent = 'QR no disponible: usad el código.'; }
      const sv = (id, k, f) => $(id).addEventListener('change', e => { H.settings[k] = f(e.target.value); save(); broadcast(); });
      sv('sMode', 'mode', String); sv('sTarget', 'target', Number); sv('sMix', 'mix', String); sv('sEra', 'era', String); sv('sTimer', 'timer', Number); sv('sGuess', 'guessing', v => v === '1');
      $('go').onclick = () => { if (actx == null) beep('tick'); startGame(); };
      const sl = $('slides'); let idx = 0;
      const go = i => { idx = (i + RULES.length) % RULES.length; sl.scrollTo({left: sl.clientWidth * idx, behavior: reduce ? 'auto' : 'smooth'}); [...$('dots').children].forEach((b, j) => b.classList.toggle('on', j === idx)); };
      $('dots').onclick = e => { const b = e.target.closest('[data-dot]'); if (b) go(+b.dataset.dot); };
      sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); [...$('dots').children].forEach((b, j) => b.classList.toggle('on', j === i)); idx = i; });
      go(0); clearInterval(window._rulesT); window._rulesT = setInterval(() => { if (H.phase === 'lobby' && $('slides')) go(idx + 1); }, 7000);
      return;
    }
    if (H.phase === 'end') {
      const r = ranking(), top = r.slice(0, 3);
      const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
      root.innerHTML = `<div class="top" id="chips"></div><div class="panel winner"><div class="mut">Ha ganado</div><div class="big">${esc(r[0].name)}</div>
        <div class="podium">${order.map(p => `<div style="height:${p === r[0] ? 190 : p === r[1] ? 150 : 120}px"><span class="lil">${p.tl.length}</span>${esc(p.name)}</div>`).join('')}</div>
        <div class="tl" style="justify-content:center">${r[0].tl.map(k => cardHTML(card(k))).join('')}</div><p></p>
        <div class="row" style="justify-content:center"><button class="pri xl" id="again">Revancha</button><button class="xl" id="lobby">Volver a la sala</button></div></div>`;
      $('again').onclick = startGame;
      $('lobby').onclick = toLobby;
      return;
    }
    const a = active();
    if (H.phase === 'turn') {
      root.innerHTML = `<div class="top"><div class="row" id="chips"></div><div class="row tools"><button id="hpause">Pausar</button><button id="hlobby">Volver a la sala</button><div class="codebox">Sala ${code}</div></div></div>
        <div class="stage"><div class="disc" id="hdisc"><div class="lbl">¿DE QUÉ AÑO?</div></div>
          <div><div class="mut" style="color:#fffc">Turno de</div><h1 class="who">${esc(a.name)}</h1>
          <div class="row ctrls"><button class="pri xl" id="hplay">▶ Escuchar</button><button class="xl" id="hrep">Desde el principio</button><span class="timer" id="htimer"></span></div>
          <p id="hstat"></p></div></div>
        <div class="board"><h3>Línea del tiempo de ${esc(a.name)}</h3><div class="dir"><span>← Más antigua (años menores)</span><span>Más nueva (años mayores) →</span></div><div class="tl" id="htl"></div></div>
        <div class="side"><div class="panel" id="hguess"></div>${H.settings.mode === 'party' ? '<div class="panel" id="hbets"></div>' : ''}<div class="panel"><h3>Revelar</h3><p class="mut" id="hwait"></p><button class="pri xl wide" id="hrev">Revelar carta</button></div></div>`;
      $('hplay').onclick = () => music(playing ? 'pause' : 'play');
      $('hrep').onclick = () => music('replay');
      $('hrev').onclick = () => reveal();
      tools();
      updAudio();
      return;
    }
    // reveal: ventana grande con la carta
    const s = SONGS[H.card], art = H.result.art;
    root.innerHTML = `<div class="top"><div class="row" id="chips"></div><div class="row tools"><button id="hpause">Pausar</button><button id="hlobby">Volver a la sala</button><div class="codebox">Sala ${code}</div></div></div>
      <div class="board"><h3>Línea del tiempo de ${esc(a.name)}</h3><div class="dir"><span>← Más antigua (años menores)</span><span>Más nueva (años mayores) →</span></div><div class="tl" id="htl"></div></div>
      <div class="modal"><div class="mbox">
        <div class="flipwrap"><div class="flip" id="hflip"><div class="face front"><div class="disc" style="--s:min(240px,60vw)"><div class="lbl">TEMAZO</div></div></div>
          <div class="face back">${art ? `<img class="art" src="${esc(art)}" alt="Portada de ${esc(s.t)}">` : ''}<div class="big">${s.y}</div><div class="tt">${esc(s.t)}</div><div class="ar">${esc(s.a)}</div></div></div></div>
        <div class="minfo"><h2>Turno de ${esc(a.name)}</h2><ul class="notes" id="hnotes"></ul><div id="haward"></div>
          <div class="row"><button class="pri xl" id="hnext">Siguiente turno</button><a class="small" style="color:#fff" href="https://open.spotify.com/search/${encodeURIComponent(s.t + ' ' + s.a)}" target="_blank" rel="noopener">Escucharla entera</a></div></div>
      </div></div>`;
    $('hnext').onclick = next;
    tools();
    setTimeout(() => { const f = $('hflip'); if (f) f.classList.add('go'); }, 120);
  }
  function update() {
    if (H.phase === 'lobby') {
      $('plist').innerHTML = H.players.length ? H.players.map(p => `<div class="pl ${p.isNew ? 'pop' : ''}"><span class="dot ${p.online ? '' : 'off'}"></span>${esc(p.name)}</div>`).join('') : '<p class="mut">Esperando jugadores…</p>';
      H.players.forEach(p => delete p.isNew);
      $('go').disabled = H.players.length < 2;
      $('net').textContent = net === 'ok' ? 'Sala abierta. Ya podéis entrar.' : net === 'err' ? 'Problema de conexión. Reintentando…' : 'Abriendo la sala…';
      return;
    }
    H.players.forEach(p => delete p.isNew);
    if ($('chips')) $('chips').innerHTML = chips();
    if ($('hpause')) $('hpause').textContent = H.paused ? 'Reanudar' : 'Pausar';
    let ov = $('pauseov');
    if (H.paused && !ov) { ov = document.createElement('div'); ov.id = 'pauseov'; ov.className = 'modal pause'; ov.innerHTML = '<div class="mbox" style="display:block;text-align:center"><h1>Juego en pausa</h1><p class="sub">La música y el tiempo están parados.</p><button class="pri xl" id="presume">Reanudar</button></div>'; document.body.appendChild(ov); $('presume').onclick = resume; }
    if (!H.paused && ov) ov.remove();
    if (H.phase === 'end') return;
    const a = active();
    $('htl').innerHTML = tlHTML(a);
    if (H.phase === 'turn') {
      const g = H.guess;
      $('hguess').innerHTML = H.settings.guessing
        ? `<h3>¿Qué canción es?</h3><p class="mut">${H.settings.mode === 'classic' ? 'Solo ' + esc(a.name) + ' puede escribirlo en su móvil. El título y el artista dan 1 ficha cada uno.' : 'Escribidlo en el móvil. Si ' + esc(a.name) + ' lo acierta, la ficha es suya aunque lo escriba después; si no, es del primero que acertó.'}</p><div class="guessline">Título: ${g.title ? '<b>¡' + esc(nameOf(g.title)) + ' lo tiene!</b>' : '…'}</div><div class="guessline">Artista: ${g.artist ? '<b>¡' + esc(nameOf(g.artist)) + ' lo tiene!</b>' : '…'}</div>`
        : `<h3>¿Qué canción es?</h3><p class="mut">Decidlo en voz alta. Al revelar podréis dar las fichas a quien acertó.</p>`;
      const nb = Object.keys(H.bets).length;
      if ($('hbets')) $('hbets').innerHTML = `<h3>Apuesta</h3><p style="font-size:20px;font-weight:800">¿Antes o después de ${H.pivot}?</p><p class="mut">${nb ? nb + (nb > 1 ? ' apuestas' : ' apuesta') : 'Nadie ha apostado todavía'}${H.steals.length ? ' · ' + H.steals.length + (H.steals.length > 1 ? ' robos' : ' robo') : ''}</p>`;
      $('hwait').textContent = H.slot == null ? 'Esperando a que ' + a.name + ' coloque la carta desde su móvil.' : a.name + ' ya la ha colocado. Revelad cuando queráis.';
      $('hrev').disabled = H.slot == null;
    } else {
      $('hnotes').innerHTML = H.result.lines.map((l, i) => `<li class="${l.good ? 'good' : 'bad'}" style="animation-delay:${.9 + i * .25}s">${esc(l.txt)}</li>`).join('');
      if (!H.settings.guessing) {
        const opts = kind => H.guess[kind] ? '' : `<div class="row" style="margin:6px 0"><b style="min-width:90px">${kind === 'title' ? 'Título' : 'Artista'}:</b>${H.players.map(p => `<button data-aw="${kind}" data-pid="${esc(p.pid)}">${esc(p.name)}</button>`).join('')}</div>`;
        $('haward').innerHTML = (H.guess.title && H.guess.artist) ? '' : `<p style="font-weight:800">¿Quién lo dijo primero?</p>${opts('title')}${opts('artist')}`;
        $('haward').onclick = e => { const b = e.target.closest('[data-aw]'); if (b) award(b.dataset.aw, b.dataset.pid); };
      }
    }
  }
  setInterval(() => {
    if (H.phase !== 'turn' || !H.deadline) { const t = $('htimer'); if (t) t.textContent = H.paused && H.remain != null ? Math.ceil(H.remain / 1000) + ' s' : ''; return; }
    const left = Math.max(0, Math.ceil((H.deadline - Date.now()) / 1000));
    const t = $('htimer'); if (t) { t.textContent = left + ' s'; t.classList.toggle('low', left <= 5); }
    if (left <= 0) reveal();
  }, 250);

  render(); open();
  if (H.phase === 'turn') prepare(H.card, false);
}

/* ======================= MÓVIL (JUGADOR) ======================= */
function Player(code) {
  const root = $('player'); root.classList.remove('hide');
  const PK = 'temazos-pid' + (qs.get('yo') || ''); let pid = store.get(PK); if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 12); store.set(PK, pid); }
  let name = store.get('temazos-name') || '';
  let peer = null, conn = null, V = null, status = 'form', lastPhase = '', lastKey = '', endAt = null;
  setInterval(() => { const t = $('ptimer'); if (!t) return; if (!endAt || !V || V.phase !== 'turn') { t.textContent = ''; return; } const l = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)); t.textContent = l + ' s'; t.classList.toggle('low', l <= 5); }, 250);
  code = (code || '').toUpperCase();

  function form(msg) {
    status = 'form';
    root.innerHTML = `<div class="ph"><div class="panel"><h2>Unirse a la partida</h2>
      <form id="pf"><label for="pc">Código de la sala</label><input id="pc" maxlength="4" value="${esc(code)}" autocomplete="off" style="text-transform:uppercase;font-weight:800;letter-spacing:3px">
      <label for="pn">Tu nombre</label><input id="pn" maxlength="16" value="${esc(name)}" autocomplete="nickname" placeholder="Por ejemplo, Tía Lupe">
      <p class="fbk no">${esc(msg || '')}</p><button class="pri xl wide" type="submit">Entrar</button></form></div></div>`;
    $('pf').onsubmit = e => {
      e.preventDefault();
      code = $('pc').value.trim().toUpperCase(); name = $('pn').value.trim().slice(0, 16);
      if (code.length !== 4 || !name) { form('Escribe el código de 4 letras y tu nombre.'); return; }
      store.set('temazos-name', name); history.replaceState(null, '', '?sala=' + code); connect();
    };
  }
  function wait(msg) { root.innerHTML = `<div class="ph"><div class="panel" style="text-align:center"><div class="disc spin-slow" style="--s:120px;margin:0 auto 14px"></div><h2>${esc(msg)}</h2></div></div>`; }
  function connect() {
    status = 'connecting'; wait('Conectando con la sala ' + code + '…');
    if (!window.Peer) { form('No se pudo cargar el juego. Revisa la conexión.'); return; }
    if (!peer || peer.destroyed) {
      peer = new Peer({debug: 1});
      peer.on('open', dial);
      peer.on('error', e => {
        if (e.type === 'peer-unavailable') { if (V) setTimeout(dial, 2500); else form('No encuentro la sala ' + code + '. ¿Está abierta en el ordenador?'); }
        else if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(e.type)) { setTimeout(() => { try { peer.reconnect(); } catch (x) {} }, 2500); }
      });
      peer.on('disconnected', () => setTimeout(() => { try { peer.reconnect(); } catch (x) {} }, 2000));
    } else if (peer.open) dial();
  }
  function dial() {
    try { if (conn) conn.close(); } catch (e) {}
    conn = peer.connect(PREFIX + code, {reliable: true, serialization: 'json'});
    conn.on('open', () => { status = 'in'; conn.send({t: 'hello', pid, name}); });
    conn.on('data', d => {
      if (d.t === 'state') { V = d.v; draw(); }
      else if (d.t === 'guessRes') { const f = $('gfb'); if (f) { f.className = 'fbk ' + (d.ok ? 'ok' : 'no'); f.textContent = d.ok ? '¡Correcto! Has acertado ' + d.what.join(' y ') + '.' + (d.pending ? ' Si ' + d.act + ' no lo acierta antes de revelar, la ficha es tuya.' : '') : 'No es eso. ¡Prueba otra vez!'; } if (d.ok) { beep('coin'); confetti(); } else beep('bad'); if (d.ok) $('gin').value = ''; }
      else if (d.t === 'full') form('La sala está llena.');
    });
    conn.on('close', () => { if (status === 'in') { status = 'lost'; wait('Reconectando…'); setTimeout(connect, 1500); } });
  }
  const sendA = o => { try { conn && conn.open && conn.send(o); } catch (e) {} };

  function draw() {
    const v = V, me = v.me;
    endAt = v.left != null ? Date.now() + v.left : null;
    const head = `<div class="head"><span class="lil">Sala ${esc(v.code)} <span class="timer" id="ptimer"></span></span><span class="me">${esc(me.name)} · ${me.tl.length}/${v.target} ${coins(me.f)}</span></div>`;
    // guardar lo que se está escribiendo
    const gin = $('gin'), typed = gin ? gin.value : '', focused = document.activeElement === gin, fb = $('gfb') ? $('gfb').outerHTML : '';
    const key = v.phase + ':' + (v.active ? v.active.name : '') + ':' + (v.result ? v.result.card.t : '');
    let h = '';
    if (v.paused) {
      h = `<div class="panel" style="text-align:center"><h2>Juego en pausa</h2><p>Espera a que se reanude en el ordenador.</p></div>`;
    } else if (v.phase === 'lobby') {
      h = `<div class="panel"><h2>¡Estás dentro!</h2><p>Esperando a que empiece la partida en el ordenador.</p>
        <div class="plist">${v.players.map(p => `<div class="pl"><span class="dot ${p.online ? '' : 'off'}"></span>${esc(p.name)}</div>`).join('')}</div></div>
        <div class="panel"><h3>En resumen</h3><ol style="padding-left:20px;margin:8px 0 0">
        <li>En tu turno, coloca la canción en tu línea del tiempo: a la <b>izquierda</b> si crees que es más antigua y a la <b>derecha</b> si es más nueva.</li>
        ${v.mode === 'classic' ? '<li>Tienes tiempo limitado. Escribe también el título y el artista: cada acierto da 1 ficha.</li><li>Cuando no es tu turno, mira la pantalla y escucha.</li>' : '<li>Todos pueden escribir el título y el artista: el primero que acierta gana ficha.</li><li>Si no es tu turno, apuesta si es de antes o de después del año que salga, o intenta robar la carta.</li>'}
        <li>Gana quien junte primero ${v.target} cartas.</li></ol></div>`;
    } else if (v.phase === 'end') {
      h = `<div class="panel" style="text-align:center"><div class="mut">Ha ganado</div><div class="big">${esc(v.ranking[0].name)}</div>${v.ranking.map((p, i) => `<p><b>${i + 1}.</b> ${esc(p.name)}: ${p.n} cartas</p>`).join('')}<p class="mut">Mira la pantalla para la revancha.</p></div>`;
    } else if (v.phase === 'reveal') {
      const r = v.result;
      h = `<div class="panel" style="text-align:center">${r.art ? `<img class="part" src="${esc(r.art)}" alt="Portada de ${esc(r.card.t)}">` : ''}<div class="big">${r.card.y}</div><h3>${esc(r.card.t)}</h3><p class="mut">${esc(r.card.a)}</p>
        <ul class="notes" style="text-align:left">${(r.mine.length ? r.mine : [{txt: 'Este turno no ganas ni pierdes nada.', good: true}]).map(l => `<li class="${l.good ? 'good' : 'bad'}">${esc(l.txt)}</li>`).join('')}</ul><p class="mut">Mira la pantalla.</p></div>
        ${tlPanel('Tu línea del tiempo', me.tl, null)}`;
    } else if (v.isActive) {
      const placed = v.slot != null, locked = v.steals.length > 0;
      h = `<div class="panel"><h2>¡Te toca!</h2><p>${placed ? (locked ? 'Alguien intenta robar: ya no puedes moverla.' : 'Puedes cambiar de hueco o pulsar Revelar.') : 'Toca un hueco: a la <b>izquierda</b> si crees que es <b>más antigua</b>, a la <b>derecha</b> si es <b>más nueva</b>.'}</p>
          <div class="mcs"><button data-m="play">▶</button><button data-m="pause">Pausa</button><button data-m="replay">Repetir</button></div></div>
        ${tlPanel('Tu línea del tiempo', me.tl, locked ? 'none' : 'place')}
        <div class="panel"><div class="row"><button class="pri xl" id="prev" ${placed ? '' : 'disabled'}>Revelar carta</button>
          <button id="pskip" ${me.f >= 1 && !placed ? '' : 'disabled'}>Saltar canción (1 ficha)</button></div></div>`;
    } else if (v.mode === 'classic') {
      h = `<div class="panel"><h2>Turno de ${esc(v.active.name)}</h2><p>Mira la pantalla y escucha. ${v.slot == null ? 'Está pensando dónde colocarla…' : 'Ya la ha colocado.'}</p></div>
        ${tlPanel('Tu línea del tiempo', me.tl, null)}`;
    } else {
      const a = v.active, my = v.steals.find(s => s.mine);
      h = `<div class="panel"><h2>Turno de ${esc(a.name)}</h2><p class="mut">${v.slot == null ? 'Está pensando dónde colocarla…' : 'Ya la ha colocado.'}</p></div>
        <div class="panel"><h3>Apuesta 1 ficha</h3><p>¿La canción es de antes o de después de <b>${v.pivot}</b>?</p>
          <div class="bets"><button data-bet="before" class="${v.myBet === 'before' ? 'sel' : ''}" ${v.myBet || me.f < 1 ? 'disabled' : ''}>Antes de ${v.pivot}</button><button data-bet="after" class="${v.myBet === 'after' ? 'sel' : ''}" ${v.myBet || me.f < 1 ? 'disabled' : ''}>${v.pivot} o después</button></div>
          <p class="small mut" style="margin-top:8px">${v.myBet ? 'Apuesta hecha. Si aciertas, recuperas tu ficha y ganas otra.' : me.f < 1 ? 'No te quedan fichas.' : 'Si aciertas, ganas 1 ficha; si fallas, la pierdes.'}</p></div>
        ${tlPanel('¿Robar? Línea de ' + a.name, a.tl, v.slot != null && !my && me.f >= 1 ? 'steal' : 'none')}
        <p class="small" style="margin:-6px 0 14px">${my ? 'Has intentado robar en el hueco marcado. Si ' + esc(a.name) + ' falla y tú aciertas, la carta es tuya.' : v.slot == null ? 'Cuando la coloque, podrás robar tocando otro hueco (1 ficha).' : me.f < 1 ? 'Necesitas 1 ficha para robar.' : 'Toca un + distinto si crees que se ha equivocado (1 ficha).'}</p>`;
    }
    if (!v.paused && v.phase === 'turn' && v.guessing && (v.mode === 'party' || v.isActive)) {
      const g = v.guess, done = v.isActive ? g.titleAct && g.artistAct : g.title && g.artist;
      h += `<div class="panel"><h3>¿Qué canción es?</h3><p class="small mut">Título: ${g.title ? '<b>lo acertó ' + esc(g.title) + '</b>' : 'sin acertar'} · Artista: ${g.artist ? '<b>lo acertó ' + esc(g.artist) + '</b>' : 'sin acertar'}</p>
        ${done ? '<p>¡Ya está todo acertado!</p>' : `<form class="guess" id="gform"><input id="gin" maxlength="80" autocomplete="off" placeholder="Título o artista" aria-label="Título o artista"><button class="alt" type="submit">Enviar</button></form><div id="gfb" class="fbk"></div>`}</div>`;
    }
    root.innerHTML = `<div class="ph">${head}${h}</div>`;
    const ni = $('gin');
    if (ni && key === lastKey) { ni.value = typed; if (fb) $('gfb').outerHTML = fb; if (focused) ni.focus(); }
    if (key !== lastKey && v.phase === 'turn' && lastPhase !== 'turn' || (key !== lastKey && v.isActive && v.phase === 'turn')) { if (v.isActive) beep('tick'); }
    if (v.phase === 'reveal' && lastPhase !== 'reveal') { if (v.result.mine.some(l => l.good)) { beep('good'); confetti(); } else if (v.result.mine.length) beep('bad'); }
    lastKey = key; lastPhase = v.phase;
  }
  function tlPanel(title, tl, mode) {
    const out = [], v = V;
    for (let i = 0; i <= tl.length; i++) {
      if (v.phase === 'turn' && mode !== null) {
        const st = v.steals.find(s => s.slot === i);
        if (v.slot === i) out.push(`<div class="card q">?<small>${v.isActive ? 'Aquí' : esc(v.active.name)}</small></div>`);
        else if (st) out.push(`<div class="card q st">?<small>${esc(st.name)}</small></div>`);
        else if (mode === 'place' || mode === 'steal') { const lb = i === 0 ? 'Antes de ' + tl[0].y : i === tl.length ? 'Después de ' + tl[i - 1].y : 'Entre ' + tl[i - 1].y + ' y ' + tl[i].y; out.push(`<button class="slot" data-${mode}="${i}" aria-label="${lb}"><b>+</b><span>${lb}</span></button>`); }
        else out.push('<span class="gap"></span>');
      }
      if (i < tl.length) out.push(cardHTML(tl[i]));
    }
    return `<div class="panel"><h3>${esc(title)}</h3><div class="dir"><span>← Más antigua</span><span>Más nueva →</span></div><div class="tl">${out.join('')}</div></div>`;
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.m) sendA({t: 'music', a: b.dataset.m});
    else if (b.dataset.place != null) sendA({t: 'place', slot: +b.dataset.place});
    else if (b.dataset.steal != null) { sendA({t: 'steal', slot: +b.dataset.steal}); }
    else if (b.dataset.bet) sendA({t: 'bet', side: b.dataset.bet});
    else if (b.id === 'prev') sendA({t: 'reveal'});
    else if (b.id === 'pskip') sendA({t: 'skip'});
  });
  root.addEventListener('submit', e => {
    if (e.target.id !== 'gform') return;
    e.preventDefault(); const v = $('gin').value.trim(); if (v) sendA({t: 'guess', text: v});
  });

  if (code.length === 4 && name) connect(); else form();
}

/* ---------- arranque ---------- */
const h = qs.get('host'), s = qs.get('sala');
if (h && /^[A-Z]{4}$/i.test(h)) Host(h.toUpperCase());
else if (s !== null) Player(s);
else Home();
}
