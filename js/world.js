// PNG e dialoghi, interni, incontri, missioni, scene, voti, meteo e riassunto.
// I segreti stanno in gm.x, sul solo dispositivo del narratore: i giocatori
// inviano un'intenzione (c.intent) e il "regista" risponde.
const secrets = () => { const x = gm.x; x.npc ||= {}; x.done ||= {}; x.lab ||= {}; x.replies ||= []; x.traps ||= {}; x.pos ||= {}; x.encounters ??= false; return x; };
const clock = () => ent('clock') || { id: 'clock', kind: 'clock', time: 'giorno', weather: 'sereno' };
const TIMES = ['alba', 'giorno', 'tramonto', 'notte'], WEATHER = ['sereno', 'pioggia', 'nebbia', 'tempesta'];

// giorno, notte e meteo cambiano alcuni tiri
function envEffects(scope) {
  const { time, weather } = clock(), out = [];
  const names = scope.join(' ');
  if (time === 'notte' && /Saggezza|Intuito|Percezione|Osservazione/.test(names)) out.push({ type: 'bonus', value: -2, name: 'Buio (−2)' });
  if (time === 'notte' && /Furtività|Pedinamento/.test(names)) out.push({ type: 'bonus', value: 2, name: 'Favore delle tenebre (+2)' });
  if (weather === 'tempesta' && /Destrezza|Riflessi|Acrobazia|Guida/.test(names)) out.push({ type: 'bonus', value: -2, name: 'Tempesta (−2)' });
  if (weather === 'nebbia' && /Percezione|Osservazione/.test(names)) out.push({ type: 'svantaggio', name: 'Nebbia' });
  return out;
}

/* ---------- Interni ---------- */
function seeded(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return n => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return (h >>> 8) % n; };
}
function interior(base, idx) {
  const place = base.places[idx], id = `${base.id}_${idx}`, w = 16, h = 11, r = seeded(id);
  const grid = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (!x || !y || x === w - 1 || y === h - 1 ? 'x' : 'o')));
  for (let y = 1; y < h - 1; y++) grid[y][10] = 'x';
  const door = 2 + r(h - 4), open = ent(`open_${id}`);
  grid[door][10] = open ? 'o' : 'D';
  for (let i = 0; i < 7; i++) { const x = 2 + r(7), y = 2 + r(h - 4); if (y !== door && x !== 5) grid[y][x] = 'u'; }
  const chest = { x: 13, y: 2 + r(h - 4) };
  grid[chest.y][chest.x] = 'h';
  return { id, inner: true, fog: false, genre: base.genre, w, h, tiles: grid.map(x => x.join('')).join(''), door: { x: 10, y: door }, chest, places: [{ kind: 'exit', name: `Uscita · ${place.name}`, x: 5, y: h - 2 }] };
}
function areaOf(c) {
  const base = state.journal.maps[0];
  const inside = base && c?.inside?.startsWith(base.id + '_') ? Number(c.inside.split('_')[1]) : -1;
  return base?.places[inside] ? interior(base, inside) : base;
}

/* ---------- PNG e dialoghi ---------- */
const PERSONALITIES = ['cordiale', 'burbero', 'misterioso', 'codardo', 'arrogante'];
const VOICE = {
  cordiale: { ciao: ['Benvenuti, amici! Che piacere vedere facce nuove.', 'Salve! Posso offrirvi qualcosa?'], info: ['Volentieri: {info}', 'Vi dico quello che so. {info}'], no: ['Vorrei aiutarvi, davvero, ma non oggi.'] },
  burbero: { ciao: ['Che volete?', 'Se siete venuti a perdere tempo, la porta è là.'], info: ['E va bene. {info}', '{info} E ora lasciatemi in pace.'], no: ['Non sono affari vostri.'] },
  misterioso: { ciao: ['Vi aspettavo… o forse no.', 'Le ombre parlano di voi.'], info: ['Ascoltate bene, lo dirò una volta sola: {info}'], no: ['Non è ancora il momento.'] },
  codardo: { ciao: ['O-oh! Mi avete spaventato!', 'Non ho fatto niente, giuro!'], info: ['Va bene, va bene! {info} Non dite che ve l’ho detto io.'], no: ['Se parlo, quelli mi fanno fuori!'] },
  arrogante: { ciao: ['Sapete con chi state parlando?', 'Siate brevi: il mio tempo vale.'], info: ['Persino voi dovreste capirlo: {info}'], no: ['Non discuto con gente come voi.'] }
};
function context(n, c) {
  const k = clock(), clues = state.journal.clues;
  const last = state.log.find(r => r.who === c.name);
  if (n.mood <= -3) return pick(['Sparite dalla mia vista!', 'Con voi ho chiuso.']);
  if (n.hp < n.hpMax / 2) return pick(['Sono ferito… fate piano.', 'Ahh… un guaritore, vi prego.']);
  if (c.hp < c.hpMax / 3) return 'Per tutti gli dèi, siete ridotti male! Cosa vi è successo?';
  if (k.weather === 'tempesta' && rand(2)) return 'Con questa tempesta non si dovrebbe stare in giro.';
  if (k.time === 'notte' && rand(2)) return 'A quest’ora? Solo guai si aggirano di notte.';
  if (ent('lastfight')?.over === 'win' && rand(3) === 0) return 'Ho sentito dello scontro. Pare che ve la siate cavata bene.';
  if (last?.crit === 'fail' && rand(2)) return 'Vi ho visti poco fa… che figura, eh?';
  if (clues.length && rand(3) === 0) return `Si mormora che stiate indagando su “${clues[clues.length - 1].text}”. Attenti.`;
  if (n.mood >= 3) return 'Eccovi, i miei preferiti!';
  return null;
}
function reply(n, type, c, roll, arg) {
  const s = secrets().npc[n.id] || {}, v = VOICE[n.personality] || VOICE.cordiale;
  const custom = (s.lines || []).filter(l => l.when === 'sempre' || (l.when === 'amico' && n.mood > 1) || (l.when === 'ostile' && n.mood < 0) || (l.when === 'indizi' && state.journal.clues.length) || (l.when === 'notte' && clock().time === 'notte'));
  const info = s.info || pick(['Di recente si sono visti forestieri.', 'Cercate dove nessuno guarda.', 'Non fidatevi di chi sorride troppo.']);
  const fill = a => pick(a).replace('{info}', info);
  if (type === 'greet') return (custom.length && rand(2) ? pick(custom).text : context(n, c)) || fill(v.ciao);
  if (type === 'ask') return n.mood >= 2 ? fill(v.info) : fill(v.no);
  if (type === 'persuade') { if (roll >= 12) { n.mood = Math.min(5, n.mood + 2); return fill(v.info); } n.mood--; return fill(v.no); }
  if (type === 'threaten') { n.mood = Math.max(-5, n.mood - 3); return roll >= 14 ? `Calma! Calma! ${info}` : 'Mi minacciate? Ve ne pentirete!'; }
  if (type === 'gift') { n.mood = Math.min(5, n.mood + 1); return pick(['Oh, grazie. Siete generosi.', 'Questo sì che scioglie la lingua.']); }
  // interrogatorio: la pressione sale, e la prova giusta fa crollare l'alibi
  const proof = s.proof && String(arg).toLowerCase().includes(s.proof.toLowerCase());
  if (type === 'calm') n.pressure += roll >= 12 ? 15 : 5;
  if (type === 'push') n.pressure += roll >= 14 ? 25 : -10;
  if (type === 'proof') n.pressure += proof ? 60 : -15;
  n.pressure = Math.max(0, Math.min(100, n.pressure));
  if (type === 'proof' && proof) { n.broken = true; chronicle(`L'alibi di ${n.name} crolla`); playFx('lens'); if (n.pressure < 100) return 'Quella… dove l’avete trovata? Va bene, ho mentito sul mio alibi.'; }
  if (n.pressure >= 100) { n.pressure = 100; chronicle(`${n.name} cede all'interrogatorio`); return s.confession || 'Basta! Vi dirò tutto quello che so… ' + info; }
  if (type === 'proof') return 'E quella cosa cosa dovrebbe provare?';
  return n.pressure > 60 ? 'Io… io non ricordo bene, lasciatemi respirare.' : `Ve l’ho già detto. ${n.alibi || 'Non c’entro niente.'}`;
}

/* ---------- Regista: intenzioni dei giocatori ---------- */
function handle(c, it) {
  const x = secrets(), n = it.target && ent(it.target);
  if (n?.kind === 'npc') {
    n.say = reply(n, it.type, c, it.roll, it.arg); n.to = c.name; n.sayN = Date.now();
    return;
  }
  if (it.type === 'analyze') {
    const card = ent(it.target);
    if (!card) return;
    card.result = it.roll >= 12 ? x.lab[card.id] || 'Nessuna traccia utile.' : 'Analisi inconcludente: riprovate.';
    if (it.roll >= 12) chronicle(`Analizzata la prova “${card.title}”`);
  }
  if (it.type === 'accuse') {
    const ok = x.culprit && it.arg === x.culprit, who = ent(it.arg)?.name || '?';
    chronicle(`${c.name} accusa ${who}: ${ok ? 'colpevole' : 'accusa sbagliata'}`);
    showScene(ok ? 'Caso risolto' : 'Accusa sbagliata', ok ? `${who} è il colpevole. La città può tornare a dormire.` : `${who} ha un alibi solido. Il vero colpevole è ancora libero.`, ok ? 'stamp' : 'flash');
    if (ok) state.chars.forEach(h => { addXp(h, 150); award(h, 'Caso chiuso'); });
  }
}
function showScene(title, text, fx = '') { put({ id: 'scene', kind: 'scene', title, text, fx, n: Date.now() }); }
const loot = (c, why) => { gear(c); const s = pick(shopFor(c).filter(i => i[3] <= 90)), coins = 10 + rand(30); c.coins += coins; give(c, s); put({ id: 'lootfx', kind: 'fx', type: 'trophy', text: `${c.name}: ${why} ${coins} monete e ${s[0]}`, n: Date.now() }); };

// eventi legati al movimento: forzieri, porte, trappole, incontri
function moved(c, area) {
  const x = secrets(), p = c.pos;
  if (area.inner) {
    const trap = `${area.id}:${p.x}:${p.y}`;
    if (!x.traps[trap] && p.x > 1 && p.x < 9 && p.y < area.h - 2 && seeded('t' + trap + x.salt)(100) < 6) {
      x.traps[trap] = true;
      if (Dice.roll1(20) + statMod(c, 1) >= 13) put({ id: 'trapfx', kind: 'fx', type: 'flash', text: `${c.name} schiva una trappola!`, n: Date.now() });
      else { const d = Dice.roll('1d6').total; c.hp = Math.max(0, c.hp - d); put({ id: 'trapfx', kind: 'fx', type: 'slash', text: `Trappola! ${c.name} perde ${d} PF`, n: Date.now() }); chronicle(`${c.name} scatta una trappola`); }
    }
  } else if (x.encounters && !ent('combat') && area.places.every(q => Math.hypot(q.x - p.x, q.y - p.y) > 4) && rand(100) < 4) {
    const list = FOES[area.genre === 'detective' ? 'detective' : 'fantasy'].filter(f => !f[0].startsWith('BOSS') && f[5] <= 45);
    startCombat([foeFrom(pick(list)), ...(rand(3) ? [] : [foeFrom(pick(list), ' 2')])]);
  }
}

function direct() {
  if (!isNarrator()) return;
  const x = secrets();
  x.salt ||= uid();
  let changed = false;
  for (const c of state.chars) {
    if (c.intent && x.done[c.id] !== c.intent.n) { x.done[c.id] = c.intent.n; handle(c, c.intent); changed = true; }
    const key = c.pos ? `${c.pos.map}:${c.pos.x}:${c.pos.y}` : '';
    if (key && x.pos[c.id] !== key) {
      const first = !x.pos[c.id];
      x.pos[c.id] = key;
      const area = areaOf(c);
      if (!first && area?.id === c.pos.map) { moved(c, area); changed = true; }
    }
  }
  const cb = ent('combat');
  if (cb && !cb.over && cb.order[cb.turn].t === 'foe' && Date.now() - cb.n > 1600) { foeAct(); changed = true; }
  if (cb && !cb.over && cb.order[cb.turn].t === 'pc' && !canAct(cb, cb.order[cb.turn])) { endTurn(cb); changed = true; }
  if (cb?.over && !cb.paid) { payout(cb); put({ id: 'lastfight', kind: 'memo', over: cb.over }); changed = true; }
  if (changed) { saveGm(); commit(); }
}

/* ---------- Effetti e avvisi su ogni dispositivo ---------- */
const seenFx = new Map();
let booted = false;
function watch() {
  const fresh = (key, n) => { const is = n && seenFx.get(key) !== n; seenFx.set(key, n); return is && booted; };
  for (const e of ents('fx')) if (fresh(e.id, e.n)) playFx(e.type, e.text);
  const cb = ent('combat');
  if (cb && fresh('fight', cb.foes[0]?.id)) { view = 'fight'; draft = null; render(); }
  if (cb && fresh('hit', cb.fx?.n)) {
    playFx(cb.fx.type);
    const t = main.querySelector(`[data-fighter="${CSS.escape(String(cb.fx.target))}"]`);
    if (t) { t.classList.add('hit-' + cb.fx.type); setTimeout(() => t.classList.remove('hit-' + cb.fx.type), 700); }
  }
  const s = ent('scene');
  if (s && fresh('scene', s.n)) openScene(s);
  for (const n of ents('npc')) if (fresh('say' + n.id, n.sayN)) { beep(440, 0, .06); renderKeep(); }
  document.body.dataset.weather = clock().weather;
  document.body.dataset.time = clock().time;
  booted = true;
}
function openScene(s) {
  document.getElementById('scene')?.remove();
  const d = document.body.appendChild(document.createElement('div'));
  d.id = 'scene';
  d.innerHTML = `<div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p><button>Continua</button></div>`;
  d.querySelector('button').onclick = () => d.remove();
  if (s.fx) playFx(s.fx);
}

/* ---------- Pannelli sotto la mappa ---------- */
const near = (a, b) => a && b && a.map === b.map && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
function intent(type, target, arg = '', stat = -1, label = '') {
  const c = hero();
  c.intent = { n: Date.now(), type, target, arg, roll: stat >= 0 ? check(c, stat, label) : 0 };
}
let talking = '';
function around() {
  const c = hero(), base = state.journal.maps[0];
  if (!c || !base) return '';
  const area = areaOf(c), p = { map: area.id, ...posOf(area, c) };
  const out = [];
  const idx = area.inner ? -1 : area.places.findIndex(q => Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1);
  if (idx >= 0) out.push(`<button class="primary" data-act="enter" data-i="${idx}">Entra: ${esc(area.places[idx].name)}</button>`);
  if (area.inner) {
    const by = t => Math.abs(t.x - p.x) + Math.abs(t.y - p.y) <= 1;
    if (near({ map: area.id, ...area.places[0] }, p)) out.push('<button data-act="leaveplace">Esci</button>');
    if (area.tiles[area.door.y * area.w + area.door.x] === 'D' && by(area.door)) out.push('<button data-act="picklock">Scassina la porta (prova)</button>');
    if (by(area.chest) && !ent(`loot_${area.id}`)) out.push('<button data-act="openchest">Apri il forziere</button>');
    if (!ent(`search_${area.id}_${c.id}`)) out.push('<button data-act="search">Cerca oggetti nascosti (prova)</button>');
  }
  const folk = ents('npc').filter(n => near(n.pos, p));
  out.push(...folk.map(n => `<button data-act="talk" data-id="${esc(n.id)}">Parla con ${esc(n.name)}</button>`));
  const n = ent(talking);
  let chat = '';
  if (n && near(n.pos, p)) {
    const proofs = [...state.journal.clues.map(k => k.text), ...ents('card').map(k => k.title)];
    const interrogate = urbanGame(c) ? `<h3>Interrogatorio · pressione ${Number(n.pressure)}%${n.broken ? ' · alibi crollato' : ''}</h3><div class="pressure"><i style="width:${Number(n.pressure)}%"></i></div>
      <p class="muted">Alibi dichiarato: ${esc(n.alibi || 'nessuno')}</p>
      <div class="row"><button data-act="line" data-t="calm">Con calma</button><button data-act="line" data-t="push">Insisti</button>
      <label>Prova<select id="proofPick">${proofs.map(t => `<option>${esc(t)}</option>`).join('')}</select></label><button data-act="line" data-t="proof">Mostra la prova</button></div>` : '';
    chat = `<div class="panel chat"><h2>${esc(n.name)}</h2><div class="row">${portrait(n.look, 96)}<div class="bubble">${n.say ? `${esc(n.say)}<span class="muted"> — a ${esc(n.to)}</span>` : '…'}</div></div>
      <p class="muted">${esc([n.race, n.role, n.personality].filter(Boolean).join(' · '))} · ${n.mood >= 2 ? 'ben disposto' : n.mood <= -2 ? 'ostile' : 'diffidente'}</p>
      <div class="row"><button data-act="line" data-t="greet">Saluta</button><button data-act="line" data-t="ask">Chiedi informazioni</button>
      <button data-act="line" data-t="persuade">Persuadi</button><button data-act="line" data-t="threaten">Minaccia</button><button data-act="line" data-t="gift">Regala 5 monete</button></div>${interrogate}</div>`;
  }
  return `<div class="row around">${out.join('')}</div>${chat}`;
}
const baseMapView = mapView;
mapView = () => baseMapView() + around();

function enterArea(c, inside, x, y) {
  c.inside = inside;
  const area = areaOf(c);
  c.pos = { map: area.id, x: x ?? area.places[0].x, y: y ?? area.places[0].y };
}
Object.assign(actions, {
  enter: el => { const c = hero(), base = state.journal.maps[0]; c.outside = { x: posOf(base, c).x, y: posOf(base, c).y }; enterArea(c, `${base.id}_${el.dataset.i}`); beep(300, 0, .1); beep(200, .1, .1); },
  leaveplace: () => { const c = hero(), base = state.journal.maps[0]; enterArea(c, '', c.outside?.x, c.outside?.y); },
  picklock: () => {
    const c = hero(), area = areaOf(c), tools = (c.items || []).some(i => i.name === 'Grimaldelli') ? 2 : 0;
    if (check(c, 1, 'Scasso', tools) >= 13) put({ id: `open_${area.id}`, kind: 'flag' });
  },
  openchest: () => { const c = hero(), area = areaOf(c); put({ id: `loot_${area.id}`, kind: 'flag' }); loot(c, 'trova'); chronicle(`${c.name} apre un forziere`); },
  search: () => {
    const c = hero(), area = areaOf(c);
    put({ id: `search_${area.id}_${c.id}`, kind: 'flag' });
    if (check(c, 4, 'Ricerca') >= 14) { loot(c, 'scopre un nascondiglio con'); playFx('lens'); }
  },
  talk: el => { talking = el.dataset.id; intent('greet', talking); },
  line: el => {
    const t = el.dataset.t, c = gear(hero());
    if (t === 'gift') { if (c.coins < 5) return alert('Monete insufficienti.'), false; c.coins -= 5; }
    const stat = { persuade: c.stats.length - 1, threaten: 0, calm: c.stats.length - 1, push: 4 }[t] ?? -1;
    intent(t, talking, t === 'proof' ? $('#proofPick').value : '', Math.min(stat, c.stats.length - 1), `Parlare: ${t === 'threaten' ? 'minaccia' : 'persuasione'}`);
  }
});

/* ---------- Tavolo: missioni, voti, messaggi ---------- */
function tableExtras() {
  const k = clock(), v = ent('vote'), c = hero();
  const quests = ents('quest').map(q => `<div class="entry"><b class="${q.done ? 'success' : ''}">${esc(q.title)}</b> <span class="muted">${Number(q.xp)} PE, ${Number(q.coins)} monete</span><br>
    ${q.goals.map((g, i) => `<button data-act="goal" data-id="${esc(q.id)}" data-i="${i}" ${isNarrator() ? '' : 'disabled'}>${g.done ? '☑' : '☐'} ${esc(g.text)}</button>`).join(' ')}</div>`).join('');
  const voting = v ? `<div class="panel"><h2>Votazione: ${esc(v.q)}</h2>${v.opts.map((o, i) => {
    const who = state.chars.filter(h => h.vote?.n === v.n && h.vote.i === i).map(h => h.name);
    return `<div class="row"><button data-act="vote" data-i="${i}" class="${c?.vote?.n === v.n && c.vote.i === i ? 'on' : ''}">${esc(o)}</button> <span class="muted">${who.length} ${esc(who.join(', '))}</span></div>`;
  }).join('')}${isNarrator() ? '<button data-act="endvote">Chiudi il voto</button>' : ''}</div>` : '';
  return `<p class="muted">Ora: ${esc(k.time)} · Tempo: ${esc(k.weather)}</p>${voting}${quests ? `<div class="panel"><h2>Missioni</h2>${quests}</div>` : ''}`;
}
const baseTableView = tableView;
tableView = () => (activeChar() ? tableExtras() : '') + baseTableView();

const baseWhisperPanel = whisperPanel;
whisperPanel = () => baseWhisperPanel() + (Net.role === 'guest' ? '<div class="panel"><h2>Rispondi al narratore</h2><div class="row"><label>Solo il narratore lo leggerà<input id="replyText"></label><button data-act="reply">Invia</button></div></div>' : '');

/* ---------- Regia del narratore ---------- */
function director() {
  const x = secrets(), k = clock(), base = state.journal.maps[0];
  const genre = hero()?.genre === 'detective' ? 'detective' : 'fantasy', g = GENRES[genre];
  const opt = a => a.map(v => `<option>${esc(v)}</option>`).join('');
  const npcs = ents('npc').map(n => { const s = x.npc[n.id] || {}; return `<div class="entry">${portrait(n.look, 48)} <b>${esc(n.name)}</b> <span class="muted">${esc(n.race || n.role)}</span>
    <button data-act="culprit" data-id="${esc(n.id)}" class="${x.culprit === n.id ? 'on' : ''}">Colpevole</button><button data-act="npcfight" data-id="${esc(n.id)}">Combatti</button><button data-act="delent" data-id="${esc(n.id)}">Togli</button>
    <div class="muted">${s.lines?.length ? `${s.lines.length} battute tue` : ''}</div>
    <div class="row"><label>Nuova battuta<input id="ln_${esc(n.id)}"></label><label>Quando<select id="lw_${esc(n.id)}">${opt(['sempre', 'amico', 'ostile', 'indizi', 'notte'])}</select></label><button data-act="addline" data-id="${esc(n.id)}">Aggiungi</button></div></div>`; }).join('');
  return `<div class="table"><div>
    <div class="panel"><h2>Crea un PNG</h2>${portrait(draftLook(), 96)}${lookEditor('draft', draftLook())}
      <div class="row"><label>Nome<input id="nName"></label>${g.races ? `<label>Razza<select id="nRace">${opt(g.races)}</select></label>` : ''}
      <label>${esc(g.classLabel)}<input id="nRole"></label><label>Carattere<select id="nPers">${opt(PERSONALITIES)}</select></label></div>
      <label>Dove<select id="nWhere">${base ? base.places.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('') : '<option value="">Prima crea la mappa</option>'}</select></label>
      <label>Cosa sa (lo dice se convinto)<input id="nInfo"></label>
      <label>Alibi che dichiara<input id="nAlibi"></label>
      <label>Segreto: parola della prova che lo smentisce<input id="nProof"></label>
      <label>Segreto: cosa confessa<input id="nConf"></label>
      <button class="primary" data-act="addnpc">Aggiungi alla mappa</button></div>
    <div class="panel"><h2>Personaggi del mondo</h2>${npcs || '<p class="muted">Nessuno.</p>'}</div>
  </div><div>
    <div class="panel"><h2>Atmosfera</h2><div class="row">${TIMES.map(t => `<button class="${k.time === t ? 'on' : ''}" data-act="time" data-v="${t}">${t}</button>`).join('')}</div>
      <div class="row">${WEATHER.map(t => `<button class="${k.weather === t ? 'on' : ''}" data-act="weather" data-v="${t}">${t}</button>`).join('')}</div>
      <button data-act="encounters" class="${x.encounters ? 'on' : ''}">Incontri casuali: ${x.encounters ? 'sì' : 'no'}</button></div>
    <div class="panel"><h2>Scena per tutti</h2><label>Titolo<input id="sTitle"></label><label>Racconto<textarea id="sText"></textarea></label><label class="check"><input type="checkbox" id="sChapter"> Introduzione di capitolo (testo che si scrive da solo)</label><button data-act="scene">Mostra a tutti</button></div>
    <div class="panel"><h2>Votazione</h2><label>Domanda<input id="vQ"></label><label>Scelte, separate da virgola<input id="vO"></label><button data-act="newvote">Apri il voto</button></div>
    <div class="panel"><h2>Nuova missione</h2><label>Titolo<input id="qT"></label><label>Obiettivi, separati da virgola<input id="qG"></label>
      <div class="row"><label>Esperienza<input id="qX" type="number" value="100"></label><label>Monete<input id="qC" type="number" value="30"></label></div><button data-act="quest">Assegna</button></div>
    <div class="panel"><h2>Risposte dei giocatori</h2>${x.replies.map(r => `<div class="entry"><b>${esc(r.who)}</b>: ${esc(r.text)}</div>`).join('') || '<p class="muted">Nessuna.</p>'}</div>
    <div class="panel"><h2>Riassunto della sessione</h2><button data-act="summary">Scrivi nel diario</button></div>
  </div></div>`;
}
const baseGmView = gmView;
gmView = () => baseGmView() + (gmOpen ? director() : '');

const csv = v => v.split(',').map(s => s.trim()).filter(Boolean).slice(0, 8);
const val = id => $('#' + id)?.value.trim() || '';
Object.assign(actions, {
  addnpc: () => {
    const base = state.journal.maps[0], name = val('nName');
    if (!base) return alert('Crea prima la mappa.'), false;
    if (!name) return alert('Dai un nome al personaggio.'), false;
    const place = base.places[Number(val('nWhere'))] || base.places[0], id = uid();
    const k = ents('npc').length % 3;
    put({ id, kind: 'npc', name, race: val('nRace'), role: val('nRole'), personality: val('nPers'), alibi: val('nAlibi'), look: { ...draftLook() }, mood: 0, pressure: 0, hp: 12, hpMax: 12, pos: { map: base.id, x: place.x + [1, -1, 0][k], y: place.y + [0, 0, 1][k] } });
    secrets().npc[id] = { info: val('nInfo'), proof: val('nProof'), confession: val('nConf'), lines: [] };
    npcDraftLook = randomLook(); saveGm();
    for (const f of ['nName', 'nRole', 'nInfo', 'nAlibi', 'nProof', 'nConf']) $('#' + f).value = '';
  },
  addline: el => {
    const id = el.dataset.id, text = val('ln_' + id);
    if (!text) return false;
    (secrets().npc[id] ||= {}).lines ||= [];
    secrets().npc[id].lines.push({ text, when: val('lw_' + id) }); saveGm(); $('#ln_' + id).value = '';
  },
  delent: el => { drop(el.dataset.id); delete secrets().npc[el.dataset.id]; saveGm(); },
  culprit: el => { secrets().culprit = el.dataset.id; saveGm(); },
  npcfight: el => { const n = ent(el.dataset.id); startCombat([{ ...foeFrom([n.name, 16, 12, 4, '1d6+2', 40, '']), look: n.look }]); },
  time: el => put({ ...clock(), time: el.dataset.v }),
  weather: el => put({ ...clock(), weather: el.dataset.v }),
  encounters: () => { secrets().encounters = !secrets().encounters; saveGm(); },
  scene: () => { if (!val('sTitle')) return false; showScene(val('sTitle'), val('sText'), $('#sChapter').checked ? 'chapter' : ''); chronicle(val('sTitle')); },
  newvote: () => { const opts = csv(val('vO')); if (!val('vQ') || opts.length < 2) return alert('Servono una domanda e almeno due scelte.'), false; put({ id: 'vote', kind: 'vote', q: val('vQ'), opts, n: Date.now() }); },
  vote: el => { const c = hero(), v = ent('vote'); c.vote = { n: v.n, i: Number(el.dataset.i) }; },
  endvote: () => {
    const v = ent('vote'), counts = v.opts.map((_, i) => state.chars.filter(h => h.vote?.n === v.n && h.vote.i === i).length);
    const top = Math.max(...counts), winners = v.opts.filter((_, i) => counts[i] === top);
    showScene('Il gruppo ha deciso', winners.length > 1 ? `Pareggio tra ${winners.join(' e ')}: decidete a voce.` : winners[0]);
    chronicle(`Voto “${v.q}”: ${winners.join(' / ')}`); drop('vote');
  },
  quest: () => {
    const goals = csv(val('qG'));
    if (!val('qT') || !goals.length) return alert('Servono un titolo e almeno un obiettivo.'), false;
    put({ id: uid(), kind: 'quest', title: val('qT'), goals: goals.map(text => ({ text, done: false })), xp: num(val('qX')), coins: num(val('qC')), done: false, paid: false });
  },
  goal: el => {
    const q = ent(el.dataset.id);
    if (!isNarrator()) return false;
    q.goals[el.dataset.i].done = !q.goals[el.dataset.i].done;
    q.done = q.goals.every(g => g.done);
    if (q.done && !q.paid) {
      q.paid = true;
      state.chars.forEach(c => { gear(c).coins += q.coins; addXp(c, q.xp); });
      showScene('Missione compiuta', `${q.title}: ${q.xp} esperienza e ${q.coins} monete a testa.`); chronicle(`Missione compiuta: ${q.title}`);
    }
  },
  reply: () => { const text = val('replyText'); if (!text) return false; Net.send({ t: 'reply', who: hero()?.name || 'Giocatore', text }); $('#replyText').value = ''; alert('Inviato al narratore.'); return false; },
  summary: () => {
    const events = ents('event').sort((a, b) => a.at - b.at).map(e => `• ${e.text}`);
    if (!events.length) return alert('Non è ancora successo nulla da raccontare.'), false;
    const party = state.chars.map(c => `${c.name} (liv. ${c.level || 1}, PF ${c.hp}/${c.hpMax})`).join(', ');
    state.journal.notes.push({ id: uid(), who: 'Riassunto', text: `Compagnia: ${party}\n${events.join('\n')}` });
    alert('Riassunto aggiunto al diario.');
  }
});
