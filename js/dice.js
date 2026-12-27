// Motore dei dadi. Il caso viene da crypto.getRandomValues; gli effetti
// cambiano solo le regole del tiro, sempre in modo visibile nel registro.
(function (root) {
  const cryptoObj = root.crypto || require('crypto').webcrypto;

  function roll1(sides) {
    // Scarto dei valori in eccesso: ogni faccia ha la stessa probabilità.
    const limit = Math.floor(0x100000000 / sides) * sides;
    const buf = new Uint32Array(1);
    do cryptoObj.getRandomValues(buf); while (buf[0] >= limit);
    return (buf[0] % sides) + 1;
  }

  // "2d6+1d4-1" -> [{sign, count, sides} | {sign, value}]
  function parse(expr) {
    const s = String(expr).toLowerCase().replace(/\s+/g, '');
    if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s)) return null;
    const terms = [];
    for (const [, sign, body] of s.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
      const sg = sign === '-' ? -1 : 1;
      if (body.includes('d')) {
        const [c, f] = body.split('d');
        const count = c === '' ? 1 : Number(c);
        const sides = Number(f);
        if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;
        terms.push({ sign: sg, count, sides });
      } else terms.push({ sign: sg, value: Number(body) });
    }
    return terms;
  }

  // effects: [{type, value, name}]
  // tipi: vantaggio, svantaggio, bonus, dado, ritira1, minimo
  function roll(expr, effects = [], rng = roll1) {
    const terms = parse(expr);
    if (!terms) return null;
    const has = t => effects.some(e => e.type === t);
    const adv = has('vantaggio'), dis = has('svantaggio');
    const mode = adv === dis ? null : adv ? 'adv' : 'dis';
    const reroll = has('ritira1');
    const floor = Math.max(0, ...effects.filter(e => e.type === 'minimo').map(e => Number(e.value) || 0));
    const dice = [];
    let total = 0, crit = null, d20Done = false;

    function one(sides) {
      let v = rng(sides);
      const info = { sides, value: v };
      if (reroll && v === 1) { info.rerolled = 1; info.value = rng(sides); }
      return info;
    }

    for (const t of terms) {
      if (!t.sides) { total += t.sign * t.value; continue; }
      // Vantaggio e minimo valgono sul primo d20 singolo (la prova).
      const isCheck = !d20Done && t.sides === 20 && t.count === 1 && t.sign === 1;
      if (isCheck) {
        d20Done = true;
        let kept = one(20);
        if (mode) {
          let other = one(20);
          if (mode === 'adv' ? other.value > kept.value : other.value < kept.value) [kept, other] = [other, kept];
          dice.push({ ...other, dropped: true });
        }
        dice.push(kept);
        if (kept.value === 20) crit = 'success';
        if (kept.value === 1) crit = 'fail';
        let v = kept.value;
        if (floor && v < floor) { kept.raised = floor; v = floor; }
        total += v;
      } else {
        for (let i = 0; i < t.count; i++) {
          const d = one(t.sides);
          dice.push(d);
          total += t.sign * d.value;
        }
      }
    }

    for (const e of effects) {
      if (e.type === 'bonus') total += Number(e.value) || 0;
      if (e.type === 'dado') {
        for (const t of parse(e.value) || []) {
          if (!t.sides) { total += t.sign * t.value; continue; }
          for (let i = 0; i < t.count; i++) {
            const d = one(t.sides);
            dice.push({ ...d, extra: true });
            total += t.sign * d.value;
          }
        }
      }
    }
    return { expr, total, dice, crit, mode, applied: effects.map(e => e.name) };
  }

  const api = { roll, roll1, parse };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Dice = api;
})(typeof window !== 'undefined' ? window : globalThis);
