"use strict";
async function readCamera(file, root) {
  const blob = URL.createObjectURL(
    new Blob(["import " + JSON.stringify(root + "image-converter/vendor/raw/worker.js")], {
      type: "text/javascript",
    }),
  );
  const worker = new Worker(blob, { type: "module" });
  function rpc(id, fn, args, transfer = []) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(Error("Camera decoder timed out"));
      }, 90000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.error) reject(Error(data.error));
        else resolve(data.out);
      };
      worker.onerror = () => {
        clearTimeout(timeout);
        reject(Error("LibRaw could not start"));
      };
      worker.postMessage({ id, fn, args }, transfer);
    });
  }
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    await rpc(
      1,
      "open",
      [
        buf,
        {
          useCameraWb: true,
          useAutoWb: false,
          noAutoBright: true,
          halfSize: false,
          outputBps: 8,
          outputColor: 1,
          bright: 1,
        },
      ],
      [buf.buffer],
    );
    const out = await rpc(2, "imageData", []);
    if (
      !out ||
      out.colors !== 3 ||
      out.bits !== 8 ||
      !out.data ||
      out.data.byteLength !== out.width * out.height * 3
    )
      throw Error("Unsupported RAW layout");
    if (out.width * out.height > 40000000 || Math.max(out.width, out.height) > 16000)
      throw Error("RAW limit is 40 MP and 16,000 pixels per side.");
    const src = new Uint8Array(out.data.buffer, out.data.byteOffset, out.width * out.height * 3);
    const rgba = new Uint8ClampedArray(out.width * out.height * 4);
    for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
      rgba[j] = src[i];
      rgba[j + 1] = src[i + 1];
      rgba[j + 2] = src[i + 2];
      rgba[j + 3] = 255;
    }
    return createImageBitmap(new ImageData(rgba, out.width, out.height));
  } finally {
    worker.terminate();
    URL.revokeObjectURL(blob);
  }
}
