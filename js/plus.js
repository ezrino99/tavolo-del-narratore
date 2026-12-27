// Gruppo (chat, reazioni, scambi, rifugio), lettere ed enigmi, mondo vivo,
// voce, lanterna, editor della mappa, mostri, avventure pronte e annulla.
const clue = v => String(v).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const vault = () => { const x = secrets(); x.letters ||= []; x.puzzles ||= {}; x.monsters ||= []; return x; };
const pref = k => localStorage.getItem('tavolo-' + k) === 'si';
const setPref = (k, v) => localStorage.setItem('tavolo-' + k, v ? 'si' : 'no');

/* ---------- Reazioni, chat, scambi ---------- */
const EMOTES = {
  cuore: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  esclamazione: ['..yy..', '..yy..', '..yy..', '..yy..', '......', '..yy..'],
  domanda: ['.cccc.', 'c....c', '....c.', '..cc..', '......', '..cc..'],
  risata: ['.yyyyy.', 'ykyyyky', 'yyyyyyy', 'ykkkkky', 'yykkkyy', '.yyyyy.'],
  teschio: ['.wwwww.', 'wkkwkkw', 'wwwwwww', '.wwkww.', '.wkwkw.'],
  stella: ['...y...', '..yyy..', 'yyyyyyy', '.yyyyy.', '.yy.yy.', '.y...y.']
};
const emoteCache = {};
const emote = k => (emoteCache[k] ||= spriteCanvas(EMOTES[k] || EMOTES.cuore, 2));

/* ---------- Rifugio e fazioni ---------- */
const FURNITURE = {
  letto: [30, ['kkkkkkkkkk', 'kwwkrrrrrk', 'kwwkrrrrrk', 'kkkkkkkkkk', 'b........b']],
  fuoco: [20, ['....o.....', '...ooo....', '..oyyoo...', '.ooyyyoo..', 'bbbbbbbbb.']],
  tavolo: [15, ['..........', 'bbbbbbbbbb', 'bYYYYYYYYb', '.b......b.', '.b......b.']],
  baule: [25, ['..........', '.bbbbbbbb.', '.byyyyyyb.', '.bbbkkbbb.', '.bbbbbbbb.']],
  pianta: [8, ['..gg.gg...', '.gGgggGg..', '..ggGgg...', '...bbb....', '...bbb....']],
  lampada: [12, ['..yyyyy...', '.yyyyyyy..', '....k.....', '....k.....', '..kkkkk...']],
  tappeto: [10, ['..........', 'pPpPpPpPpP', 'PpPpPpPpPp', 'pPpPpPpPpP', '..........']],
  bacheca: [18, ['bbbbbbbbbb', 'bYwYYrYYYb', 'bYYYrYwYYb', 'bYwYYYYrYb', 'bbbbbbbbbb']],
  trofeo: [50, ['.y.yyy.y..', '.yyyyyyy..', '...yyy....', '....y.....', '..YYYYY...']]
};
const FACTIONS = { fantasy: ['La Corona', 'Gilda dei mercanti', 'Circolo del bosco'], detective: ['Questura', 'Stampa', 'Malavita'] };
const factionId = name => 'rep_' + clue(name);
const standing = name => (name ? Number(ent(factionId(name))?.value) || 0 : 0);
function shiftStanding(name, d) {
  if (!name) return;
  put({ id: factionId(name), kind: 'rep', name, value: Math.max(-5, Math.min(5, standing(name) + d)) });
}

let furnishing = '';
function groupView() {
  const c = hero();
  const chat = ents('chat').slice(-40).map(m => `<div class="entry note"><b>${esc(m.who)}</b>: ${esc(m.text)}</div>`).join('') || '<p class="muted">Nessun messaggio.</p>';
  const others = state.chars.filter(x => x.id !== c?.id);
  const trade = c && others.length ? `<div class="row"><label>A chi<select id="giftTo">${others.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
    <label>Oggetto<select id="giftItem"><option value="">Nessuno</option>${(c.items || []).filter(i => !i.equipped).map(i => `<option value="${esc(i.id)}">${esc(i.name)} ×${Number(i.qty)}</option>`).join('')}</select></label>
    <label>Monete<input id="giftCoins" type="number" min="0" placeholder="0"></label><button data-act="give">Consegna</button></div>` : '<p class="muted">Servono almeno due personaggi.</p>';
  const factions = FACTIONS[urbanGame(c) ? 'detective' : 'fantasy'].map(f => `<div class="row"><span>${esc(f)}: <b class="${standing(f) > 0 ? 'success' : standing(f) < 0 ? 'fail' : ''}">${sign(standing(f))}</b></span>
    ${isNarrator() ? `<button data-act="standing" data-f="${esc(f)}" data-d="-1">−</button><button data-act="standing" data-f="${esc(f)}" data-d="1">+</button>` : ''}</div>`).join('');
  const room = ents('furn');
  const cells = Array.from({ length: 48 }, (_, i) => {
    const f = room.find(x => x.cell === i);
    return `<button class="cell" data-act="cell" data-i="${i}" title="${esc(f?.k || 'vuoto')}">${f && FURNITURE[f.k] ? `<img alt="" src="${spriteCanvas(FURNITURE[f.k][1], 4).toDataURL()}">` : ''}</button>`;
  }).join('');
  return `<div class="table"><div>
    <div class="panel"><h2>Chat di gruppo</h2><div class="log chatlog">${chat}</div><div class="row"><label>Messaggio<input id="chatText"></label><button data-act="chat">Invia</button></div></div>
    <div class="panel"><h2>Reazioni</h2>${Object.keys(EMOTES).map(k => `<button data-act="react" data-k="${k}" title="${k}"><img alt="${k}" class="emo" src="${emote(k).toDataURL()}"></button>`).join(' ')}</div>
    <div class="panel"><h2>Scambio</h2>${trade}</div>
  </div><div>
    <div class="panel"><h2>Reputazione</h2>${factions}</div>
    <div class="panel"><h2>${urbanGame(c) ? 'Ufficio' : 'Accampamento'}</h2>
      <div class="row">${Object.entries(FURNITURE).map(([k, f]) => `<button data-act="furnish" data-k="${k}" class="${furnishing === k ? 'on' : ''}">${k} · ${f[0]}</button>`).join('')}</div>
      <p class="muted">Scegli un arredo e clicca una casella. Senza scelta, clicca un arredo per rivenderlo.${c ? ` Monete: ${Number(c.coins ?? 50)}` : ''}</p>
      <div class="camp ${urbanGame(c) ? 'office' : ''}">${cells}</div></div>
  </div></div>`;
}
VIEWS.group = groupView;

/* ---------- Lettere ed enigmi ---------- */
const CIPHERS = { chiaro: 'in chiaro', cesare: 'alfabeto spostato', rovescio: 'scritta al contrario', numeri: 'numeri al posto delle lettere' };
const rotate = (t, k) => t.replace(/[a-z]/gi, ch => { const b = ch <= 'Z' ? 65 : 97; return String.fromCharCode((ch.charCodeAt(0) - b + k + 26) % 26 + b); });
function encode(text, cipher) {
  const plain = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (cipher === 'cesare') return rotate(plain, 3 + rand(20));
  if (cipher === 'rovescio') return [...plain].reverse().join('');
  if (cipher === 'numeri') return plain.toUpperCase().replace(/[A-Z]/g, ch => ch.charCodeAt(0) - 64 + ' ');
  return text;
}
const PUZZLES = {
  leve: { label: 'Leve', size: 5, max: 2, show: v => (v ? '⬆' : '⬇') },
  rune: { label: 'Rune', size: 4, max: 6, show: v => ['ᚠ', 'ᚱ', 'ᚦ', 'ᛉ', 'ᛟ', 'ᛞ'][v] },
  cassaforte: { label: 'Cassaforte', size: 4, max: 10, show: v => v },
  serratura: { label: 'Serratura a perni', size: 4, max: 5, show: v => v + 1 }
};
function addPuzzle(type, title, hint, reward, solution) {
  const p = PUZZLES[type], id = uid();
  vault().puzzles[id] = solution?.length === p.size ? solution : Array.from({ length: p.size }, () => rand(p.max));
  put({ id, kind: 'puzzle', type, title, hint, reward, state: Array(p.size).fill(0), tries: 0, feedback: '', solved: false });
}
function addLetter(title, text, cipher, place) {
  const letter = { id: uid(), title, text, cipher, place };
  if (place === '') revealLetter(letter); else vault().letters.push(letter);
}
function revealLetter(l) {
  put({ id: l.id, kind: 'letter', title: l.title, cipher: l.cipher, code: encode(l.text, l.cipher), solved: l.cipher === 'chiaro' });
  vault().puzzles[l.id] = clue(l.text);
  chronicle(`Ritrovata la lettera “${l.title}”`);
}
function puzzleView() {
  const letters = ents('letter').map(l => `<div class="panel letter"><h2>${esc(l.title)}</h2><p class="muted">${esc(CIPHERS[l.cipher])}</p><p class="code-text">${esc(l.code)}</p>
    ${l.solved ? '<p class="success">Decifrata.</p>' : `${l.cipher === 'cesare' ? `<label>Ruota l'alfabeto<input type="range" min="0" max="25" value="0" data-wheel="${esc(l.id)}"></label><p class="code-text" id="wheel_${esc(l.id)}">${esc(l.code)}</p>` : ''}
    <div class="row"><label>Il messaggio dice<input id="sol_${esc(l.id)}"></label><button data-act="decode" data-id="${esc(l.id)}">Controlla</button></div>`}</div>`).join('');
  const puzzles = ents('puzzle').map(p => {
    const t = PUZZLES[p.type] || PUZZLES.leve;
    return `<div class="panel puzzle ${p.type} ${p.solved ? 'solved' : ''}"><h2>${esc(p.title)}</h2><p>${esc(p.hint)}</p>
      <div class="dials">${p.state.map((v, i) => `<button data-act="dial" data-id="${esc(p.id)}" data-i="${i}" ${p.solved ? 'disabled' : ''}>${esc(t.show(Number(v)))}</button>`).join('')}</div>
      <p class="${p.solved ? 'success' : 'muted'}">${p.solved ? 'Risolto!' : esc(p.feedback || 'Cambiate le posizioni e provate.')}</p>
      ${p.solved ? '' : `<button class="primary" data-act="trypuzzle" data-id="${esc(p.id)}">Prova</button>`}
      ${isNarrator() ? `<button data-act="delent" data-id="${esc(p.id)}">Togli</button>` : ''}</div>`;
  }).join('');
  return letters + puzzles || '<div class="panel"><h2>Enigmi e lettere</h2><p class="muted">Ancora nulla da decifrare.</p></div>';
}
VIEWS.puzzles = puzzleView;
document.addEventListener('input', e => {
  const id = e.target.dataset?.wheel;
  if (id) document.getElementById('wheel_' + id).textContent = rotate(ent(id).code, -Number(e.target.value));
});

const baseHandle = handle;
handle = (c, it) => {
  const x = vault();
  if (it.type === 'decode') {
    const l = ent(it.target);
    if (!l || l.solved) return;
    if (clue(it.arg) === x.puzzles[l.id]) { l.solved = true; l.code = it.arg; chronicle(`${c.name} decifra “${l.title}”`); addXp(c, 40); playFx('lens'); }
    else put({ id: 'wrongfx', kind: 'fx', type: 'flash', text: 'Non è questo il messaggio.', n: Date.now() });
    return;
  }
  if (it.type === 'puzzle') {
    const p = ent(it.target), sol = x.puzzles[it.target];
    if (!p || p.solved || !sol) return;
    p.tries++;
    const right = p.state.filter((v, i) => v === sol[i]).length;
    if (right === sol.length) {
      p.solved = true;
      state.chars.forEach(h => { gear(h).coins += Number(p.reward) || 0; addXp(h, 50); award(h, 'Mente brillante'); });
      showScene('Enigma risolto', `${p.title}: ${p.reward || 0} monete e 50 esperienza a testa.`);
      chronicle(`Risolto l'enigma “${p.title}”`);
    } else if (p.type === 'serratura') {
      const i = p.state.findIndex((v, k) => v !== sol[k]);
      p.feedback = `Il perno ${i + 1} va ${p.state[i] < sol[i] ? 'più in alto' : 'più in basso'}.`;
    } else p.feedback = `${right} su ${sol.length} al posto giusto.`;
    return;
  }
  // la reputazione rende i PNG più o meno disponibili
  const n = it.target && ent(it.target);
  const bonus = n?.faction ? Math.trunc(standing(n.faction) / 2) : 0;
  if (bonus) n.mood += bonus;
  baseHandle(c, it);
  if (bonus) n.mood -= bonus;
  if (n?.faction && it.type === 'threaten') shiftStanding(n.faction, -1);
  if (n?.faction && it.type === 'persuade' && it.roll >= 12) shiftStanding(n.faction, 1);
};

/* ---------- Voce del narratore e introduzioni ---------- */
function speak(text) {
  if (!pref('voce') || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'it-IT'; u.rate = 0.95;
  speechSynthesis.speak(u);
}
const baseOpenScene = openScene;
openScene = s => {
  speak(`${s.title}. ${s.text}`);
  if (s.fx !== 'chapter') return baseOpenScene(s);
  baseOpenScene({ ...s, fx: '' });
  const box = document.getElementById('scene'), p = box.querySelector('p');
  box.classList.add('chapter');
  p.textContent = '';
  let i = 0;
  const type = setInterval(() => {
    if (!box.isConnected || i >= s.text.length) return clearInterval(type);
    p.textContent += s.text[i++];
    if (i % 3 === 0) beep(1200, 0, 0.015);
  }, 35);
  box.addEventListener('click', e => { if (e.target.tagName !== 'BUTTON') { i = s.text.length; p.textContent = s.text; } });
};

/* ---------- Alleati, abitudini dei PNG ---------- */
function allyAct(cb) {
  const a = (cb.allies || []).find(x => x.id === cb.order[cb.turn].id), alive = cb.foes.filter(f => f.hp > 0);
  if (a && alive.length) {
    const f = pick(alive), r = Dice.roll(`1d20${sign(a.atk)}`);
    if (r.total >= f.ac) {
      const dmg = Dice.roll(a.dmg).total;
      say(cb, `${a.name} (alleato) colpisce ${f.name}: ${dmg} danni.`);
      hurtFoe(cb, f, dmg); fxOn(cb, 'slash', f.id);
    } else say(cb, `${a.name} (alleato) manca ${f.name}.`);
  }
  endTurn(cb);
}
function walkFolk() {
  const base = state.journal.maps[0];
  if (!base) return false;
  let moved = false;
  for (const n of ents('npc')) {
    const idx = clock().time === 'notte' ? n.night : n.day;
    const place = idx === undefined || idx === '' ? null : base.places[idx];
    if (!place || n.pos?.map !== base.id) continue;
    const goal = { x: Math.min(base.w - 1, place.x + 1), y: place.y };
    const step = MapGen.path(base, n.pos, goal)[0];
    if (step) { n.pos = { map: base.id, ...step }; moved = true; }
  }
  return moved;
}
let folkClock = 0;
const baseDirect = direct;
direct = () => {
  baseDirect();
  if (!isNarrator()) return;
  const x = vault(), base = state.journal.maps[0];
  let changed = false;
  const cb = ent('combat');
  if (cb && !cb.over && cb.order[cb.turn].t === 'ally' && Date.now() - cb.n > 1400) { allyAct(cb); changed = true; }
  if (base) for (const l of [...x.letters]) {
    if (state.chars.some(c => c.inside === `${base.id}_${l.place}`)) {
      x.letters = x.letters.filter(y => y !== l);
      revealLetter(l);
      put({ id: 'letterfx', kind: 'fx', type: 'trophy', text: 'Avete trovato una lettera!', n: Date.now() });
      changed = true;
    }
  }
  if (Date.now() - folkClock > 900) { folkClock = Date.now(); changed = walkFolk() || changed; }
  if (changed) { saveGm(); commit(); }
};

/* ---------- Avvisi su ogni dispositivo ---------- */
const seenPlus = new Set();
const spoken = new Map();
let plusReady = false;
function toast(html) {
  const t = document.body.appendChild(document.createElement('div'));
  t.className = 'toast'; t.innerHTML = html;
  setTimeout(() => t.remove(), 3200);
}
const baseWatch = watch;
watch = () => {
  const live = booted && plusReady;
  baseWatch();
  for (const m of ents('chat')) if (!seenPlus.has(m.id)) {
    seenPlus.add(m.id);
    if (live) { beep(700, 0, 0.05); if (view !== 'group') toast(`<b>${esc(m.who)}</b>: ${esc(m.text)}`); else renderKeep(); }
  }
  for (const r of ents('react')) if (!seenPlus.has(r.id + r.n)) {
    seenPlus.add(r.id + r.n);
    if (live) { toast(`<img alt="" class="emo big-emo" src="${emote(r.k).toDataURL()}"> ${esc(r.who)}`); beep(900, 0, 0.05); }
  }
  for (const n of ents('npc')) if (n.sayN && spoken.get(n.id) !== n.sayN) { spoken.set(n.id, n.sayN); if (live) speak(n.say); }
  plusReady = true;
};

/* ---------- Lanterna e disegni extra sulla mappa ---------- */
function drawExtras(g, m) {
  const me = hero();
  for (const c of state.chars) {
    const r = ent('react_' + c.id);
    if (r && Date.now() - r.n < 3500 && areaOf(c)?.id === m.id) { const p = posOf(m, c); g.drawImage(emote(r.k), p.x * T + 1, p.y * T - 14); }
  }
  if (!pref('lanterna') || painting || !me || areaOf(me)?.id !== m.id) return;
  const p = posOf(m, me), x = p.x * T + 8, y = p.y * T + 8, flicker = Math.sin(Date.now() / 120) * 3;
  const light = g.createRadialGradient(x, y, T, x, y, T * 6 + flicker);
  light.addColorStop(0, '#ffb34718'); light.addColorStop(0.7, '#1a0f05aa'); light.addColorStop(1, '#05030af2');
  g.fillStyle = light; g.fillRect(0, 0, m.w * T, m.h * T);
}

/* ---------- Editor della mappa ---------- */
const BRUSHES = { g: 'Erba', f: 'Foresta', m: 'Montagna', w: 'Acqua', s: 'Sabbia', p: 'Palude', n: 'Neve', r: 'Sentiero', b: 'Ponte', c: 'Edificio', k: 'Strada', t: 'Parco', l: 'Lava' };
const PLACE_KINDS = { village: 'Villaggio', town: 'Città', castle: 'Castello', tower: 'Torre', ruins: 'Rovine', cave: 'Grotta', temple: 'Tempio', tavern: 'Taverna', port: 'Porto', grave: 'Cimitero', police: 'Commissariato', hospital: 'Ospedale', villa: 'Villa', warehouse: 'Magazzino', station: 'Stazione', hotel: 'Albergo', library: 'Biblioteca', bank: 'Banca' };
let painting = false, brush = 'g', stroking = false;
function editorPanel() {
  const m = state.journal.maps[0];
  if (!isNarrator()) return '';
  if (!painting) return `<div class="row"><button data-act="paint">✎ Dipingi la mappa</button><button data-act="blankmap">Mappa vuota</button></div>`;
  return `<div class="panel"><h2>Editor della mappa</h2><div class="row">${Object.entries(BRUSHES).map(([k, v]) => `<button data-act="brush" data-k="${k}" class="${brush === k ? 'on' : ''}"><i class="swatch" style="background:${GROUND[k]}"></i> ${v}</button>`).join('')}
    <button data-act="brush" data-k="+" class="${brush === '+' ? 'on' : ''}">＋ Luogo</button><button data-act="brush" data-k="-" class="${brush === '-' ? 'on' : ''}">✕ Luogo</button></div>
    <div class="row"><label>Tipo di luogo<select id="placeKind">${Object.entries(PLACE_KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label>Nome<input id="placeName"></label>
    <button class="primary" data-act="paint">Ho finito</button></div><p class="muted">${m ? 'Trascina sulla mappa per dipingere.' : 'Crea prima una mappa.'}</p></div>`;
}
function paintAt(e) {
  const canvas = document.getElementById('map'), m = state.journal.maps[0];
  if (!canvas || !m) return;
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * m.w), y = Math.floor((e.clientY - r.top) / r.height * m.h);
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
  if (brush === '+') {
    if (m.places.length >= 20 || m.places.some(p => p.x === x && p.y === y)) return;
    const kind = $('#placeKind').value;
    m.places.push({ kind, name: ($('#placeName').value.trim() || PLACE_KINDS[kind]).slice(0, 40), x, y });
  } else if (brush === '-') {
    const i = m.places.findIndex(p => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1);
    if (i >= 0 && m.places.length > 1) m.places.splice(i, 1);
  } else m.tiles = m.tiles.slice(0, y * m.w + x) + brush + m.tiles.slice(y * m.w + x + 1);
}
let beforeStroke = null;
addEventListener('pointerdown', e => {
  if (!painting || e.target.id !== 'map' || !isNarrator()) return;
  e.preventDefault(); beforeStroke = shot(); stroking = brush.length === 1 && brush !== '+' && brush !== '-'; paintAt(e);
  if (!stroking) finishStroke();
});
addEventListener('pointermove', e => { if (stroking) paintAt(e); });
addEventListener('pointerup', () => { if (stroking) finishStroke(); });
function finishStroke() { stroking = false; remember(beforeStroke); commit(); }

const plusMapView = mapView;
mapView = () => editorPanel() + `<div class="row"><button data-act="lantern" class="${pref('lanterna') ? 'on' : ''}">🏮 Lanterna</button></div>` + plusMapView();

/* ---------- Avventure pronte ---------- */
const ADVENTURES = {
  campana: {
    title: 'La campana di Borgoverde', genre: 'fantasy',
    map: 'Un villaggio di Borgoverde al centro, una grande foresta a ovest, montagne a nord con una torre di Vetrofumo, rovine a est, una taverna a sud, un fiume',
    intro: 'Da tre notti la campana di Borgoverde non suona. Senza i suoi rintocchi, dicono i vecchi, ciò che dorme sotto le rovine si sveglia. La mugnaia vi offre un tetto, l\'oste vi offre domande, e qualcuno nel villaggio sa più di quanto dice.',
    folk: [['Ilda la mugnaia', 'village', 'cordiale', 'La Corona', 'Il batacchio è sparito: l\'ho visto portare verso le rovine.', 'Impastavo il pane.', '', ''],
      ['Guercio l\'oste', 'tavern', 'burbero', 'Gilda dei mercanti', 'Uno straniero paga con monete antiche.', 'Ero al bancone.', 'moneta', 'Va bene! Lo straniero mi pagava perché tacessi: scava sotto le rovine.'],
      ['Fosco l\'eremita', 'tower', 'misterioso', 'Circolo del bosco', 'La leva giusta apre ciò che il fiume nasconde.', 'Contavo le stelle.', '', '']],
    quest: ['La campana muta', ['Scoprire chi ha preso il batacchio', 'Recuperarlo nelle rovine', 'Far suonare la campana'], 150, 60],
    letters: [['Biglietto sgualcito', 'Incontriamoci alle rovine a mezzanotte', 'cesare', 'tavern'], ['Pagina di diario', 'Il batacchio è sotto la terza pietra', 'rovescio', 'ruins']],
    puzzles: [['leve', 'Il portone delle rovine', 'Cinque leve arrugginite. Solo una combinazione apre.', 40], ['rune', 'Il sigillo della torre', 'Quattro rune da allineare.', 30]],
    monsters: [['Custode di pietra', 30, 13, 4, '1d10+2', 90]]
  },
  violino: {
    title: 'Il violino muto', genre: 'detective',
    map: 'Il commissariato a nord, una villa di Altamura a est, il porto a sud sul mare, un bar al centro, un magazzino a ovest, un albergo',
    intro: 'Il maestro Orsini è sparito la sera del concerto. In camerino restano il violino, senza corde, e un bicchiere ancora pieno. Tre persone giurano di non averlo visto. Almeno una mente.',
    folk: [['Livia Orsini', 'villa', 'arrogante', 'Stampa', 'Mio fratello aveva debiti al porto.', 'Ero a teatro.', 'biglietto', 'Non sono mai entrata a teatro. Ho litigato con lui al porto e se n\'è andato furioso.'],
      ['Dario il barista', 'tavern', 'codardo', 'Malavita', 'Un uomo col cappotto grigio chiedeva di lui.', 'Chiudevo il locale.', 'bicchiere', 'Gli ho messo il sonnifero nel bicchiere! Mi hanno pagato per farlo.'],
      ['Ispettrice Neri', 'police', 'burbero', 'Questura', 'Il magazzino ovest risulta affittato a nome falso.', 'Ero di turno.', '', '']],
    culprit: 1,
    quest: ['Il maestro scomparso', ['Raccogliere tre indizi', 'Smontare un alibi', 'Nominare il colpevole'], 150, 80],
    letters: [['Messaggio nel fodero', 'La merce parte dal molo tre', 'numeri', 'warehouse'], ['Nota in albergo', 'Non fidarti di chi ti versa da bere', 'cesare', 'hotel']],
    puzzles: [['cassaforte', 'La cassaforte della villa', 'Quattro cifre. Ogni tentativo dice quante sono al posto giusto.', 60]],
    cards: [['Bicchiere pieno', 'indizio', 'Sul tavolo del camerino', 'Tracce di sonnifero.'], ['Biglietto del teatro', 'indizio', 'Mai strappato', 'Impronte di Livia Orsini.']],
    monsters: [['L\'uomo col cappotto grigio', 24, 13, 5, '1d8+3', 100]]
  }
};
function loadAdventure(key) {
  const a = ADVENTURES[key], x = vault();
  const base = { id: uid(), fog: true, ...MapGen.generate(a.map, a.genre, 20261227) };
  state.journal.maps = [base];
  ['npc', 'quest', 'letter', 'puzzle', 'card', 'link', 'flag'].forEach(k => ents(k).forEach(e => drop(e.id)));
  x.npc = {}; x.letters = []; x.puzzles = {}; x.culprit = '';
  const at = kind => Math.max(0, base.places.findIndex(p => p.kind === kind));
  a.folk.forEach(([name, where, personality, faction, info, alibi, proof, confession], i) => {
    const id = uid(), p = base.places[at(where)];
    put({ id, kind: 'npc', name, race: a.genre === 'fantasy' ? 'Umano' : '', role: '', personality, faction, alibi, look: hashLook(name), mood: 0, pressure: 0, hp: 14, hpMax: 14, day: at(where), night: a.genre === 'fantasy' ? at('village') : at(where), pos: { map: base.id, x: p.x + 1, y: p.y } });
    x.npc[id] = { info, proof, confession, lines: [] };
    if (a.culprit === i) x.culprit = id;
  });
  const [title, goals, xp, coins] = a.quest;
  put({ id: uid(), kind: 'quest', title, goals: goals.map(text => ({ text, done: false })), xp, coins, done: false, paid: false });
  a.letters.forEach(([t, text, cipher, where]) => addLetter(t, text, cipher, at(where)));
  a.puzzles.forEach(([type, t, hint, reward]) => addPuzzle(type, t, hint, reward));
  (a.cards || []).forEach(([t, type, text, lab]) => { x.lab[addCard(t, type, text)] = lab; });
  a.monsters.forEach(([name, hp, ac, atk, dmg, gain]) => { if (!x.monsters.some(m => m.name === name)) x.monsters.push({ name, hp, ac, atk, dmg, xp: gain }); });
  showScene(a.title, a.intro, 'chapter');
  chronicle(`Inizia l'avventura “${a.title}”`);
  saveGm();
}

/* ---------- Annulla ---------- */
const AREAS_KEPT = ['chars', 'notes', 'clues', 'maps', 'ents'];
const listNamed = k => (k === 'chars' ? state.chars : state.journal[k]);
const shot = () => Object.fromEntries(AREAS_KEPT.map(k => [k, new Map(listNamed(k).filter(x => x.kind !== 'fx').map(x => [x.id, JSON.stringify(x)]))]));
const undoStack = [];
// ricorda solo ciò che l'azione ha cambiato, per non cancellare le mosse degli altri
function remember(before) {
  if (!before) return;
  const after = shot(), changes = [];
  for (const k of AREAS_KEPT) {
    for (const [id, json] of after[k]) if (before[k].get(id) !== json) changes.push([k, id, before[k].get(id), json]);
    for (const [id, json] of before[k]) if (!after[k].has(id)) changes.push([k, id, json, undefined]);
  }
  if (changes.length) undoStack.push(changes);
  if (undoStack.length > 25) undoStack.shift();
}
function undo() {
  const changes = undoStack.pop();
  if (!changes) return false;
  for (const [k, id, oldJson, newJson] of changes) {
    const list = listNamed(k), i = list.findIndex(x => x.id === id);
    if (oldJson === undefined) { if (i >= 0) list.splice(i, 1); continue; }
    const old = JSON.parse(oldJson);
    if (i < 0) { list.push(old); continue; }
    const now = JSON.parse(newJson || oldJson);
    for (const key of new Set([...Object.keys(old), ...Object.keys(now)])) {
      if (JSON.stringify(old[key]) !== JSON.stringify(now[key])) list[i][key] = key in old ? old[key] : null;
    }
  }
}

/* ---------- Strumenti del narratore ---------- */
function toolbox() {
  const x = vault(), base = state.journal.maps[0];
  const genre = urbanGame() ? 'detective' : 'fantasy';
  const places = sel => `<option value="">—</option>${(base?.places || []).map((p, i) => `<option value="${i}" ${String(sel) === String(i) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}`;
  const folk = ents('npc').map(n => `<div class="entry"><b>${esc(n.name)}</b>
    <button data-act="ally" data-id="${esc(n.id)}" class="${n.ally ? 'on' : ''}">Alleato in battaglia</button>
    <div class="row"><label>Fazione<select data-npc="${esc(n.id)}" data-key="faction"><option value="">—</option>${FACTIONS[genre].map(f => `<option ${n.faction === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
    <label>Di giorno sta a<select data-npc="${esc(n.id)}" data-key="day">${places(n.day)}</select></label>
    <label>Di notte va a<select data-npc="${esc(n.id)}" data-key="night">${places(n.night)}</select></label></div></div>`).join('');
  return `<div class="table"><div>
    <div class="panel"><h2>Annulla</h2><button data-act="undo" ${undoStack.length ? '' : 'disabled'}>↶ Annulla la mia ultima azione</button></div>
    <div class="panel"><h2>Avventure pronte</h2>${Object.entries(ADVENTURES).map(([k, a]) => `<button data-act="adventure" data-k="${k}">${esc(a.title)} (${a.genre === 'fantasy' ? 'fantasy' : 'investigativa'})</button>`).join(' ')}
      <p class="muted">Sostituisce mappa, PNG, missioni, enigmi e bacheca. I personaggi restano.</p></div>
    <div class="panel"><h2>Abitudini, fazioni, alleati</h2>${folk || '<p class="muted">Crea prima un PNG.</p>'}</div>
  </div><div>
    <div class="panel"><h2>Mostro personalizzato</h2><div class="row"><label>Nome<input id="mName"></label><label>PF<input id="mHp" type="number" value="15"></label><label>Difesa<input id="mAc" type="number" value="12"></label></div>
      <div class="row"><label>Attacco<input id="mAtk" type="number" value="4"></label><label>Danno<input id="mDmg" value="1d6+2"></label><label>Esperienza<input id="mXp" type="number" value="40"></label><label class="check"><input type="checkbox" id="mBoss"> Boss</label></div>
      <button data-act="monster">Salva nel bestiario</button><p>${x.monsters.map((m, i) => `<span class="chip">${esc(m.name)} <button data-act="delmonster" data-i="${i}">✕</button></span>`).join('')}</p></div>
    <div class="panel"><h2>Nuova lettera</h2><label>Titolo<input id="lTitle"></label><label>Testo segreto<textarea id="lText"></textarea></label>
      <div class="row"><label>Scrittura<select id="lCipher">${Object.entries(CIPHERS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Nascosta in (vuoto: consegnata subito)<select id="lPlace">${places('')}</select></label></div><button data-act="letter">Crea</button>
      ${x.letters.map(l => `<p class="muted">Nascosta: ${esc(l.title)} in ${esc(base?.places[l.place]?.name || '?')}</p>`).join('')}</div>
    <div class="panel"><h2>Nuovo enigma</h2><div class="row"><label>Tipo<select id="pType">${Object.entries(PUZZLES).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('')}</select></label><label>Premio in monete<input id="pReward" type="number" value="30"></label></div>
      <label>Titolo<input id="pTitle"></label><label>Indizio per i giocatori<input id="pHint"></label><button data-act="puzzle">Crea (soluzione a caso)</button></div>
  </div></div>`;
}
const plusGmView = gmView;
gmView = () => plusGmView() + (gmOpen ? toolbox() : '');
document.addEventListener('change', e => {
  const id = e.target.dataset?.npc;
  if (!id || !isNarrator()) return;
  const before = shot(), n = ent(id), key = e.target.dataset.key;
  n[key] = key === 'faction' || e.target.value === '' ? e.target.value : Number(e.target.value);
  remember(before); commit();
});

/* ---------- Azioni ---------- */
Object.assign(actions, {
  chat: () => {
    const text = val('chatText');
    if (!text) return false;
    put({ id: uid(), kind: 'chat', who: hero()?.name || 'Narratore', text: text.slice(0, 500) });
    ents('chat').slice(0, -60).forEach(m => drop(m.id));
    $('#chatText').value = '';
  },
  react: el => { const c = hero(); if (!c) return false; put({ id: 'react_' + c.id, kind: 'react', k: el.dataset.k, who: c.name, n: Date.now() }); },
  give: () => {
    const c = hero(), to = state.chars.find(x => x.id === $('#giftTo').value);
    if (!c || !to) return false;
    gear(c); gear(to);
    const item = c.items.find(i => i.id === $('#giftItem').value);
    const coins = Math.max(0, Math.min(c.coins, Math.floor(num(val('giftCoins')))));
    if (!item && !coins) return alert('Scegli un oggetto o delle monete.'), false;
    if (item) { give(to, [item.name, item.type, item.value, item.price]); consume(c, item); }
    c.coins -= coins; to.coins += coins;
    chronicle(`${c.name} consegna ${[item?.name, coins && coins + ' monete'].filter(Boolean).join(' e ')} a ${to.name}`);
    $('#giftCoins').value = '';
  },
  standing: el => { if (!isNarrator()) return false; shiftStanding(el.dataset.f, Number(el.dataset.d)); },
  furnish: el => { furnishing = furnishing === el.dataset.k ? '' : el.dataset.k; },
  cell: el => {
    const c = hero(), cell = Number(el.dataset.i), there = ents('furn').find(f => f.cell === cell);
    if (!c) return false;
    gear(c);
    if (furnishing) {
      const price = FURNITURE[furnishing][0];
      if (there) return false;
      if (c.coins < price) return alert('Monete insufficienti.'), false;
      c.coins -= price; put({ id: uid(), kind: 'furn', k: furnishing, cell }); beep(600);
    } else if (there) { c.coins += Math.floor((FURNITURE[there.k]?.[0] || 0) / 2); drop(there.id); }
  },
  dial: el => { const p = ent(el.dataset.id); p.state[el.dataset.i] = (p.state[el.dataset.i] + 1) % PUZZLES[p.type].max; beep(300 + p.state[el.dataset.i] * 60, 0, 0.04); },
  trypuzzle: el => { if (!hero()) return false; intent('puzzle', el.dataset.id); },
  decode: el => { if (!hero()) return false; intent('decode', el.dataset.id, val('sol_' + el.dataset.id)); },
  lantern: () => { setPref('lanterna', !pref('lanterna')); },
  paint: () => { painting = !painting; stopWalk(); },
  brush: el => { brush = el.dataset.k; },
  blankmap: () => {
    if (state.journal.maps[0] && !confirm('Sostituire la mappa con una vuota?')) return false;
    const urban = urbanGame();
    state.journal.maps = [{ id: uid(), fog: false, genre: urban ? 'detective' : 'fantasy', w: 40, h: 28, tiles: (urban ? 'k' : 'g').repeat(1120), places: [{ kind: urban ? 'police' : 'village', name: 'Partenza', x: 20, y: 14 }] }];
    painting = true;
  },
  adventure: el => { if (!isNarrator() || !confirm('Caricare l’avventura? Mappa, PNG e missioni attuali verranno sostituiti.')) return false; loadAdventure(el.dataset.k); },
  undo,
  ally: el => { const n = ent(el.dataset.id); n.ally = !n.ally; },
  monster: () => {
    const name = val('mName'), dmg = val('mDmg');
    if (!name || !Dice.parse(dmg)) return alert('Servono un nome e un danno valido, per esempio 1d8+2.'), false;
    vault().monsters.push({ name, dmg, hp: Math.max(1, num(val('mHp'), 10)), ac: num(val('mAc'), 12), atk: num(val('mAtk'), 3), xp: num(val('mXp'), 30), boss: $('#mBoss').checked });
    saveGm(); $('#mName').value = '';
  },
  delmonster: el => { vault().monsters.splice(el.dataset.i, 1); saveGm(); },
  letter: () => {
    const title = val('lTitle'), text = val('lText'), place = val('lPlace');
    if (!title || !clue(text)) return alert('Servono titolo e testo.'), false;
    addLetter(title, text.slice(0, 400), $('#lCipher').value, place === '' ? '' : Number(place)); saveGm();
    $('#lTitle').value = $('#lText').value = '';
  },
  puzzle: () => {
    const title = val('pTitle');
    if (!title) return alert('Dai un titolo all’enigma.'), false;
    addPuzzle($('#pType').value, title, val('pHint'), num(val('pReward'))); saveGm();
    $('#pTitle').value = $('#pHint').value = '';
  },
  combo: () => {
    const [cb, c] = turnHero();
    const ally = state.chars.find(x => x.id === $('#ally').value), f = cb?.foes.find(x => x.id === $('#target').value);
    if (!cb || !f) return false;
    if (!ally || ally.id === c.id || !canAct(cb, { t: 'pc', id: ally.id }) || !cb.order.some(o => o.id === ally.id)) return alert('Scegli come compagno un altro eroe in piedi.'), false;
    if (cb.combo) return alert('L’azione combinata si usa una volta per scontro.'), false;
    cb.combo = true;
    const r = heroRoll(c, `Azione combinata con ${ally.name}`, `1d20${sign(statMod(c, 0) + 5)}`);
    if (r.total >= f.ac) {
      const dmg = Dice.roll('2d8').total + Math.max(0, statMod(c, 0)) + Math.max(0, statMod(ally, 0));
      say(cb, `${c.name} e ${ally.name} colpiscono insieme ${f.name}: ${dmg} danni!`);
      hurtFoe(cb, f, dmg); fxOn(cb, 'fire', f.id);
    } else say(cb, `L’azione combinata manca ${f.name}.`);
    (cb.skip ||= {})[ally.id] = true;
    award(c, 'Gioco di squadra'); animate(state.log[0]); endTurn(cb);
  }
});

// il narratore può annullare ogni propria azione
for (const [name, run] of Object.entries(actions)) {
  if (['undo', 'host', 'rehost', 'join', 'leave', 'export', 'campaign', 'newcampaign', 'select'].includes(name)) continue;
  actions[name] = el => {
    if (!isNarrator()) return run(el);
    const before = shot(), out = run(el);
    remember(before);
    return out;
  };
}

/* ---------- Voce ---------- */
const voiceButton = document.getElementById('voiceToggle');
const paintVoice = () => { voiceButton.textContent = pref('voce') ? 'Voce: sì' : 'Voce: no'; voiceButton.classList.toggle('on', pref('voce')); };
voiceButton.addEventListener('click', () => { setPref('voce', !pref('voce')); paintVoice(); if (pref('voce')) speak('La voce del narratore è attiva.'); else window.speechSynthesis?.cancel(); });
paintVoice();
watch();
render();
