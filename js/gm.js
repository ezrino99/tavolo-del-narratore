// Schermo del narratore. Questi dati stanno fuori da `state`, quindi non
// vengono mai sincronizzati: restano solo sul dispositivo di chi narra.
const GM_KEY = KEY + '-gm';

const CREATURES = {
  fantasy: [['Goblin', 7, 4, '1d6+2'], ['Scheletro', 13, 4, '1d6+2'], ['Lupo', 11, 4, '2d4+2'], ['Bandito', 11, 3, '1d6+1'], ['Orco', 15, 5, '1d12+3'], ['Giovane drago', 110, 7, '2d10+4']],
  detective: [['Sospettato', 10, 2, '1d3'], ['Testimone', 8, 0, '1d3'], ['Guardia giurata', 14, 3, '1d6+1'], ['Sicario', 18, 6, '2d6+2'], ['Cane da guardia', 9, 4, '1d6+2']],
  custom: []
};

function cleanGm(g) {
  return {
    notes: str(g?.notes),
    mapText: str(g?.mapText),
    x: cleanAny(g?.x) || {},
    npcs: list(g?.npcs).map(n => ({ id: cleanId(n.id), name: str(n.name), hp: num(n.hp), hpMax: Math.max(1, num(n.hpMax, 1)), atk: num(n.atk), damage: str(n.damage), info: str(n.info) })),
    log: list(g?.log).slice(0, 30).map(cleanRoll)
  };
}
let gm = cleanGm();
try { gm = cleanGm(JSON.parse(localStorage.getItem(GM_KEY))); } catch { /* nessun salvataggio */ }
const saveGm = () => localStorage.setItem(GM_KEY, JSON.stringify(gm));

let gmOpen = false; // coperto finché non lo si apre: utile sullo schermo condiviso
const whispers = []; // messaggi ricevuti dal narratore (solo in memoria)

function secretRoll(expr, label) {
  const r = Dice.roll(expr);
  if (!r) return alert('Scrivi il tiro così: 1d20+3 oppure 2d6'), false;
  gm.log.unshift({ ...r, id: uid(), who: 'Narratore', label });
  gm.log = gm.log.slice(0, 30);
  saveGm();
}

function gmView() {
  if (!gmOpen) return `<div class="panel"><h2>Schermo del narratore</h2>
    <p>Qui dentro ci sono i segreti della storia. Se usate lo stesso schermo, fate girare i giocatori.</p>
    <button class="primary" data-act="gmopen">Mostra</button></div>`;
  const genre = activeChar()?.genre || 'fantasy';
  const npcs = gm.npcs.map(n => `
    <div class="panel">
      <h3 style="margin-top:0">${esc(n.name)} ${n.hp === 0 ? '<span class="fail">(a terra)</span>' : ''}</h3>
      <div class="hp"><i style="width:${Math.max(0, Math.min(100, n.hp / n.hpMax * 100))}%"></i></div>
      <div class="row"><span>PF ${n.hp}/${n.hpMax}</span>
        ${[-5, -1, 1, 5].map(d => `<button data-act="npchp" data-id="${n.id}" data-d="${d}">${sign(d)}</button>`).join('')}</div>
      <div class="row"><button data-act="npcatk" data-id="${n.id}">Attacco ${sign(n.atk)}</button>
        <button data-act="npcdmg" data-id="${n.id}">Danno ${esc(n.damage)}</button>
        <button data-act="npcdel" data-id="${n.id}">Togli</button></div>
      ${n.info ? `<div class="muted note">${esc(n.info)}</div>` : ''}
    </div>`).join('');
  const players = state.chars.map(c => `<option value="${c.id}">${esc(c.name || 'Senza nome')}</option>`).join('');
  return `<div class="table">
    <div>
      <div class="panel"><h2>Nuovo PNG o mostro</h2>
        <div class="row">${(CREATURES[genre] || []).map((c, i) => `<button data-act="npcpreset" data-genre="${genre}" data-i="${i}">+ ${esc(c[0])}</button>`).join('')}</div>
        <div class="row"><label>Nome<input id="npcName"></label><label>PF<input id="npcHp" type="number" min="1" placeholder="10"></label></div>
        <div class="row"><label>Bonus attacco<input id="npcAtk" type="number" placeholder="0"></label><label>Danno<input id="npcDmg" placeholder="1d6"></label></div>
        <label>Segreti, motivazioni, indizi che conosce<textarea id="npcInfo"></textarea></label>
        <button data-act="npcadd">Aggiungi</button>
      </div>
      <div class="grid">${npcs}</div>
    </div>
    <div>
      <div class="panel"><h2>Tiri segreti</h2>
        <div class="row">${[4, 6, 8, 10, 12, 20, 100].map(d => `<button data-act="gmquick" data-d="${d}">d${d}</button>`).join('')}</div>
        <div class="row"><label>Tiro libero<input id="gmExpr" placeholder="1d20+5"></label><button class="primary" data-act="gmfree">Tira</button></div>
        <div class="log">${gm.log.map(r => `${logEntry(r)}<button data-act="reveal" data-id="${r.id}">Rivela ai giocatori</button>`).join('') || '<p class="muted">Nessun tiro segreto.</p>'}</div>
      </div>
      <div class="panel"><h2>Messaggio privato</h2>
        ${Net.role === 'host' ? `<div class="row"><label>A chi<select id="whisperTo">${players}</select></label></div>
          <label>Messaggio<textarea id="whisperText"></textarea></label><button data-act="whisper">Invia</button>`
    : '<p class="muted">Si usa nella stanza online: arriva solo sul dispositivo di quel giocatore.</p>'}
      </div>
      <div class="panel"><h2>Note nascoste</h2>
        <textarea id="gmNotes" style="min-height:180px">${esc(gm.notes)}</textarea></div>
    </div>
  </div>`;
}

function whisperPanel() {
  return whispers.length ? `<div class="panel"><h2>Dal narratore, solo per te</h2>${whispers.map(w => `<div class="entry note"><b>${esc(w.who)}</b>: ${esc(w.text)}</div>`).join('')}</div>` : '';
}

function addNpc(name, hp, atk, damage, info = '') {
  const same = gm.npcs.filter(n => n.name === name || n.name.startsWith(name + ' #')).length;
  gm.npcs.push({ id: uid(), name: same ? `${name} #${same + 1}` : name, hp, hpMax: hp, atk, damage, info });
  saveGm();
}
const npc = el => gm.npcs.find(n => n.id === el.dataset.id);

Object.assign(actions, {
  gmopen: () => { gmOpen = true; },
  npcpreset: el => addNpc(...CREATURES[el.dataset.genre][el.dataset.i]),
  npcadd: () => {
    const name = $('#npcName').value.trim(), damage = $('#npcDmg').value.trim() || '1d6';
    if (!name) return alert('Dai un nome al personaggio.'), false;
    if (!Dice.parse(damage)) return alert('Danno non valido: usa per esempio 1d8+2'), false;
    addNpc(name, Math.max(1, num($('#npcHp').value) || 10), num($('#npcAtk').value), damage, $('#npcInfo').value.trim());
  },
  npcdel: el => { if (!confirm('Togliere questo personaggio?')) return false; gm.npcs = gm.npcs.filter(n => n.id !== el.dataset.id); saveGm(); },
  npchp: el => { const n = npc(el); n.hp = Math.max(0, Math.min(n.hpMax, n.hp + Number(el.dataset.d))); saveGm(); return renderKeep(), false; },
  npcatk: el => { const n = npc(el); secretRoll(`1d20${sign(n.atk)}`, `${n.name} attacca`); return renderKeep(), false; },
  npcdmg: el => { const n = npc(el); secretRoll(n.damage, `Danno di ${n.name}`); return renderKeep(), false; },
  gmquick: el => { secretRoll(`1d${el.dataset.d}`, `d${el.dataset.d}`); return renderKeep(), false; },
  gmfree: () => { secretRoll($('#gmExpr').value, 'Tiro segreto'); return renderKeep(), false; },
  reveal: el => {
    const r = gm.log.find(x => x.id === el.dataset.id);
    if (!r || state.log.some(x => x.id === r.id)) return false;
    state.log.unshift(structuredClone(r));
    state.log = state.log.slice(0, 50);
    save(); animate(r);
    return false;
  },
  whisper: () => {
    const to = $('#whisperTo')?.value, text = $('#whisperText').value.trim();
    if (!to || !text) return false;
    const targets = Net.conns.filter(c => c.seat?.includes(to) && c.open);
    if (!targets.length) return alert('Nessun giocatore collegato usa quel personaggio.'), false;
    targets.forEach(c => c.send({ t: 'whisper', text }));
    $('#whisperText').value = '';
    alert('Messaggio inviato.');
    return false;
  }
});

document.addEventListener('input', e => {
  if (e.target.id === 'gmNotes') { gm.notes = e.target.value; saveGm(); }
});
