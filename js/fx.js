// Effetti dell'interfaccia: menù a tendina, sezioni richiudibili, atmosfera.

/* ---------- Tendine per i campi con suggerimenti ---------- */
const menu = document.body.appendChild(document.createElement('div'));
menu.id = 'menu'; menu.hidden = true;
let menuFor = null;

function openMenu(input, filter = '') {
  const source = document.getElementById(input.dataset.menu);
  const all = source ? [...source.querySelectorAll('option')].map(o => o.value) : [];
  const items = all.filter(v => v.toLowerCase().includes(filter.toLowerCase()));
  if (!items.length) return closeMenu();
  menuFor = input;
  menu.replaceChildren(...items.map(v => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = v;
    return b;
  }));
  const r = input.getBoundingClientRect();
  Object.assign(menu.style, { left: `${r.left + scrollX}px`, top: `${r.bottom + scrollY + 4}px`, width: `${r.width}px` });
  menu.hidden = false;
}
function closeMenu() { menu.hidden = true; menuFor = null; }

// il datalist del browser viene sostituito dalla tendina animata
function prepareMenus() {
  document.querySelectorAll('input[list]').forEach(i => {
    i.dataset.menu = i.getAttribute('list');
    i.removeAttribute('list');
    i.autocomplete = 'off';
    i.classList.add('combo');
  });
}
document.addEventListener('focusin', e => { if (e.target.dataset?.menu) openMenu(e.target); });
document.addEventListener('pointerdown', e => {
  if (e.target.dataset?.menu) return openMenu(e.target);
  if (!menu.contains(e.target)) closeMenu();
});
document.addEventListener('input', e => { if (e.target.dataset?.menu && e.isTrusted) openMenu(e.target, e.target.value); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Tab') closeMenu(); });
menu.addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON' || !menuFor) return;
  menuFor.value = e.target.textContent;
  menuFor.dispatchEvent(new Event('input', { bubbles: true }));
  closeMenu();
});

/* ---------- Sezioni richiudibili ---------- */
const folded = new Set();
function applyFolds() {
  document.querySelectorAll('.panel > h2').forEach(h => {
    h.parentElement.classList.toggle('folded', folded.has(h.textContent));
    h.tabIndex = 0;
  });
}
document.addEventListener('click', e => {
  const h = e.target.closest('.panel > h2');
  if (!h) return;
  folded.has(h.textContent) ? folded.delete(h.textContent) : folded.add(h.textContent);
  applyFolds();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.panel > h2')) e.target.click(); });

/* ---------- Ingresso delle pagine e ridisegni ---------- */
let lastPage = '';
function afterRender() {
  closeMenu();
  prepareMenus();
  applyFolds();
  const page = draft ? 'editor' : view;
  if (page !== lastPage) {
    lastPage = page;
    main.classList.remove('enter');
    void main.offsetWidth; // riavvia l'animazione
    main.classList.add('enter');
    scrollTo({ top: 0, behavior: 'smooth' });
  }
}
new MutationObserver(afterRender).observe(main, { childList: true });
afterRender();

/* ---------- Atmosfera: lucciole, pioggia, scintille ---------- */
const sky = document.body.appendChild(document.createElement('div'));
sky.id = 'sky'; sky.setAttribute('aria-hidden', 'true');
function fillSky() {
  sky.replaceChildren(...Array.from({ length: 36 }, () => {
    const i = document.createElement('i');
    i.style.left = `${Math.random() * 100}%`;
    i.style.top = `${Math.random() * 100}%`;
    i.style.animationDelay = `${-Math.random() * 12}s`;
    i.style.animationDuration = `${(document.body.dataset.genre === 'detective' ? 0.7 : 7) * (1 + Math.random())}s`;
    return i;
  }));
}
fillSky();
new MutationObserver(fillSky).observe(document.body, { attributes: true, attributeFilter: ['data-genre'] });

function burst(color) {
  for (let i = 0; i < 40; i++) {
    const p = document.body.appendChild(document.createElement('i'));
    p.className = 'spark';
    const a = Math.random() * Math.PI * 2, d = 100 + Math.random() * 220;
    p.style.background = color;
    p.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    p.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    setTimeout(() => p.remove(), 900);
  }
}
new MutationObserver(() => {
  const big = document.querySelector('#stage .big');
  if (big?.classList.contains('success')) burst('#ffe08a');
  if (big?.classList.contains('fail')) burst('#d9483b');
}).observe(document.getElementById('stage'), { childList: true });

/* ---------- Interruttore delle creature ---------- */
const toggle = document.getElementById('critterToggle');
const paintToggle = () => { toggle.textContent = critterOn ? 'Creature: sì' : 'Creature: no'; toggle.classList.toggle('on', critterOn); };
toggle.addEventListener('click', () => {
  critterOn = !critterOn;
  localStorage.setItem('tavolo-creature', critterOn ? 'si' : 'no');
  paintToggle();
});
paintToggle();
