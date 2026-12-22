const assert = require("node:assert/strict"),
  C = require("./engine.js"),
  Papa = require("../business-card-maker/vendor/papaparse.min.js");
const csv = (s) => {
  const table = C.table(s, Papa);
  return C.convert(table, table.map);
};
const base = {
  first: "Zoë",
  last: "García",
  prefix: "Dr.",
  suffix: "III",
  emails: "zoe@example.com\nz@example.org",
  phones: "+1 (202) 555-0187\n001234567",
  notes: "Text, test; line\nEND:VCARD\nBEGIN:VCARD\n\\n 🌍",
  company: "A; B, C",
  street: "One; Way, Room 3",
  country: "日本",
  postal: "00270",
  city: "Dhaka",
  web: "https://example.org/abc",
};
const card = C.card(base);
const r = C.readVcf(card).rows[0];
for (const [k, v] of Object.entries(base)) assert.equal(r[k], v, k);
assert.equal(C.readVcf(card).rows.length, 1);
assert.equal(C.readVcf(card).ignored.length, 0);
assert.equal(C.card(r), card);
assert(!C.card(r, { address: false, notes: false }).match(/ADR:|NOTE:/));
const mail = C.readVcf(
  "BEGIN:VCARD\nVERSION:4.0\nN:Family;Name;;;\nitem1.TEL;VALUE=uri:tel:+1-202-555-0144\nEMAIL;PREF=1:case@example.org\nPHOTO;ENCODING=b:AAA\n BBB\nEND:VCARD",
);
assert.equal(mail.rows[0].phones, "+1-202-555-0144");
assert.deepEqual(mail.ignored, ["PHOTO"]);
assert.equal(
  C.readVcf("BEGIN:VCARD\nVERSION:2.1\nFN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=\n=A9\nEND:VCARD")
    .rows[0].name,
  "José",
);
assert.equal(C.readVcf("BEGIN:VCARD\rFN:Hel\r lo\rEND:VCARD").rows[0].name, "Hello");
assert.throws(() => C.readVcf("BEGIN:VCARD\nFN:X"));
assert.throws(() => C.readVcf("BEGIN:VCARD\nEND:VCARD"));
assert.throws(() => C.readVcf("just text"));
assert.throws(() => C.card({ first: "Alex", web: "javascript:alert(1)" }));
assert.throws(() => C.card({ first: "Alex", web: "https://name:secret@example.org" }));
assert.throws(() => C.card({ first: "Alex", web: "https://example.org/\nBEGIN:VCARD" }));
assert.equal(
  C.matches([r, { phones: "+1 202 555 0187" }, { emails: "ZOE@example.com" }, { phones: "2025550187" }]).size,
  3,
);
assert.equal(C.matches([{ phones: "111" }, { phones: "111" }]).size, 0);
const merged = C.merge(r, { first: "Other", emails: "a@example.com", phones: "001234567" });
assert.equal(merged.phones, base.phones);
assert.match(merged.notes, /First name: Other/);
assert.match(merged.emails, /a@example.com/);
const row = csv(C.exportCsv([base], Papa))[0];
for (const [k, v] of Object.entries(base)) assert.equal(row[k], v, k);
assert.equal(
  csv("First Name\tPhone 1 - Value\tE-mail 1 - Value\nAda\t000111\ta@example.com")[0].phones,
  "000111",
);
assert.equal(csv("Given Name;Family Name;Organization Name\nA;B;C")[0].company, "C");
assert.equal(csv('Name,Email\n"Test, Inc",t@example.com')[0].name, "Test, Inc");
assert.throws(() => csv("Name,Email\nA,B,C"));
assert.throws(() => csv("Name,Name\nA,B"));
assert.throws(() => csv("X,Y\nA,B"));
assert.match(C.exportCsv([{ name: "=1+1", notes: "@unsafe" }], Papa), /'=1\+1/);
const many = Array.from({ length: 5000 }, (_, i) => ({
  ...base,
  first: ["🧑🏽", "বাংলা", "الإسكندرية", "中文", "José"][i % 5] + i,
  emails: "test" + i + "@example.com",
}));
const vcf = many.map((r) => C.card(r)).join("");
assert(vcf.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
const back = C.readVcf(vcf).rows,
  fromCsv = csv(C.exportCsv(many, Papa));
assert.equal(back.length, 5000);
assert.equal(fromCsv.length, 5000);
for (let i = 0; i < 5000; i++) {
  assert.equal(back[i].first, many[i].first);
  assert.equal(fromCsv[i].emails, many[i].emails);
  assert.equal(fromCsv[i].phones, many[i].phones);
}
assert.throws(() => C.readVcf(vcf + card));
assert.throws(() => csv(C.exportCsv([...many, base], Papa)));
console.log("VCF and CSV round trips for 5,000 contacts, encoding, limits and duplicate checks passed");
if (process.env.CAL_ICAL) {
  import(require("node:url").pathToFileURL(process.env.CAL_ICAL))
    .then(({ default: ICAL }) => {
      const parsed = new ICAL.Component(ICAL.parse(card));
      assert.equal(parsed.name, "vcard");
      assert.equal(parsed.getFirstPropertyValue("fn"), C.label(r));
      assert.equal(parsed.getAllProperties("email").length, 2);
      // RFC 2426 section 2.3 requires escaped semicolons. ical.js 2.2.1
      // retains that escape in unstructured NOTE fields. Check the wire format too.
      assert(card.includes("NOTE:Text\\, test\\; line"));
      const note = parsed.getFirstPropertyValue("note");
      if (note !== r.notes) console.log("Reader retained the RFC 2426 semicolon escape in NOTE");
      assert.equal(note.replaceAll("\\;", ";"), r.notes);
      console.log("Independent ical.js vCard parse passed");
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
