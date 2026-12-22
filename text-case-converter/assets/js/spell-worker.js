/* Dictionary checks run off the editor thread. */
importScripts("../vendor/nspell.js");
let spell, loaded;
const quick = {
  teh: "the",
  recieve: "receive",
  alot: "a lot",
  writting: "writing",
  adress: "address",
  definately: "definitely",
  becuase: "because",
  seperate: "separate",
  grammer: "grammar",
  freind: "friend",
  wierd: "weird",
  speling: "spelling",
  thier: "their",
  tommorow: "tomorrow",
  untill: "until",
  exampel: "example",
};
onmessage = ({ data: { version, locale, text, ignore } }) => {
  try {
    if (!spell || loaded !== locale) {
      importScripts(locale === "gb" ? "../vendor/dictionary-en-gb.js" : "../vendor/dictionary-en.js");
      spell = nspell(...self.PhotoZoneDictionary);
      loaded = locale;
      self.PhotoZoneDictionary = null;
    }
    const seen = new Set(ignore),
      issues = [];
    for (const m of text.matchAll(/[\p{L}\p{N}_]+(?:['’][\p{L}]+)*/gu)) {
      const word = m[0].replace(/’/g, "'"),
        key = word.toLowerCase();
      if (
        word.length > 22 ||
        word.length < 2 ||
        !/^[a-z]+(?:'[a-z]+)?$/i.test(word) ||
        /^[A-Z]+$/.test(word) ||
        /[a-z][A-Z]/.test(word) ||
        seen.has(key)
      )
        continue;
      seen.add(key);
      if (spell.correct(word) || spell.correct(key)) continue;
      const choices = word.length <= 17 ? spell.suggest(key) : [];
      if (Object.hasOwn(quick, key)) choices.unshift(quick[key]);
      issues.push({
        type: "Spelling",
        at: m.index,
        original: m[0],
        choices: [...new Set(choices)].slice(0, 4),
        note: "Check the spelling or ignore this word for this tab.",
      });
      if (issues.length === 15) break;
    }
    postMessage({ version, issues });
  } catch {
    postMessage({ version, error: true });
  }
};
