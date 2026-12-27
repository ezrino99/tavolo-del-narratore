// Scheda "Mappa": disegno, movimento delle pedine e nebbia.
const T = 16;
const SIGHT = 5;
const currentMap = c => (typeof areaOf === 'function' ? areaOf(c ?? hero()) : null);
const myChars = () => (Net.role === 'guest' ? state.chars.filter(c => mine.has(c.id)) : state.chars);
const startOf = (m, c) => {
  const i = state.chars.indexOf(c), p = m.places[0];
  return { x: p.x + [0, 1, -1, 0][i % 4], y: p.y + [0, 0, 0, 1][i % 4] };
};
let posOf = (m, c) => (c.pos?.map === m.id ? { x: c.pos.x, y: c.pos.y } : startOf(m, c));
const HERO_COLORS = [['#d9483b', '#7a4a2b'], ['#4d7bd9', '#f2c14e'], ['#4fae5a', '#14101a'], ['#9b6fe0', '#f4f0e6']];
const heroes = HERO_COLORS.map(([body, hair]) => spriteCanvas(SPRITES.hero, 1, { T: body, H: hair }));

function mapView() {
  const m = currentMap();
  const narrator = Net.role !== 'guest';
  const c = activeChar();
  const movers = myChars();
  const form = narrator ? `<div class="panel"><h2>Descrivi il mondo</h2>
    <label>Luoghi, natura e posizioni (nord, sud, est, ovest, centro)
      <textarea id="mapText" placeholder="Un villaggio di Borgoverde al centro, una grande foresta a ovest, montagne a nord con un castello di Nerafonte, il mare a sud e un fiume">${esc(gm.mapText)}</textarea></label>
    <div class="row"><label>Stile<select id="mapGenre">
      <option value="fantasy">Terre fantasy</option><option value="detective" ${(m?.genre || c?.genre) === 'detective' ? 'selected' : ''}>Città investigativa</option></select></label>
      <label class="check"><input type="checkbox" id="mapFog" ${m?.fog === false ? '' : 'checked'}> Nebbia sulle zone inesplorate</label>
      <button class="primary" data-act="mapgen">${m ? 'Crea di nuovo' : 'Crea la mappa'}</button></div>
    <p class="muted">La descrizione resta a te: ai giocatori arriva solo la mappa.</p></div>` : '';
  if (!m) return form + (narrator ? '' : '<div class="panel"><p>Il narratore non ha ancora creato la mappa.</p></div>');
  return `${form}<div class="panel"><h2>Il mondo</h2>
    <div class="row">${movers.map(x => `<button class="${x.id === c?.id ? 'on' : ''}" data-act="select" data-id="${x.id}">${esc(x.name || 'Senza nome')}</button>`).join('') || '<span class="muted">Crea un personaggio per esplorare.</span>'}</div>
    <div class="map-frame"><canvas id="map" width="${m.w * T}" height="${m.h * T}" aria-label="Mappa del mondo"></canvas></div>
    <p id="where" class="where"></p>
    <div class="dpad"><button data-move="0,-1">▲</button><button data-move="-1,0">◀</button><button data-move="0,1">▼</button><button data-move="1,0">▶</button></div>
    <p class="muted">Clicca un punto per camminarci, oppure usa le frecce o WASD.</p></div>`;
}

Object.assign(actions, {
  mapgen: () => {
    const text = $('#mapText').value.trim();
    if (!text) return alert('Scrivi qualche riga sul mondo.'), false;
    if (currentMap() && !confirm('Sostituire la mappa attuale?')) return false;
    gm.mapText = text; saveGm();
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const m = MapGen.generate(text, $('#mapGenre').value, seed);
    stopWalk();
    state.journal.maps = [{ id: uid(), fog: $('#mapFog').checked, ...m }];
  }
});

/* ---------- Movimento ---------- */
let walking = null;
const stopWalk = () => { clearInterval(walking); walking = null; };
const bits = (m, c) => (c.seen?.startsWith(m.id + ':') ? c.seen.slice(m.id.length + 1) : '0'.repeat(m.w * m.h));

function reveal(m, c, p) {
  const b = [...bits(m, c)];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (Math.hypot(x - p.x, y - p.y) <= SIGHT) b[y * m.w + x] = '1';
  c.seen = `${m.id}:${b.join('')}`;
}

function stepTo(c, p) {
  const m = currentMap(c);
  if (!m || MapGen.BLOCKED.includes(m.tiles[p.y * m.w + p.x] || 'w') || p.x < 0 || p.x >= m.w) return false;
  if (!m.inner) reveal(m, c, posOf(m, c));
  c.pos = { map: m.id, ...p };
  if (!m.inner) reveal(m, c, p);
  save();
  if (m.places.some(q => q.x === p.x && q.y === p.y)) [523, 784].forEach((f, i) => beep(f, i * 0.09, 0.15));
  else beep(90, 0, 0.03);
  return true;
}

function walk(target) {
  const m = currentMap(), c = myChars().find(x => x.id === activeChar()?.id) || myChars()[0];
  if (!m || !c) return;
  stopWalk();
  const id = c.id;
  const steps = MapGen.path(m, posOf(m, c), target);
  walking = setInterval(() => {
    const who = state.chars.find(x => x.id === id), next = steps.shift();
    if (!next || !who || currentMap(who)?.id !== m.id || !stepTo(who, next)) stopWalk();
  }, 110);
}

function nudge(dx, dy) {
  const m = currentMap(), c = myChars().find(x => x.id === activeChar()?.id) || myChars()[0];
  if (!m || !c) return;
  stopWalk();
  const p = posOf(m, c);
  stepTo(c, { x: p.x + dx, y: p.y + dy });
}

const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
addEventListener('keydown', e => {
  if (view !== 'map' || draft || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = KEYS[e.key] || KEYS[e.key.toLowerCase()];
  if (k) { e.preventDefault(); nudge(...k); }
});
addEventListener('click', e => {
  const pad = e.target.closest('[data-move]');
  if (pad) return nudge(...pad.dataset.move.split(',').map(Number));
  if (e.target.id !== 'map' || (typeof painting !== 'undefined' && painting)) return;
  const m = currentMap(), r = e.target.getBoundingClientRect();
  walk({ x: Math.floor((e.clientX - r.left) / r.width * m.w), y: Math.floor((e.clientY - r.top) / r.height * m.h) });
});

/* ---------- Disegno ---------- */
const GROUND = { g: '#5a9e47', f: '#4a8a3c', m: '#6e6258', w: '#2f6fb0', s: '#d9bd77', p: '#4d6648', n: '#dfe9ee', r: '#b08d5b', b: '#8a5a32', c: '#2a2f3a', k: '#4a4f58', t: '#3f7d46', l: '#c8431f' };
const noise = (x, y, n) => (((x * 73856093) ^ (y * 19349663) ^ (n * 83492791)) >>> 0) % 13;

function drawTile(g, t, x, y, frame) {
  const X = x * T, Y = y * T;
  const r = (dx, dy, w, h, color) => { g.fillStyle = color; g.fillRect(X + dx, Y + dy, w, h); };
  r(0, 0, T, T, GROUND[t] || GROUND.g);
  for (let i = 0; i < 4; i++) r(noise(x, y, i), noise(y, x, i + 7), 2, 2, '#ffffff14');
  if (t === 'f' || t === 't') { r(7, 10, 2, 5, '#5b3a1e'); r(3, 5, 10, 6, '#2c6131'); r(5, 2, 6, 4, '#37783a'); r(6, 3, 2, 2, '#66a94d'); }
  if (t === 'm') { r(2, 11, 12, 4, '#564b43'); r(4, 7, 8, 4, '#8a7d70'); r(6, 3, 4, 4, '#a2958a'); r(6, 3, 4, 2, '#eef2f4'); }
  if (t === 'w' || t === 'l') { const o = (frame + noise(x, y, 1)) % 8; r(o, 4, 4, 1, t === 'w' ? '#8fc4ee' : '#ffc14e'); r((o + 7) % 11, 11, 4, 1, t === 'w' ? '#6aa8dc' : '#ff8a30'); }
  if (t === 'p') { r(2, 9, 7, 3, '#35503f'); r(11, 3, 1, 5, '#9db56a'); r(13, 5, 1, 4, '#9db56a'); }
  if (t === 'b') { for (let i = 1; i < T; i += 4) r(0, i, T, 1, '#4f3019'); r(0, 0, 2, T, '#c08a52'); r(14, 0, 2, T, '#c08a52'); }
  if (t === 'c') { r(1, 1, 14, 14, '#394152'); for (let i = 0; i < 4; i++) r(3 + (i % 2) * 7, 3 + (i > 1) * 6, 3, 3, noise(x, y, i + 3) > 8 ? '#f2c14e' : '#1b2029'); }
  if (t === 'o') { r(0, 0, T, T, '#8a6a48'); r(0, 0, T, 1, '#6b5036'); r(noise(x, y, 2), 0, 1, T, '#6b503655'); }
  if (t === 'x') { r(0, 0, T, T, '#4b4652'); r(0, 7, T, 1, '#2c2833'); r(y % 2 ? 4 : 11, 0, 1, 7, '#2c2833'); r(y % 2 ? 11 : 4, 8, 1, 8, '#2c2833'); }
  if (t === 'D') { r(0, 0, T, T, '#8a6a48'); r(3, 0, 10, T, '#5b3a1e'); r(10, 8, 2, 2, '#f2c14e'); }
  if (t === 'u') { r(0, 0, T, T, '#8a6a48'); r(2, 4, 12, 9, '#5b3a1e'); r(2, 4, 12, 3, '#a9762a'); }
  if (t === 'h') { r(0, 0, T, T, '#8a6a48'); r(2, 5, 12, 9, '#7a4a2b'); r(2, 5, 12, 3, '#c9872f'); r(7, 8, 2, 3, '#f2c14e'); }
  if (t === 'k' && noise(x, y, 9) > 9) r(7, 6, 2, 4, '#d9d9a0');
}

function drawPlace(g, p) {
  const X = p.x * T - 8, Y = p.y * T - 14;
  const r = (dx, dy, w, h, color) => { g.fillStyle = color; g.fillRect(X + dx, Y + dy, w, h); };
  const house = (dx, roof, wall) => { r(dx + 2, 14, 12, 10, wall); r(dx, 11, 16, 4, roof); r(dx + 3, 8, 10, 3, roof); r(dx + 6, 18, 4, 6, '#3a2416'); r(dx + 3, 17, 3, 3, '#ffe08a'); };
  if (p.kind === 'castle' || p.kind === 'tower') {
    r(8, 6, 16, 22, '#a9a9b5'); r(8, 2, 4, 5, '#a9a9b5'); r(14, 2, 4, 5, '#a9a9b5'); r(20, 2, 4, 5, '#a9a9b5');
    if (p.kind === 'castle') { r(2, 12, 8, 16, '#8d8d9a'); r(22, 12, 8, 16, '#8d8d9a'); r(1, 9, 10, 3, '#b23b32'); r(21, 9, 10, 3, '#b23b32'); }
    r(13, 20, 6, 8, '#2b1b10'); r(14, 11, 4, 5, '#2b2b3a'); r(15, -5, 1, 7, '#3a2416'); r(16, -5, 7, 4, '#d9483b');
  } else if (p.kind === 'village' || p.kind === 'town') {
    house(-4, '#b23b32', '#e8d3a8'); house(18, '#3f5fa8', '#e8d3a8'); house(7, '#8a4a2a', '#f2e2bd');
  } else if (p.kind === 'ruins') {
    r(4, 14, 5, 14, '#9a9a8c'); r(14, 20, 5, 8, '#9a9a8c'); r(23, 11, 5, 17, '#9a9a8c'); r(4, 12, 12, 3, '#b8b8a8');
  } else if (p.kind === 'cave') {
    r(4, 14, 24, 14, '#6e6258'); r(8, 10, 16, 5, '#6e6258'); r(11, 18, 10, 10, '#120d0a');
  } else if (p.kind === 'grave') {
    [[5, 14], [15, 19], [23, 13]].forEach(([x, y]) => { r(x, y, 6, 9, '#b9bec6'); r(x + 2, y + 2, 2, 5, '#4a4f58'); r(x + 1, y + 3, 4, 1, '#4a4f58'); });
  } else if (p.kind === 'port') {
    r(2, 22, 28, 4, '#8a5a32'); r(15, 4, 2, 18, '#3a2416'); r(17, 6, 10, 10, '#f4f0e6'); r(5, 24, 3, 6, '#4f3019'); r(25, 24, 3, 6, '#4f3019');
  } else {
    const look = { temple: ['#d9c36a', '#f4f0e6'], tavern: ['#8a4a2a', '#e0a860'], police: ['#2f55a8', '#c9d3df'], hospital: ['#d9483b', '#f4f0e6'], villa: ['#5d3f99', '#e8d3a8'], warehouse: ['#555b66', '#8d8d9a'], station: ['#2c6131', '#d9bd77'], hotel: ['#a9762a', '#f2e2bd'], library: ['#7a2f4a', '#e8d3a8'], bank: ['#3d7a6a', '#dfe9ee'] }[p.kind] || ['#8a4a2a', '#e8d3a8'];
    house(8, ...look);
  }
}

const shown = new Map(); // posizione disegnata, per il movimento fluido

// Sugli schermi piccoli la mappa è ingrandita: la vista segue il personaggio.
let followed = '';
function follow(canvas, m, c) {
  const frame = canvas.parentElement, p = posOf(m, c), k = `${m.id} ${c.id} ${p.x} ${p.y} ${canvas.clientWidth}`;
  if (k === followed && frame.dataset.followed) return;
  followed = k; frame.dataset.followed = '1';
  const unit = canvas.clientWidth / m.w;
  frame.scrollTo({ left: (p.x + 0.5) * unit - frame.clientWidth / 2, top: (p.y + 0.5) * unit - frame.clientHeight / 2 });
}

function drawMap(time) {
  requestAnimationFrame(drawMap);
  const canvas = document.getElementById('map'), m = currentMap();
  if (!canvas || !m) return;
  const g = canvas.getContext('2d'), frame = Math.floor(time / 220);
  if (typeof areaNow !== 'undefined') areaNow = m.inner ? m : null;
  if (canvas.width !== m.w * T || canvas.height !== m.h * T) { canvas.width = m.w * T; canvas.height = m.h * T; }
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) drawTile(g, m.tiles[y * m.w + x], x, y, frame);
  if (!m.inner) m.places.forEach(p => drawPlace(g, p));

  let fog = null;
  if (m.fog && !(typeof painting !== 'undefined' && painting)) {
    fog = new Uint8Array(m.w * m.h);
    for (const c of state.chars) {
      const b = bits(m, c), p = posOf(m, c);
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (b[y * m.w + x] === '1' || Math.hypot(x - p.x, y - p.y) <= SIGHT) fog[y * m.w + x] = 1;
    }
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (!fog[y * m.w + x]) {
      // il narratore vede attraverso la nebbia
      g.fillStyle = Net.role === 'host' ? '#0b081099' : '#0b0810';
      g.fillRect(x * T, y * T, T, T);
    }
  }
  const seen = p => !fog || Net.role === 'host' || fog[p.y * m.w + p.x];

  g.font = '14px VT323, monospace'; g.textAlign = 'center';
  for (const p of m.inner ? [] : m.places.filter(seen)) {
    const w = g.measureText(p.name).width + 8, x = Math.max(w / 2, Math.min(m.w * T - w / 2, p.x * T + 8));
    g.fillStyle = '#14101ad0'; g.fillRect(x - w / 2, p.y * T + 17, w, 13);
    g.fillStyle = '#ffe9b0'; g.fillText(p.name, x, p.y * T + 27);
  }

  state.chars.forEach((c, i) => {
    if (currentMap(c)?.id !== m.id) return;
    const p = posOf(m, c), key = m.id + c.id;
    const s = shown.get(key) || { ...p };
    s.x += (p.x - s.x) * 0.25; s.y += (p.y - s.y) * 0.25;
    shown.set(key, s);
    const bob = Math.abs(p.x - s.x) + Math.abs(p.y - s.y) > 0.05 ? frame % 2 : 0;
    g.fillStyle = '#0006'; g.fillRect(s.x * T + 3, s.y * T + 13, 10, 3);
    g.drawImage(heroes[i % 4], s.x * T + 2, s.y * T + 2 - bob);
    if (c.pet && SPRITES[c.pet]) g.drawImage(spriteCanvas(SPRITES[c.pet][frame % 2], 1), s.x * T - 9 + (p.x - s.x) * -10, s.y * T + 5 + (p.y - s.y) * -10);
    if (c.id === activeChar()?.id) { g.fillStyle = '#ffe9b0'; const a = s.y * T - 5 + (frame % 4 > 1); g.fillRect(s.x * T + 5, a, 6, 2); g.fillRect(s.x * T + 7, a + 2, 2, 2); }
  });

  for (const n of ents('npc')) if (n.pos?.map === m.id && (!fog || Net.role === 'host' || fog[n.pos.y * m.w + n.pos.x])) g.drawImage(face(n.look || {}), n.pos.x * T, n.pos.y * T - 2);

  if (typeof drawExtras === 'function') drawExtras(g, m);

  const c = hero(), where = document.getElementById('where');
  if (c && where) {
    follow(canvas, m, c);
    const p = posOf(m, c), here = m.places.find(q => Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1);
    const text = m.inner ? `${c.name || 'Senza nome'} è in: ${m.title}` : here ? `${c.name || 'Senza nome'} è a: ${here.name}` : `${c.name || 'Senza nome'} è in viaggio…`;
    if (where.textContent !== text) where.textContent = text;
  }
}
requestAnimationFrame(drawMap);
