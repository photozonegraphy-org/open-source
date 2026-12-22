/* PhotoZone English writing checks | MIT */
(function (root) {
  "use strict";
  const editor =
    typeof module !== "undefined" && module.exports ? require("../../src/editor.js") : root.PhotoZoneEditor;
  const words = {
    good: "effective,helpful,strong",
    great: "excellent,remarkable,impressive",
    very: "highly,particularly,especially",
    nice: "pleasant,thoughtful,elegant",
    bad: "poor,weak,harmful",
    big: "large,major,significant",
    small: "compact,minor,brief",
    beautiful: "striking,elegant,lovely",
    amazing: "remarkable,exceptional,unexpected",
    important: "essential,key,critical",
    interesting: "engaging,notable,compelling",
    happy: "pleased,delighted,glad",
    sad: "unhappy,disappointed,upset",
    new: "fresh,recent,original",
    old: "previous,former,earlier",
    smart: "clever,thoughtful,skilled",
    clear: "precise,direct,plain",
    fast: "quick,rapid,swift",
    slow: "gradual,unhurried,delayed",
    simple: "plain,straightforward,easy",
    hard: "difficult,demanding,tough",
    different: "distinct,unusual,alternative",
    real: "actual,genuine,authentic",
    better: "stronger,clearer,improved",
    best: "leading,finest,top",
    many: "numerous,several,a range of",
    more: "additional,further,extra",
    really: "truly,genuinely,particularly",
    quickly: "promptly,rapidly,soon",
    also: "too,as well,in addition",
    often: "frequently,regularly,commonly",
    help: "assist,support,guide",
    make: "create,build,produce",
    show: "present,display,reveal",
    use: "apply,employ,adopt",
    get: "receive,obtain,find",
    give: "offer,provide,share",
    tell: "inform,explain,describe",
    think: "believe,consider,suspect",
    say: "state,mention,explain",
    ask: "request,inquire,seek",
    want: "prefer,need,hope for",
    need: "require,want,depend on",
    see: "notice,observe,view",
    find: "locate,discover,identify",
    start: "begin,launch,open",
    finish: "complete,conclude,end",
    change: "adjust,revise,modify",
    improve: "refine,enhance,strengthen",
    check: "review,inspect,verify",
    fix: "correct,repair,resolve",
    choose: "select,pick,decide on",
    create: "design,build,produce",
    keep: "retain,save,maintain",
    send: "deliver,share,forward",
    try: "test,attempt,explore",
    work: "project,task,assignment",
    problem: "issue,challenge,obstacle",
    idea: "concept,proposal,thought",
    result: "outcome,effect,finding",
    way: "method,approach,route",
    people: "readers,visitors,participants",
    photo: "photograph,image,shot",
    picture: "image,photograph,illustration",
    image: "photo,visual,picture",
    story: "account,narrative,report",
    light: "glow,illumination,brightness",
    color: "hue,shade,tone",
    design: "layout,composition,plan",
    goal: "aim,objective,target",
    reason: "cause,purpose,explanation",
    thing: "item,detail,aspect",
    text: "copy,passage,writing",
    size: "dimensions,scale,extent",
    example: "sample,illustration,instance",
    request: "question,proposal,appeal",
  };
  function matchCase(source, value) {
    if (source.length > 1 && /^[^a-z]*[A-Z][^a-z]*$/.test(source)) return value.toUpperCase();
    return /^[A-Z]/.test(source) ? value[0].toUpperCase() + value.slice(1) : value;
  }
  function alternatives(word) {
    const key = word.toLowerCase();
    return Object.hasOwn(words, key) ? words[key].split(",").map((s) => matchCase(word, s)) : [];
  }
  function review(input) {
    const text = editor.mask(input);
    const issues = [];
    function add(type, at, original, values, note) {
      if (issues.length >= 400 || input.slice(at, at + original.length) !== original) return;
      const choices = values.filter((v) => v !== original);
      if (choices.length) issues.push({ type, at, original, choices, note });
    }
    function rule(re, type, fn, note) {
      for (const m of text.matchAll(re)) {
        if (issues.length >= 400) break;
        const result = fn(m);
        if (result) add(type, m.index, m[0], [result], note);
      }
    }
    rule(/\b([a-z]+)(?:[ \t]+\1)+\b/gi, "Grammar", (m) => m[1], "Possible repeated word.");
    rule(
      /\b(he|she|it)[ \t]+(are|have|do|don't|were)\b/gi,
      "Grammar",
      (m) =>
        m[1] +
        " " +
        matchCase(
          m[2],
          { are: "is", have: "has", do: "does", "don't": "doesn't", were: "was" }[m[2].toLowerCase()],
        ),
      "Check singular subject agreement. Keep “were” for hypothetical statements.",
    );
    rule(
      /\b(we|they|you)[ \t]+(is|has|does|was|doesn't)\b/gi,
      "Grammar",
      (m) =>
        m[1] +
        " " +
        matchCase(
          m[2],
          { is: "are", has: "have", does: "do", was: "were", "doesn't": "don't" }[m[2].toLowerCase()],
        ),
      "Check subject and verb agreement.",
    );
    rule(
      /\b[iI] (?:is|are|has|does)\b/gi,
      "Grammar",
      (m) => "I " + { is: "am", are: "am", has: "have", does: "do" }[m[0].slice(2).toLowerCase()],
      "Check the verb after “I”.",
    );
    rule(
      /\b(could|should|would|must|might) of\b/gi,
      "Grammar",
      (m) => m[1] + " have",
      "Consider the auxiliary verb “have”.",
    );
    rule(
      /\b(a|an)(?= +([A-Za-z]+)\b)/gi,
      "Grammar",
      (m) => {
        const w = m[2].toLowerCase();
        if (m[2].toUpperCase() === m[2] || /^(?:use|uni|eu|one|once|usual|user|hour|honest|honor|heir)/.test(w))
          return null;
        return matchCase(m[1], /^[aeiou]/.test(w) ? "an" : "a");
      },
      "Check the sound at the beginning of the next word.",
    );
    rule(/\bi\b/g, "Grammar", () => "I", "Capitalize the English pronoun.");
    rule(
      / {2,}/g,
      "Spacing",
      (m) => (m.index && text[m.index - 1] !== "\n" ? " " : null),
      "Use a single space between words.",
    );
    rule(/(?<![ \t])[ \t]+([,!?;:])/g, "Spacing", (m) => m[1], "Remove the space before punctuation.");
    rule(/([,;!?])(?=[a-zA-Z])/g, "Spacing", (m) => m[1] + " ", "Add a space after punctuation.");
    for (const m of text.matchAll(/(^|[.!?][ \t]+|\n)[“"'(]*([a-z][a-z’']*)/g)) {
      const word = m[2];
      if (word !== "i")
        add(
          "Grammar",
          m.index + m[0].length - word.length,
          word,
          [matchCase("A", word)],
          "Check the start of this sentence.",
        );
    }
    const contractions = {
      dont: "don't",
      doesnt: "doesn't",
      didnt: "didn't",
      isnt: "isn't",
      arent: "aren't",
      wasnt: "wasn't",
      werent: "weren't",
      havent: "haven't",
      hasnt: "hasn't",
      shouldnt: "shouldn't",
      wouldnt: "wouldn't",
      couldnt: "couldn't",
      youre: "you're",
      theyre: "they're",
      im: "I'm",
      ive: "I've",
    };
    rule(
      new RegExp("\\b(?:" + Object.keys(contractions).join("|") + ")\\b", "gi"),
      "Grammar",
      (m) => matchCase(m[0], contractions[m[0].toLowerCase()]),
      "Check the apostrophe in this contraction.",
    );
    rule(
      /\b(your|their|its)(?= (?:going to|doing|having|looking|getting|working|trying|making)\b)/gi,
      "Grammar",
      (m) => matchCase(m[0], { your: "you're", their: "they're", its: "it's" }[m[0].toLowerCase()]),
      "If you mean a subject and verb here, consider a contraction.",
    );
    rule(
      /(?<![\w,] )\b(he|she|it) (go|work|need|want|like|say|look|seem|make|take|know|believe|think|play|live|run|eat|write|read|give|come|walk)\b/gi,
      "Grammar",
      (m) => m[1] + " " + m[2] + (m[2].toLowerCase() === "go" ? "es" : "s"),
      "A singular subject usually needs a singular verb in the simple present.",
    );
    const short = {
      "in order to": "to",
      "at this point in time": "now",
      "due to the fact that": "because",
      "in the event that": "if",
      "a large number of": "many",
      "in my opinion i think": "I think",
      "on a daily basis": "daily",
      "each and every": "each",
      "very unique": "unique",
      "final outcome": "outcome",
      "future plans": "plans",
      "past history": "history",
      "end result": "result",
      "advance planning": "planning",
      "free gift": "gift",
      "basic fundamentals": "fundamentals",
      "return back": "return",
      "repeat again": "repeat",
      "make a decision": "decide",
      "take into consideration": "consider",
      utilize: "use",
      utilization: "use",
      commence: "begin",
      "prior to": "before",
      "subsequent to": "after",
      "in close proximity to": "near",
      "has the ability to": "can",
      "as a result of": "because of",
      "very good": "excellent",
      "very bad": "poor",
      "very big": "large",
      "very small": "tiny",
      "very important": "essential",
    };
    rule(
      new RegExp("\\b(?:" + Object.keys(short).join("|") + ")\\b", "gi"),
      "Style",
      (m) => matchCase(m[0], short[m[0].toLowerCase()]),
      "A shorter option. Check that it keeps your meaning.",
    );
    return issues.sort((a, b) => a.at - b.at);
  }
  const api = { review, alternatives, matchCase, wordCount: Object.keys(words).length };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PhotoZoneProof = api;
})(globalThis);
