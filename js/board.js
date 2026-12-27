// Bacheca del detective: schede da trascinare, fili rossi, analisi e accusa.
let linking = null; // null: spento; '': scegli il primo; id: scegli il secondo
let dragging = null;

function boardView() {
  const cards = ents('card'), suspects = ents('npc');
  const center = id => { const c = ent(id); return c ? [c.x + 75, c.y + 8] : null; };
  const strings = ents('link').map(l => {
    const a = center(l.a), b = center(l.b);
    return a && b ? `<line x1="${Number(a[0])}" y1="${Number(a[1])}" x2="${Number(b[0])}" y2="${Number(b[1])}" data-a="${esc(l.a)}" data-b="${esc(l.b)}" data-id="${esc(l.id)}"/>` : '';
  }).join('');
  return `<div class="panel"><h2>Bacheca delle indagini</h2>
    <div class="row"><label>Titolo<input id="cTitle"></label><label>Tipo<select id="cType"><option>indizio</option><option>sospettato</option><option>luogo</option></select></label><label>Note<input id="cText"></label>
      ${isNarrator() ? '<label>Segreto: esito di laboratorio<input id="cLab"></label>' : ''}<button data-act="addcard">Appunta</button></div>
    <div class="row">${suspects.map(n => `<button data-act="pin" data-id="${esc(n.id)}">📌 ${esc(n.name)}</button>`).join('')}
      <button data-act="linkmode" class="${linking !== null ? 'on' : ''}">${linking ? 'Scegli la seconda scheda' : linking === '' ? 'Scegli la prima scheda' : 'Tira un filo'}</button><span class="muted">Clicca un filo per toglierlo.</span></div>
    <div class="board-scroll"><div class="board"><svg>${strings}</svg>${cards.map(c => `
      <div class="card ${esc(c.type)} ${linking === c.id ? 'picked' : ''}" data-card="${esc(c.id)}" style="left:${Number(c.x)}px;top:${Number(c.y)}px">
        ${c.look ? portrait(c.look, 48) : ''}<b>${esc(c.title)}</b><p>${esc(c.text)}</p>${c.result ? `<p class="lab">Laboratorio: ${esc(c.result)}</p>` : ''}
        ${c.type === 'indizio' ? `<button data-act="analyze" data-id="${esc(c.id)}">🔬 Analizza</button>` : ''}<button data-act="delent" data-id="${esc(c.id)}">✕</button></div>`).join('')}</div></div></div>
    <div class="panel"><h2>Accusa finale</h2>${suspects.length ? `<div class="row"><label>Il colpevole è<select id="accused">${suspects.map(n => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('')}</select></label><button class="primary" data-act="accuse">Accusa</button></div>`
    : '<p class="muted">Il narratore deve prima creare i sospettati.</p>'}</div>`;
}
VIEWS.board = boardView;

function addCard(title, type, text, look) {
  const n = ents('card').length, id = uid();
  put({ id, kind: 'card', title, type, text, look, x: 20 + (n % 5) * 170, y: 20 + Math.floor(n / 5) * 170 % 400 });
  playFx('flash');
  return id;
}
Object.assign(actions, {
  addcard: () => {
    const title = val('cTitle');
    if (!title) return false;
    const id = addCard(title, val('cType'), val('cText'));
    if (val('cLab')) { secrets().lab[id] = val('cLab'); saveGm(); }
    chronicle(`Nuovo elemento in bacheca: ${title}`);
    $('#cTitle').value = $('#cText').value = ''; if ($('#cLab')) $('#cLab').value = '';
  },
  pin: el => { const n = ent(el.dataset.id); addCard(n.name, 'sospettato', `Alibi: ${n.alibi || 'nessuno'}`, n.look); },
  linkmode: () => { linking = linking === null ? '' : null; },
  analyze: el => { if (!hero()) return false; intent('analyze', el.dataset.id, '', 2, 'Analisi della prova'); },
  accuse: () => { if (!hero() || !confirm('Sicuri? L’accusa è definitiva.')) return false; intent('accuse', '', $('#accused').value); }
});

document.addEventListener('pointerdown', e => {
  const line = e.target.closest?.('.board line');
  if (line) { drop(line.dataset.id); return commit(); }
  const card = e.target.closest?.('[data-card]');
  if (!card || e.target.closest('button')) return;
  const id = card.dataset.card;
  if (linking !== null) {
    if (!linking) linking = id;
    else { if (linking !== id) put({ id: uid(), kind: 'link', a: linking, b: id }); linking = null; }
    return commit();
  }
  e.preventDefault();
  dragging = { id, card, dx: e.clientX - card.offsetLeft, dy: e.clientY - card.offsetTop };
});
document.addEventListener('pointermove', e => {
  if (!dragging) return;
  const x = Math.max(0, Math.min(750, e.clientX - dragging.dx)), y = Math.max(0, Math.min(480, e.clientY - dragging.dy));
  Object.assign(dragging.card.style, { left: `${x}px`, top: `${y}px` });
  Object.assign(dragging, { x, y });
  document.querySelectorAll('.board line').forEach(l => {
    if (l.dataset.a === dragging.id) { l.setAttribute('x1', x + 75); l.setAttribute('y1', y + 8); }
    if (l.dataset.b === dragging.id) { l.setAttribute('x2', x + 75); l.setAttribute('y2', y + 8); }
  });
});
document.addEventListener('pointerup', () => {
  const d = dragging, c = d && ent(d.id);
  dragging = null;
  if (c && d.x !== undefined) { c.x = Math.round(d.x); c.y = Math.round(d.y); commit(); }
});

/* ---------- Avvio ---------- */
const basePartyView = partyView;
partyView = () => basePartyView() + campaignPanel();
document.getElementById('musicToggle').addEventListener('click', e => {
  musicOn = !musicOn;
  e.target.textContent = musicOn ? 'Musica: sì' : 'Musica: no';
  e.target.classList.toggle('on', musicOn);
});
musicTick();
watch();
setInterval(() => { try { direct(); watch(); } catch (e) { console.error(e); } }, 300);
render();
