// Pixel art originale: ogni lettera è un colore, il punto è trasparente.
const PALETTE = {
  k: '#14101a', w: '#f4f0e6', s: '#c9d3df', S: '#7f8da3', y: '#f2c14e', Y: '#a9762a', b: '#7a4a2b',
  g: '#6fbf4a', G: '#3d7a35', r: '#d9483b', o: '#f08a3c', p: '#9b6fe0', P: '#5d3f99', c: '#63c6d9', e: '#8b8b96'
};

const SPRITES = {
  sword: [
    'kk..............', 'kwk.............', 'kswk............', '.kswk...........',
    '..kswk..........', '...kswk.........', '....kswk........', '.....kswk..kk...',
    '......kswkkyk...', '.......kswyk....', '........kyk.....', '.......kyYbk....',
    '......kyk.kbk...', '......kk...kbk..', '............kyk.', '.............kk.'],
  cigarette: [
    'oo..............', 'orok............', '.kwwk........e..', '..kwwk......e...',
    '...kwwk......e..', '....kwwk....e...', '.....kwwk.......', '......kwwk......',
    '.......kwwk.....', '........kwwk....', '.........kwwk...', '..........kyYk..',
    '...........kyYk.', '............kyYk', '.............kk.', '................'],
  wand: [
    '.y..............', 'ywy.............', '.ypk............', '...kPk..........',
    '....kPk.........', '.....kPk........', '......kPk.......', '.......kPk......',
    '........kPk.....', '.........kPk....', '..........kPk...', '...........kPk..',
    '............kPk.', '.............kk.', '................', '................'],
  goblin: [
    ['............', 'G..kkkkk...G', 'GGkgggggkkGG', '.GgrggrggG..', '..ggggggg...', '..gkwkwkg...', '...ggggg....', '..bbbbbbb...', '.gbbbyybbg..', '...bbbbb....', '...g...g....', '..kk...kk...'],
    ['............', 'G..kkkkk...G', 'GGkgggggkkGG', '.GgrggrggG..', '..ggggggg...', '..gkwkwkg...', '...ggggg....', '.gbbbbbbbg..', '..bbbyybb...', '...bbbbb....', '....g.g.....', '...kk.kk....']],
  slime: [
    ['............', '............', '............', '....kkkk....', '..kkccccck..', '.kcwcccccck.', '.kccccccccck', 'kcckccckccck', 'kccccccccccck', 'kcccckkccck.', '.kkkkkkkkkk.', '............'],
    ['............', '............', '............', '............', '....kkkk....', '.kkkcccckkk.', 'kccwccccccck', 'kccccccccccck', 'kcckccckccck', 'kccccccccccck', 'kkkkkkkkkkkk', '............']],
  bat: [
    ['............', 'P..........P', 'PP...kk...PP', 'PPP.kPPk.PPP', 'PPPPPrrPPPPP', '.P.PPPPPP.P.', '....PwwP....', '.....PP.....', '............', '............', '............', '............'],
    ['............', '............', '.....kk.....', '....kPPk....', '..PPPrrPPP..', '.PPPPPPPPPP.', 'PPP.PwwP.PPP', 'PP...PP...PP', 'P..........P', '............', '............', '............']],
  cat: [
    ['............', '.k.....k....', '.kk...kk....', '.kkkkkkk....', '.kykkkyk....', '.kkkrkkk..k.', '..kkkkk...k.', '..kkkkkkkkk.', '..kkkkkkkk..', '..k.k..k.k..', '..k.k..k.k..', '............'],
    ['............', '.k.....k....', '.kk...kk....', '.kkkkkkk...k', '.kykkkyk...k', '.kkkrkkk..k.', '..kkkkk..k..', '..kkkkkkkk..', '..kkkkkkkk..', '...kk..kk...', '...k....k...', '............']],
  rat: [
    ['............', '............', '............', '......ee....', '..eeeeeSe...', '.eeeeeeeee..', 'eeeeeeekeer.', 'r.eeeeeeee..', 'r..e...e....', '.rr.........', '............', '............'],
    ['............', '............', '............', '......ee....', '..eeeeeSe...', '.eeeeeeeee..', 'eeeeeeekeer.', 'reeeeeeeee..', '.r..e.e.....', '..r.........', '............', '............']],
  hero: [
    '...kkkkk....', '..kHHHHHk...', '..kHwwwHk...', '..kwkwkwk...', '..kwwwwwk...', '...kwwwk....', '..kTTTTTk...', '.wkTTyTTkw..', '..kTTTTTk...', '...kbkbk....', '...kbkbk....', '..kk...kk...']
};

function spriteCanvas(rows, scale = 1, extra = {}) {
  const c = document.createElement('canvas');
  c.width = Math.max(...rows.map(r => r.length)) * scale;
  c.height = rows.length * scale;
  const x = c.getContext('2d');
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    const color = extra[ch] || PALETTE[ch];
    if (color) { x.fillStyle = color; x.fillRect(i * scale, j * scale, scale, scale); }
  }));
  return c;
}

/* ---------- Cursore a tema ---------- */
const CURSORS = { fantasy: 'sword', detective: 'cigarette', custom: 'wand' };
const cursorStyle = document.head.appendChild(document.createElement('style'));
function updateCursor() {
  const url = spriteCanvas(SPRITES[CURSORS[document.body.dataset.genre] || 'sword'], 2).toDataURL();
  cursorStyle.textContent = `body, body * { cursor:url(${url}) 1 1, auto !important; }
    input:not([type=checkbox]):not([type=file]), textarea { cursor:text !important; }`;
}
updateCursor();
new MutationObserver(updateCursor).observe(document.body, { attributes: true, attributeFilter: ['data-genre'] });

/* ---------- Creature che seguono il mouse ---------- */
const PACKS = { fantasy: ['goblin', 'slime', 'bat'], detective: ['cat', 'rat'], custom: ['slime', 'bat'] };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let critters = [], critterGenre = '';
let critterOn = !calm && localStorage.getItem('tavolo-creature') !== 'no';
const mouse = { x: innerWidth * 0.8, y: innerHeight * 0.8 };
const layer = document.body.appendChild(document.createElement('div'));
layer.id = 'critters'; layer.setAttribute('aria-hidden', 'true');
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('pointerdown', e => { mouse.x = e.clientX; mouse.y = e.clientY; });

function spawnCritters() {
  critterGenre = document.body.dataset.genre;
  layer.innerHTML = '';
  critters = (PACKS[critterGenre] || PACKS.fantasy).map((name, i) => {
    const frames = SPRITES[name].map(f => spriteCanvas(f, 3));
    const el = layer.appendChild(document.createElement('div'));
    el.append(...frames);
    return { el, frames, x: -60 - i * 60, y: innerHeight - 60, lag: 0.045 - i * 0.01, offset: i };
  });
}

function moveCritters(t) {
  if (critterGenre !== document.body.dataset.genre) spawnCritters();
  layer.hidden = !critterOn;
  if (critterOn) critters.forEach(c => {
    // ognuna punta un posto diverso attorno al puntatore, senza coprirlo
    const tx = mouse.x + 34 + c.offset * 38, ty = mouse.y + 30 + Math.sin(t / 500 + c.offset * 2) * 14;
    const dx = tx - c.x, dy = ty - c.y, moving = Math.hypot(dx, dy) > 6;
    c.x += dx * c.lag; c.y += dy * c.lag;
    const frame = moving ? Math.floor(t / 160 + c.offset) % 2 : 0;
    c.frames.forEach((f, i) => f.hidden = i !== frame);
    c.el.style.transform = `translate(${c.x}px, ${c.y}px) scaleX(${dx < -4 ? -1 : 1})`;
  });
  requestAnimationFrame(moveCritters);
}
requestAnimationFrame(moveCritters);
