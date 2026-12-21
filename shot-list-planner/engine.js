"use strict";
const ShotPlan = (() => {
  const types = ["Wide", "Medium", "Close-up", "Detail", "Portrait", "Group", "Travel", "Break"];
  const presets = {
    "Portrait session": [
      [
        "Scout the light and test exposure",
        "Courtyard",
        10,
        "Wide",
        "35 mm",
        "Check backgrounds and highlights. Take a grey card frame before moving on.",
      ],
      [
        "Clean headshot",
        "Open shade",
        15,
        "Portrait",
        "85 mm",
        "Eyes to camera. Leave space for square and vertical crops.",
      ],
      [
        "Three-quarter portraits",
        "Open shade",
        10,
        "Medium",
        "50 mm",
        "Photograph both profiles with relaxed hands.",
      ],
      ["Walking sequence", "Arcade", 10, "Wide", "35 mm", "Give the subject room to move.", false],
      ["Change location", "Terrace", 5, "Travel"],
      ["Backlit profile", "Terrace", 15, "Close-up", "85 mm", "Keep the sun just outside the frame."],
      [
        "Environmental portrait",
        "Terrace",
        10,
        "Wide",
        "35 mm",
        "Include a horizontal option with space for copy.",
      ],
      [
        "Check focus and retake selects",
        "Terrace",
        5,
        "Portrait",
        "85 mm",
        "Zoom in to verify critical focus.",
      ],
    ],
    Wedding: [
      ["Venue exterior", "Entrance", 10, "Wide"],
      ["Invitations and rings", "Suite", 15, "Detail", "Macro"],
      ["Getting ready", "Suite", 20, "Medium"],
      ["First look", "Garden", 15, "Portrait"],
      ["Move to ceremony", "Chapel", 10, "Travel"],
      ["Processional", "Aisle", 10, "Wide"],
      ["Vows and ring exchange", "Chapel", 25, "Close-up"],
      ["Kiss and recessional", "Aisle", 10, "Medium"],
      ["Family combinations", "Steps", 25, "Group", "", "Assign a helper to gather the next group."],
      ["Couple portraits", "Garden", 20, "Portrait"],
      ["Room before guests arrive", "Reception", 10, "Wide"],
      ["First dance", "Dance floor", 10, "Medium"],
    ],
    "Product catalog": [
      ["Lighting and color reference", "Tabletop", 10, "Wide"],
      ["Front hero on white", "Tabletop", 8, "Medium"],
      ["Left and right profiles", "Turntable", 10, "Medium"],
      ["Three-quarter angle", "Turntable", 5, "Medium"],
      ["Label and material detail", "Tabletop", 10, "Detail", "Macro"],
      ["Packaging and accessories", "Tabletop", 10, "Wide"],
      ["Product in use", "Lifestyle set", 20, "Portrait", "50 mm", "", false],
    ],
    "Real estate": [
      ["Front elevation", "Exterior", 10, "Wide"],
      ["Entry and sightlines", "Hallway", 5, "Wide"],
      ["Living room from two corners", "Lounge", 10, "Wide"],
      ["Kitchen and appliances", "Kitchen", 10, "Wide"],
      ["Primary bedroom", "Bedroom", 8, "Wide"],
      ["Bathroom and fixtures", "Bathroom", 6, "Medium"],
      ["Garden and patio", "Exterior", 8, "Wide"],
      ["Neighborhood details", "Street", 10, "Detail", "", "", false],
    ],
    "Event coverage": [
      ["Venue signage", "Entrance", 5, "Wide"],
      ["Sponsor details", "Lobby", 10, "Detail"],
      ["Arrivals and networking", "Lobby", 15, "Medium"],
      ["Opening remarks", "Stage", 10, "Portrait"],
      ["Audience reaction", "Auditorium", 10, "Medium"],
      ["Panel lineup", "Stage", 15, "Group"],
      ["Team photo", "Foyer", 10, "Group"],
    ],
    "Food and menu": [
      ["Light test and table styling", "Window", 10, "Wide"],
      ["Overhead spread", "Table", 15, "Wide"],
      ["Signature dish at 45 degrees", "Table", 10, "Medium"],
      ["Texture and garnish", "Table", 8, "Detail", "Macro"],
      ["Pour or steam sequence", "Counter", 10, "Close-up"],
      ["Chef at work", "Kitchen", 15, "Portrait", "", "", false],
    ],
    "Family session": [
      ["Full family portrait", "Garden", 10, "Group"],
      ["Parents with children", "Garden", 10, "Group"],
      ["Siblings together", "Lawn", 10, "Medium"],
      ["Individual portraits", "Lawn", 15, "Portrait"],
      ["Grandparents with children", "Bench", 10, "Group"],
      ["Walking and play", "Path", 10, "Wide", "", "", false],
    ],
    Landscape: [
      ["Scout viewpoint and tripod position", "Trailhead", 15, "Wide"],
      ["Walk to viewpoint", "Lookout", 15, "Travel"],
      ["Foreground and leading lines", "Lookout", 10, "Wide"],
      ["Telephoto layers", "Lookout", 10, "Detail", "", "", false],
      ["Sunset exposure brackets", "Lookout", 20, "Wide"],
      ["Blue hour long exposure", "Lookout", 20, "Wide"],
    ],
  };
  function shot(
    title = "",
    location = "",
    minutes = 10,
    type = "Medium",
    lens = "",
    notes = "",
    must = true,
  ) {
    return {
      title,
      location,
      minutes,
      type,
      lens,
      notes,
      must: must && !["Travel", "Break"].includes(type),
      done: false,
      ref: "",
    };
  }
  function plan(name = "") {
    return {
      version: 1,
      name,
      date: "",
      start: "16:00",
      crew: "",
      items: name ? presets[name].map((a) => shot(...a)) : [],
    };
  }
  const limits = { title: 110, location: 80, lens: 48, notes: 600 };
  function validate(raw) {
    function check(ok) {
      if (!ok) throw Error("Choose a valid Shot List Planner project.");
    }
    function str(v, len) {
      check(typeof v === "string" && v.length <= len && !/[\x00-\x08\x0b-\x1f\x7f]/.test(v));
      return v;
    }
    check(raw?.version === 1 && Array.isArray(raw.items) && raw.items.length <= 300);
    const p = plan();
    p.name = str(raw.name, 100);
    p.crew = str(raw.crew, 100);
    p.date = str(raw.date, 10);
    p.start = str(raw.start, 5);
    check(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.start));
    check(
      !p.date ||
        (/^\d{4}-\d\d-\d\d$/.test(p.date) &&
          !p.date.startsWith("0000") &&
          Number.isFinite(Date.parse(p.date)) &&
          new Date(p.date).toISOString().slice(0, 10) === p.date),
    );
    let size = 0;
    for (const s of raw.items) {
      check(s && types.includes(s.type) && Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes <= 720);
      check(typeof s.done === "boolean" && typeof s.must === "boolean");
      const v = shot();
      for (const k of Object.keys(limits)) v[k] = str(s[k], limits[k]);
      check(!/[\n\t]/.test(v.title + v.location + v.lens + p.crew + p.name));
      v.ref = str(s.ref, 80000);
      check(!v.ref || /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v.ref));
      size += v.ref.length;
      p.items.push({ ...v, type: s.type, done: s.done, must: s.must, minutes: s.minutes });
    }
    check(size <= 24000000);
    return p;
  }
  const pad = (n) => String(n).padStart(2, "0");
  function clock(n) {
    return (
      pad(Math.floor(n / 60) % 24) + ":" + pad(n % 60) + (n >= 1440 ? " +" + Math.floor(n / 1440) + "d" : "")
    );
  }
  function schedule(p) {
    const [h, m] = p.start.split(":").map(Number),
      begin = h * 60 + m;
    let t = begin,
      must = 0,
      left = 0,
      done = 0,
      remaining = 0;
    const rows = p.items.map((s, i) => {
      const start = clock(t);
      t += s.minutes;
      if (s.must) {
        must++;
        if (!s.done) left++;
      }
      if (s.done) done++;
      else remaining += s.minutes;
      return { ...s, i, start, end: clock(t) };
    });
    return { rows, must, left, done, remaining, end: clock(t), duration: t - begin };
  }
  function visible(rows, mode, query) {
    const words = query.trim().toLowerCase().split(/\s+/);
    return rows.filter((r) => {
      if (
        (mode === "done" && !r.done) ||
        (mode === "open" && r.done) ||
        (mode === "must" && (r.done || !r.must))
      )
        return false;
      const text = [r.title, r.location, r.lens, r.type, r.notes].join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }
  function csv(p) {
    const esc = (a) =>
      '"' + (/^[\s\uFEFF]*[=+@-]/.test(String(a)) ? "'" : "") + String(a).replace(/"/g, '""') + '"';
    return (
      "\uFEFF" +
      [
        [
          "Shoot",
          "Date",
          "Photographer",
          "Order",
          "Start",
          "End",
          "Minutes",
          "Shot",
          "Location",
          "Framing",
          "Lens",
          "Priority",
          "Status",
          "Notes",
        ],
        ...schedule(p).rows.map((r) => [
          p.name,
          p.date,
          p.crew,
          r.i + 1,
          r.start,
          r.end,
          r.minutes,
          r.title,
          r.location,
          r.type,
          r.lens,
          r.must ? "Must have" : "Standard",
          r.done ? "Done" : "Open",
          r.notes,
        ]),
      ]
        .map((row) => row.map(esc).join(","))
        .join("\r\n") +
      "\r\n"
    );
  }
  return { plan, shot, types, presets, validate, schedule, visible, csv, clock };
})();
if (typeof module !== "undefined") module.exports = ShotPlan;
