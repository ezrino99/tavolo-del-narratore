// Base comune: entità condivise, ritratti, oggetti, negozio, livelli, trofei, suoni.
const ents = kind => state.journal.ents.filter(e => e.kind === kind);
const ent = id => state.journal.ents.find(e => e.id === id);
function put(e) {
  const i = state.journal.ents.findIndex(x => x.id === e.id);
  if (i < 0) state.journal.ents.push(e); else state.journal.ents[i] = e;
  return e;
}
const drop = id => { state.journal.ents = state.journal.ents.filter(e => e.id !== id); };
const isNarrator = () => Net.role !== 'guest';
const canPlay = id => isNarrator() || mine.has(id);
const hero = () => (Net.role === 'guest' ? state.chars.find(c => c.id === state.active && mine.has(c.id)) || state.chars.find(c => mine.has(c.id)) : activeChar());
const commit = () => { save(); renderKeep(); };
const rand = n => Dice.roll1(n) - 1;
const pick = a => a[rand(a.length)];
const statMod = (c, i) => mod(c.stats[i]?.value ?? 10);
const urbanGame = c => (c || hero())?.genre === 'detective';

// cronaca per il riassunto e i trofei (la scrive chi compie l'azione)
function chronicle(text) {
  put({ id: uid(), kind: 'event', text, at: Date.now() });
  ents('event').slice(0, -60).forEach(e => drop(e.id));
}

/* ---------- Ritratti ---------- */
const LOOK = {
  skin: ['#f2c9a0', '#d9a074', '#a86b45', '#6e4429', '#9ccf7a', '#c98bd6'],
  hair: ['#1b1620', '#6b3d22', '#c9762f', '#f0d060', '#e8e4da', '#b8332e', '#3f6fd9'],
  eyes: ['#14101a', '#2f6fb0', '#2f7d3a', '#8a4a1f', '#b8332e'],
  cloth: ['#d9483b', '#4d7bd9', '#4fae5a', '#9b6fe0', '#6e6258', '#2a2f3a', '#a9762a'],
  style: ['corti', 'lunghi', 'calvo', 'cresta', 'cappuccio', 'cappello'],
  extra: ['niente', 'occhiali', 'barba', 'cicatrice', 'orecchie a punta', 'corna', 'benda']
};
const randomLook = () => Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, rand(v.length)]));
function hashLook(text) {
  let h = 7;
  for (const ch of String(text)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Object.fromEntries(Object.entries(LOOK).map(([k, v], i) => [k, (h >>> (i * 4)) % v.length]));
}
const faces = new Map();
function face(look) {
  const key = JSON.stringify(look);
  if (faces.has(key)) return faces.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  const r = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const at = k => LOOK[k][Number(look[k]) % LOOK[k].length] ?? LOOK[k][0];
  const skin = at('skin'), hair = at('hair'), style = at('style'), extra = at('extra');
  r(3, 12, 10, 4, at('cloth')); r(6, 11, 4, 2, skin);
  r(4, 3, 8, 9, skin); r(6, 6, 1, 2, at('eyes')); r(9, 6, 1, 2, at('eyes')); r(7, 9, 2, 1, '#8a4a4a');
  if (style === 'corti') { r(4, 2, 8, 2, hair); r(4, 4, 1, 2, hair); r(11, 4, 1, 2, hair); }
  if (style === 'lunghi') { r(4, 2, 8, 2, hair); r(3, 3, 2, 10, hair); r(11, 3, 2, 10, hair); }
  if (style === 'cresta') { r(7, 0, 2, 4, hair); }
  if (style === 'cappuccio') { r(3, 1, 10, 3, at('cloth')); r(3, 4, 2, 8, at('cloth')); r(11, 4, 2, 8, at('cloth')); }
  if (style === 'cappello') { r(2, 3, 12, 1, hair); r(4, 0, 8, 3, hair); r(4, 2, 8, 1, '#d9483b'); }
  if (extra === 'occhiali') { r(5, 5, 3, 1, '#222'); r(8, 5, 3, 1, '#222'); r(5, 8, 3, 1, '#222'); r(8, 8, 3, 1, '#222'); }
  if (extra === 'barba') { r(4, 9, 8, 4, hair); r(7, 9, 2, 1, '#8a4a4a'); }
  if (extra === 'cicatrice') { r(10, 7, 1, 4, '#a8403a'); }
  if (extra === 'orecchie a punta') { r(2, 5, 2, 2, skin); r(12, 5, 2, 2, skin); r(2, 4, 1, 1, skin); r(13, 4, 1, 1, skin); }
  if (extra === 'corna') { r(3, 0, 2, 3, '#e8e4da'); r(11, 0, 2, 3, '#e8e4da'); }
  if (extra === 'benda') { r(4, 5, 8, 1, '#111'); r(8, 6, 3, 2, '#111'); }
  faces.set(key, c);
  return c;
}
const lookOf = c => (c.look_ && Object.keys(c.look_).length ? c.look_ : hashLook(c.id));
const portrait = (look, size = 64) => `<img class="face" width="${size}" height="${size}" alt="" src="${face(look).toDataURL()}">`;
const lookEditor = (id, look) => `<div class="row">${Object.keys(LOOK).map(k => `<button data-act="look" data-id="${esc(id)}" data-k="${k}">${{ skin: 'Pelle', hair: 'Capelli', eyes: 'Occhi', cloth: 'Vestito', style: 'Taglio', extra: 'Segno' }[k]} ›</button>`).join('')}<button data-act="lookrandom" data-id="${esc(id)}">A caso</button></div>`;

/* ---------- Oggetti, zaino, negozio ---------- */
const SHOP = {
  fantasy: [['Pozione di cura', 'potion', '2d4+2', 25], ['Pozione maggiore', 'potion', '4d4+4', 60], ['Spada affilata', 'weapon', '1d8+2', 80], ['Arco elfico', 'weapon', '1d10+1', 90], ['Armatura di cuoio', 'armor', '2', 50], ['Cotta di maglia', 'armor', '4', 150], ['Grimaldelli', 'tool', '2', 30], ['Torcia', 'misc', '', 2]],
  detective: [['Kit medico', 'potion', '2d4+2', 25], ['Caffè doppio', 'potion', '1d4', 4], ['Pistola di precisione', 'weapon', '2d8', 220], ['Manganello rinforzato', 'weapon', '1d8+1', 60], ['Giubbotto antiproiettile', 'armor', '4', 180], ['Grimaldelli', 'tool', '2', 40], ['Macchina fotografica', 'misc', '', 70], ['Guanti in lattice', 'misc', '', 5]]
};
const shopFor = c => SHOP[c.genre === 'detective' ? 'detective' : 'fantasy'];
function gear(c) { c.items ||= []; c.coins ??= 50; c.xp ??= 0; c.level ||= 1; c.trophies ||= []; c.slots ??= 0; return c; }
function give(c, [name, type, value, price]) {
  gear(c);
  const same = c.items.find(i => i.name === name && !i.equipped);
  if (same) same.qty++; else c.items.push({ id: uid(), name, type, value, price, qty: 1, equipped: false });
}
function consume(c, item) { if (--item.qty <= 0) c.items = c.items.filter(i => i !== item); }
const armorOf = c => Math.max(0, ...(c.items || []).filter(i => i.type === 'armor' && i.equipped).map(i => Number(i.value) || 0));
const defense = c => 10 + statMod(c, 1) + armorOf(c);
const weaponsOf = c => [...c.weapons, ...(c.items || []).filter(i => i.type === 'weapon' && i.equipped).map(i => ({ name: i.name, damage: i.value }))];
const maxSlots = c => 1 + (c.level || 1);

const NEW_SKILLS = { fantasy: ['Colpo poderoso', 'Passo silenzioso', 'Sesto senso', 'Volontà di ferro', 'Leadership', 'Leggenda'], detective: ['Memoria fotografica', 'Lettura del volto', 'Contatti', 'Sangue di ghiaccio', 'Intuizione geniale', 'Mito della squadra'] };
function addXp(c, n) {
  gear(c);
  c.xp += n;
  while (c.level < 20 && c.xp >= c.level * 100) {
    c.xp -= c.level * 100;
    c.level++;
    c.hpMax += Math.max(3, 5 + statMod(c, 2));
    c.hp = c.hpMax; c.slots = 0;
    const skill = NEW_SKILLS[c.genre === 'detective' ? 'detective' : 'fantasy'][c.level - 2];
    if (skill && !c.skills.some(s => s.name === skill)) c.skills.push({ name: skill, stat: c.stats[c.level % c.stats.length].name });
    chronicle(`${c.name} sale al livello ${c.level}`);
    put({ id: 'levelfx', kind: 'fx', type: 'levelup', text: `${c.name}: livello ${c.level}`, n: Date.now() });
  }
}
function award(c, title) {
  gear(c);
  if (c.trophies.includes(title)) return;
  c.trophies.push(title);
  put({ id: 'trophyfx', kind: 'fx', type: 'trophy', text: `${c.name}: ${title}`, n: Date.now() });
}

const PETS = { '': 'Nessuno', cat: 'Gatto', rat: 'Topo', slime: 'Slime', bat: 'Pipistrello', goblin: 'Goblin' };
function bagView() {
  const c = hero();
  if (!c) return '<p class="muted">Crea prima un personaggio.</p>';
  gear(c);
  const tabs = state.chars.filter(x => canPlay(x.id)).map(x => `<button class="${x.id === c.id ? 'on' : ''}" data-act="select" data-id="${x.id}">${esc(x.name || 'Senza nome')}</button>`).join('');
  const items = c.items.map(i => `<div class="entry"><b>${esc(i.name)}</b> ×${Number(i.qty)} <span class="muted">${esc(i.value)}</span>
    ${i.type === 'weapon' || i.type === 'armor' ? `<button data-act="equip" data-id="${esc(i.id)}" class="${i.equipped ? 'on' : ''}">${i.equipped ? 'Equipaggiato' : 'Equipaggia'}</button>` : ''}
    ${i.type === 'potion' ? `<button data-act="drink" data-id="${esc(i.id)}">Usa</button>` : ''}
    <button data-act="sell" data-id="${esc(i.id)}">Vendi (${Math.floor((Number(i.price) || 0) / 2)})</button></div>`).join('');
  return `<div class="row">${tabs}</div><div class="table"><div>
    <div class="panel"><h2>Ritratto</h2>${portrait(lookOf(c), 128)} ${lookEditor(c.id, lookOf(c))}
      <label>Animale compagno<select data-pet="${c.id}">${Object.entries(PETS).map(([k, v]) => `<option value="${k}" ${c.pet === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="panel"><h2>Crescita</h2><p>Livello ${c.level} · Esperienza ${c.xp}/${c.level * 100} · Difesa ${defense(c)}<br>${c.genre === 'detective' ? 'Manovre' : 'Slot magia'} rimasti: ${Math.max(0, maxSlots(c) - c.slots)}/${maxSlots(c)}</p>
      <button data-act="rest">Riposa (recupera PF e slot)</button></div>
    <div class="panel"><h2>Trofei</h2>${c.trophies.map(t => `<span class="chip">★ ${esc(t)}</span>`).join('') || '<p class="muted">Ancora nessuno.</p>'}</div>
  </div><div>
    <div class="panel"><h2>Zaino · ${Number(c.coins)} monete</h2>${items || '<p class="muted">Vuoto.</p>'}</div>
    <div class="panel"><h2>Negozio</h2>${shopFor(c).map((s, i) => `<button data-act="buy" data-i="${i}">${esc(s[0])} · ${s[3]}</button>`).join(' ')}</div>
  </div></div>`;
}
VIEWS.bag = bagView;

function lookTarget(id) { const c = state.chars.find(x => x.id === id); if (c) { c.look_ = { ...lookOf(c) }; return c.look_; } const n = ent(id); if (n) return (n.look ||= randomLook()); return draftLook(); }
let npcDraftLook = randomLook();
const draftLook = () => npcDraftLook;
const itemById = id => hero().items.find(i => i.id === id);
Object.assign(actions, {
  // ridisegno conservando i campi già scritti
  look: el => { const l = lookTarget(el.dataset.id); l[el.dataset.k] = (Number(l[el.dataset.k]) + 1) % LOOK[el.dataset.k].length; commit(); return false; },
  lookrandom: el => { Object.assign(lookTarget(el.dataset.id), randomLook()); commit(); return false; },
  equip: el => { const i = itemById(el.dataset.id); const on = !i.equipped; if (i.type === 'armor') hero().items.forEach(x => { if (x.type === 'armor') x.equipped = false; }); i.equipped = on; },
  drink: el => {
    const c = hero(), i = itemById(el.dataset.id), r = Dice.roll(i.value);
    if (!r) return false;
    c.hp = Math.min(c.hpMax, c.hp + r.total); consume(c, i);
    playFx('heal'); chronicle(`${c.name} usa ${i.name} e recupera ${r.total} PF`);
  },
  sell: el => { const c = hero(), i = itemById(el.dataset.id); c.coins += Math.floor((Number(i.price) || 0) / 2); consume(c, i); },
  buy: el => {
    const c = gear(hero()), s = shopFor(c)[el.dataset.i];
    if (c.coins < s[3]) return alert('Monete insufficienti.'), false;
    c.coins -= s[3]; give(c, s); beep(880); beep(1320, 0.08);
  },
  rest: () => { const c = hero(); c.hp = c.hpMax; c.slots = 0; playFx('heal'); }
});
document.addEventListener('change', e => {
  if (e.target.dataset.pet) { const c = state.chars.find(x => x.id === e.target.dataset.pet); c.pet = e.target.value; commit(); }
});

/* ---------- Animazioni delle due ambientazioni ---------- */
function playFx(type, text = '') {
  const layer = document.body.appendChild(document.createElement('div'));
  layer.className = `fx fx-${type}`;
  layer.innerHTML = `<div>${type === 'stamp' ? 'CASO CHIUSO' : esc(text)}</div>` + (/fire|levelup|heal|trophy/.test(type) ? '<i></i>'.repeat(18) : '');
  layer.querySelectorAll('i').forEach(i => { i.style.left = `${rand(100)}%`; i.style.top = `${30 + rand(60)}%`; i.style.animationDelay = `${rand(30) / 100}s`; });
  setTimeout(() => layer.remove(), type === 'stamp' ? 2800 : 1500);
  const tune = { slash: [[900, 0], [300, .06]], fire: [[180, 0], [140, .1], [90, .2]], heal: [[523, 0], [659, .1], [880, .2]], levelup: [[523, 0], [659, .1], [784, .2], [1047, .3], [1319, .4]], trophy: [[784, 0], [1175, .15]], flash: [[2200, 0]], stamp: [[90, .25]], lens: [[660, 0], [990, .12]], shot: [[60, 0], [45, .04]] }[type] || [];
  tune.forEach(([f, t]) => beep(f, t, 0.18));
}

/* ---------- Dado 3D ---------- */
function animate(r) {
  const stage = $('#stage');
  clearTimeout(hideTimer); clearTimeout(showTimer);
  stage.className = 'show';
  const sides = r.dice.find(d => !d.dropped)?.sides || 20;
  const sidesFaces = ['front', 'back', 'right', 'left', 'top', 'bottom'].map((f, i) => `<b class="${f}">${i ? rand(sides) + 1 : r.total}</b>`).join('');
  stage.innerHTML = `<div class="cube-wrap"><div class="cube ${r.crit || ''}">${sidesFaces}</div></div>`;
  for (let i = 0; i < 7; i++) beep(160 + i * 35, i * 0.1, 0.05);
  showTimer = setTimeout(() => {
    const text = `${r.who ? r.who + ' · ' : ''}${r.crit === 'success' ? 'Successo critico!' : r.crit === 'fail' ? 'Fallimento critico…' : r.label}`;
    stage.innerHTML = `<div class="big ${r.crit || ''}"><div>${Number(r.total)}<small>${esc(text)}</small></div></div>`;
    if (r.crit === 'success') [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.1, 0.25));
    if (r.crit === 'fail') [220, 165, 110].forEach((f, i) => beep(f, i * 0.18, 0.3));
    renderKeep();
    hideTimer = setTimeout(() => stage.className = '', 1400);
  }, 900);
}

// tiro di prova registrato nel diario dei dadi; restituisce il totale
function check(c, statIndex, label, bonus = 0) {
  const s = c.stats[statIndex] || c.stats[0];
  const used = [...c.effects.filter(e => !e.scope || e.scope === s.name), ...envEffects([s.name])];
  const r = Dice.roll(`1d20${sign(mod(s.value) + bonus)}`, used);
  used.forEach(e => { if (e.uses) e.uses--; });
  c.effects = c.effects.filter(e => e.uses !== 0);
  state.log.unshift({ ...r, id: uid(), who: c.name || 'Senza nome', label });
  state.log = state.log.slice(0, 50);
  animate(state.log[0]);
  return r.total;
}

/* ---------- Musica d'ambiente generata al momento ---------- */
const TUNES = {
  fantasy: { notes: [262, 294, 330, 392, 440, 523], speed: 420, wave: 'triangle' },
  town: { notes: [330, 392, 440, 494, 587], speed: 300, wave: 'triangle' },
  cave: { notes: [98, 110, 131, 147], speed: 900, wave: 'sine' },
  detective: { notes: [147, 175, 196, 208, 220, 262], speed: 520, wave: 'sine' },
  battle: { notes: [110, 110, 147, 165, 110, 196], speed: 170, wave: 'square' },
  boss: { notes: [82, 87, 82, 110, 82, 117], speed: 140, wave: 'sawtooth' }
};
let musicOn = false, musicStep = 0;
function ambience() {
  const cb = ent('combat');
  if (cb && !cb.over) return cb.foes.some(f => f.boss) ? 'boss' : 'battle';
  const c = hero();
  if (c && c.inside) return 'cave';
  return urbanGame(c) ? 'detective' : 'fantasy';
}
function musicTick() {
  const t = TUNES[ambience()];
  if (musicOn) {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), now = audio.currentTime;
    o.type = t.wave; o.frequency.value = t.notes[(musicStep++ * 3 + rand(3)) % t.notes.length];
    g.gain.setValueAtTime(0.025, now); g.gain.exponentialRampToValueAtTime(0.001, now + t.speed / 600);
    o.connect(g).connect(audio.destination); o.start(now); o.stop(now + t.speed / 600);
  }
  setTimeout(musicTick, t.speed);
}

/* ---------- Campagne separate ---------- */
const campaigns = () => { try { return JSON.parse(localStorage.getItem('tavolo-campagne')) || []; } catch { return []; } };
function campaignPanel() {
  const current = localStorage.getItem('tavolo-campagna') || '';
  const all = [{ id: '', name: 'Campagna principale' }, ...campaigns()];
  return `<div class="panel"><h2>Campagne</h2><div class="row">${all.map(k => `<button class="${k.id === current ? 'on' : ''}" data-act="campaign" data-id="${esc(k.id)}">${esc(k.name)}</button>`).join('')}</div>
    <div class="row"><label>Nuova campagna<input id="campName"></label><button data-act="newcampaign">Crea</button></div></div>`;
}
function openCampaign(id) {
  if (Net.role) return alert('Esci dalla stanza prima di cambiare campagna.'), false;
  save(); localStorage.setItem('tavolo-campagna', id); location.reload(); return false;
}
Object.assign(actions, {
  campaign: el => openCampaign(el.dataset.id),
  newcampaign: () => {
    const name = $('#campName').value.trim();
    if (!name || Net.role) return false;
    const id = uid();
    localStorage.setItem('tavolo-campagne', JSON.stringify([...campaigns(), { id, name }]));
    return openCampaign(id);
  }
});
