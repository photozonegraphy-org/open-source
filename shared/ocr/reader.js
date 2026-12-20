"use strict";
// Adapter for the bundled Tesseract.js 6.0.1 worker protocol.
// A single worker is kept warm. Switching weight sets or languages releases it.
class PhotoZoneReader {
  constructor(base, progress = () => {}) {
    this.base = new URL("./", base).href;
    this.progress = progress;
    this.id = 0;
  }
  release() {
    this.worker?.terminate();
    this.worker = null;
    this.key = "";
    this.reject?.(new Error("Recognition canceled."));
  }
  job(action, payload, transfer = []) {
    const w = this.worker,
      jobId = String(++this.id);
    if (!w) return Promise.reject(Error("Recognition stopped."));
    if (this.reject) return Promise.reject(Error("Recognition already running."));
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => fail(Error("Recognition timed out. Try a smaller crop or Fast.")),
        180000,
      );
      const done = () => {
        clearTimeout(timeout);
        this.reject = null;
        w.onmessage = w.onerror = null;
      };
      const fail = (e) => {
        done();
        reject(e);
      };
      this.reject = fail;
      w.onerror = () =>
        fail(Error("Could not load the local OCR worker. Check the connection and browser settings."));
      w.onmessage = ({ data: m }) => {
        if (m.jobId !== jobId) return;
        if (m.status === "progress") {
          this.progress(m.data.status, m.data.progress);
          return;
        }
        if (m.status === "reject") {
          fail(Error("OCR failed during " + action + ". Check the model files or use a smaller crop."));
          return;
        }
        done();
        resolve(m.data);
      };
      try {
        w.postMessage({ workerId: "photozone", jobId, action, payload }, transfer);
      } catch (e) {
        fail(e);
      }
    });
  }
  async prepare(tier, languages) {
    const langs = languages.join("+"),
      key = tier + "/" + langs;
    if (this.worker && key === this.key) return;
    this.release();
    if (
      !["fast", "best"].includes(tier) ||
      !languages.length ||
      languages.length > 2 ||
      languages.some((s) => !/^[a-z]{3}(_sim)?$/.test(s))
    )
      throw Error("Choose a model and one or two languages.");
    const path = this.base + "vendor/";
    const blob = URL.createObjectURL(
      new Blob(["importScripts(" + JSON.stringify(path + "worker.min.js") + ")"], {
        type: "text/javascript",
      }),
    );
    try {
      this.worker = new Worker(blob);
    } finally {
      URL.revokeObjectURL(blob);
    }
    try {
      await this.job("load", { options: { corePath: path, lstmOnly: true, logging: false } });
      // Browser HTTP caching uses the full URL. No shared IndexedDB key between Fast and Best.
      await this.job("loadLanguage", {
        langs,
        options: { langPath: this.base + "models/" + tier, cacheMethod: "none", lstmOnly: true, gzip: true },
      });
      await this.job("initialize", { langs, oem: 1, config: {} });
      this.key = key;
    } catch (e) {
      this.release();
      throw e;
    }
  }
  async read(canvas, psm = "3", dpi = 300) {
    const active = this.worker;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw Error("Could not prepare the image.");
    const image = new Uint8Array(await blob.arrayBuffer());
    if (!active || this.worker !== active) throw Error("Recognition stopped.");
    await this.job("setParameters", {
      params: {
        tessedit_pageseg_mode: String(psm),
        user_defined_dpi: String(Math.round(dpi)),
        preserve_interword_spaces: "0",
      },
    });
    const data = await this.job("recognize", { image, options: {}, output: { text: true, blocks: true } }, [
      image.buffer,
    ]);
    const words = [];
    for (const block of data.blocks || [])
      for (const paragraph of block.paragraphs || [])
        for (const line of paragraph.lines || [])
          for (const word of line.words || []) {
            const { x0, y0, x1, y1 } = word.bbox;
            words.push({
              text: word.text,
              confidence: Math.round(word.confidence),
              box: [x0 / canvas.width, y0 / canvas.height, x1 / canvas.width, y1 / canvas.height],
            });
          }
    return { text: (data.text || "").trim(), confidence: Math.round(data.confidence) || 0, words };
  }
}
