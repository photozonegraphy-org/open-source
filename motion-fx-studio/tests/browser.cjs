// Optional real-browser smoke test. Runs with a simulated input, never a physical camera.
// Usage from motion-fx-studio: node tests/browser.cjs http://127.0.0.1:8000/
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
async function check(p, url) {
  const errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  await p.goto(url);
  await p.waitForSelector("#effects button");
  const input = async (id, value) =>
    p.locator("#" + id).evaluate((e, v) => {
      e.value = v;
      e.dispatchEvent(new Event("input"));
    }, value);
  await input("scrub", 250);
  assert.equal(await p.locator("#time").innerText(), "1.00s");
  const results = new Set();
  for (const b of await p.locator("#effects button").all()) {
    await b.click();
    results.add(await p.locator("#stage").evaluate((c) => c.toDataURL().length));
  }
  assert.equal(results.size, 7);
  await p.click("#effects button:first-child");
  await p.click('[data-panel="matte"]');
  await p.selectOption("#back", "alpha");
  await input("scrub", 1000);
  assert(
    await p.locator("#stage").evaluate(
      (c) =>
        !c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height)
          .data.some((x) => x),
    ),
  );
  await input("scrub", 0);
  const center = () =>
    p.locator("#stage").evaluate((c) => c.getContext("2d").getImageData(640, 360, 1, 1).data[3]);
  assert.equal(await center(), 255);
  await p.click('[data-brush="erase"]');
  await p.locator("#stage").click();
  await p.uncheck("#maskView");
  assert.equal(await center(), 0);
  await p.click("#undo");
  assert.equal(await center(), 255);
  await p.click('[data-panel="output"]');
  const file = p.waitForEvent("download");
  await p.click("#png");
  assert.match((await file).suggestedFilename(), /\.png$/);
  await p.click("#record");
  await p.waitForSelector("#link[href]");
  const clip = await p.evaluate(async () => {
    const v = document.createElement("video");
    v.muted = true;
    v.src = document.querySelector("#link").href;
    v.playbackRate = 2;
    const end = new Promise((resolve, reject) => {
      v.onended = () => resolve([v.currentTime, v.videoWidth, v.videoHeight]);
      v.onerror = () => reject(Error(v.error.message));
      setTimeout(() => reject(Error("Playback timeout")), 10000);
    });
    await v.play();
    return end;
  });
  assert(clip[0] >= 3.7 && clip[0] < 4.8 && clip[1] === 1280 && clip[2] === 720);
  console.log("Video", clip);
  await p.click("#camera");
  await p.waitForFunction(() => document.querySelector("#input").readyState >= 2);
  await p.click("#plate");
  await p.waitForFunction(() => document.querySelector("#status").textContent.includes("scene saved"));
  await p.click("#stop");
  assert(await p.evaluate(() => !document.querySelector("video").srcObject));
  for (const width of [1440, 1024, 390, 320]) {
    await p.setViewportSize({ width, height: 850 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS seven effects, timeline, masking, undo, transparency, PNG, video playback, simulated camera, scene capture and viewport checks",
  );
}
(async () => {
  const url = new URL(process.argv[2]);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw Error("Use a loopback test server");
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  try {
    await check(await b.newPage(), url.href);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
