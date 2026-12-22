/* PhotoZone Password Generator | MIT */
(function (root) {
  "use strict";
  const fail = (m) => {
    throw Error(m);
  };
  const integer = (n, min, max, label) => {
    if (!Number.isInteger(n) || n < min || n > max)
      fail(label + " must be a whole number from " + min + " to " + max + ".");
    return n;
  };
  const lower = "abcdefghijklmnopqrstuvwxyz",
    upper = lower.toUpperCase(),
    digits = "0123456789";
  const punctuation = Array.from({ length: 94 }, (_, i) => String.fromCharCode(i + 33))
    .filter((c) => !/[a-z0-9]/i.test(c))
    .join("");
  const symbols = "!@#$%&*+-=?_";
  function uniform(count) {
    if (!root.crypto?.getRandomValues) fail("Web Crypto is unavailable. Open this tool in a modern browser.");
    const bits = (count - 1n).toString(2).length;
    const bytes = new Uint8Array(Math.ceil(bits / 8));
    // Mask unused high bits and reject the incomplete range to avoid modulo bias.
    for (let attempt = 0; attempt < 128; attempt++) {
      root.crypto.getRandomValues(bytes);
      bytes[0] &= 255 >>> (8 * bytes.length - bits);
      let n = 0n;
      for (const byte of bytes) n = n * 256n + BigInt(byte);
      if (n < count) return n;
    }
    fail("The random source did not return a usable value.");
  }
  function plan(count, size, unit, at) {
    if (count < 2n) fail("Allow more characters to create a random result.");
    const bits = count.toString(2).length - 1;
    return { bits, size, unit, generate: () => at(uniform(count)) };
  }
  function password(o) {
    const length = integer(o.length, 8, 128, "Length");
    const omit = new Set((o.exclude || "") + (o.lookalikes ? "ilI1LoO0|" : ""));
    const own = o.symbols ?? symbols;
    if (o.special && (!own || [...own].some((c) => !punctuation.includes(c))))
      fail("Use only visible ASCII punctuation in the symbol set.");
    const groups = [];
    for (const [enabled, chars, letter, name] of [
      [o.lower, lower, true, "lowercase letters"],
      [o.upper, upper, true, "uppercase letters"],
      [o.digits, digits, false, "digits"],
      [o.special, own, false, "symbols"],
    ]) {
      if (!enabled) continue;
      const allowed = [...new Set(chars)].filter((c) => !omit.has(c));
      if (!allowed.length) fail("Your exclusions remove all " + name + ". Change them or deselect the group.");
      groups.push({ allowed, letter, bit: 1 << groups.length });
    }
    if (!groups.length) fail("Choose at least one character group.");
    if (o.first && !groups.some((g) => g.letter)) fail("Choose letters to start with a letter.");
    const missing = o.require ? (1 << groups.length) - 1 : 0;
    // ways[k][mask] counts valid k-character suffixes with these groups still required.
    const ways = [Array(missing + 1).fill(0n)];
    ways[0][0] = 1n;
    for (let k = 1; k <= length; k++) {
      const row = [];
      for (let mask = 0; mask <= missing; mask++)
        row.push(groups.reduce((n, g) => n + BigInt(g.allowed.length) * ways[k - 1][mask & ~g.bit], 0n));
      ways.push(row);
    }
    const start = o.first ? groups.filter((g) => g.letter) : groups;
    const count = start.reduce((n, g) => n + BigInt(g.allowed.length) * ways[length - 1][missing & ~g.bit], 0n);
    return plan(
      count,
      groups.reduce((n, g) => n + g.allowed.length, 0),
      "characters",
      (rank) => {
        let output = "",
          mask = missing;
        for (let k = length; k > 0; k--) {
          for (const g of k === length ? start : groups) {
            const suffix = ways[k - 1][mask & ~g.bit];
            const block = suffix * BigInt(g.allowed.length);
            if (rank >= block) {
              rank -= block;
              continue;
            }
            output += g.allowed[Number(rank / suffix)];
            rank %= suffix;
            mask &= ~g.bit;
            break;
          }
        }
        return output;
      },
    );
  }
  let known = null;
  function phrase(o, words) {
    const length = integer(o.words, 4, 12, "Words");
    if (![".", "-", " ", "_", "/", ":", "+"].includes(o.separator)) fail("Choose a separator.");
    if (!Array.isArray(words)) fail("The word list could not load. Reload or choose Password.");
    if (known !== words) {
      if (
        words.length !== 7776 ||
        new Set(words).size !== 7776 ||
        words.some((w) => !/^[a-z]+(-[a-z]+)*$/.test(w))
      )
        fail("The word list is incomplete.");
      known = Object.freeze(words);
    }
    // Keep word boundaries unambiguous, even for the four hyphenated entries.
    const list = o.separator === "-" ? words.filter((w) => !w.includes("-")) : words;
    const base = BigInt(list.length);
    return plan(base ** BigInt(length) * (o.number ? 100n : 1n), list.length, "words", (rank) => {
      const result = [];
      for (let i = 0; i < length; i++) {
        const word = list[Number(rank % base)];
        rank /= base;
        result.push(o.title ? word[0].toUpperCase() + word.slice(1) : word);
      }
      if (o.number) result.push(String(rank).padStart(2, "0"));
      return result.join(o.separator);
    });
  }
  function configure(o, words) {
    if (o.mode === "password") return password(o);
    if (o.mode === "phrase") return phrase(o, words);
    if (o.mode !== "pin") fail("Choose a mode.");
    const n = integer(o.pin, 4, 12, "PIN length"),
      offset = o.nozero ? 10n ** BigInt(n - 1) : 0n;
    return plan(10n ** BigInt(n) - offset, 10, "digits", (rank) => (offset + rank).toString().padStart(n, "0"));
  }
  const api = { configure, symbols, punctuation };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PZPasswords = api;
})(globalThis);
