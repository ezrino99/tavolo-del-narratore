// Stanza online: il dispositivo del narratore tiene lo stato, gli altri si
// collegano direttamente (WebRTC). PeerJS serve solo a farli incontrare.
(function (root) {
  const LISTS = ['chars', 'log', 'notes', 'clues', 'maps', 'ents'];
  const listOf = (s, name) => (name === 'chars' || name === 'log' ? s[name] : s.journal[name]);
  const setList = (s, name, v) => { if (name === 'chars' || name === 'log') s[name] = v; else s.journal[name] = v; };

  // Fotografia dello stato già condiviso: lista -> id -> JSON
  function snapshot(s) {
    return Object.fromEntries(LISTS.map(l => [l, new Map(listOf(s, l).map(x => [x.id, JSON.stringify(x)]))]));
  }

  // Cosa è cambiato rispetto alla fotografia
  function diff(shadow, s) {
    const ops = [];
    for (const list of LISTS) {
      const now = new Set();
      for (const item of listOf(s, list)) {
        now.add(item.id);
        const before = shadow[list].get(item.id);
        if (before === JSON.stringify(item)) continue;
        if (list === 'chars' && before) {
          const old = JSON.parse(before);
          const changed = Object.entries(item).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(old[k]));
          ops.push({ list, id: item.id, item: Object.fromEntries(changed), partial: true });
        } else ops.push({ list, id: item.id, item });
      }
      for (const id of shadow[list].keys()) if (!now.has(id)) ops.push({ list, id, item: null });
    }
    return ops;
  }

  function applyOp(s, { list, id, item }) {
    const items = listOf(s, list);
    const i = items.findIndex(x => x.id === id);
    if (!item) { if (i >= 0) items.splice(i, 1); }
    else if (i >= 0) items[i] = item;
    else if (list === 'log') items.unshift(item);
    else items.push(item);
    if (list === 'log') setList(s, list, listOf(s, list).slice(0, 50));
  }

  const PREFIX = 'tavolo-narratore-';
  const LIB = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const HASH = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';

  function loadLib() {
    if (root.Peer) return Promise.resolve();
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = LIB; s.integrity = HASH; s.crossOrigin = 'anonymous';
      s.onload = ok;
      s.onerror = () => { s.remove(); ko(new Error('Non riesco a scaricare il componente di rete. Sei connesso a internet?')); };
      document.head.append(s);
    });
  }

  function newCode() {
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // senza 0/O e 1/I/L
    return Array.from({ length: 6 }, () => abc[root.Dice.roll1(abc.length) - 1]).join('');
  }

  const explain = e => ({
    'peer-unavailable': 'Stanza non trovata: controlla il codice e che il narratore sia collegato.',
    'unavailable-id': 'Questa stanza è già aperta altrove.',
    'network': 'Collegamento al servizio di incontro non riuscito.'
  }[e.type] || 'Errore di rete: ' + e.type);

  // Prima si prova il collegamento diretto (PeerJS); se le reti non lo
  // permettono, si passa dalla strada di riserva cifrata (relay.js).
  const DIRECT_WAIT = 7000;

  const Net = {
    role: null, code: '', status: '', peer: null, conns: [], relay: null, session: 0,

    async open(role, code, handlers) {
      this.close();
      const session = this.session;
      const alive = () => this.session === session;
      this.status = 'Collegamento…'; handlers.status();
      this.role = role; this.code = code;
      const fail = msg => { this.close(); this.status = msg; handlers.status(); };

      const attach = conn => {
        conn.on('open', () => {
          if (!alive()) return conn.close();
          if (role === 'host' && this.conns.length >= 3) { conn.send({ t: 'full' }); return setTimeout(() => conn.close(), 500); }
          this.conns.push(conn);
          if (role === 'guest') this.status = conn.relay ? 'Collegato al narratore (tramite ponte)' : 'Collegato al narratore';
          handlers.connected(conn);
          handlers.status();
        });
        conn.on('data', msg => {
          if (role === 'host' && !this.conns.includes(conn)) return;
          handlers.data(msg, conn);
        });
        conn.on('close', () => {
          if (!alive() || !this.conns.includes(conn)) return;
          this.conns = this.conns.filter(c => c !== conn);
          if (role === 'guest') fail('Collegamento con il narratore perso. Rientra con lo stesso codice.');
          else handlers.status();
        });
      };

      if (role === 'host') return this.openHost(code, attach, handlers, alive, fail);
      return this.openGuest(code, attach, handlers, alive, fail);
    },

    async openHost(code, attach, handlers, alive, fail) {
      let direct = false, relayed = false, done = 0, fatal = '';
      const ready = () => { if (alive() && (direct || relayed)) { this.status = 'Stanza aperta'; handlers.status(); } };
      // la stanza fallisce solo se non funziona nessuna delle due strade
      const settle = () => { if (alive() && ++done === 2 && !direct && !relayed) fail(fatal || 'Collegamento non riuscito. Controlla la connessione.'); };

      root.Relay.host(code, attach).then(r => {
        if (!alive()) return r.close();
        this.relay = r; relayed = true; ready(); settle();
      }).catch(settle);

      try {
        await loadLib();
        if (!alive()) return;
        const peer = this.peer = new root.Peer(PREFIX + code);
        let counted = false;
        const count = () => { if (!counted) { counted = true; settle(); } };
        peer.on('open', () => { direct = true; ready(); count(); });
        peer.on('connection', attach);
        peer.on('error', e => {
          if (!alive()) return;
          if (e.type === 'unavailable-id') return fail(explain(e));
          if (!direct) { fatal = explain(e); count(); }
        });
      } catch (e) { fatal = e.message; settle(); }
    },

    async openGuest(code, attach, handlers, alive, fail) {
      let fell = false;
      const fallback = async () => {
        if (fell || !alive() || this.conns.length) return;
        fell = true;
        const p = this.peer; this.peer = null; p?.destroy();
        try {
          const r = await root.Relay.guest(code, attach, alive);
          if (!alive()) return r?.close();
          if (!r) return fail('Stanza non trovata: controlla il codice e che il narratore tenga aperta la pagina.');
          this.relay = r;
        } catch (e) { if (alive()) fail('Collegamento non riuscito. Controlla la connessione.'); }
      };
      try {
        await loadLib();
        if (!alive()) return;
        const peer = this.peer = new root.Peer();
        const wait = setTimeout(fallback, DIRECT_WAIT);
        peer.on('open', () => {
          if (this.peer !== peer) return;
          const conn = peer.connect(PREFIX + code, { reliable: true });
          attach(conn);
          conn.on('iceStateChanged', s => { if (s === 'failed') { clearTimeout(wait); fallback(); } });
        });
        peer.on('error', () => { if (this.peer === peer) { clearTimeout(wait); fallback(); } });
      } catch { fallback(); }
    },

    send(msg, except) {
      for (const c of this.conns) if (c !== except && c.open) c.send(msg);
    },

    close() {
      this.session++;
      const p = this.peer, r = this.relay;
      this.peer = null; this.relay = null; this.conns = []; this.role = null; this.code = ''; this.status = '';
      p?.destroy();
      r?.close();
    }
  };

  const api = { snapshot, diff, applyOp, newCode, Net, LISTS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Sync = api;
})(typeof window !== 'undefined' ? window : globalThis);
