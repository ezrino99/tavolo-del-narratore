// Combattimento a turni. Ogni giocatore agisce nel proprio turno; i nemici li
// muove il dispositivo del narratore.
const FOES = {
  fantasy: [['Goblin', 9, 11, 3, '1d6+1', 30, 'goblin'], ['Scheletro', 13, 12, 4, '1d6+2', 40, ''], ['Lupo', 11, 12, 4, '2d4+1', 35, ''], ['Slime', 14, 8, 2, '1d6', 25, 'slime'], ['Pipistrello gigante', 8, 13, 3, '1d4+1', 20, 'bat'], ['Orco', 24, 12, 5, '1d10+3', 80, ''], ['BOSS Drago antico', 90, 15, 7, '2d8+3', 300, '']],
  detective: [['Teppista', 10, 10, 2, '1d4+1', 30, ''], ['Scagnozzo', 16, 12, 4, '1d6+2', 45, ''], ['Cane da guardia', 9, 12, 4, '1d6+1', 25, 'cat'], ['Sicario', 22, 14, 6, '2d6', 90, ''], ['BOSS Il Burattinaio', 70, 14, 6, '2d6+3', 300, '']]
};
const SPELLS = {
  fantasy: [['Palla di fuoco', 'area', '3d6', 'fire'], ['Dardo arcano', 'one', '2d4+2', 'fire'], ['Cura', 'heal', '1d8+3', 'heal']],
  detective: [['Raffica di copertura', 'area', '2d6', 'shot'], ['Colpo mirato', 'one', '3d6', 'shot'], ['Primo soccorso', 'heal', '1d8+3', 'heal']]
};
const foeFrom = ([name, hp, ac, atk, dmg, xp, sprite], n = '') => ({ id: uid(), name: name.replace('BOSS ', '') + n, hp, hpMax: hp, ac, atk, dmg, xp, sprite, boss: name.startsWith('BOSS'), phase: 1, look: randomLook() });

function startCombat(foes) {
  const heroes = state.chars.filter(c => c.hp > 0);
  if (!heroes.length || !foes.length) return false;
  const allies = ents('npc').filter(n => n.ally).map(n => ({ id: n.id, name: n.name, hp: n.hpMax || 14, hpMax: n.hpMax || 14, atk: 4, dmg: '1d6+2', look: n.look }));
  const order = [
    ...allies.map(a => ({ t: 'ally', id: a.id, init: Dice.roll1(20) })),
    ...heroes.map(c => ({ t: 'pc', id: c.id, init: Dice.roll1(20) + statMod(c, 1) })),
    ...foes.map(f => ({ t: 'foe', id: f.id, init: Dice.roll1(20) + Math.floor(f.atk / 2) }))
  ].sort((a, b) => b.init - a.init);
  put({ id: 'combat', kind: 'combat', n: Date.now(), foes, allies, skip: {}, order, turn: 0, round: 1, guard: {}, fled: [], over: '', paid: false, fx: { n: 0, type: '' }, lines: [`Iniziativa: ${order.map(o => `${nameOf(o, foes)} ${o.init}`).join(', ')}`] });
  chronicle(`Scontro con ${foes.map(f => f.name).join(', ')}`);
  return true;
}
const nameOf = (o, foes) => (o.t === 'pc' ? state.chars.find(c => c.id === o.id)?.name || 'Eroe' : foes.find(f => f.id === o.id)?.name || ent(o.id)?.name || '?');
const say = (cb, text) => { cb.lines.unshift(text); cb.lines.length = Math.min(cb.lines.length, 30); };
const fxOn = (cb, type, target) => { cb.fx = { n: Date.now() + Math.random(), type, target }; };

function canAct(cb, o) {
  if (o.t === 'ally') return cb.allies?.find(a => a.id === o.id)?.hp > 0;
  if (o.t === 'foe') return cb.foes.find(f => f.id === o.id)?.hp > 0;
  const c = state.chars.find(x => x.id === o.id);
  return !!c && c.hp > 0 && !cb.fled.includes(o.id);
}
function endTurn(cb) {
  if (cb.foes.every(f => f.hp <= 0)) cb.over = 'win';
  else if (!cb.order.some(o => o.t === 'pc' && canAct(cb, o))) cb.over = cb.fled.length ? 'fled' : 'lost';
  if (cb.over) return say(cb, { win: 'Vittoria!', lost: 'Gli eroi sono caduti…', fled: 'Siete fuggiti.' }[cb.over]);
  do {
    cb.turn = (cb.turn + 1) % cb.order.length;
    if (cb.turn === 0) cb.round++;
    // chi ha aiutato in un'azione combinata salta il turno
  } while (!canAct(cb, cb.order[cb.turn]) || (cb.skip?.[cb.order[cb.turn].id] && delete cb.skip[cb.order[cb.turn].id]));
  delete cb.guard[cb.order[cb.turn].id];
  cb.n = Date.now();
}

function hurtFoe(cb, f, dmg) {
  f.hp = Math.max(0, f.hp - dmg);
  if (!f.hp) say(cb, `${f.name} è sconfitto.`);
  else if (f.boss && f.phase === 1 && f.hp <= f.hpMax / 2) {
    f.phase = 2; f.atk += 2; f.dmg += '+1d6';
    say(cb, `${f.name} entra nella SECONDA FASE: è furioso!`);
  }
}
function heroRoll(c, label, expr) {
  const used = [...c.effects.filter(e => !e.scope), ...envEffects([])];
  const r = Dice.roll(expr, used);
  used.forEach(e => { if (e.uses) e.uses--; });
  c.effects = c.effects.filter(e => e.uses !== 0);
  state.log.unshift({ ...r, id: uid(), who: c.name, label });
  state.log = state.log.slice(0, 50);
  return r;
}
function turnHero() {
  const cb = ent('combat'), o = cb && !cb.over && cb.order[cb.turn];
  return o && o.t === 'pc' && canPlay(o.id) ? [cb, state.chars.find(c => c.id === o.id)] : [];
}

function foeAct() {
  const cb = ent('combat'), o = cb.order[cb.turn], f = cb.foes.find(x => x.id === o.id);
  const targets = state.chars.filter(c => canAct(cb, { t: 'pc', id: c.id }) && cb.order.some(x => x.id === c.id));
  const friends = (cb.allies || []).filter(a => a.hp > 0);
  const onAlly = friends.length && rand(targets.length + friends.length) >= targets.length;
  if (f && f.hp > 0 && onAlly) {
    const a = pick(friends), r = Dice.roll(`1d20${sign(f.atk)}`);
    if (r.total >= 12) {
      const dmg = Dice.roll(f.dmg).total;
      a.hp = Math.max(0, a.hp - dmg);
      say(cb, `${f.name} colpisce ${a.name}: ${dmg} danni.${a.hp ? '' : ` ${a.name} è a terra!`}`);
      fxOn(cb, 'slash', a.id);
    } else say(cb, `${f.name} manca ${a.name}.`);
  } else if (f && f.hp > 0 && targets.length) {
    const c = pick(targets), ac = defense(c) + (cb.guard[c.id] ? 4 : 0);
    const r = Dice.roll(`1d20${sign(f.atk)}`);
    if (r.crit === 'success' || (r.crit !== 'fail' && r.total >= ac)) {
      const dmg = Dice.roll(f.dmg).total * (r.crit === 'success' ? 2 : 1);
      c.hp = Math.max(0, c.hp - dmg);
      say(cb, `${f.name} colpisce ${c.name} (${r.total} contro ${ac}): ${dmg} danni.${c.hp ? '' : ` ${c.name} è a terra!`}`);
      fxOn(cb, f.sprite === '' && urbanGame(c) ? 'shot' : 'slash', c.id);
    } else say(cb, `${f.name} manca ${c.name} (${r.total} contro ${ac}).`);
  }
  endTurn(cb);
}

function payout(cb) {
  cb.paid = true;
  if (cb.over !== 'win') return;
  const winners = state.chars.filter(c => cb.order.some(o => o.id === c.id) && !cb.fled.includes(c.id));
  if (!winners.length) return;
  const xp = Math.ceil(cb.foes.reduce((a, f) => a + f.xp, 0) / winners.length);
  for (const c of winners) {
    gear(c);
    const coins = 5 + rand(20);
    c.coins += coins;
    let loot = '';
    if (rand(100) < 50) { const s = pick(shopFor(c).filter(x => x[3] <= 90)); give(c, s); loot = `, ${s[0]}`; }
    say(cb, `${c.name} ottiene ${xp} esperienza, ${coins} monete${loot}.`);
    addXp(c, xp);
    award(c, 'Prima vittoria');
    if (cb.foes.some(f => f.boss)) award(c, 'Ammazza-boss');
  }
  chronicle(`Vittoria contro ${cb.foes.map(f => f.name).join(', ')}`);
}

/* ---------- Vista ---------- */
function combatView() {
  const cb = ent('combat');
  const c0 = hero();
  const list = foeList(c0);
  const starter = isNarrator() ? `<div class="panel"><h2>Nuovo scontro</h2><p class="muted">Aggiungi i nemici e inizia.</p>
    <div class="row">${list.map((f, i) => `<button data-act="queuefoe" data-i="${i}">+ ${esc(f[0])}</button>`).join('')}</div>
    <p>${queue.map(i => `<span class="chip">${esc(list[i]?.[0])}</span>`).join('') || '<span class="muted">Nessun nemico scelto.</span>'}</p>
    <div class="row"><button class="primary" data-act="fight">Inizia</button><button data-act="clearfoes">Svuota</button></div></div>` : '';
  if (!cb) return starter || '<div class="panel"><p>Nessuno scontro in corso.</p></div>';
  const cur = cb.order[cb.turn];
  const card = (id, name, look, hp, max, extra, sprite) => `<div class="fighter ${!cb.over && cur.id === id ? 'turn' : ''} ${hp <= 0 ? 'down' : ''}" data-fighter="${esc(id)}">
    ${sprite ? `<img class="face" width="64" height="64" alt="" src="${spriteCanvas(SPRITES[sprite][0], 5).toDataURL()}">` : portrait(look)}
    <b>${esc(name)}</b><div class="hp"><i style="width:${Math.max(0, Math.min(100, hp / max * 100))}%"></i></div><span>${Number(hp)}/${Number(max)} ${extra}</span></div>`;
  const heroes = cb.order.filter(o => o.t === 'pc').map(o => { const c = state.chars.find(x => x.id === o.id); return c ? card(c.id, c.name, lookOf(c), c.hp, c.hpMax, cb.guard[c.id] ? '🛡' : cb.fled.includes(c.id) ? 'fuggito' : '') : ''; }).join('');
  const friends = (cb.allies || []).map(a => card(a.id, a.name, a.look, a.hp, a.hpMax, 'alleato')).join('');
  const foes = cb.foes.map(f => card(f.id, f.name, f.look, f.hp, f.hpMax, f.phase === 2 ? 'furioso' : '', f.sprite)).join('');
  let panel = '';
  const [, c] = turnHero();
  if (cb.over) panel = isNarrator() ? '<button class="primary" data-act="endfight">Chiudi lo scontro</button>' : '';
  else if (c) {
    gear(c);
    const alive = cb.foes.filter(f => f.hp > 0);
    const free = maxSlots(c) - c.slots;
    panel = `<p>Tocca a <b>${esc(c.name)}</b></p>
      <div class="row"><label>Bersaglio<select id="target">${alive.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label>
      <label>Compagno<select id="ally">${state.chars.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
      <div class="row">${(weaponsOf(c).length ? weaponsOf(c) : [{ name: 'Pugni', damage: '1d4' }]).map((w, i) => `<button data-act="attack" data-i="${i}">⚔ ${esc(w.name)} ${esc(w.damage)}</button>`).join('')}</div>
      <div class="row">${SPELLS[urbanGame(c) ? 'detective' : 'fantasy'].map((s, i) => `<button data-act="cast" data-i="${i}" ${free > 0 ? '' : 'disabled'}>✦ ${esc(s[0])}${s[1] === 'area' ? ' (area)' : ''}</button>`).join('')}<span class="muted">${Math.max(0, free)} slot</span></div>
      <div class="row">${c.items.filter(i => i.type === 'potion').map(i => `<button data-act="potion" data-id="${esc(i.id)}">${esc(i.name)} ×${Number(i.qty)}</button>`).join('')}
      <button data-act="guard">🛡 Difendi</button><button data-act="combo" ${cb.combo ? 'disabled' : ''}>🤝 Azione combinata col compagno</button><button data-act="flee">Fuggi</button></div>`;
  } else panel = `<p class="muted">Turno di ${esc(nameOf(cur, cb.foes))}…</p>`;
  return `<div class="panel battle"><h2>${cb.foes.some(f => f.boss) ? 'Scontro col boss' : 'Combattimento'} · round ${Number(cb.round)}</h2>
    <div class="arena"><div>${heroes}${friends}</div><strong>VS</strong><div>${foes}</div></div></div>
    <div class="table"><div class="panel"><h2>Azioni</h2>${panel}</div><div class="panel"><h2>Cronaca dello scontro</h2><div class="log">${cb.lines.map(l => `<div class="entry">${esc(l)}</div>`).join('')}</div></div></div>`;
}
VIEWS.fight = combatView;

let queue = [];
// nemici di base più quelli creati dal narratore
const foeList = c => [...FOES[urbanGame(c) ? 'detective' : 'fantasy'],
  ...(isNarrator() ? secrets().monsters || [] : []).map(m => [(m.boss ? 'BOSS ' : '') + m.name, m.hp, m.ac, m.atk, m.dmg, m.xp, ''])];
Object.assign(actions, {
  queuefoe: el => { if (queue.length < 6) queue.push(Number(el.dataset.i)); },
  clearfoes: () => { queue = []; },
  fight: () => {
    const list = foeList();
    const foes = queue.map((i, n) => foeFrom(list[i], queue.indexOf(i) !== n ? ` ${n + 1}` : ''));
    if (!startCombat(foes)) return alert('Servono almeno un nemico e un personaggio in piedi.'), false;
    queue = [];
  },
  endfight: () => drop('combat'),
  attack: el => {
    const [cb, c] = turnHero();
    const f = cb?.foes.find(x => x.id === $('#target').value);
    if (!f) return false;
    const w = (weaponsOf(c).length ? weaponsOf(c) : [{ name: 'Pugni', damage: '1d4' }])[el.dataset.i];
    const r = heroRoll(c, `Attacco: ${w.name}`, `1d20${sign(statMod(c, 0) + 2 + Math.floor(c.level / 4))}`);
    if (r.crit === 'success' || (r.crit !== 'fail' && r.total >= f.ac)) {
      const dmg = Math.max(1, Dice.roll(w.damage).total * (r.crit === 'success' ? 2 : 1));
      say(cb, `${c.name} colpisce ${f.name} con ${w.name} (${r.total} contro ${f.ac}): ${dmg} danni.`);
      hurtFoe(cb, f, dmg);
      fxOn(cb, urbanGame(c) && /pistola|revolver|fucile/i.test(w.name) ? 'shot' : 'slash', f.id);
    } else say(cb, `${c.name} manca ${f.name} (${r.total} contro ${f.ac}).`);
    if (r.crit === 'success') award(c, 'Colpo critico');
    if (r.crit === 'fail') award(c, 'Che figuraccia');
    animate(state.log[0]); endTurn(cb);
  },
  cast: el => {
    const [cb, c] = turnHero();
    if (!cb || maxSlots(c) - c.slots <= 0) return false;
    const [name, kind, dice, fx] = SPELLS[urbanGame(c) ? 'detective' : 'fantasy'][el.dataset.i];
    const r = heroRoll(c, name, dice);
    c.slots++;
    if (kind === 'heal') {
      const a = state.chars.find(x => x.id === $('#ally').value) || c;
      a.hp = Math.min(a.hpMax, a.hp + r.total);
      say(cb, `${c.name} usa ${name}: ${a.name} recupera ${r.total} PF.`); fxOn(cb, fx, a.id);
    } else {
      const targets = kind === 'area' ? cb.foes.filter(f => f.hp > 0) : [cb.foes.find(f => f.id === $('#target').value)];
      say(cb, `${c.name} usa ${name}: ${r.total} danni a ${targets.map(t => t.name).join(', ')}.`);
      targets.forEach(f => hurtFoe(cb, f, r.total));
      fxOn(cb, fx, targets[0]?.id);
    }
    animate(state.log[0]); endTurn(cb);
  },
  potion: el => {
    const [cb, c] = turnHero();
    const i = c?.items.find(x => x.id === el.dataset.id);
    if (!i) return false;
    const a = state.chars.find(x => x.id === $('#ally').value) || c, r = Dice.roll(i.value);
    a.hp = Math.min(a.hpMax, a.hp + r.total);
    say(cb, `${c.name} usa ${i.name}: ${a.name} recupera ${r.total} PF.`);
    consume(c, i); fxOn(cb, 'heal', a.id); endTurn(cb);
  },
  guard: () => { const [cb, c] = turnHero(); if (!cb) return false; cb.guard[c.id] = true; say(cb, `${c.name} si mette in difesa (+4).`); endTurn(cb); },
  flee: () => {
    const [cb, c] = turnHero();
    if (!cb) return false;
    const total = check(c, 1, 'Fuga');
    if (total >= 11) { cb.fled.push(c.id); say(cb, `${c.name} riesce a fuggire (${total}).`); } else say(cb, `${c.name} non riesce a fuggire (${total}).`);
    endTurn(cb);
  }
});
