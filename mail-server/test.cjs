const { validate, publicIP, guide } = require("./engine.js");
const assert = require("node:assert/strict");
const input = {
  mode: "public",
  user: "mail",
  domain: "mailfixture.org",
  label: "mail",
  network: "direct",
  ip: "8.8.8.8",
};
for (const prefix of ["192.168", "172.16", "127.0", "10.2", "169.254", "100.64", "224.0", "255.0"]) {
  for (let i = 0; i <= 255; i++) assert.equal(publicIP(prefix + ".0." + i), false);
}
for (const [k, v] of Object.entries({
  ip: ["1.1.1.001", "0.0.0.0", "::1", "192.0.2.1", "224.1.1.2", "198.51.100.2"],
  user: ["-flag", "hello@domain", "bad;param", "a\n"],
  domain: ["localhost", "localhost.test", "ex_ample.net", "example.com", "foo.invalid", "bad..org"],
  label: ["www", "bad;flag", "mail bad"],
})) {
  for (const value of v) assert.throws(() => validate({ ...input, [k]: value }));
}
assert.deepEqual(validate(input), input);
assert.deepEqual(validate({ ...input, mode: "lab" }), { mode: "lab" });
assert(guide(input).includes("mail@mailfixture.org"));
assert(!guide({ mode: "lab" }).includes(input.domain));
console.log("Checks passed for 2048 excluded addresses, domain and mailbox fields, guide modes");
