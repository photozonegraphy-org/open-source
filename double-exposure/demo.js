"use strict";
// Two procedural exposures so the example also works offline.
function exposureExample() {
  const w = 1800,
    h = 1250;
  function make() {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  const base = make(),
    over = make(),
    b = base.getContext("2d"),
    g = over.getContext("2d");
  const sky = b.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, "#dedfd9");
  sky.addColorStop(0.6, "#fbfbfa");
  sky.addColorStop(1, "#d8e8ed");
  b.fillStyle = sky;
  b.fillRect(0, 0, w, h);
  const profile = new Path2D(
    "M140 1250 Q234 1163 515 1056 Q641 1010 626 870 C584 824 545 737 521 677 C355 675 329 479 442 418 C375 288 506 153 610 160 C819 -2 1218 102 1222 395 Q1224 426 1212 462 Q1207 481 1219 504 L1292 605 Q1303 624 1281 635 L1232 647 Q1219 658 1238 681 Q1242 696 1207 704 Q1239 716 1228 735 Q1203 755 1217 790 C1246 912 1107 847 1032 848 C978 852 962 1025 1002 1070 Q1248 1151 1345 1250 Z",
  );
  b.fillStyle = "#091725";
  b.fill(profile);
  b.fillStyle = "#132a40";
  b.fill(new Path2D("M1214 484 Q1145 469 1087 497 L1188 483 L1246 465 L1209 494Z"));
  let r = 1214;
  const random = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  b.lineWidth = 1.8;
  for (let i = 0; i < 45; i++) {
    b.strokeStyle = "rgba(20,40,62,.33)";
    b.beginPath();
    b.moveTo(645, 190);
    b.bezierCurveTo(555, 58 + random() * 125, 300 + random() * 116, 319, 486, 476);
    b.stroke();
  }
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [k, col] of [
    [0, "#163650"],
    [0.19, "#447992"],
    [0.38, "#f09c72"],
    [0.48, "#ffd897"],
    [0.74, "#67928b"],
    [1, "#0d2b42"],
  ])
    grad.addColorStop(k, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = "rgba(255,255,255," + random() * 0.73 + ")";
    g.fillRect(random() * w, random() * 320, random() * 4, 2);
  }
  g.fillStyle = "#fff3c0";
  g.beginPath();
  g.arc(920, 426, 104, 0, 2 * Math.PI);
  g.fill();
  for (let i = 0; i < 8; i++) {
    const x = 673 + random() * 178,
      y = 247 + random() * 128,
      z = 0.4 + random() * 0.58;
    g.save();
    g.translate(x, y);
    g.scale(z, z);
    g.fillStyle = "#09253b";
    g.fill(new Path2D("M-29 -11 Q-4 -7 0 0 Q14 -12 28 -14 Q10 -6 1 7 Q-7 -3 -29 -11"));
    g.restore();
  }
  const layers = ["#bc7570", "#815669", "#594967", "#344367", "#173b53", "#0c283f", "#061928"];
  layers.forEach((col, i) => {
    g.beginPath();
    g.moveTo(0, h);
    let drift = 0;
    for (let x = 0; x <= w; x += 2) {
      drift = drift * 0.963 + random() * 10 - 5;
      const y = 537 + i * 94 + Math.sin(x / 144 + i * 5.6) * 61 + Math.cos(x / 81 + i) * 32 + drift;
      g.lineTo(x, y);
      if (i > 2 && random() < 0.35) {
        const size = (random() * 0.77 + 0.23) * (i - 2) * 37;
        for (let j = 1; j <= 9; j++) {
          const a = j * size * 0.019,
            v = y - (size * j) / 10;
          g.lineTo(x - (a * (10 - j)) / j, v);
          g.lineTo(x, v - size * 0.13);
        }
        g.lineTo(x, y);
      }
    }
    g.lineTo(w, h);
    g.fillStyle = col;
    g.fill();
  });
  return [base, over];
}
