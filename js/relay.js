// Strada di riserva per la stanza online. Quando due reti non riescono a
// parlarsi direttamente, i messaggi passano da un broker MQTT pubblico,
// cifrati con una chiave ricavata dal codice stanza.
(function (root) {
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const join = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
    return out;
  };
  const str = s => { const b = enc.encode(s); return join(Uint8Array.of(b.length >> 8, b.length & 255), b); };
  const bin = b => join(Uint8Array.of(b.length >> 8, b.length & 255), b);
  function packet(head, body) {
    const len = [];
    let n = body.length;
    do { len.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
    return join(Uint8Array.of(head, ...len), body);
  }

  async function secrets(code) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('tavolo-topic:' + code)));
    const topic = 'tavolo-narratore/' + [...hash.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('tavolo-chiave'), iterations: 150000 },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { topic, key };
  }
  async function seal(key, data) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)))));
  }
  async function unseal(key, bytes) {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    return JSON.parse(dec.decode(plain));
  }

  // Il minimo di MQTT 3.1.1 che serve: connessione, iscrizione, pubblicazione, ping
  function mqtt(url, { topics, will, onMessage, onClose }) {
    return new Promise((ok, ko) => {
      const ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      let buffer = new Uint8Array(0), ready = false, ping, dead = false;
      const timer = setTimeout(() => { ws.close(); ko(new Error('timeout')); }, 8000);
      const client = {
        publish: (topic, payload) => { if (ws.readyState === 1) ws.send(packet(0x30, join(str(topic), payload))); },
        close: () => { dead = true; clearInterval(ping); if (ws.readyState === 1) ws.send(Uint8Array.of(0xe0, 0)); ws.close(); }
      };
      ws.onopen = () => {
        const id = 'tdn' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16)).join('');
        // "will": il messaggio che il broker manda al posto nostro se spariamo
        const flags = will ? 0x06 : 0x02;
        ws.send(packet(0x10, join(str('MQTT'), Uint8Array.of(4, flags, 0, 30), str(id), ...(will ? [str(will.topic), bin(will.payload)] : []))));
      };
      ws.onmessage = e => {
        buffer = join(buffer, new Uint8Array(e.data));
        for (;;) {
          let n = 0, mult = 1, i = 1, byte;
          do { if (i >= buffer.length) return; byte = buffer[i++]; n += (byte & 127) * mult; mult *= 128; } while (byte & 128);
          if (buffer.length < i + n) return;
          const type = buffer[0] >> 4, body = buffer.slice(i, i + n);
          buffer = buffer.slice(i + n);
          if (type === 2) ws.send(packet(0x82, join(Uint8Array.of(0, 1), ...topics.map(t => join(str(t), Uint8Array.of(0))))));
          else if (type === 9) {
            ready = true; clearTimeout(timer);
            ping = setInterval(() => ws.readyState === 1 && ws.send(Uint8Array.of(0xc0, 0)), 15000);
            ok(client);
          } else if (type === 3) {
            const size = (body[0] << 8) | body[1];
            onMessage(dec.decode(body.slice(2, 2 + size)), body.slice(2 + size));
          }
        }
      };
      ws.onclose = () => {
        clearTimeout(timer); clearInterval(ping);
        if (!ready) ko(new Error('closed')); else if (!dead) onClose?.();
      };
      ws.onerror = () => {};
    });
  }

  // Si comporta come una connessione PeerJS: open, send, close, on('data'|'close'|'open')
  function channel(post, onEnd) {
    const on = {};
    const conn = {
      open: false, relay: true,
      on: (name, fn) => { on[name] = fn; },
      emit: (name, arg) => on[name]?.(arg),
      send: msg => { if (conn.open) post({ k: 'msg', d: msg }); },
      close: () => { if (!conn.open) return; post({ k: 'bye' }); conn.open = false; onEnd?.(); }
    };
    return conn;
  }
  // cifrare è asincrono: le code mantengono l'ordine dei messaggi
  const queue = () => { let tail = Promise.resolve(); return job => (tail = tail.then(job).catch(e => console.warn('Messaggio scartato', e))); };

  async function host(code, attach) {
    const { topic, key } = await secrets(code);
    const links = [], clients = [];
    let closed = false;
    async function listen(url) {
      const guests = new Map(), out = queue(), inbox = queue();
      let client = null;
      const post = (id, data) => out(async () => client?.publish(`${topic}/g/${id}`, await seal(key, data)));
      const will = { topic: `${topic}/all`, payload: await seal(key, { k: 'bye' }) };
      const connect = async () => {
        client = await mqtt(url, {
          topics: [`${topic}/h`], will,
          onMessage: (_, bytes) => inbox(async () => {
            const m = await unseal(key, bytes), id = String(m.from).replace(/\W/g, '');
            let g = guests.get(id);
            if (m.k === 'hello') {
              if (g) return post(id, { k: 'welcome' });
              g = channel(d => post(id, d), () => guests.delete(id));
              guests.set(id, g); links.push(g);
              attach(g);
              post(id, { k: 'welcome' });
              g.open = true; g.emit('open');
            } else if (!g) return;
            else if (m.k === 'msg') g.emit('data', m.d);
            else if (m.k === 'bye') { guests.delete(id); g.open = false; g.emit('close'); }
          }),
          onClose: () => { client = null; const retry = () => { if (!closed) connect().catch(() => setTimeout(retry, 4000)); }; setTimeout(retry, 1500); }
        });
        clients.push(client);
      };
      await connect();
    }
    const results = await Promise.allSettled(BROKERS.map(listen));
    if (results.every(r => r.status === 'rejected')) throw new Error('relay');
    return {
      close: () => {
        closed = true;
        links.forEach(l => l.close());
        setTimeout(() => clients.forEach(c => c.close()), 400);
      }
    };
  }

  async function guest(code, attach, alive = () => true) {
    const { topic, key } = await secrets(code);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join('');
    for (const url of BROKERS) {
      if (!alive()) return null;
      const out = queue(), inbox = queue();
      let client, link, welcomed, hello;
      const bye = await seal(key, { from: id, k: 'bye' });
      const post = data => out(async () => client?.publish(`${topic}/h`, await seal(key, { from: id, ...data })));
      const end = () => { if (!link?.open) return; link.open = false; link.emit('close'); client.close(); };
      try {
        client = await mqtt(url, {
          topics: [`${topic}/g/${id}`, `${topic}/all`], will: { topic: `${topic}/h`, payload: bye },
          onMessage: (_, bytes) => inbox(async () => {
            const m = await unseal(key, bytes);
            if (m.k === 'welcome' && !link.open) { link.open = true; welcomed(true); link.emit('open'); }
            else if (m.k === 'msg') link.emit('data', m.d);
            else if (m.k === 'bye') end();
          }),
          onClose: end
        });
      } catch { continue; }
      link = channel(post, () => setTimeout(() => client.close(), 400));
      attach(link);
      const found = await new Promise(res => {
        welcomed = res;
        post({ k: 'hello' });
        hello = setInterval(() => post({ k: 'hello' }), 2000);
        setTimeout(() => res(false), 6500);
      });
      clearInterval(hello);
      if (found && alive()) return { close: () => { link.close(); } };
      client.close();
    }
    return null;
  }

  root.Relay = { host, guest };
})(typeof window !== 'undefined' ? window : globalThis);
