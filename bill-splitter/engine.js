"use strict";
const BillSplit = (() => {
  const currencies =
    "USD BDT EUR GBP INR CAD AUD JPY CNY BRL AED PKR NPR LKR SGD HKD KRW THB MYR IDR PHP VND NZD SEK NOK DKK CHF PLN TRY MXN NGN KES ZAR EGP QAR SAR OMR KWD BHD JOD TWD CZK HUF ISK CLP COP ARS ILS MAD GHS RON HNL PEN UAH XOF XAF".split(
      " ",
    );
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const decimals = (code) =>
    new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits;
  function ensure(ok, message) {
    if (!ok) throw Error(message);
  }
  function units(raw, d, label = "Amount") {
    const s = String(raw).trim().replace(",", ".");
    ensure(
      /^(?:\d{1,9}(?:\.\d*)?|\.\d+)$/.test(s),
      label + " needs a positive number or zero, without thousands separators.",
    );
    const [whole, fraction = ""] = s.split(".");
    ensure(fraction.length <= d, label + " supports " + d + " decimal places in this unit.");
    return Number(whole) * 10 ** d + Number(fraction.padEnd(d, "0"));
  }
  function fixed(n, d) {
    const s = String(Math.abs(n)).padStart(d + 1, "0");
    return (n < 0 ? "-" : "") + (d ? s.slice(0, -d) + "." + s.slice(-d) : s);
  }
  // Round percentages half up, once per expense.
  function adjustment(amount, field, d, label) {
    const pct = field.kind === "pct";
    const n = units(field.value || "0", pct ? 2 : d, label);
    ensure(!pct || n <= 10000, label + " cannot exceed 100%.");
    return pct ? Number((BigInt(amount) * BigInt(n) + 5000n) / 10000n) : n;
  }
  function allocate(total, weights, start = 0) {
    ensure(
      Number.isSafeInteger(total) && total >= 0 && weights.every((n) => Number.isSafeInteger(n) && n >= 0),
      "Invalid split.",
    );
    const denom = BigInt(sum(weights));
    if (!denom && total === 0) return weights.map(() => 0);
    ensure(denom > 0, "Choose at least one person to share the cost.");
    // Integer quotients first. Give spare units to the largest fractional
    // remainders and rotate exact ties in expense order.
    const parts = weights.map((w, i) => {
      const n = BigInt(total) * BigInt(w);
      return {
        i,
        value: Number(n / denom),
        rem: Number(n % denom),
        order: (i - (start % weights.length) + weights.length) % weights.length,
      };
    });
    const out = parts.map((p) => p.value),
      extra = total - sum(out);
    parts.sort((a, b) => b.rem - a.rem || a.order - b.order);
    for (let i = 0; i < extra; i++) out[parts[i].i]++;
    return out;
  }
  function transfers(net) {
    ensure(sum(net) === 0, "Balances do not reconcile.");
    const list = (sign) =>
      net
        .map((n, i) => ({ i, left: n * sign }))
        .filter((p) => p.left > 0)
        .sort((a, b) => b.left - a.left || a.i - b.i);
    const due = list(-1),
      owed = list(1),
      payments = [];
    let a = 0,
      b = 0;
    while (a < due.length && b < owed.length) {
      const x = due[a],
        y = owed[b],
        value = Math.min(x.left, y.left);
      payments.push({ from: x.i, to: y.i, value });
      x.left -= value;
      y.left -= value;
      if (!x.left) a++;
      if (!y.left) b++;
    }
    return payments;
  }
  const field = () => ({ value: "", kind: "pct" });
  function expense(n, title = "", amount = "", payer = 0) {
    return {
      title,
      amount,
      payer,
      mode: "equal",
      shares: Array(n).fill("1"),
      discount: field(),
      tax: field(),
      tip: field(),
    };
  }
  function checkShape(s) {
    const str = (v, n) => typeof v === "string" && v.length <= n && !/[\u0000-\u001f\u007f]/.test(v);
    const arr = (v, lo, hi) => Array.isArray(v) && v.length >= lo && v.length <= hi;
    const bad = "Choose a valid PhotoZone bill project.";
    ensure(
      s?.version === 1 &&
        currencies.includes(s.currency) &&
        str(s.title, 70) &&
        arr(s.people, 2, 30) &&
        s.people.every((p) => str(p, 32)) &&
        arr(s.items, 1, 100),
      bad,
    );
    for (const v of s.items) {
      ensure(
        v &&
          str(v.title, 60) &&
          str(v.amount, 16) &&
          Number.isInteger(v.payer) &&
          v.payer >= 0 &&
          v.payer < s.people.length &&
          ["equal", "weights", "exact"].includes(v.mode),
        bad,
      );
      ensure(
        Array.isArray(v.shares) && v.shares.length === s.people.length && v.shares.every((x) => str(x, 16)),
        bad,
      );
      for (const k of ["tax", "tip", "discount"])
        ensure(v[k] && ["pct", "fixed"].includes(v[k].kind) && str(v[k].value, 16), bad);
    }
  }
  function calculate(s) {
    checkShape(s);
    const d = decimals(s.currency),
      names = s.people.map((n) => n.trim());
    ensure(names.every(Boolean), "Give everyone a name.");
    ensure(
      new Set(names.map((n) => n.toLowerCase())).size === names.length,
      "Use distinct names so each payment is clear.",
    );
    const paid = names.map(() => 0),
      owed = paid.slice();
    const lines = s.items.map((v, i) => {
      const label = "Expense " + (i + 1),
        base = units(v.amount, d, label);
      const discount = adjustment(base, v.discount, d, label + " discount");
      ensure(discount <= base, label + " discount exceeds the amount.");
      const after = base - discount;
      const tax = adjustment(after, v.tax, d, label + " tax"),
        tip = adjustment(after, v.tip, d, label + " tip");
      const total = after + tax + tip;
      const weights = v.shares.map((x) =>
        units(x || "0", v.mode === "exact" ? d : v.mode === "weights" ? 3 : 0, label + " share"),
      );
      if (v.mode === "equal")
        ensure(
          v.shares.every((x) => x === "0" || x === "1"),
          "Select participants for " + label.toLowerCase() + ".",
        );
      if (v.mode === "exact")
        ensure(
          sum(weights) === base,
          label + " exact amounts must add up to " + fixed(base, d) + " before adjustments.",
        );
      ensure(
        sum(weights) > 0 || (v.mode === "exact" && total === 0),
        label + " needs at least one participant.",
      );
      const shares = allocate(total, weights, i);
      paid[v.payer] += total;
      shares.forEach((n, j) => (owed[j] += n));
      return { title: v.title.trim() || label, payer: v.payer, base, discount, tax, tip, total, shares };
    });
    const total = sum(paid),
      net = paid.map((x, i) => x - owed[i]);
    ensure(Number.isSafeInteger(total) && total === sum(owed), "The total is too large.");
    return {
      title: s.title.trim() || "Shared expenses",
      d,
      currency: s.currency,
      names,
      lines,
      total,
      paid,
      owed,
      net,
      payments: transfers(net),
    };
  }
  function summary(r) {
    const money = (v) => r.currency + " " + fixed(v, r.d);
    return [
      r.title,
      "Total: " + money(r.total),
      "",
      ...r.names.map((n, i) => n + " · paid " + money(r.paid[i]) + " · share " + money(r.owed[i])),
      "",
      "Payments",
      ...r.payments.map((p) => r.names[p.from] + " → " + r.names[p.to] + " · " + money(p.value)),
      ...(r.payments.length ? [] : ["All settled"]),
    ].join("\n");
  }
  function csv(r) {
    const safe = (x) => '"' + (/^[\s\uFEFF]*[=+@-]/u.test(x) ? "'" : "") + x.replace(/"/g, '""') + '"';
    const money = (n) => fixed(n, r.d);
    const rows = [
      ["Expense", "Paid by", "Currency", "Subtotal", "Discount", "Tax", "Tip", "Total", ...r.names.map(safe)],
    ];
    for (const x of r.lines)
      rows.push([
        safe(x.title),
        safe(r.names[x.payer]),
        r.currency,
        ...[x.base, x.discount, x.tax, x.tip, x.total, ...x.shares].map(money),
      ]);
    rows.push([], ["Person", "Currency", "Paid", "Share", "Balance"]);
    r.names.forEach((n, i) =>
      rows.push([safe(n), r.currency, ...[r.paid[i], r.owed[i], r.net[i]].map(money)]),
    );
    rows.push([], ["From", "To", "Currency", "Payment"]);
    r.payments.forEach((p) =>
      rows.push([safe(r.names[p.from]), safe(r.names[p.to]), r.currency, money(p.value)]),
    );
    return "\uFEFF" + rows.map((row) => row.join(",")).join("\r\n") + "\r\n";
  }
  return {
    currencies,
    units,
    decimals,
    fixed,
    allocate,
    transfers,
    expense,
    calculate,
    summary,
    csv,
    checkShape,
  };
})();
if (typeof module !== "undefined") module.exports = BillSplit;
