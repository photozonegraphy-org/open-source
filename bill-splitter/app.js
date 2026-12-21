"use strict";
(() => {
  const B = BillSplit,
    $ = (id) => document.getElementById("bs-" + id),
    node = (tag, text, cls) => {
      const e = document.createElement(tag);
      if (text != null) e.textContent = text;
      if (cls) e.className = cls;
      return e;
    };
  const colors = ["#35bd9a", "#75aaf5", "#f5b44d", "#e98186", "#bda0f8", "#55c4d6"];
  const dot = (i) => {
    const d = node("span", "", "bs-dot");
    d.style.background = colors[i % colors.length];
    return d;
  };
  const adjustments = ["discount", "tax", "tip"];
  const example = (kind) => {
    const trip = kind === "trip",
      home = kind === "home",
      empty = !kind;
    const people = empty ? ["Person 1", "Person 2"] : ["Maya", "Noah", "Alex", "Sam"];
    const n = people.length;
    const items = empty
      ? [B.expense(n)]
      : trip
        ? [
            B.expense(n, "Hotel", "380", 0),
            B.expense(n, "Train tickets", "148", 2),
            B.expense(n, "Taxi", "31.50", 3),
          ]
        : home
          ? [
              B.expense(n, "Rent", "1680", 1),
              B.expense(n, "Electricity", "96", 0),
              B.expense(n, "Internet", "56", 3),
            ]
          : [
              B.expense(n, "Shared plates", "64", 0),
              B.expense(n, "Drinks", "18", 1),
              B.expense(n, "Dessert", "12", 0),
            ];
    if (kind === "meal") {
      items[0].tip.value = "15";
      items[1].shares[2] = "0";
      items[2].shares = ["1", "0", "1", "0"];
    }
    if (trip) items[2].shares = ["0", "1", "1", "1"];
    if (home) {
      items[0].mode = "weights";
      items[0].shares = ["2", "2", "1", "1"];
    }
    return {
      version: 1,
      title: empty ? "" : trip ? "Weekend trip" : home ? "Shared apartment" : "Dinner with friends",
      currency: "USD",
      people,
      items,
    };
  };
  let state = example("meal"),
    active = 0,
    past = [],
    future = [],
    result = null,
    dirty = false,
    focusSnapshot = null;
  const item = () => state.items[active];
  const snapshot = () => ({ state: structuredClone(state), active });
  const say = (s, error = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("error", error);
    const mobile = $("mobile");
    mobile.classList.toggle("error", error);
    if (error || !result) mobile.textContent = s;
    else {
      const link = node("a", result.currency + " " + $("total").textContent + " · View balances ↓");
      link.href = "#bs-output";
      mobile.replaceChildren(link);
    }
  };
  const remember = (before) => {
    past.push(before);
    if (past.length > 60) past.shift();
    future = [];
    dirty = true;
  };
  function change(fn) {
    remember(snapshot());
    fn();
    render();
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    const saved = from.pop();
    state = saved.state;
    active = saved.active;
    dirty = true;
    render();
  }
  function money(v, r = result) {
    return B.fixed(v, r.d);
  }
  function name(i) {
    return state.people[i].trim() || "Person " + (i + 1);
  }
  function recalc() {
    $("fallback").hidden = true;
    $("fallback").value = "";
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    $("addperson").disabled = state.people.length >= 30;
    $("add").disabled = $("duplicate").disabled = state.items.length >= 100;
    $("delete").disabled = state.items.length === 1;
    $("num").textContent = state.people.length + " / 30";
    const m = item();
    $("extra-info").textContent = adjustments
      .filter((k) => +m[k].value.replace(",", ".") > 0)
      .map((k) => m[k].value + (m[k].kind === "pct" ? "%" : "") + " " + k)
      .join(" · ");
    $("tiptext").textContent =
      m.mode === "equal"
        ? "Select who shared this expense."
        : m.mode === "weights"
          ? "2 shares cost twice as much as 1. Enter 0 to exclude."
          : "Enter each person's amount before adjustments.";
    $("every").hidden = m.mode !== "equal";
    for (const [i, e] of [...$("items").children].entries()) {
      const v = state.items[i];
      e.children[0].textContent = v.title.trim() || "Expense " + (i + 1);
      e.children[1].textContent = "Paid by " + name(v.payer);
      e.children[2].textContent = v.amount || "—";
    }
    for (const [i, e] of [...$("shares").children].entries()) e.firstChild.textContent = name(i);
    for (let i = 0; i < state.people.length; i++) $("payer").options[i].text = name(i);
    let error = "";
    try {
      result = B.calculate(state);
    } catch (e) {
      result = null;
      error = e.message;
    }
    $("output").hidden = !result;
    for (const id of ["csv", "print", "copy", "save"]) $(id).disabled = !result;
    if (!result) {
      if (state.items.length === 1 && !m.amount.trim() && error.startsWith("Expense 1 needs a positive"))
        say("Enter an amount to see balances.");
      else say(error, true);
      return;
    }
    const r = result;
    $("event").textContent = r.title;
    $("code").textContent = r.currency;
    $("total").textContent = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: r.d,
      maximumFractionDigits: r.d,
    }).format(r.total / 10 ** r.d);
    say("");
    const count = r.lines.length;
    $("breakdown").textContent =
      r.names.length +
      " people · " +
      count +
      (count === 1 ? " expense" : " expenses") +
      " · " +
      r.payments.length +
      (r.payments.length === 1 ? " payment" : " payments");
    $("chart").replaceChildren(
      ...r.owed.map((n, i) => {
        const e = node("span");
        e.style.background = colors[i % colors.length];
        e.style.width = (r.total ? (n / r.total) * 100 : 0) + "%";
        e.title = r.names[i] + " · " + money(n);
        return e;
      }),
    );
    $("payments").replaceChildren(
      ...r.payments.map((p) => {
        const row = node("div");
        row.append(node("strong", r.names[p.from] + " → " + r.names[p.to]), node("b", money(p.value)));
        return row;
      }),
    );
    if (!r.payments.length) $("payments").textContent = "All settled. No payments needed.";
    $("balances").replaceChildren(
      ...r.names.map((value, i) => {
        const row = node("tr"),
          cell = node("td");
        cell.append(dot(i), value);
        row.append(
          cell,
          node("td", money(r.paid[i])),
          node("td", money(r.owed[i])),
          node(
            "td",
            (r.net[i] > 0 ? "+" : "") + money(r.net[i]),
            r.net[i] > 0 ? "bs-positive" : r.net[i] < 0 ? "bs-negative" : "",
          ),
        );
        return row;
      }),
    );
    $("lines").replaceChildren(
      ...r.lines.map((line, i) => {
        $("items").children[i].lastChild.textContent = money(line.total);
        const block = node("div");
        block.append(node("h3", line.title + " · " + money(line.total) + " · Paid by " + name(line.payer)));
        block.append(
          node(
            "small",
            "Base " +
              money(line.base) +
              " − discount " +
              money(line.discount) +
              " + tax " +
              money(line.tax) +
              " + tip " +
              money(line.tip),
          ),
        );
        line.shares.forEach((s, j) => {
          if (!s) return;
          const row = node("div", null, "bs-line");
          row.append(node("span", r.names[j]), node("strong", money(s)));
          block.append(row);
        });
        return block;
      }),
    );
  }
  function bindText(input, set) {
    input.onfocus = () => {
      focusSnapshot = null;
    };
    input.oninput = () => {
      if (!focusSnapshot) {
        focusSnapshot = snapshot();
        remember(focusSnapshot);
      }
      set(input.value);
      recalc();
    };
    input.onblur = () => {
      focusSnapshot = null;
    };
  }
  function render() {
    focusSnapshot = null;
    $("name").value = state.title;
    $("currency").value = state.currency;
    $("people").replaceChildren(
      ...state.people.map((person, i) => {
        const row = node("div", null, "bs-person"),
          e = node("input"),
          b = node("button", "×");
        e.type = "text";
        e.maxLength = 32;
        e.value = person;
        e.setAttribute("aria-label", "Person " + (i + 1));
        bindText(e, (v) => (state.people[i] = v));
        b.setAttribute("aria-label", "Remove person " + (i + 1));
        b.disabled = state.people.length <= 2;
        b.onclick = () => {
          if (state.items.some((v) => v.payer === i)) {
            say("Reassign expenses paid by " + name(i) + " before removing this person.", true);
            return;
          }
          change(() => {
            state.people.splice(i, 1);
            for (const v of state.items) {
              v.shares.splice(i, 1);
              if (v.payer > i) v.payer--;
            }
          });
        };
        row.append(dot(i), e, b);
        return row;
      }),
    );
    $("items").replaceChildren(
      ...state.items.map((v, i) => {
        const b = node("button");
        b.setAttribute("aria-pressed", i === active);
        b.append(node("strong"), node("span"), node("b"));
        b.onclick = () => {
          active = i;
          render();
        };
        return b;
      }),
    );
    const list = $("items"),
      row = list.children[active];
    const delta = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (delta < 0 || delta + row.offsetHeight > list.clientHeight) list.scrollTop += delta;
    const v = item();
    $("current").textContent = "Edit expense " + (active + 1);
    $("label").value = v.title;
    $("amount").value = v.amount;
    $("payer").replaceChildren(...state.people.map((n, i) => new Option(name(i), i)));
    $("payer").value = v.payer;
    $("mode").value = v.mode;
    $("shares").replaceChildren(
      ...state.people.map((n, i) => {
        if (v.mode === "equal") {
          const b = node("button");
          b.append(node("span", name(i)));
          b.setAttribute("aria-pressed", +v.shares[i] > 0);
          b.onclick = () => change(() => (v.shares[i] = +v.shares[i] ? "0" : "1"));
          return b;
        }
        const label = node("label"),
          input = node("input");
        input.type = "text";
        input.inputMode = "decimal";
        input.maxLength = 16;
        input.value = v.shares[i];
        bindText(input, (value) => (v.shares[i] = value));
        label.append(node("span", name(i)), input);
        return label;
      }),
    );
    for (const k of adjustments) {
      $(k).value = v[k].value;
      $(k + "kind").value = v[k].kind;
    }
    $("extras").open = $("extras").open || adjustments.some((k) => v[k].value !== "");
    recalc();
  }
  $("currency").replaceChildren(
    ...B.currencies
      .slice()
      .sort()
      .map((c) => new Option(c, c)),
  );
  $("currency").onchange = (e) => {
    change(() => (state.currency = e.target.value));
    if (result) say("Amounts kept as entered. No exchange rate was applied.");
  };
  bindText($("name"), (v) => (state.title = v));
  bindText($("label"), (v) => (item().title = v));
  bindText($("amount"), (v) => (item().amount = v));
  for (const k of adjustments) {
    bindText($(k), (v) => (item()[k].value = v));
    $(k + "kind").onchange = (e) => change(() => (item()[k].kind = e.target.value));
  }
  $("payer").onchange = (e) => change(() => (item().payer = +e.target.value));
  $("mode").onchange = (e) =>
    change(() => {
      const v = item();
      const next = e.target.value;
      if (next === "exact") {
        try {
          const d = B.decimals(state.currency),
            amount = B.units(v.amount, d);
          v.shares = B.allocate(
            amount,
            v.shares.map((x) => B.units(x || "0", 3)),
            active,
          ).map((n) => B.fixed(n, d));
        } catch {
          v.shares = state.people.map(() => "0");
        }
      } else v.shares = v.shares.map((x) => (x && Number(x.replace(",", ".")) > 0 ? "1" : "0"));
      v.mode = next;
    });
  $("every").onclick = () => change(() => item().shares.fill("1"));
  $("addperson").onclick = () => {
    change(() => {
      let i = state.people.length + 1;
      while (state.people.includes("Person " + i)) i++;
      state.people.push("Person " + i);
      for (const v of state.items)
        v.shares.push(v.mode === "equal" && v.shares.every((x) => +x === 1) ? "1" : "0");
    });
    const input = $("people").lastChild.querySelector("input");
    input.focus();
    input.select();
  };
  $("add").onclick = () => {
    change(() => {
      state.items.push(B.expense(state.people.length));
      active = state.items.length - 1;
    });
    $("label").focus();
  };
  $("duplicate").onclick = () =>
    change(() => {
      state.items.splice(active + 1, 0, structuredClone(item()));
      active++;
    });
  $("delete").onclick = () =>
    change(() => {
      state.items.splice(active, 1);
      active = Math.min(active, state.items.length - 1);
    });
  $("undo").onclick = () => travel(past, future);
  $("redo").onclick = () => travel(future, past);
  function install(next) {
    if (dirty && !confirm("Replace this split? Save the project first if you want to keep it.")) return;
    state = next;
    active = 0;
    dirty = false;
    past = [];
    future = [];
    render();
  }
  $("new").onclick = () => install({ ...example(""), currency: state.currency });
  $("example").onchange = (e) => {
    if (e.target.value) install(example(e.target.value));
    e.target.value = "";
  };
  function download(data, type, filename) {
    const a = node("a");
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("csv").onclick = () => {
    if (result) download(B.csv(result), "text/csv;charset=utf-8", "bill-split.csv");
  };
  $("save").onclick = () => {
    if (result) download(JSON.stringify(state, null, 2), "application/json", "bill-project.json");
  };
  $("load").onclick = () => $("file").click();
  $("file").onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 1048576) throw Error();
      const next = JSON.parse((await f.text()).replace(/^\uFEFF/, ""));
      B.calculate(next);
      // Retain only known project fields so resaving never carries unrelated file contents.
      const keys = [
        "version",
        "title",
        "currency",
        "people",
        "items",
        "amount",
        "payer",
        "mode",
        "shares",
        ...adjustments,
        "kind",
        "value",
      ];
      install(JSON.parse(JSON.stringify(next, keys)));
    } catch {
      say("Unable to open this project. Choose a valid PhotoZone bill JSON file up to 1 MiB.", true);
    }
  };
  $("copy").onclick = async () => {
    if (!result) return;
    const value = B.summary(result);
    try {
      await navigator.clipboard.writeText(value);
      say("Summary copied.");
    } catch {
      $("fallback").hidden = false;
      $("fallback").value = value;
      $("fallback").select();
      say("Use Copy on the selected summary below.");
    }
  };
  $("print").onclick = () => {
    if (!result) return;
    const open = $("details").open;
    $("details").open = true;
    window.print();
    $("details").open = open;
  };
  render();
  say("Example split · Choose New split to enter your own expenses.");
})();
