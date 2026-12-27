// Interni vivi: abitanti che si muovono, botteghe e servizi, porte, luci e suoni.
const SOLID = 'xTNBFELAWPQRYGHUMIJZKXqwzDhu';
const BUILDING_NAMES = { inn: 'Locanda del Gallo', armory: 'Armeria', alchemy: 'Pozionificio', hostel: 'Ostello', tavern: 'Taverna', emporium: 'Emporio' };

/* ---------- Costruzione delle aree ---------- */
function buildScene(base, id, key, title, parent, doorOf) {
  const s = SCENES[key] || SCENES.emporium;
  const w = Math.max(...s.map.map(r => r.length)), h = s.map.length;
  const marks = { '@': [], '*': [], '&': [] }, doors = [];
  let door = { x: -9, y: -9 }, chest = { x: -9, y: -9 }, exit = { x: 1, y: h - 2 };
  const open = ent(`open_${id}`);
  const rows = s.map.map((row, y) => [...row.padEnd(w, row.at(-1))].map((ch, x) => {
    if (marks[ch]) { marks[ch].push({ x, y }); return s.floor; }
    if (ch === 'e') { exit = { x, y }; return 'e'; }
    if (ch === 'D') { door = { x, y }; return open ? s.floor : 'D'; }
    if (ch === 'h') chest = { x, y };
    if (ch >= '1' && ch <= '9') doors.push({ x, y, n: Number(ch), key: s.doors[ch - 1] });
    return ch;
  }));
  return {
    id, inner: true, fog: false, genre: base.genre, w, h, tiles: rows.map(r => r.join('')).join(''),
    scene: key, sceneData: s, title, parent, doorOf, door, chest, exit, doors, marks, dungeon: !!s.dungeon,
    // il primo "luogo" è dove si compare entrando
    places: [{ kind: 'exit', name: `Uscita · ${title}`, x: exit.x, y: exit.y - 1 }]
  };
}
interior = (base, idx) => {
  const place = base.places[idx];
  let key = SCENES[place.kind] ? place.kind : 'emporium';
  if (key === 'tavern' && base.genre === 'detective') key = 'bar';
  const own = !['Taverna', 'Villaggio', 'Grotta', 'Bar', 'Tempio', 'Porto'].includes(place.name);
  return buildScene(base, `${base.id}_${idx}`, key, own ? `${SCENES[key].title} · ${place.name}` : SCENES[key].title);
};
areaOf = c => {
  const base = state.journal.maps[0];
  if (!base || !c?.inside?.startsWith(base.id + '_')) return base;
  const [idx, sub] = c.inside.slice(base.id.length + 1).split('_').map(Number);
  if (!base.places[idx]) return base;
  const top = interior(base, idx);
  const d = sub ? top.doors.find(x => x.n === sub) : null;
  return d ? buildScene(base, `${top.id}_${sub}`, d.key, BUILDING_NAMES[d.key] || d.key, top.id, d) : top;
};
const solidAt = (a, x, y) => x < 0 || y < 0 || x >= a.w || y >= a.h || SOLID.includes(a.tiles[y * a.w + x]);

/* ---------- Passare dalle porte ---------- */
function enterSub(c, area, d) {
  c.inside = `${area.id.slice(0)}_${d.n}`;
  const next = areaOf(c);
  c.pos = { map: next.id, x: next.places[0].x, y: next.places[0].y };
}
function leaveScene(c) {
  const area = areaOf(c), base = state.journal.maps[0];
  if (area.parent) {
    c.inside = area.parent;
    c.pos = { map: area.parent, x: area.doorOf.x, y: area.doorOf.y + 1 };
  } else {
    c.inside = '';
    c.pos = { map: base.id, x: c.outside?.x ?? base.places[0].x, y: c.outside?.y ?? base.places[0].y };
  }
  resident = null;
}
function announce(c) {
  const a = areaOf(c);
  if (a?.inner) { toast(`<b>${esc(a.title)}</b>`); beep(300, 0, 0.1); beep(200, 0.1, 0.1); }
}
const plainStep = stepTo;
stepTo = (c, p) => {
  if (!plainStep(c, p)) return false;
  const a = areaOf(c);
  if (a?.inner) {
    const tile = a.tiles[p.y * a.w + p.x], d = a.doors.find(x => x.x === p.x && x.y === p.y);
    if (d) { enterSub(c, a, d); save(); announce(c); renderKeep(); }
    else if (tile === 'e') { leaveScene(c); save(); beep(200, 0, 0.1); renderKeep(); }
  }
  return true;
};
const plainEnter = actions.enter;
actions.enter = el => { plainEnter(el); resident = null; announce(hero()); };
actions.leaveplace = () => { leaveScene(hero()); };

/* ---------- Abitanti ---------- */
const NAMES = {
  fantasy: ['Berta', 'Olmo', 'Nives', 'Tullio', 'Gisella', 'Rocco', 'Ysra', 'Fabrizio', 'Melisenda', 'Corrado', 'Ondina', 'Baldo', 'Ester', 'Loris'],
  detective: ['Rosa', 'Michele', 'Carla', 'Sergio', 'Irene', 'Paolo', 'Nadia', 'Bruno', 'Elisa', 'Franco', 'Marta', 'Dino', 'Sonia', 'Aldo']
};
const ROLES = {
  oste: { title: 'Oste', hello: ['Sedete, sedete! La birra è fresca.', 'Niente risse nel mio locale.'] },
  barista: { title: 'Barista', hello: ['Cosa vi verso?', 'A quest’ora servo solo chi ha contanti.'] },
  locandiere: { title: 'Locandiere', hello: ['Una stanza calda? Ne ho ancora.', 'Pulite gli stivali, per favore.'] },
  portiere: { title: 'Portiere', hello: ['Benvenuti. Camera per quante notti?', 'La direzione non risponde degli oggetti smarriti.'] },
  ostello: { title: 'Custode', hello: ['Un pagliericcio costa poco, il silenzio è gratis.', 'Tenete d’occhio le vostre borse.'] },
  fabbro: { title: 'Fabbro', hello: ['Acciaio buono, prezzi onesti.', 'Se la lama si rompe, non è colpa mia… quasi mai.'] },
  alchimista: { title: 'Alchimista', hello: ['Non toccate l’ampolla verde!', 'Ogni male ha il suo decotto.'] },
  mercante: { title: 'Mercante', hello: ['Ho tutto quello che vi serve, e anche il resto.', 'Guardare è gratis, toccare quasi.'] },
  sovrano: { title: 'Reggente', hello: ['Parlate, viandanti. Il mio tempo è prezioso.', 'Il regno ha bisogno di braccia fidate.'] },
  sacerdote: { title: 'Sacerdote', hello: ['La luce vi accompagni.', 'Qui le armi restano alla porta, di solito.'] },
  mago: { title: 'Mago', hello: ['Sapevo che sareste venuti. Credo.', 'Attenti ai cristalli: ricordano tutto.'] },
  becchino: { title: 'Becchino', hello: ['Qui nessuno si lamenta del servizio.', 'Di notte qualcuno scava. Non sono io.'] },
  marinaio: { title: 'Capitano', hello: ['La marea non aspetta.', 'Ne ho viste di cose strane scaricare di notte.'] },
  agente: { title: 'Agente di turno', hello: ['Denunce allo sportello, pettegolezzi fuori.', 'Il caffè è finito, fatevene una ragione.'] },
  medico: { title: 'Medico', hello: ['Chi sta male si segga.', 'I morti parlano, se sai ascoltarli.'] },
  maggiordomo: { title: 'Maggiordomo', hello: ['I signori non ricevono. Forse posso aiutarvi io.', 'Prego, non sul tappeto.'] },
  capostazione: { title: 'Capostazione', hello: ['Il treno delle nove porta ritardo, come sempre.', 'Biglietti, prego.'] },
  bibliotecario: { title: 'Bibliotecario', hello: ['Sssh.', 'Ogni risposta è su uno scaffale. Quale, è il problema.'] },
  banchiere: { title: 'Cassiere', hello: ['Depositi o prelievi?', 'Il caveau non si visita.'] },
  cliente: { title: 'Avventore', hello: ['Un altro giro!', 'Avete la faccia di chi cerca guai.', 'Io non ho visto niente, ma ho sentito molto.'] },
  compratore: { title: 'Cliente', hello: ['Aspetto il mio turno da un’ora.', 'Qui la roba è buona, ma si paga.', 'Voi prima, io sto ancora scegliendo.'] },
  esploratore: { title: 'Esploratore', hello: ['Piano… avete sentito anche voi?', 'Sono entrato in tre, non so dove siano gli altri.', 'Se trovate una porta chiusa, cercate la leva.'] },
  attesa: { title: 'In attesa', hello: ['Sono qui da stamattina.', 'Lei sa a che sportello devo andare?', 'Non dica che mi ha visto.'] },
  paesano: { title: 'Passante', hello: ['Bella giornata, se non piove.', 'Forestieri, eh? Benvenuti.', 'I prezzi al mercato sono uno scandalo.'] }
};
const PATRONS = { tavern: 'cliente', bar: 'cliente', inn: 'cliente', hotel: 'cliente', hostel: 'cliente',
  armory: 'compratore', alchemy: 'compratore', emporium: 'compratore', cave: 'esploratore', ruins: 'esploratore', tower: 'esploratore', warehouse: 'esploratore',
  police: 'attesa', hospital: 'attesa', bank: 'attesa' };
function residentsOf(a) {
  const r = seeded(a.id + 'folk'), pool = NAMES[a.genre === 'detective' ? 'detective' : 'fantasy'];
  const night = clock().time === 'notte';
  const make = (spot, role, i, wander) => {
    const q = seeded(`${a.id}:${i}`);
    return { i, role, wander, name: pool[q(pool.length)], look: hashLook(`${a.id}:${i}:${q(999)}`), home: spot };
  };
  const out = a.marks['@'].map((s, i) => make(s, a.sceneData.keeper || 'mercante', i, false));
  a.marks['*'].forEach((s, i) => {
    // di notte le strade si svuotano
    if (night && a.sceneData.outdoor && r(2)) return;
    out.push(make(s, PATRONS[a.scene] || 'paesano', 10 + i, true));
  });
  return out;
}
// la posizione dipende dall'orologio: tutti i dispositivi vedono più o meno lo stesso
function whereIs(a, p) {
  if (!p.wander) return p.home;
  const q = seeded(`${a.id}:${p.i}:${Math.floor(Date.now() / 2600 + p.i * 0.37)}`);
  const x = p.home.x + q(3) - 1, y = p.home.y + q(3) - 1;
  return solidAt(a, x, y) ? p.home : { x, y };
}
// i PNG della storia che stanno accanto a un luogo compaiono anche al suo interno
function storyFolk(a) {
  const base = state.journal.maps[0];
  if (!a.inner || a.parent) return [];
  const idx = Number(a.id.slice(base.id.length + 1)), place = base.places[idx];
  return ents('npc').filter(n => n.pos?.map === a.id || (n.pos?.map === base.id && Math.abs(n.pos.x - place.x) <= 1 && Math.abs(n.pos.y - place.y) <= 1))
    .map((n, i) => ({ n, at: a.marks['&'][i % Math.max(1, a.marks['&'].length)] || { x: a.exit.x, y: a.exit.y - 2 } }));
}

/* ---------- Conversazioni e servizi ---------- */
const GOODS = {
  fabbro: c => [...shopFor(c).filter(s => s[1] === 'weapon' || s[1] === 'armor'), ...(c.genre === 'detective' ? [['Coltello tattico', 'weapon', '1d6+1', 35]] : [['Ascia da guerra', 'weapon', '1d12+1', 110], ['Pugnale', 'weapon', '1d4+2', 25], ['Scudo di quercia', 'armor', '3', 70]])],
  alchimista: () => [['Pozione di cura', 'potion', '2d4+2', 25], ['Pozione maggiore', 'potion', '4d4+4', 60], ['Elisir del gigante', 'potion', '6d4+6', 120], ['Infuso di erbe', 'potion', '1d6', 10]],
  mercante: c => [...shopFor(c).filter(s => s[1] === 'misc' || s[1] === 'tool'), ['Corda (15 metri)', 'misc', '', 6], ['Razioni da viaggio', 'potion', '1d4', 5]]
};
let resident = null; // { area, i }
let answer = '';
function rumor() {
  const base = state.journal.maps[0], clues = state.journal.clues.filter(c => !c.done), quests = ents('quest').filter(q => !q.done);
  const places = base.places.map(p => p.name);
  const list = [`Si dice che dalle parti di ${pick(places)} succedano cose strane.`, `Un viandante giura di aver visto luci a ${pick(places)}.`];
  if (quests.length) { const q = pick(quests), g = q.goals.find(x => !x.done); if (g) list.push(`Se è per “${q.title}”, io comincerei da qui: ${g.text.toLowerCase()}.`); }
  if (clues.length) list.push(`Ho sentito parlare di “${pick(clues).text}”. Fate attenzione.`);
  if (ent('lastfight')?.over === 'win') list.push('Tutti parlano del vostro ultimo scontro. Non fatevi montare la testa.');
  if (clock().weather === 'tempesta') list.push('Con questa tempesta, chi è fuori ha qualcosa da nascondere.');
  return pick(list);
}
function greeting(p, c) {
  if (c.hp < c.hpMax / 3) return 'Ma siete ferito! Sedetevi, prima di crollare.';
  if (clock().time === 'notte' && rand(3) === 0) return 'Ancora in giro a quest’ora?';
  return pick(ROLES[p.role].hello);
}
function pay(c, n) {
  gear(c);
  if (c.coins < n) { alert('Monete insufficienti.'); return false; }
  c.coins -= n; return true;
}
const heal = (c, dice) => { const r = Dice.roll(dice); c.hp = Math.min(c.hpMax, c.hp + r.total); playFx('heal'); return r.total; };
const SERVICES = {
  drink: ['Da bere · 3', c => pay(c, 3) && `Alla salute! (+${heal(c, '1d4')} PF)`],
  meal: ['Pasto caldo · 8', c => pay(c, 8) && `Stufato della casa. (+${heal(c, '2d4+2')} PF)`],
  rumor: ['Offri da bere per una voce · 5', c => pay(c, 5) && rumor()],
  dice: ['Gioca ai dadi · 10', c => {
    if (!pay(c, 10)) return false;
    const you = Dice.roll('2d6').total, them = Dice.roll('2d6').total;
    if (you > them) { c.coins += 20; beep(880); beep(1320, 0.1); return `Voi ${you}, io ${them}. Avete vinto 20 monete!`; }
    if (you === them) { c.coins += 10; return `${you} a ${them}: pari, riprendetevi la posta.`; }
    return `Voi ${you}, io ${them}. Il banco ringrazia.`;
  }],
  room: ['Stanza per la notte · 10', c => pay(c, 10) && (c.hp = c.hpMax, c.slots = 0, playFx('heal'), 'Buon riposo. PF e slot recuperati.')],
  bunk: ['Pagliericcio · 4', c => pay(c, 4) && (c.hp = Math.max(c.hp, Math.ceil(c.hpMax * 0.75)), c.slots = 0, playFx('heal'), 'Non è un granché, ma vi rimette in piedi.')],
  bless: ['Offerta per una benedizione · 15', c => {
    if (c.effects.some(e => e.name === 'Benedizione del tempio')) return 'Siete già benedetti.';
    if (!pay(c, 15)) return false;
    c.effects.push({ name: 'Benedizione del tempio', type: 'dado', value: '1d4', uses: 3, scope: '' }); playFx('heal');
    return 'Che la luce guidi la vostra mano. (+1d4 per tre tiri)';
  }],
  cure: ['Fatti medicare · 12', c => pay(c, 12) && `Fermo… ecco fatto. (+${heal(c, '3d4+3')} PF)`],
  study: ['Fai una ricerca (prova)', c => (check(c, 3, 'Ricerca negli archivi') >= 12 ? rumor() : 'Ore tra gli scaffali, e niente di utile.')],
  tip: ['Chiedi in giro (prova)', c => (check(c, c.stats.length - 1, 'Raccogliere voci') >= 11 ? rumor() : 'Non so niente. E se sapessi, non lo direi.')]
};
const MENU = {
  oste: ['drink', 'meal', 'rumor', 'dice'], barista: ['drink', 'rumor', 'dice'], locandiere: ['room', 'meal', 'rumor'], portiere: ['room', 'tip'], ostello: ['bunk', 'tip'],
  sacerdote: ['bless', 'tip'], medico: ['cure', 'tip'], bibliotecario: ['study'], marinaio: ['rumor', 'dice'], cliente: ['rumor', 'dice'], paesano: ['tip'], compratore: ['tip'], esploratore: ['tip'], attesa: ['tip'],
  sovrano: ['tip'], mago: ['study'], becchino: ['tip'], agente: ['tip', 'study'], maggiordomo: ['tip'], capostazione: ['tip'], banchiere: ['tip']
};

function residentPanel(a, c, p) {
  const at = whereIs(a, p), role = ROLES[p.role] || ROLES.paesano;
  const me = posOf(a, c);
  if (Math.max(Math.abs(at.x - me.x), Math.abs(at.y - me.y)) > 3) return '';
  const goods = GOODS[p.role];
  return `<div class="panel chat"><h2>${esc(p.name)} · ${esc(role.title)}</h2>
    <div class="row">${portrait(p.look, 96)}<div class="bubble">${esc(answer)}</div></div>
    ${goods ? `<div class="row">${goods(c).map((s, i) => `<button data-act="ware" data-i="${i}">${esc(s[0])} ${esc(s[2])} · ${s[3]}</button>`).join('')}</div>` : ''}
    <div class="row">${(MENU[p.role] || []).map(k => `<button data-act="service" data-k="${k}">${esc(SERVICES[k][0])}</button>`).join('')}<button data-act="bye">Saluta e vai</button></div>
    <p class="muted">Monete: ${Number(c.coins ?? 50)} · PF ${Number(c.hp)}/${Number(c.hpMax)}</p></div>`;
}
const current = () => { const c = hero(), a = c && areaOf(c); return a?.inner && resident?.area === a.id ? residentsOf(a).find(p => p.i === resident.i) : null; };
const plainAround = around;
around = () => {
  const html = plainAround(), c = hero(), base = state.journal.maps[0];
  if (!c || !base) return html;
  const a = areaOf(c);
  if (!a?.inner) return html;
  const me = posOf(a, c), people = residentsOf(a);
  const close = people.filter(p => { const at = whereIs(a, p); return Math.max(Math.abs(at.x - me.x), Math.abs(at.y - me.y)) <= 3; });
  const story = storyFolk(a).filter(s => s.n.pos.map !== a.id);
  const chosen = current();
  const doors = a.doors.map(d => `<button data-act="goto" data-x="${d.x}" data-y="${d.y}">🚪 ${esc(BUILDING_NAMES[d.key] || d.key)}</button>`).join('');
  return `${doors ? `<div class="row around">${doors}</div>` : ''}
    <div class="row around">${close.map(p => `<button data-act="chatwith" data-i="${p.i}" class="${chosen?.i === p.i ? 'on' : ''}">💬 ${esc(p.name)}, ${esc(ROLES[p.role]?.title || '')}</button>`).join('')}
    ${story.map(s => `<button data-act="talk" data-id="${esc(s.n.id)}">❗ Parla con ${esc(s.n.name)}</button>`).join('')}</div>
    ${chosen ? residentPanel(a, c, chosen) : ''}${html}${storyChat(a, c)}`;
};
// conversazione con un PNG della storia incontrato dentro un luogo
function storyChat(a, c) {
  const s = storyFolk(a).find(x => x.n.id === talking && x.n.pos.map !== a.id);
  if (!s) return '';
  const n = s.n, proofs = [...state.journal.clues.map(k => k.text), ...ents('card').map(k => k.title)];
  return `<div class="panel chat"><h2>${esc(n.name)}</h2><div class="row">${portrait(n.look, 96)}<div class="bubble">${n.say ? esc(n.say) : '…'}</div></div>
    <div class="row"><button data-act="line" data-t="greet">Saluta</button><button data-act="line" data-t="ask">Chiedi informazioni</button><button data-act="line" data-t="persuade">Persuadi</button>
    <button data-act="line" data-t="threaten">Minaccia</button><button data-act="line" data-t="gift">Regala 5 monete</button></div>
    ${urbanGame(c) ? `<h3>Interrogatorio · ${Number(n.pressure)}%</h3><div class="pressure"><i style="width:${Number(n.pressure)}%"></i></div>
    <div class="row"><button data-act="line" data-t="calm">Con calma</button><button data-act="line" data-t="push">Insisti</button>
    <label>Prova<select id="proofPick">${proofs.map(t => `<option>${esc(t)}</option>`).join('')}</select></label><button data-act="line" data-t="proof">Mostra la prova</button></div>` : ''}</div>`;
}
Object.assign(actions, {
  chatwith: el => {
    const c = hero(), a = areaOf(c);
    resident = { area: a.id, i: Number(el.dataset.i) };
    const p = current();
    if (p) { answer = greeting(p, c); speak(answer); beep(440, 0, 0.05); }
  },
  bye: () => { resident = null; },
  service: el => {
    const c = gear(hero()), out = SERVICES[el.dataset.k][1](c);
    if (!out) return false;
    answer = out; speak(out);
  },
  ware: el => {
    const c = gear(hero()), p = current(), item = p && GOODS[p.role]?.(c)[el.dataset.i];
    if (!item || !pay(c, item[3])) return false;
    give(c, item); beep(880); beep(1320, 0.08);
    answer = `Ottima scelta: ${item[0]} è vostro.`;
  },
  goto: el => { walk({ x: Number(el.dataset.x), y: Number(el.dataset.y) }); return false; }
});
// cliccando su un abitante si apre la conversazione
addEventListener('click', e => {
  if (e.target.id !== 'map' || painting) return;
  const c = hero(), a = c && areaOf(c);
  if (!a?.inner) return;
  const r = e.target.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * a.w), y = Math.floor((e.clientY - r.top) / r.height * a.h);
  const p = residentsOf(a).find(q => { const at = whereIs(a, q); return at.x === x && Math.abs(at.y - y) <= 1; });
  if (p) { actions.chatwith({ dataset: { i: p.i } }); renderKeep(); }
}, true);
// l'elenco di chi è vicino cambia mentre ci si muove
let nearKey = '';
setInterval(() => {
  if (view !== 'map' || draft || painting) return;
  const c = hero(), a = c && state.journal.maps[0] && areaOf(c);
  if (!a?.inner) return;
  const me = posOf(a, c);
  const key = a.id + residentsOf(a).filter(p => { const at = whereIs(a, p); return Math.max(Math.abs(at.x - me.x), Math.abs(at.y - me.y)) <= 3; }).map(p => p.i).join();
  const busy = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  if (key !== nearKey && !busy) { nearKey = key; renderKeep(); }
}, 700);

/* ---------- Disegno degli interni ---------- */
const floorColor = { o: '#8a6a48', S: '#6c6875', C: '#8c2f3a', O: '#8f8577', g: '#5a9e47' };
const plainTile = drawTile;
drawTile = (g, t, x, y, frame) => {
  const X = x * T, Y = y * T;
  const r = (dx, dy, w, h, color) => { g.fillStyle = color; g.fillRect(X + dx, Y + dy, w, h); };
  const floor = areaNow?.sceneData?.floor || 'o';
  const under = () => plainOrFloor(floor);
  const plainOrFloor = k => {
    r(0, 0, T, T, floorColor[k] || floorColor.o);
    if (k === 'o') { r(0, 7, T, 1, '#6b503688'); r(0, 15, T, 1, '#6b503688'); r((x * 7 + y * 3) % 13, 0, 1, 7, '#6b503666'); }
    if (k === 'S') { r(0, 0, T, 1, '#504c5a'); r((y % 2) * 8, 0, 1, T, '#504c5a'); }
    if (k === 'O') { r(1, 1, 6, 6, '#7c7266'); r(9, 3, 6, 5, '#9d9385'); r(3, 10, 7, 5, '#837a6e'); }
    if (k === 'g') { r((x * 5) % 13, (y * 7) % 11, 2, 2, '#ffffff14'); r((x * 11) % 14, (y * 3) % 13, 1, 3, '#3d7a35'); }
  };
  if (!areaNow) return plainTile(g, t, x, y, frame);
  switch (t) {
    case 'o': case 'S': case 'O': case 'g': return plainOrFloor(t);
    case 'C': plainOrFloor('C'); r(0, 0, 1, T, '#f2c14e88'); r(15, 0, 1, T, '#f2c14e88'); return;
    case 'x': r(0, 0, T, T, '#4b4050'); r(0, 7, T, 1, '#2c2433'); r(y % 2 ? 4 : 11, 0, 1, 7, '#2c2433'); r(y % 2 ? 11 : 4, 8, 1, 8, '#2c2433'); r(0, 0, T, 2, '#6b5d72'); return;
    case 'H': r(0, 0, T, T, x % 2 ? '#a83a30' : '#b8473a'); for (let i = 3; i < T; i += 4) r(0, i, T, 1, '#6e2019'); return;
    case 'q': under(); r(1, 3, 14, 11, '#2c6131'); r(3, 1, 10, 4, '#37783a'); r(4, 4, 3, 3, '#66a94d'); r(10, 8, 2, 2, '#66a94d'); return;
    case 'T': under(); r(1, 3, 14, 9, '#7a4a2b'); r(1, 3, 14, 2, '#a9762a'); r(3, 12, 2, 3, '#4f3019'); r(11, 12, 2, 3, '#4f3019'); r(5, 6, 3, 3, '#f4f0e6'); r(10, 5, 2, 4, '#f2c14e'); return;
    case 'a': under(); r(4, 3, 8, 3, '#5b3a1e'); r(4, 7, 8, 5, '#8a5a32'); r(5, 12, 1, 3, '#4f3019'); r(10, 12, 1, 3, '#4f3019'); return;
    case 'N': under(); r(0, 2, T, 12, '#6b3f22'); r(0, 2, T, 3, '#c08a52'); r(3, 7, 1, 7, '#4f3019'); r(11, 7, 1, 7, '#4f3019'); return;
    case 'B': under(); r(3, 1, 10, 14, '#7a4a2b'); r(2, 4, 12, 2, '#3a3a44'); r(2, 10, 12, 2, '#3a3a44'); return;
    case 'F': r(0, 0, T, T, '#4b4050'); r(2, 3, 12, 13, '#1b1216'); r(4, 9 - (frame % 3), 8, 6 + (frame % 3), '#f08a3c'); r(6, 11 - (frame % 2) * 2, 4, 4, '#ffe08a'); r(0, 0, T, 3, '#6b5d72'); return;
    case 'E': under(); r(1, 1, 14, 14, '#5b3a1e'); r(2, 2, 12, 4, '#f4f0e6'); r(2, 6, 12, 8, '#3f5fa8'); r(2, 6, 12, 2, '#5b7fd0'); return;
    case 'L': r(0, 0, T, T, '#4f3019'); [1, 6, 11].forEach(yy => { for (let i = 1; i < 15; i += 3) r(i, yy, 2, 4, ['#d9483b', '#4d7bd9', '#4fae5a', '#f2c14e', '#9b6fe0'][(x + i + yy) % 5]); }); return;
    case 'A': under(); r(2, 5, 12, 4, '#7f8da3'); r(5, 9, 6, 3, '#555b66'); r(3, 12, 10, 3, '#3a3a44'); return;
    case 'W': r(0, 0, T, T, '#5b3a1e'); r(3, 1, 2, 12, '#c9d3df'); r(2, 11, 4, 2, '#a9762a'); r(8, 3, 2, 12, '#7a4a2b'); r(7, 2, 5, 4, '#7f8da3'); r(13, 1, 1, 14, '#c9d3df'); return;
    case 'P': r(0, 0, T, T, '#4f3019'); [2, 9].forEach(yy => { for (let i = 2; i < 14; i += 4) { r(i, yy + 1, 3, 4, ['#63c6d9', '#8fe89a', '#ff7d73', '#c39bff'][(x + i + yy) % 4]); r(i + 1, yy, 1, 2, '#f4f0e6'); } r(0, yy + 5, T, 1, '#a9762a'); }); return;
    case 'Q': under(); r(2, 6, 12, 8, '#2a2f3a'); r(3, 4, 10, 3, '#8fe89a'); r(4 + (frame % 6), 1 + (frame % 3), 2, 2, '#8fe89a'); return;
    case 'R': r(0, 0, T, T, '#3d3640'); r(1, 2, 9, 7, '#5a515e'); r(8, 8, 7, 7, '#4d4552'); r(2, 3, 4, 2, '#736a78'); return;
    case 'Y': under(); r(6, 2, 4, 12, '#63c6d9'); r(3, 7, 3, 7, '#9b6fe0'); r(10, 6, 3, 8, '#8fe89a'); r(7, 3, 1, 5, '#ffffff'); return;
    case 'G': under(); r(4, 3, 8, 11, '#b9bec6'); r(5, 2, 6, 2, '#b9bec6'); r(7, 5, 2, 6, '#4a4f58'); r(5, 7, 6, 2, '#4a4f58'); r(3, 14, 10, 2, '#3a5a2e'); return;
    case 'U': under(); r(2, 6, 12, 9, '#8d8d9a'); r(4, 8, 8, 4, '#2f6fb0'); r(3, 0, 1, 8, '#5b3a1e'); r(12, 0, 1, 8, '#5b3a1e'); r(2, 0, 12, 3, '#b23b32'); return;
    case 'M': under(); r(0, 0, T, 5, '#d9483b'); for (let i = 0; i < T; i += 6) r(i, 0, 3, 5, '#f4f0e6'); r(1, 8, 14, 7, '#7a4a2b'); r(3, 7, 3, 3, '#f08a3c'); r(8, 7, 3, 3, '#6fbf4a'); r(12, 7, 2, 3, '#d9483b'); return;
    case 'I': under(); r(4, 0, 8, T, '#c9d3df'); r(6, 0, 2, T, '#f4f0e6'); r(2, 0, 12, 2, '#8d8d9a'); r(2, 14, 12, 2, '#8d8d9a'); return;
    case 'J': under(); r(3, 0, 10, 14, '#f2c14e'); r(5, 3, 6, 7, '#8c2f3a'); r(2, 9, 12, 3, '#a9762a'); return;
    case 'Z': under(); r(0, 5, T, 10, '#c9d3df'); r(0, 5, T, 3, '#f4f0e6'); r(3, 1, 1, 4, '#f4f0e6'); r(12, 1, 1, 4, '#f4f0e6'); r(3, frame % 2, 1, 2, '#f08a3c'); r(12, (frame + 1) % 2, 1, 2, '#f08a3c'); return;
    case 'K': under(); r(1, 2, 14, 13, '#a9762a'); r(1, 2, 14, 2, '#c9972f'); r(1, 8, 14, 1, '#6b4a1a'); r(7, 2, 2, 13, '#6b4a1a'); return;
    case 'X': under(); for (let i = 1; i < T; i += 4) r(i, 0, 2, T, '#8d8d9a'); r(0, 2, T, 1, '#555b66'); r(0, 13, T, 1, '#555b66'); return;
    case 'z': r(0, 0, T, T, '#4a4038'); for (let i = 1; i < T; i += 5) r(i, 0, 2, T, '#6b4a2b'); r(0, 3, T, 2, '#9aa0aa'); r(0, 11, T, 2, '#9aa0aa'); return;
    case 'e': under(); r(1, 9, 14, 6, '#3a2416'); r(3, 11, 10, 2, '#a9762a'); return;
  }
  if (t >= '1' && t <= '9') { r(0, 0, T, T, '#e8d3a8'); r(3, 2, 10, 14, '#5b3a1e'); r(10, 9, 2, 2, '#f2c14e'); r(3, 0, 10, 2, '#3a2416'); return; }
  if (t === 'w' || t === 'b' || t === 'D' || t === 'h') return plainTile(g, t, x, y, frame);
  plainTile(g, t, x, y, frame);
};

let areaNow = null; // area del fotogramma in disegno
const plainCurrentMap = currentMap;
const actors = new Map();
const plainExtras = drawExtras;
drawExtras = (g, m) => {
  plainExtras(g, m);
  if (!m.inner) return;
  const me = hero(), now = Date.now();
  const sprite = (look, key, at) => {
    const s = actors.get(key) || { ...at };
    s.x += (at.x - s.x) * 0.08; s.y += (at.y - s.y) * 0.08;
    actors.set(key, s);
    const step = Math.abs(at.x - s.x) + Math.abs(at.y - s.y) > 0.08 ? Math.floor(now / 160) % 2 : 0;
    g.fillStyle = '#0005'; g.fillRect(s.x * T + 2, s.y * T + 13, 12, 3);
    g.drawImage(face(look), s.x * T, s.y * T - 3 - step);
    return s;
  };
  const people = residentsOf(m);
  const talker = Math.floor(now / 5000);
  people.forEach((p, i) => {
    const s = sprite(p.look, `${m.id}:${p.i}`, whereIs(m, p));
    // ogni tanto qualcuno dice qualcosa
    if (people.length && talker % people.length === i && now % 5000 < 2600) bubble(g, m, s, (ROLES[p.role] || ROLES.paesano).hello[talker % 2]);
    if (!p.wander) { g.fillStyle = '#f2c14e'; g.fillRect(s.x * T + 7, s.y * T - 8 + (Math.floor(now / 400) % 2), 2, 3); }
  });
  for (const s of storyFolk(m)) {
    if (s.n.pos.map === m.id) continue;
    const at = sprite(s.n.look || {}, `story:${s.n.id}`, s.at);
    g.fillStyle = '#d9483b'; g.fillRect(at.x * T + 7, at.y * T - 9, 2, 4); g.fillRect(at.x * T + 7, at.y * T - 4, 2, 1);
  }
  // cartelli sopra le porte
  g.font = '9px VT323, monospace'; g.textAlign = 'center';
  for (const d of m.doors) label(g, m, BUILDING_NAMES[d.key] || d.key, d.x * T + 8, d.y * T - 6);
  atmosphere(g, m, me, now);
};
function label(g, m, text, cx, y) {
  const w = g.measureText(text).width + 6, x = Math.max(w / 2, Math.min(m.w * T - w / 2, cx));
  g.fillStyle = '#14101ae0'; g.fillRect(x - w / 2, y - 8, w, 10);
  g.fillStyle = '#ffe9b0'; g.fillText(text, x, y);
}
function bubble(g, m, s, text) {
  g.font = '8px VT323, monospace'; g.textAlign = 'center';
  const short = text.length > 34 ? text.slice(0, 33) + '…' : text;
  const w = g.measureText(short).width + 6, x = Math.max(w / 2, Math.min(m.w * T - w / 2, s.x * T + 8)), y = Math.max(10, s.y * T - 8);
  g.fillStyle = '#f6ead2'; g.fillRect(x - w / 2, y - 8, w, 10); g.fillRect(x - 1, y + 2, 2, 2);
  g.fillStyle = '#14101a'; g.fillText(short, x, y);
}
function glow(g, x, y, radius, color) {
  const light = g.createRadialGradient(x, y, 1, x, y, radius);
  light.addColorStop(0, color); light.addColorStop(1, '#00000000');
  g.fillStyle = light; g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
function atmosphere(g, m, me, now) {
  const s = m.sceneData, night = clock().time === 'notte';
  const lights = { F: '#ff8a3055', Q: '#8fe89a40', Y: '#63c6d955', Z: '#ffe08a44' };
  if (s.dark || (s.outdoor && night)) {
    g.fillStyle = s.dark ? '#05030a99' : '#0b102866'; g.fillRect(0, 0, m.w * T, m.h * T);
    if (me && areaOf(me)?.id === m.id) { const p = posOf(m, me); glow(g, p.x * T + 8, p.y * T + 8, 46, '#ffb34766'); }
  }
  for (let i = 0; i < m.tiles.length; i++) {
    const t = m.tiles[i], x = (i % m.w) * T + 8, y = Math.floor(i / m.w) * T + 8;
    if (lights[t]) glow(g, x, y, 30 + Math.sin(now / 130 + i) * 3, lights[t]);
    // finestre illuminate di notte
    if (night && t === 'H' && i % 3 === 0) { g.fillStyle = '#ffe08acc'; g.fillRect(x - 3, y - 2, 6, 5); }
  }
  if (!s.outdoor && !s.dark) for (let i = 0; i < 14; i++) {
    g.fillStyle = '#ffffff30';
    g.fillRect((i * 67 + now / 90) % (m.w * T), (i * 41 + Math.sin(now / 900 + i) * 12 + 400) % (m.h * T), 1, 1);
  }
  if (s.outdoor && !night) for (let i = 0; i < 5; i++) {
    const x = (i * 97 + now / 25) % (m.w * T), y = 20 + i * 31 % (m.h * T - 30) + Math.sin(now / 300 + i) * 4;
    g.fillStyle = '#14101a'; const f = Math.floor(now / 180 + i) % 2;
    g.fillRect(x - 3, y + f, 3, 1); g.fillRect(x + 1, y + f, 3, 1); g.fillRect(x, y + 1, 1, 1);
  }
}
const plainAmbience = ambience;
ambience = () => {
  const out = plainAmbience();
  if (out === 'battle' || out === 'boss') return out;
  const c = hero(), a = c?.inside && state.journal.maps[0] && areaOf(c);
  return a?.inner ? a.sceneData.sound : out;
};

// chi era già dentro un luogo prima delle nuove piante non deve ritrovarsi in un muro
const plainPosOf = posOf;
posOf = (m, c) => {
  const p = plainPosOf(m, c);
  return m.inner && solidAt(m, p.x, p.y) ? { x: m.places[0].x, y: m.places[0].y } : p;
};
