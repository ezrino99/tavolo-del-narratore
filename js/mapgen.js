// Costruisce una mappa dalle parole della descrizione. Non è un'intelligenza
// artificiale: riconosce luoghi, direzioni e quantità. Lo stesso seme dà la stessa mappa.
(function (root) {
  const W = 40, H = 28;
  const BLOCKED = 'mwlcxDhuTNBFELAWPQRYGHUMIJZKXqz'; // montagna, acqua, lava, edificio, muri e mobili

  const AREAS = [
    ['f', /forest|bosc|selva|giungla/, 5], ['m', /montagn|monti|\bmonte|catena|colline/, 4],
    ['w', /\blag(o|hi|hetto)\b|stagn/, 4], ['s', /desert|dune/, 6], ['p', /palud|acquitrin/, 5],
    ['n', /neve|nevos|ghiacc|innevat|tundra/, 6], ['l', /vulcan|lava/, 3], ['t', /\bparco|parchi|giardin/, 4]
  ];
  const PLACES = [
    ['village', /villaggi|paes[ei]\b|borgo/, 'Villaggio'], ['town', /citt[àa]\b|capitale|metropoli/, 'Città'],
    ['castle', /castell|fortezz|reggia|rocca/, 'Castello'], ['tower', /\btorr[ei]/, 'Torre'],
    ['ruins', /rovin/, 'Rovine'], ['cave', /grott|cavern|miniera|dungeon|sotterrane/, 'Grotta'],
    ['temple', /tempi|chiesa|santuari|monaster/, 'Tempio'], ['tavern', /tavern|locanda|\bbar\b|\bpub\b|night/, 'Taverna'],
    ['port', /\bport[oi]\b|moll[oi]|banchin/, 'Porto'], ['grave', /cimiter|cript|tomb/, 'Cimitero'],
    ['police', /commissariat|questura|polizia|caserma/, 'Commissariato'], ['hospital', /ospedal|obitorio|clinica/, 'Ospedale'],
    ['villa', /\bvill[ae]\b|magione|palazzo/, 'Villa'], ['warehouse', /magazzin|fabbric|capannon/, 'Magazzino'],
    ['station', /stazion|ferrovi/, 'Stazione'], ['hotel', /hotel|albergo/, 'Albergo'],
    ['library', /bibliotec|archivio|museo/, 'Biblioteca'], ['bank', /\bbanc[ah]|tribunale|municipio/, 'Banca']
  ];
  const URBAN_NAMES = { tavern: 'Bar' };
  const NUMBERS = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, alcun: 3, divers: 3, molt: 5, tant: 5 };

  function rngFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function direction(text) {
    const n = /\bnord|settentrion/.test(text), s = /\bsud|meridion/.test(text);
    const e = /(\b|nord-?|sud-?)(est\b|oriente|orientale)/.test(text), o = /ovest|occident/.test(text);
    const c = /\bcentro|centrale|in mezzo|nel cuore/.test(text);
    if (!(n || s || e || o || c)) return null;
    return { x: o ? 0.18 : e ? 0.82 : 0.5, y: n ? 0.18 : s ? 0.82 : 0.5 };
  }

  const count = text => Object.entries(NUMBERS).find(([k]) => new RegExp(`\\b${k}`).test(text))?.[1] || 1;

  // "castello di Valdombra", "locanda chiamata Il Corvo Nero"
  function properName(clause, match) {
    const after = clause.slice(match.index + match[0].length);
    const called = after.match(/^\p{L}*\s+(?:chiamat[oaie]|dett[oaie]|di nome)\s+["«“]?([\p{Lu}][\p{L}'’]*(?:\s+[\p{Lu}][\p{L}'’]*){0,3})/u);
    if (called) return called[1];
    const of = after.match(/^\p{L}*\s+(?:di|del|della|dei)\s+([\p{Lu}][\p{L}'’]*(?:\s+[\p{Lu}][\p{L}'’]*){0,2})/u);
    return of ? of[1] : null;
  }

  function generate(description, genre, seed) {
    const rand = rngFrom(seed);
    const text = String(description);
    const low = text.toLowerCase();
    const urban = genre === 'detective' || /quartier|metropoli|grattaciel/.test(low);
    const grid = Array.from({ length: H }, () => Array(W).fill(urban ? 'k' : 'g'));
    const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) grid[y][x] = t; };
    const jitter = (at, r) => ({
      x: Math.max(2, Math.min(W - 3, Math.round(at.x * W + (rand() - 0.5) * r))),
      y: Math.max(2, Math.min(H - 3, Math.round(at.y * H + (rand() - 0.5) * r)))
    });
    const anywhere = () => ({ x: 0.1 + rand() * 0.8, y: 0.1 + rand() * 0.8 });
    const blob = (c, r, t) => {
      for (let y = c.y - r; y <= c.y + r; y++) for (let x = c.x - r * 2; x <= c.x + r * 2; x++) {
        if (Math.hypot((x - c.x) / 1.6, y - c.y) <= r * (0.65 + rand() * 0.55)) set(x, y, t);
      }
    };

    if (urban) { // isolati di edifici separati da strade
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x % 5 > 1 && y % 4 > 1) grid[y][x] = 'c';
    } else {
      for (let i = 0; i < 25; i++) blob(jitter(anywhere(), 6), 1, 'f');
    }

    const clauses = text.split(/[.;,\n!?]|\s(?:e|mentre|poi)\s/).filter(c => c.trim());
    const wanted = [];
    let river = null;
    for (const clause of clauses) {
      const cl = clause.toLowerCase();
      const dir = direction(cl), n = count(cl);
      if (/isol[ae]\b|arcipelag/.test(cl)) {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)) > 0.9 + rand() * 0.12) grid[y][x] = 'w';
        }
      } else if (/\bmare|oceano|costa|spiaggi/.test(cl)) {
        const side = dir || { x: 0.5, y: 0.82 };
        const depth = 5;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const d = side.y < 0.5 ? y : side.y > 0.5 ? H - 1 - y : side.x < 0.5 ? x : W - 1 - x;
          const edge = depth + Math.sin((x + y) / 3) + rand();
          if (d < edge) grid[y][x] = 'w'; else if (d < edge + 1.5) grid[y][x] = 's';
        }
      }
      if (/fium|torrent|canale/.test(cl)) river = dir || anywhere();
      for (const [tile, re, radius] of AREAS) {
        if (!re.test(cl)) continue;
        for (let i = 0; i < n; i++) blob(jitter(dir && i === 0 ? dir : dir || anywhere(), 6), radius, tile);
      }
      for (const [kind, re, label] of PLACES) {
        const m = cl.match(re);
        if (!m) continue;
        const name = properName(clause, m) || (urban && URBAN_NAMES[kind]) || label;
        for (let i = 0; i < n && wanted.length < 14; i++) wanted.push({ kind, name: i ? `${name} ${i + 1}` : name, dir });
      }
    }

    if (river) {
      const vertical = !/ovest.*est|est.*ovest|orizzont/.test(low);
      let p = Math.round(vertical ? river.x * W : river.y * H);
      for (let i = 0; i < (vertical ? H : W); i++) {
        p += Math.floor(rand() * 3) - 1;
        for (let k = 0; k < 2; k++) vertical ? set(p + k, i, 'w') : set(i, p + k, 'w');
      }
    }

    // una descrizione senza luoghi riceve comunque qualche punto di interesse
    if (!wanted.length) {
      const base = urban ? ['police', 'tavern', 'villa'] : ['village', 'tavern', 'ruins'];
      base.forEach(k => wanted.push({ kind: k, name: (urban && URBAN_NAMES[k]) || PLACES.find(p => p[0] === k)[2], dir: null }));
    }

    const places = [];
    for (const w of wanted) {
      let pos;
      for (let tries = 0; tries < 60; tries++) {
        pos = jitter(w.dir || anywhere(), w.dir ? 5 + tries / 3 : 4);
        if (places.every(p => Math.hypot(p.x - pos.x, p.y - pos.y) > 5)) break;
      }
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) set(pos.x + x, pos.y + y, urban ? 'k' : 'g');
      places.push({ kind: w.kind, name: w.name, x: pos.x, y: pos.y });
    }

    // sentieri e ponti: ogni luogo deve essere raggiungibile
    for (let i = 1; i < places.length; i++) {
      let { x, y } = places[i - 1];
      const to = places[i];
      while (x !== to.x || y !== to.y) {
        if (x !== to.x && (y === to.y || rand() < 0.6)) x += Math.sign(to.x - x); else y += Math.sign(to.y - y);
        const t = grid[y][x];
        if (t === 'w') grid[y][x] = 'b';
        else if (urban ? t !== 'k' && t !== 'b' : t !== 'b') grid[y][x] = urban ? 'k' : 'r';
      }
    }

    return { genre: urban ? 'detective' : genre, w: W, h: H, tiles: grid.map(r => r.join('')).join(''), places };
  }

  // Percorso più breve tra due caselle (ricerca in ampiezza)
  function path(map, from, to) {
    const key = p => p.y * map.w + p.x;
    const open = p => p.x >= 0 && p.y >= 0 && p.x < map.w && p.y < map.h && !BLOCKED.includes(map.tiles[key(p)]);
    if (!open(to)) return [];
    const prev = new Map([[key(from), null]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = { x: cur.x + dx, y: cur.y + dy };
        if (open(next) && !prev.has(key(next))) { prev.set(key(next), cur); queue.push(next); }
      }
    }
    if (!prev.has(key(to))) return [];
    const steps = [];
    for (let p = to; p && key(p) !== key(from); p = prev.get(key(p))) steps.unshift(p);
    return steps;
  }

  const api = { generate, path, BLOCKED };
  if (typeof module !== 'undefined') module.exports = api;
  else root.MapGen = api;
})(typeof window !== 'undefined' ? window : globalThis);
