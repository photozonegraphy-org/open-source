"use strict";
// Keep the same drawing and disposal interface for both browser decoders.
window.PZPhotoInput = (() => {
  async function decode(source, ...crop) {
    if (typeof window.createImageBitmap === "function") {
      try {
        return await window.createImageBitmap(source, ...crop);
      } catch (e) {
        if (e.name === "AbortError") throw e;
      }
    }
    if (crop.length) {
      const [x, y, w, h] = crop,
        c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").drawImage(source, x, y, w, h, 0, 0, w, h);
      c.close = () => {
        c.width = c.height = 0;
      };
      return c;
    }
    const url = URL.createObjectURL(source),
      img = new Image();
    try {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () =>
          reject(Error("This browser could not read the image. Try exporting it as a JPEG or PNG."));
        img.src = url;
      });
      if (!img.naturalWidth || !img.naturalHeight) throw Error("This image has no readable pixels.");
      img.close = () => img.removeAttribute("src");
      return img;
    } finally {
      img.onload = img.onerror = null;
      URL.revokeObjectURL(url);
    }
  }
  return { decode };
})();
