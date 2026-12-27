const campaign = String(localStorage.getItem('tavolo-campagna') || '').replace(/\W/g, '');
const KEY = 'tavolo-narratore-v1' + (campaign ? '-' + campaign : '');
const VIEWS = {}; // pagine aggiunte dagli altri moduli
const MAX_PARTY = 4; // 3 giocatori più un eventuale narratore
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mod = v => Math.floor((v - 10) / 2);
const sign = n => (n >= 0 ? '+' : '') + n;

const blankState = () => ({ chars: [], log: [], journal: { notes: [], clues: [], maps: [], ents: [] }, active: null });
let state = blankState();
let view = 'party';
let draft = null; // personaggio in modifica

const Net = Sync.Net;
let shadow = Sync.snapshot(state); // ciò che gli altri dispositivi conoscono già
let personal = null; // da ospite: il proprio salvataggio, separato dalla stanza
const mine = new Set(); // da ospite: i personaggi di questo dispositivo

function save() {
  if (Net.role === 'guest' && personal) {
    for (const c of state.chars) {
      if (!mine.has(c.id)) continue;
      const i = personal.chars.findIndex(x => x.id === c.id);
      if (i < 0) personal.chars.push(c); else personal.chars[i] = c;
    }
    localStorage.setItem(KEY, JSON.stringify(personal));
  } else localStorage.setItem(KEY, JSON.stringify(state));
  if (Net.role === 'guest') Net.send({ t: 'seat', chars: [...mine] });
  if (Net.role) {
    const ops = Sync.diff(shadow, state);
    if (ops.length) { Net.send({ t: 'ops', ops }); shadow = Sync.snapshot(state); }
  }
}
const ownChars = () => (Net.role === 'guest' ? state.chars.filter(c => mine.has(c.id)) : state.chars);
const activeChar = () => ownChars().find(c => c.id === state.active) || ownChars()[0];
const genreOf = c => GENRES[c?.genre] || GENRES.fantasy;

function newChar(genre = 'fantasy') {
  const g = GENRES[genre];
  return {
    id: uid(), genre, name: '', race: '', cls: '', age: '', look: '', story: '', interests: '',
    stats: g.stats.map(n => ({ name: n, value: 10 })),
    skills: [], weapons: [], inventory: '', hp: 10, hpMax: 10, effects: []
  };
}

/* ---------- Dati esterni ---------- */
// File importati e messaggi di rete non sono fidati: id e numeri finiscono nell'HTML.
const cleanId = v => String(v ?? '').replace(/\W/g, '') || uid();
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = v => String(v ?? '').slice(0, 5000);
const list = v => (Array.isArray(v) ? v.slice(0, 200) : []);

function cleanChar(c) {
  const out = { id: cleanId(c.id), genre: Object.hasOwn(GENRES, c.genre) ? c.genre : 'fantasy' };
  for (const k of ['name', 'race', 'cls', 'age', 'look', 'story', 'interests', 'inventory']) out[k] = str(c[k]);
  out.hp = num(c.hp); out.hpMax = Math.max(1, num(c.hpMax, 1));
  out.stats = list(c.stats).map(s => ({ name: str(s.name), value: num(s.value, 10) }));
  out.skills = list(c.skills).map(s => ({ name: str(s.name), stat: str(s.stat) }));
  out.weapons = list(c.weapons).map(w => ({ name: str(w.name), damage: str(w.damage) }));
  out.effects = list(c.effects).map(e => ({ name: str(e.name), type: str(e.type), value: str(e.value), scope: str(e.scope), uses: num(e.uses) || null }));
  if (c.pos) out.pos = { map: cleanId(c.pos.map), x: Math.round(num(c.pos.x)), y: Math.round(num(c.pos.y)) };
  if (c.seen) out.seen = str(c.seen);
  for (const k of EXTRA) if (c[k] !== undefined) out[k] = cleanAny(c[k]);
  return out;
}
const cleanRoll = r => ({
  id: cleanId(r.id), who: str(r.who), label: str(r.label), expr: str(r.expr), total: num(r.total),
  crit: ['success', 'fail'].includes(r.crit) ? r.crit : null,
  applied: list(r.applied).map(str),
  dice: list(r.dice).map(d => ({ sides: num(d.sides), value: num(d.value), dropped: !!d.dropped, extra: !!d.extra, rerolled: !!d.rerolled, raised: num(d.raised) }))
});
// Pulizia generica: tipi semplici, chiavi innocue, lunghezze limitate.
function cleanAny(v, depth = 0) {
  if (typeof v === 'string') return v.slice(0, 4000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v;
  if (depth > 5 || v === null || typeof v !== 'object') return null;
  if (Array.isArray(v)) return v.slice(0, 500).map(x => cleanAny(x, depth + 1));
  return Object.fromEntries(Object.entries(v).filter(([k]) => /^[\w:]{1,60}$/.test(k) && k !== '__proto__').map(([k, x]) => [k, cleanAny(x, depth + 1)]));
}
const EXTRA = ['items', 'coins', 'xp', 'level', 'trophies', 'slots', 'pet', 'look_', 'inside', 'outside', 'intent', 'vote'];
const cleaners = {
  chars: cleanChar, log: cleanRoll,
  ents: e => ({ ...cleanAny(e), id: cleanId(e.id), kind: cleanId(e.kind) }),
  notes: n => ({ id: cleanId(n.id), who: str(n.who), text: str(n.text) }),
  clues: c => ({ id: cleanId(c.id), text: str(c.text), done: !!c.done }),
  maps: m => {
    const w = Math.min(60, Math.max(8, num(m.w, 40))), h = Math.min(60, Math.max(8, num(m.h, 28)));
    const at = (v, max) => Math.min(max - 1, Math.max(0, Math.round(num(v))));
    const places = list(m.places).slice(0, 20).map(p => ({ kind: str(p.kind), name: str(p.name).slice(0, 40), x: at(p.x, w), y: at(p.y, h) }));
    return { id: cleanId(m.id), fog: !!m.fog, genre: m.genre === 'detective' ? 'detective' : 'fantasy', w, h,
      tiles: str(m.tiles).replace(/[^gfmwspnrbcktl]/g, 'g'), places: places.length ? places : [{ kind: 'village', name: 'Partenza', x: 1, y: 1 }] };
  }
};
function clean(data) {
  if (!Array.isArray(data?.chars)) throw new Error('salvataggio non valido');
  const j = data.journal || {};
  // le versioni precedenti avevano il diario in un unico testo
  const notes = typeof j.notes === 'string' ? (j.notes ? [{ text: j.notes }] : []) : list(j.notes);
  return {
    chars: list(data.chars).map(cleanChar),
    log: list(data.log).slice(0, 50).map(cleanRoll),
    journal: { notes: notes.map(cleaners.notes), clues: list(j.clues).map(cleaners.clues), maps: list(j.maps).slice(0, 1).map(cleaners.maps), ents: (Array.isArray(j.ents) ? j.ents : []).slice(0, 500).map(cleaners.ents) },
    active: data.active ? cleanId(data.active) : null
  };
}

/* ---------- Stanza ---------- */
// Ridisegna senza perdere quello che si sta scrivendo (arrivano modifiche altrui).
function renderKeep() {
  if (typeof dragging !== 'undefined' && dragging) return;
  const typed = [...main.querySelectorAll('input[id], select[id], textarea[id]')].map(e => [e.id, e.value]);
  const focus = document.activeElement?.id;
  render();
  for (const [id, v] of typed) {
    const e = document.getElementById(id);
    if (e && (e.tagName !== 'SELECT' || [...e.options].some(o => o.value === v))) e.value = v;
  }
  if (focus) document.getElementById(focus)?.focus();
}

// da ospite, fuori dalla stanza si torna al proprio salvataggio
function restore() {
  if (!personal) return;
  state = clean(JSON.parse(localStorage.getItem(KEY)) || personal);
  personal = null;
  if (typeof booted !== 'undefined') booted = false;
}

const devices = () => (Net.conns.length ? `${Net.conns.length + 1} dispositivi collegati` : '1 dispositivo collegato');

function status() {
  if (!Net.role && Net.status !== 'Collegamento…') restore();
  const badge = $('#badge');
  badge.textContent = Net.role ? `Stanza ${Net.code} · ${devices()}` : '';
  renderKeep();
}

function onData(msg, conn) {
  try {
    if (msg?.t === 'full') { leaveRoom(); Net.status = 'La stanza è piena.'; return renderKeep(); }
    if (msg?.t === 'snapshot' && Net.role === 'guest') {
      const own = personal.chars;
      state = { ...clean(msg.state), active: own[0]?.id || null };
      shadow = Sync.snapshot(state);
      // porto al tavolo i miei personaggi che il narratore non ha ancora
      for (const c of own) if (!state.chars.some(x => x.id === c.id) && state.chars.length < MAX_PARTY) { const copy = structuredClone(c); delete copy.intent; delete copy.vote; state.chars.push(copy); }
      booted = false; // quello che è già successo non va rianimato
      save(); return renderKeep();
    }
    if (msg?.t === 'seat' && Net.role === 'host') { conn.seat = list(msg.chars).map(cleanId); return; }
    if (msg?.t === 'reply' && Net.role === 'host') {
      secrets().replies.unshift({ who: str(msg.who).slice(0, 60), text: str(msg.text).slice(0, 500) });
      secrets().replies.length = Math.min(secrets().replies.length, 30);
      saveGm(); playFx('trophy', 'Un giocatore ti ha risposto'); return renderKeep();
    }
    if (msg?.t === 'whisper' && Net.role === 'guest') {
      whispers.unshift({ who: 'Narratore', text: str(msg.text) });
      beep(880, 0, 0.3);
      // avviso senza cambiare pagina: chi sta compilando una scheda non perde nulla
      const stage = $('#stage');
      stage.className = 'show';
      stage.innerHTML = '<div class="big"><div>✉<small>Messaggio del narratore nel Tavolo</small></div></div>';
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => stage.className = '', 2500);
      return renderKeep();
    }
    if (msg?.t !== 'ops') return;
    let fresh = null;
    const ops = [];
    for (const op of list(msg.ops)) {
      if (!Sync.LISTS.includes(op.list)) continue;
      const id = cleanId(op.id);
      const items = op.list === 'chars' || op.list === 'log' ? state[op.list] : state.journal[op.list];
      const before = items.find(x => x.id === id);
      const known = !!before;
      const partial = !!op.partial && op.list === 'chars';
      if (partial && !before) continue; // modifica a un personaggio che non c'è più
      const item = op.item ? { ...cleaners[op.list](partial ? { ...before, ...op.item } : op.item), id } : null;
      if (Net.role === 'host' && op.list === 'chars' && item && !known && state.chars.length >= MAX_PARTY) {
        conn.send({ t: 'ops', ops: [{ list: 'chars', id, item: null }] });
        continue;
      }
      if (op.list === 'log' && item && !known) fresh = item;
      Sync.applyOp(state, { list: op.list, id, item });
      // agli altri si inoltrano gli stessi campi ricevuti, già ripuliti
      ops.push(partial ? { list: op.list, id, partial, item: Object.fromEntries(Object.keys(op.item).filter(k => k in item).map(k => [k, item[k]])) } : { list: op.list, id, item });
    }
    shadow = Sync.snapshot(state);
    if (Net.role === 'host') Net.send({ t: 'ops', ops }, conn);
    save();
    if (fresh) animate(fresh); else renderKeep();
  } catch (e) { console.error('Messaggio ignorato', e); }
}

async function openRoom(role, code) {
  if (Net.role || Net.status === 'Collegamento…') return;
  if (role === 'guest') {
    personal = structuredClone(state);
    mine.clear(); personal.chars.forEach(c => mine.add(c.id));
  }
  try {
    await Net.open(role, code, {
      status,
      data: onData,
      connected: conn => { if (role === 'host') conn.send({ t: 'snapshot', state: { ...state, active: null } }); }
    });
    shadow = Sync.snapshot(state);
  } catch (e) { Net.close(); Net.status = e.message; status(); }
}

function leaveRoom() {
  Net.close();
  whispers.length = 0;
  restore();
  $('#badge').textContent = '';
}

function roomView() {
  const msg = Net.status ? `<p><b>${esc(Net.status)}</b></p>` : '';
  if (Net.role) return `<div class="panel"><h2>${Net.role === 'host' ? 'Sei il narratore' : 'Sei in stanza'}</h2>${msg}
    <p>Codice stanza</p><p class="code">${esc(Net.code)}</p>
    <p>${devices()} (massimo 4).</p>
    ${Net.role === 'host' ? '<p class="muted">Tieni aperta questa pagina e lo schermo acceso: se la chiudi la stanza si chiude.</p>' : ''}
    <button data-act="leave">${Net.role === 'host' ? 'Chiudi la stanza' : 'Esci dalla stanza'}</button></div>`;
  const last = localStorage.getItem(KEY + '-code') || '';
  const invite = new URLSearchParams(location.search).get('stanza') || '';
  return `${msg}<div class="grid">
    <div class="panel"><h2>Stesso schermo</h2><p>Non serve fare niente: passate il dispositivo e scegliete il personaggio dalle schede in alto nel Tavolo.</p></div>
    <div class="panel"><h2>Apri una stanza</h2><p>Per il narratore. Gli altri entrano dal proprio telefono o computer, anche da casa.</p>
      <button class="primary" data-act="host">Crea stanza</button>
      ${last ? ` <button data-act="rehost" data-code="${esc(last)}">Riapri ${esc(last)}</button>` : ''}</div>
    <div class="panel"><h2>Entra in una stanza</h2><p>Porti con te i personaggi salvati su questo dispositivo.</p>
      <div class="row"><label>Codice<input id="roomCode" maxlength="6" value="${esc(invite)}" style="text-transform:uppercase"></label>
      <button data-act="join">Entra</button></div></div>
  </div>
  <p class="muted">La stanza collega i dispositivi direttamente. Per farli incontrare usa il servizio pubblico PeerJS; chi è in stanza può vedere l'indirizzo IP degli altri, quindi condividi il codice solo con i tuoi giocatori.</p>`;
}

/* ---------- Viste ---------- */
// gm.js si carica dopo: al primo disegno lo schermo del narratore non esiste ancora
const gmOpenReset = () => { try { gmOpen = false; } catch { /* non ancora caricato */ } };
function render() {
  document.querySelectorAll('nav button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  const guest = Net.role === 'guest';
  $('nav [data-view=gm]').hidden = guest;
  if (guest && view === 'gm') view = 'table';
  if (view !== 'gm') gmOpenReset();
  const shown = draft || activeChar();
  document.body.dataset.genre = shown?.genre || 'fantasy';
  main.innerHTML = draft ? editorView() : VIEWS[view] ? VIEWS[view]() : view === 'party' ? partyView() : view === 'table' ? tableView() : view === 'room' ? roomView() : view === 'gm' ? gmView() : view === 'map' ? mapView() : journalView();
}

function partyView() {
  const cards = state.chars.map(c => `
    <div class="panel">
      <h2>${esc(c.name || 'Senza nome')}</h2>
      <div class="muted">${esc([c.race, c.cls].filter(Boolean).join(' · '))}<br>${esc(genreOf(c).label)} · PF ${c.hp}/${c.hpMax}</div>
      ${ownChars().includes(c) ? `<div class="row" style="margin-top:10px">
        <button class="primary" data-act="play" data-id="${c.id}">Gioca</button>
        <button data-act="edit" data-id="${c.id}">Modifica</button>
        <button data-act="delete" data-id="${c.id}">Elimina</button>
      </div>` : '<p class="muted">Di un altro giocatore.</p>'}
    </div>`).join('');
  const create = Object.entries(GENRES).map(([k, g]) => `<button data-act="new" data-genre="${k}">+ ${g.label}</button>`).join('');
  return `
    <div class="panel"><h2>Nuovo personaggio</h2>
      ${state.chars.length < MAX_PARTY ? `<div class="row">${create}</div>` : '<p class="muted">Il tavolo è al completo.</p>'}
    </div>
    <div class="grid">${cards || '<p class="muted">Nessun personaggio: scegli un\'ambientazione qui sopra.</p>'}</div>
    <div class="row"><button data-act="export">Esporta salvataggio</button>
      <label>Importa salvataggio<input type="file" accept=".json" data-change="import"></label></div>`;
}

const options = (id, list) => `<datalist id="${id}">${list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
const field = (label, key, extra = '') => `<label>${label}<input data-field="${key}" value="${esc(draft[key])}" ${extra}></label>`;
const area = (label, key) => `<label>${label}<textarea data-field="${key}">${esc(draft[key])}</textarea></label>`;

function pointCost(v) { return v < 8 || v > 15 ? null : v <= 13 ? v - 8 : (v - 13) * 2 + 5; }

function editorView() {
  const g = genreOf(draft);
  const costs = draft.stats.map(s => pointCost(s.value));
  const budget = 27 * draft.stats.length / 6;
  const spent = costs.includes(null) ? null : costs.reduce((a, b) => a + b, 0);
  return `
  <div class="panel"><h2>Scheda personaggio · ${g.label}</h2>
    <div class="row">${field('Nome', 'name')}
      ${g.races ? field('Razza', 'race', 'list="races"') : ''}
      ${field(g.classLabel, 'cls', 'list="classes"')}
      ${field('Età', 'age')}</div>
    ${options('races', g.races || [])}${options('classes', g.classes)}
    <div class="row">${field('PF massimi', 'hpMax', 'type="number" min="1"')}</div>
  </div>

  <div class="panel"><h2>Statistiche</h2>
    <div class="row">
      <button data-act="rollstats">Tira (4d6, scarta il minore)</button>
      <button data-act="pointbuy">Riparti a punti</button>
      <span class="muted">${spent === null ? 'Valori liberi' : `Punti usati: ${spent} su ${Math.floor(budget)} (valori da 8 a 15)`}</span>
    </div>
    <div class="stats">${draft.stats.map((s, i) => `
      <div class="stat">
        ${draft.genre === 'custom' ? `<input style="width:100%" data-stat-name="${i}" value="${esc(s.name)}">` : `<b>${esc(s.name)}</b>`}<br>
        <input type="number" min="1" max="30" data-stat="${i}" value="${s.value}">
        <div class="muted">mod ${sign(mod(s.value))}</div>
        ${draft.genre === 'custom' ? `<button data-act="delstat" data-i="${i}">Togli</button>` : ''}
      </div>`).join('')}</div>
    ${draft.genre === 'custom' ? '<button data-act="addstat">+ Statistica</button>' : ''}
  </div>

  <div class="panel"><h2>Abilità</h2>
    <div class="row"><label>Abilità<input id="skillName" list="skills"></label>
      <label>Si basa su<select id="skillStat">${draft.stats.map(s => `<option>${esc(s.name)}</option>`).join('')}</select></label>
      <button data-act="addskill">Aggiungi</button></div>
    ${options('skills', g.skills)}
    ${draft.skills.map((s, i) => `<span class="chip">${esc(s.name)} (${esc(s.stat)}) <button data-act="delskill" data-i="${i}">✕</button></span>`).join('')}
  </div>

  <div class="panel"><h2>Armi</h2>
    <div class="row"><label>Arma<input id="wName" list="weapons"></label>
      <label>Danno<input id="wDmg" placeholder="1d8"></label>
      <button data-act="addweapon">Aggiungi</button></div>
    ${options('weapons', g.weapons.map(w => w.split('|')[0]))}
    ${draft.weapons.map((w, i) => `<span class="chip">${esc(w.name)} ${esc(w.damage)} <button data-act="delweapon" data-i="${i}">✕</button></span>`).join('')}
  </div>

  <div class="panel"><h2>Chi è</h2>
    ${area('Aspetto', 'look')}${area('Storia e informazioni', 'story')}${area('Interessi, legami, paure', 'interests')}${area('Inventario', 'inventory')}
  </div>
  <div class="row"><button class="primary" data-act="savechar">Salva personaggio</button><button data-act="cancel">Annulla</button></div>`;
}

function tableView() {
  const c = activeChar();
  if (!c) return '<p class="muted">Crea prima un personaggio.</p>';
  const tabs = ownChars().map(x => `<button class="${x.id === c.id ? 'on' : ''}" data-act="select" data-id="${x.id}">${esc(x.name || 'Senza nome')}</button>`).join('');
  return `<div class="row">${tabs}</div>${typeof whisperPanel === 'function' ? whisperPanel() : ''}
  <div class="table">
    <div>
      <div class="panel"><h2>${esc(c.name || 'Senza nome')}</h2>
        <div class="hp"><i style="width:${Math.max(0, Math.min(100, c.hp / c.hpMax * 100))}%"></i></div>
        <div class="row"><span>PF ${c.hp}/${c.hpMax}</span>
          <button data-act="hp" data-d="-1">−1</button><button data-act="hp" data-d="-5">−5</button>
          <button data-act="hp" data-d="1">+1</button><button data-act="hp" data-d="5">+5</button></div>
        <h3>Prove (clicca per tirare)</h3>
        ${c.stats.map((s, i) => `<button data-act="check" data-i="${i}">${esc(s.name)} ${sign(mod(s.value))}</button>`).join(' ')}
        ${c.skills.length ? `<h3>Abilità</h3>${c.skills.map((s, i) => `<button data-act="skill" data-i="${i}">${esc(s.name)}</button>`).join(' ')}` : ''}
        ${c.weapons.length ? `<h3>Armi</h3>${c.weapons.map((w, i) => `<button data-act="damage" data-i="${i}">${esc(w.name)} · ${esc(w.damage)}</button>`).join(' ')}` : ''}
      </div>
      <div class="panel"><h2>Condizioni e talenti</h2>
        ${c.effects.map((e, i) => `<span class="chip">${esc(e.name)} · ${e.uses ? e.uses + ' tiri' : 'sempre'}${e.scope ? ' · solo ' + esc(e.scope) : ''}
          <button data-act="deleffect" data-i="${i}">✕</button></span>`).join('') || '<p class="muted">Nessun effetto attivo: i dadi sono puro caso.</p>'}
        <div class="row"><label>Nome<input id="eName" placeholder="Benedizione"></label>
          <label>Effetto<select id="eType">${Object.entries(EFFECT_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
        <div class="row"><label>Valore (se serve)<input id="eValue"></label>
          <label>Durata in tiri (vuoto = sempre)<input id="eUses" type="number" min="1"></label>
          <label>Vale per<select id="eScope"><option value="">Tutte le prove</option>
            ${[...c.stats, ...c.skills].map(s => `<option>${esc(s.name)}</option>`).join('')}</select></label>
          <button data-act="addeffect">Attiva</button></div>
      </div>
    </div>
    <div>
      <div class="panel"><h2>Dadi</h2>
        <div class="row">${[4, 6, 8, 10, 12, 20, 100].map(d => `<button data-act="quick" data-d="${d}">d${d}</button>`).join('')}</div>
        <div class="row"><label>Tiro libero<input id="expr" placeholder="2d6+3"></label><button class="primary" data-act="free">Tira</button></div>
      </div>
      <div class="panel"><h2>Registro</h2><div class="log">${state.log.map(logEntry).join('') || '<p class="muted">Ancora nessun tiro.</p>'}</div></div>
    </div>
  </div>`;
}

function logEntry(r) {
  const dice = r.dice.map(d => `<span class="die ${d.dropped ? 'dropped' : ''} ${d.extra ? 'extra' : ''}" title="d${d.sides}">${d.rerolled ? '1→' : ''}${d.value}${d.raised ? '→' + d.raised : ''}</span>`).join('');
  return `<div class="entry"><b>${esc(r.who)}</b> · ${esc(r.label)} <span class="muted">${esc(r.expr)}</span><br>
    ${dice} = <b class="${r.crit || ''}">${r.total}</b>
    ${r.applied.length ? `<div class="muted">Effetti: ${esc(r.applied.join(', '))}</div>` : ''}</div>`;
}

function journalView() {
  return `<div class="panel"><h2>Diario della sessione</h2>
    ${state.journal.notes.map(n => `<div class="entry note">${n.who ? `<b>${esc(n.who)}</b>: ` : ''}${esc(n.text)} <button data-act="delnote" data-id="${n.id}">✕</button></div>`).join('')}
    <label>Cosa succede<textarea id="note"></textarea></label><button data-act="addnote">Scrivi nel diario</button></div>
  <div class="panel"><h2>Indizi e missioni</h2>
    <div class="row"><label>Nuovo indizio o missione<input id="clue"></label><button data-act="addclue">Aggiungi</button></div>
    ${state.journal.clues.map((c, i) => `<div class="entry"><label style="display:inline"><input type="checkbox" data-clue="${c.id}" ${c.done ? 'checked' : ''} style="display:inline;width:auto">
      </label> <span style="${c.done ? 'text-decoration:line-through' : ''}">${esc(c.text)}</span> <button data-act="delclue" data-id="${c.id}">✕</button></div>`).join('')}
  </div>`;
}

/* ---------- Tiri ---------- */
let audio;
function beep(freq, when = 0, len = 0.08) {
  try {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + when;
    o.frequency.value = freq; o.type = 'triangle';
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
  } catch { /* audio non disponibile */ }
}

let hideTimer, showTimer;
function animate(r) {
  const stage = $('#stage');
  clearTimeout(hideTimer); clearTimeout(showTimer);
  stage.className = 'show';
  stage.innerHTML = '<div class="big rolling">🎲</div>';
  for (let i = 0; i < 6; i++) beep(160 + i * 35, i * 0.09, 0.05);
  showTimer = setTimeout(() => {
    const text = `${r.who ? r.who + ' · ' : ''}${r.crit === 'success' ? 'Successo critico!' : r.crit === 'fail' ? 'Fallimento critico…' : r.label}`;
    stage.innerHTML = `<div class="big ${r.crit || ''}"><div>${r.total}<small>${esc(text)}</small></div></div>`;
    if (r.crit === 'success') [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.1, 0.25));
    if (r.crit === 'fail') [220, 165, 110].forEach((f, i) => beep(f, i * 0.18, 0.3));
    renderKeep(); // il registro si aggiorna solo a dado fermo
    hideTimer = setTimeout(() => stage.className = '', 1600);
  }, 650);
}

// scope: nome di statistica/abilità; null per danni e tiri liberi.
function doRoll(expr, label, scope = null) {
  const c = activeChar();
  const isCheck = scope !== null;
  const used = [...c.effects.filter(e => isCheck && (!e.scope || scope.includes(e.scope))), ...(isCheck ? envEffects(scope) : [])];
  const r = Dice.roll(expr, used);
  if (!r) return alert('Scrivi il tiro così: 1d20+3 oppure 2d6'), false;
  used.forEach(e => { if (e.uses) e.uses--; });
  c.effects = c.effects.filter(e => e.uses !== 0);
  state.log.unshift({ ...r, id: uid(), who: c.name || 'Senza nome', label });
  state.log = state.log.slice(0, 50);
  save();
  animate(state.log[0]);
}

/* ---------- Azioni ---------- */
const actions = {
  new: el => { draft = newChar(el.dataset.genre); },
  edit: el => { draft = structuredClone(state.chars.find(c => c.id === el.dataset.id)); },
  cancel: () => { draft = null; },
  delete: el => { if (confirm('Eliminare questo personaggio?')) { state.chars = state.chars.filter(c => c.id !== el.dataset.id); mine.delete(el.dataset.id); if (personal) personal.chars = personal.chars.filter(c => c.id !== el.dataset.id); } else return false; },
  play: el => { state.active = el.dataset.id; view = 'table'; },
  select: el => { state.active = el.dataset.id; },
  savechar: () => {
    mine.add(draft.id);
    draft.hpMax = Math.max(1, Number(draft.hpMax) || 1);
    const i = state.chars.findIndex(c => c.id === draft.id);
    if (i < 0) { draft.hp = draft.hpMax; state.chars.push(draft); }
    else { draft.hp = Math.min(draft.hp, draft.hpMax); const old = state.chars[i]; state.chars[i] = { ...draft, ...Object.fromEntries(['pos', 'seen', ...EXTRA].filter(k => old[k] !== undefined).map(k => [k, old[k]])) }; }
    state.active = draft.id; draft = null;
  },
  rollstats: () => draft.stats.forEach(s => {
    const d = [0, 0, 0, 0].map(() => Dice.roll1(6)).sort((a, b) => b - a);
    s.value = d[0] + d[1] + d[2];
  }),
  pointbuy: () => draft.stats.forEach(s => s.value = 8),
  addstat: () => draft.stats.push({ name: 'Nuova', value: 10 }),
  delstat: el => draft.stats.splice(el.dataset.i, 1),
  addskill: () => { const name = $('#skillName').value.trim(); if (name) draft.skills.push({ name, stat: $('#skillStat').value }); },
  delskill: el => draft.skills.splice(el.dataset.i, 1),
  addweapon: () => {
    const name = $('#wName').value.trim();
    const preset = genreOf(draft).weapons.find(w => w.split('|')[0] === name);
    const damage = $('#wDmg').value.trim() || preset?.split('|')[1] || '1d4';
    if (!Dice.parse(damage)) return alert('Danno non valido: usa per esempio 1d8+2'), false;
    if (name) draft.weapons.push({ name, damage });
  },
  delweapon: el => draft.weapons.splice(el.dataset.i, 1),
  hp: el => { const c = activeChar(); c.hp = Math.max(0, Math.min(c.hpMax, c.hp + Number(el.dataset.d))); },
  addeffect: () => {
    const name = $('#eName').value.trim(), type = $('#eType').value, value = $('#eValue').value.trim();
    if (!name) return alert('Dai un nome all\'effetto.'), false;
    if (type === 'dado' && !Dice.parse(value)) return alert('Per il dado extra scrivi per esempio 1d4'), false;
    if ((type === 'bonus' || type === 'minimo') && !Number.isFinite(Number(value || NaN))) return alert('Scrivi un numero come valore.'), false;
    activeChar().effects.push({ name, type, value, uses: Number($('#eUses').value) || null, scope: $('#eScope').value });
  },
  deleffect: el => activeChar().effects.splice(el.dataset.i, 1),
  check: el => { const s = activeChar().stats[el.dataset.i]; doRoll(`1d20${sign(mod(s.value))}`, `Prova di ${s.name}`, [s.name]); },
  skill: el => {
    const c = activeChar(), k = c.skills[el.dataset.i];
    const s = c.stats.find(x => x.name === k.stat);
    doRoll(`1d20${sign(mod(s?.value ?? 10) + 2)}`, k.name, [k.name, k.stat]); // +2 competenza
  },
  damage: el => { const w = activeChar().weapons[el.dataset.i]; doRoll(w.damage, `Danno: ${w.name}`); },
  quick: el => doRoll(`1d${el.dataset.d}`, `d${el.dataset.d}`, el.dataset.d === '20' ? [] : null),
  free: () => { const e = $('#expr').value; doRoll(e, 'Tiro libero', /d20/i.test(e) ? [] : null); },
  addclue: () => { const text = $('#clue').value.trim(); if (text) state.journal.clues.push({ id: uid(), text, done: false }); },
  addnote: () => { const text = $('#note').value.trim(); if (text) state.journal.notes.push({ id: uid(), who: activeChar()?.name || '', text }); },
  delnote: el => { state.journal.notes = state.journal.notes.filter(n => n.id !== el.dataset.id); },
  host: () => { const code = Sync.newCode(); localStorage.setItem(KEY + '-code', code); openRoom('host', code); },
  rehost: el => { openRoom('host', el.dataset.code); },
  join: () => {
    const code = $('#roomCode').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) return alert('Il codice è di 6 caratteri.'), false;
    openRoom('guest', code);
  },
  leave: leaveRoom,
  delclue: el => { state.journal.clues = state.journal.clues.filter(c => c.id !== el.dataset.id); },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...state, gm }, null, 2)], { type: 'application/json' }));
    a.download = 'campagna.json'; a.click(); URL.revokeObjectURL(a.href);
  }
};
const rollActions = ['check', 'skill', 'damage', 'quick', 'free'];

document.addEventListener('click', e => {
  const nav = e.target.closest('nav button[data-view]');
  if (nav) { view = nav.dataset.view; draft = null; return render(); }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (actions[el.dataset.act](el) === false) return;
  // i tiri ridisegnano a dado fermo; l'esportazione non cambia nulla
  if (!rollActions.includes(el.dataset.act) && el.dataset.act !== 'export') {
    save(); render();
  }
});

document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.field) draft[d.field] = e.target.value;
  if (d.statName !== undefined) draft.stats[d.statName].name = e.target.value;
});

document.addEventListener('change', async e => {
  const d = e.target.dataset;
  if (d.stat !== undefined) { draft.stats[d.stat].value = Math.max(1, Math.min(30, Number(e.target.value) || 10)); render(); }
  if (d.statName !== undefined) render();
  if (d.clue !== undefined) { const c = state.journal.clues.find(x => x.id === d.clue); if (c) c.done = e.target.checked; save(); render(); }
  if (d.change === 'import') {
    try {
      if (Net.role) return alert('Esci dalla stanza prima di importare.');
      const raw = JSON.parse(await e.target.files[0].text());
      const data = clean(raw);
      if (!confirm('Sostituire il salvataggio attuale con quello importato?')) return;
      state = data;
      if (raw.gm) { gm = cleanGm(raw.gm); saveGm(); }
      save(); render();
    } catch { alert('File non valido.'); }
  }
});

// Il salvataggio si legge qui, quando tutte le funzioni di pulizia esistono già.
const stored = localStorage.getItem(KEY);
if (stored) {
  try { state = clean(JSON.parse(stored)); }
  catch (e) {
    console.error('Salvataggio illeggibile', e);
    localStorage.setItem(KEY + '-recupero', stored); // non va perso al prossimo salvataggio
  }
  shadow = Sync.snapshot(state);
}
render();
