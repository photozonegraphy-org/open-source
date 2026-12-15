/* Classic worker isolates synchronous MediaPipe video inference from the preview. */
self.exports = {};
importScripts("vendor/vision_bundle.js");
const { FilesetResolver, HandLandmarker, ImageSegmenter } = self.exports;
const specs = {
  subject: [
    "image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite",
    "191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b",
  ],
  hands: [
    "hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
  ],
};
let segmenter, detector, fileset;
async function weights(name) {
  const [path, sha] = specs[name];
  const url = "https://storage.googleapis.com/mediapipe-models/" + path;
  const cache = await self.caches?.open("pz-motion-models-v1").catch(() => null);
  for (let i = 0; i < 2; i++) {
    const res =
      i === 0 ? await cache?.match(url) : await fetch(url, { credentials: "omit", cache: "reload" });
    if (!res?.ok) continue;
    const bytes = await res.arrayBuffer();
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    if (digest !== sha) continue;
    if (i === 1) await cache?.put(url, new Response(bytes)).catch(() => {});
    return new Uint8Array(bytes);
  }
  throw Error("Unable to verify " + name + " download.");
}
async function load(wantHands) {
  fileset ||= await FilesetResolver.forVisionTasks(new URL("vendor", self.location.href).href);
  if (!segmenter)
    segmenter = await ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: await weights("subject") },
      runningMode: "VIDEO",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  if (wantHands && !detector)
    detector = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: await weights("hands") },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
}
self.onmessage = async ({ data: { init, hands, frame, stamp, id } }) => {
  try {
    if (init) {
      await load(hands);
      postMessage({ ready: true, hands: !!detector });
      return;
    }
    let mask;
    segmenter.segmentForVideo(frame, stamp, (result) => {
      const maps = result.confidenceMasks;
      const pixels = maps[maps.length - 1].getAsFloat32Array();
      mask = Uint8ClampedArray.from(pixels, (n) => Math.round(n * 255));
    });
    const points = hands && detector ? detector.detectForVideo(frame, stamp).landmarks : [];
    postMessage({ mask, points, id, width: frame.width, height: frame.height }, [mask.buffer]);
  } catch (err) {
    postMessage({ error: err.message || String(err), id });
  } finally {
    frame?.close();
  }
};
