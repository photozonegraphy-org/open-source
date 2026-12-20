"use strict";
// Keep scalar tokens as source text. In particular, never round an ID through Number.
const WorkbenchEngine = (() => {
  const limit = 2 * 1024 * 1024,
    encoder = new TextEncoder();
  const bytes = (text) => encoder.encode(text).length;
  const quote = JSON.stringify;
  const pointerKey = (k) => k.replaceAll("~", "~0").replaceAll("/", "~1");
  const scalar = (kind, raw) => ({ kind, raw });
  const group = (kind, items) => ({ kind, items });
  const list = (nodes) =>
    group(
      "array",
      nodes.map((n, i) => [String(i), n]),
    );
  function parse(text, lines = false) {
    if (text.length > limit || bytes(text) > limit) throw Error("Choose up to 2 MiB per document.");
    let i = 0,
      count = 0,
      depth = 0;
    function fail(message, at = i) {
      const parts = text.slice(0, at).split(/\r\n?|\n/);
      const e = new SyntaxError(message);
      Object.assign(e, { at, line: parts.length, column: parts.at(-1).length + 1 });
      throw e;
    }
    const ws = () => {
      while (
        i < text.length &&
        (text[i] === " " || text[i] === "\t" || (!lines && (text[i] === "\n" || text[i] === "\r")))
      )
        i++;
    };
    function string() {
      const start = i++;
      while (i < text.length) {
        const c = text[i++];
        if (c === '"') return text.slice(start, i);
        if (c < " ") fail("Escape the control character in this string.", i - 1);
        if (c === "\\") {
          if (text[i] === "u") {
            i++;
            for (let j = 0; j < 4; j++) {
              if (i >= text.length || !/[0-9a-f]/i.test(text[i]))
                fail("Expected a four-digit Unicode escape.");
              i++;
            }
          } else if (i >= text.length || !'"\\/bfnrt'.includes(text[i])) fail("Invalid escape in string.");
          else i++;
        }
      }
      fail("Unclosed string.", start);
    }
    const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    function value(d) {
      ws();
      if (d > 100) fail("Nesting exceeds 100 levels.");
      depth = Math.max(depth, d);
      if (++count > 75000) fail("Limit of 75,000 values exceeded.");
      const start = i,
        c = text[i];
      let node;
      if (c === "{" || c === "[") {
        const object = c === "{",
          end = object ? "}" : "]",
          pairs = [],
          seen = new Set();
        i++;
        ws();
        if (text[i] !== end)
          while (true) {
            let key = String(pairs.length);
            if (object) {
              if (text[i] !== '"') fail("Expected a double-quoted property name.");
              const k = i;
              key = JSON.parse(string());
              if (seen.has(key)) fail("Duplicate property name in this object.", k);
              seen.add(key);
              ws();
              if (text[i] !== ":") fail("Expected a colon after the property name.");
              i++;
            }
            pairs.push([key, value(d + 1)]);
            ws();
            if (text[i] === end) break;
            if (text[i] !== ",") fail("Expected a comma or " + end + ".");
            i++;
            ws();
            if (text[i] === end) fail("Remove the trailing comma.", i - 1);
          }
        i++;
        node = group(object ? "object" : "array", pairs);
      } else if (c === '"') node = scalar("string", string());
      else if (text.startsWith("true", i) || text.startsWith("false", i) || text.startsWith("null", i)) {
        const lit = text.slice(i, i + (c === "f" ? 5 : 4));
        i += lit.length;
        node = scalar(c === "n" ? "null" : "boolean", lit);
      } else {
        number.lastIndex = i;
        const match = number.exec(text);
        if (!match) fail("Expected a JSON value.");
        i = number.lastIndex;
        node = scalar("number", match[0]);
      }
      return Object.assign(node, { start, end: i });
    }
    if (text.charCodeAt(0) === 0xfeff) i++;
    let root;
    if (lines) {
      const rows = [];
      while (i < text.length) {
        ws();
        if (i === text.length) break;
        if (text[i] === "\n" || text[i] === "\r") {
          i++;
          continue;
        }
        rows.push(value(1));
        ws();
        if (i < text.length && text[i] !== "\n" && text[i] !== "\r") fail("Use one JSON value per line.");
      }
      if (!rows.length) fail("Enter at least one JSON record.");
      root = list(rows);
    } else {
      root = value(0);
      ws();
      if (i !== text.length)
        fail("Unexpected text after the value. For separate records, choose JSON Lines.");
    }
    return { root, count, depth };
  }
  function entries(n, sort) {
    return sort && n.kind === "object"
      ? n.items.slice().sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      : n.items;
  }
  function format(n, space = "  ", sort = false) {
    const tokens = [];
    let size = 0;
    function add(s) {
      if ((size += s.length) > 12000000)
        throw Error("Output too large. Try compact formatting or extract a subfield.");
      tokens.push(s);
    }
    function visit(node, d) {
      if (!node.items) {
        add(node.raw);
        return;
      }
      const object = node.kind === "object";
      add(object ? "{" : "[");
      const indent = (k) => {
        if (space) add("\n" + space.repeat(k));
      };
      entries(node, sort).forEach(([key, v], i) => {
        if (i) add(",");
        indent(d + 1);
        if (object) add(quote(key) + (space ? ": " : ":"));
        visit(v, d + 1);
      });
      if (node.items.length) indent(d);
      add(object ? "}" : "]");
    }
    visit(n, 0);
    return tokens.join("");
  }
  function at(root, path) {
    if (!path) return root;
    if (path[0] !== "/" || /~(?![01])/.test(path))
      throw Error("Use a path like /orders/0/id. Escape ~ as ~0 and / as ~1.");
    let n = root;
    for (const part of path.slice(1).split("/")) {
      const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
      n = n.items?.find((pair) => pair[0] === key)?.[1];
      if (!n) throw Error("Path not found in this document.");
    }
    return n;
  }
  function mask(root, names) {
    const normalize = (s) => s.trim().toLowerCase().replace(/[-_ ]/g, "");
    const set = new Set(names.map(normalize).filter(Boolean));
    let total = 0;
    function walk(n) {
      if (!n.items) return n;
      return group(
        n.kind,
        n.items.map(([k, v]) => {
          if (n.kind === "object" && set.has(normalize(k))) {
            total++;
            return [k, scalar("string", quote("[redacted]"))];
          }
          return [k, walk(v)];
        }),
      );
    }
    return { root: walk(root), total };
  }
  // Object order is irrelevant. Array edits use the original indices and remove from the tail.
  function compare(a, b) {
    const rows = [];
    let chars = 0;
    function change(op, path, old, value) {
      if (rows.length >= 10000 || (chars += path.length) > 2000000)
        throw Error("Too many changes. Compare a smaller path.");
      rows.push({ op, path, old, value });
    }
    function visit(x, y, path) {
      if (!x) return change("add", path, x, y);
      if (!y) return change("remove", path, x, y);
      if (x.kind !== y.kind) return change("replace", path, x, y);
      if (!x.items) {
        if (x.kind === "string" ? JSON.parse(x.raw) !== JSON.parse(y.raw) : x.raw !== y.raw)
          change("replace", path, x, y);
      } else if (x.kind === "array") {
        for (let i = 0; i < y.items.length; i++) visit(x.items[i]?.[1], y.items[i][1], path + "/" + i);
        for (let i = x.items.length - 1; i >= y.items.length; i--)
          change("remove", path + "/" + i, x.items[i][1]);
      } else {
        const before = new Map(x.items),
          after = new Map(y.items);
        for (const [k, v] of before) visit(v, after.get(k), path + "/" + pointerKey(k));
        for (const [k, v] of after)
          if (!before.has(k)) change("add", path + "/" + pointerKey(k), undefined, v);
      }
    }
    visit(a, b, "");
    return rows;
  }
  function patch(rows) {
    return list(
      rows.map((r) => {
        const items = [
          ["op", scalar("string", quote(r.op))],
          ["path", scalar("string", quote(r.path))],
        ];
        if (r.value) items.push(["value", r.value]);
        return group("object", items);
      }),
    );
  }
  function csv(n) {
    const rows = n.kind === "array" ? n.items.map((p) => p[1]) : [n];
    if (!rows.length || rows.some((r) => r.kind !== "object"))
      throw Error("Choose an object or an array of objects. Use the path field for nested rows.");
    const keys = [...new Set(rows.flatMap((r) => r.items.map(([k]) => k)))];
    if (!keys.length) throw Error("No columns found.");
    if (keys.length * rows.length > 200000)
      throw Error("This CSV would exceed 200,000 cells. Select a smaller array.");
    function cell(s, literal = false) {
      if (!literal && /^(?:\s*[=+@-]|[\t\r\n])/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    }
    const lines = [keys.map((k) => cell(k)).join(",")];
    for (const r of rows) {
      const row = new Map(r.items);
      lines.push(
        keys
          .map((k) => {
            const v = row.get(k);
            if (!v || v.kind === "null") return "";
            return v.kind === "string" ? cell(JSON.parse(v.raw)) : cell(format(v, ""), true);
          })
          .join(","),
      );
    }
    return lines.join("\r\n");
  }
  function typeScript(n) {
    function describe(v, d) {
      if (!v.items) return v.kind;
      if (v.kind === "array") {
        const types = new Set(v.items.map(([, item]) => describe(item, d)));
        return "Array<" + ([...types].join(" | ") || "unknown") + ">";
      }
      const gap = "  ".repeat(d);
      if (!v.items.length) return "Record<string, unknown>";
      return (
        "{\n" +
        entries(v, true)
          .map(([key, child]) => gap + "  " + quote(key) + ": " + describe(child, d + 1) + ";")
          .join("\n") +
        "\n" +
        gap +
        "}"
      );
    }
    return "export type Payload = " + describe(n, 0) + ";";
  }
  return { parse, format, at, pointerKey, entries, compare, patch, mask, csv, typeScript, bytes, limit };
})();
if (typeof module !== "undefined") module.exports = WorkbenchEngine;
