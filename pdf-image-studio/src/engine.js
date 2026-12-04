/*!
 * PhotoZone Graphy Open Source
 * Built for everyone. Open by design.
 *
 * An initiative by PhotoZone Graphy.
 *
 * Copyright (c) 2026 PhotoZone Graphy
 * SPDX-License-Identifier: MIT
 *
 * Website: https://photozonegraphy.com/
 * Open Source: https://opensource.photozonegraphy.com/
 * Repository: https://github.com/photozonegraphy-org/open-source
 */
// Browser API. No dependency on controller state or interface elements.
const vendor = new URL("../vendor/", import.meta.url);
let pdfLibrary;
const scripts = new Map();

function loadScript(file) {
  if (!scripts.has(file)) {
    scripts.set(file, new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL(file, vendor);
      script.onload = resolve;
      script.onerror = () => { scripts.delete(file); script.remove(); reject(new Error("Could not load " + file)); };
      document.head.append(script);
    }));
  }
  return scripts.get(file);
}

export async function openPdf(file, askPassword) {
  pdfLibrary ??= await import("../vendor/pdfjs/pdf.min.mjs");
  pdfLibrary.GlobalWorkerOptions.workerSrc = new URL("pdfjs/pdf.worker.min.mjs", vendor).href;
  const task = pdfLibrary.getDocument({
    data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false,
    cMapUrl: new URL("pdfjs/cmaps/", vendor).href, cMapPacked: true,
    standardFontDataUrl: new URL("pdfjs/standard_fonts/", vendor).href,
    wasmUrl: new URL("pdfjs/wasm/", vendor).href
  });
  let cancelled;
  const abort = new Promise((_, reject) => { cancelled = reject; });
  if (askPassword) task.onPassword = async (update, reason) => {
    try {
      const password = await askPassword(reason === pdfLibrary.PasswordResponses.INCORRECT_PASSWORD);
      if (password === null) throw new Error("Skipped password-protected PDF.");
      update(password);
    } catch (error) { cancelled(error); }
  };
  try { return await Promise.race([task.promise, abort]); }
  catch (error) { await task.destroy(); throw error; }
}

export function pageNumbers(text, total, capacity) {
  const selection = text.trim().toLowerCase();
  const parts = !selection || selection === "all" ? ["1-" + total] : selection.split(",");
  const pages = new Set();
  for (const part of parts) {
    const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(part.trim());
    if (!match) throw new Error("Enter page numbers or ranges such as 1-3, 7.");
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first || last > total) throw new Error("Page range must be between 1 and " + total + ".");
    for (let page = first; page <= last; page++) {
      pages.add(page);
      if (pages.size > capacity) throw new Error("Room for " + capacity + " more pages. Choose a smaller range.");
    }
  }
  return [...pages];
}

export function defaultEdits(config) {
  return {left:0, right:0, top:0, bottom:0, rotation:0, flip:false, gray:false, invert:false,
    edge:0, format:config.imageFormat, quality:config.quality};
}

export function geometry(item) {
  const e = item.edits;
  if (e.left + e.right >= 100 || e.top + e.bottom >= 100) throw new Error("Leave at least 1% of each dimension.");
  const cropW = Math.max(1, item.width * (100-e.left-e.right)/100);
  const cropH = Math.max(1, item.height * (100-e.top-e.bottom)/100);
  const scale = e.edge ? Math.min(1, e.edge/Math.max(cropW,cropH)) : 1;
  const swapped = e.rotation % 180 !== 0;
  return {cropW,cropH, width:Math.max(1,Math.round((swapped?cropH:cropW)*scale)),
    height:Math.max(1,Math.round((swapped?cropW:cropH)*scale))};
}

function surface(width,height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1,Math.round(width)); canvas.height = Math.max(1,Math.round(height));
  return canvas;
}
export function release(canvas) { canvas.width = canvas.height = 0; }

// pageProxy is deliberately acquired only for a render. The queue retains metadata.
export async function render(item, {previewEdge = 0, maxPixels = 16000000, white = false} = {}) {
  const e = item.edits, box = geometry(item);
  const scale = Math.min(1, previewEdge ? previewEdge/Math.max(box.width,box.height) : 1);
  const w = Math.max(1,Math.round(box.width*scale)), h = Math.max(1,Math.round(box.height*scale));
  if (w*h > maxPixels || Math.max(w,h)>16384) throw new Error("Reduce the longest edge or import the PDF at a lower resolution.");
  const out = surface(w,h);
  const ctx = out.getContext("2d", {willReadFrequently:e.gray || e.invert});
  let bitmap, raster;
  try {
    let source;
    if (item.doc) {
      const page = await item.doc.getPage(item.number);
      const view = page.getViewport({scale:item.dpi/72});
      const swap = e.rotation % 180 !== 0;
      const density = Math.min(1, Math.max((swap?h:w)/box.cropW,(swap?w:h)/box.cropH));
      const vp = page.getViewport({scale:view.scale*density});
      // Render only the crop rectangle. Clipping happens in page coordinates.
      raster = surface(box.cropW*density, box.cropH*density);
      await page.render({canvasContext:raster.getContext("2d"), viewport:vp,
        transform:[1,0,0,1,-vp.width*e.left/100,-vp.height*e.top/100]}).promise;
      source = raster;
    } else {
      bitmap = await createImageBitmap(item.file);
      source = bitmap;
    }
    ctx.save();
    ctx.translate(w/2,h/2);
    if (e.flip) ctx.scale(-1,1);
    ctx.rotate(e.rotation*Math.PI/180);
    const dw = e.rotation%180 ? h : w, dh = e.rotation%180 ? w : h;
    ctx.imageSmoothingQuality = "high";
    if (raster) ctx.drawImage(source,-dw/2,-dh/2,dw,dh);
    else ctx.drawImage(source,source.width*e.left/100,source.height*e.top/100,box.cropW,box.cropH,-dw/2,-dh/2,dw,dh);
    ctx.restore();
    if (e.gray || e.invert) {
      const pixels = ctx.getImageData(0,0,w,h), data = pixels.data;
      for (let i=0;i<data.length;i+=4) {
        if (e.gray) data[i]=data[i+1]=data[i+2]=Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
        if (e.invert) for (let c=0;c<3;c++) data[i+c]=255-data[i+c];
      }
      ctx.putImageData(pixels,0,0);
    }
    if (white) {ctx.globalCompositeOperation="destination-over";ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);}
    return out;
  } catch (error) { release(out); throw error; }
  finally { bitmap?.close(); if (raster) release(raster); }
}

export async function encode(item, maxPixels, format = item.edits.format) {
  const canvas = await render(item,{maxPixels,white:format==="image/jpeg"});
  try {
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,format,item.edits.quality/100));
    if (!blob || blob.type!==format) throw new Error("This browser cannot encode the requested image format.");
    return blob;
  } finally { release(canvas); }
}

export const extension = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
export function safeName(value) {
  const name = value.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").trim().slice(0,100).replace(/^[. ]+|[. ]+$/g,"") || "pages";
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name) ? "_"+name : name;
}

export async function batch(items, mode, config, progress = ()=>{}) {
  if (!items.length || !["pdf","zip"].includes(mode)) throw new Error("Choose pages and a batch output.");
  if (mode==="pdf") await loadScript("jspdf/jspdf.umd.min.js");
  else await loadScript("jszip/jszip.min.js");
  const zip = mode==="zip" ? new globalThis.JSZip() : null;
  let pdf, bytes=0;
  for (const [i,item] of items.entries()) {
    progress(i+1,items.length);
    const blob = await encode(item,config.maxPixels,zip ? item.edits.format : "image/jpeg");
    bytes+=blob.size;
    if (bytes>config.maxBatchBytes) throw new Error("Batch memory budget reached. Reduce quality, dimensions, or the number of pages.");
    const data = new Uint8Array(await blob.arrayBuffer());
    if (zip) zip.file(String(i+1).padStart(3,"0")+"-"+safeName(item.label)+"."+extension[blob.type],data);
    else {
      const {width,height}=geometry(item), points=72/(item.dpi || 96);
      const format=[width*points,height*points], orientation=width>height?"landscape":"portrait";
      if (Math.max(...format)>14400) throw new Error("PDF page exceeds the size limit. Reduce its longest edge.");
      if (!pdf) pdf=new globalThis.jspdf.jsPDF({unit:"pt",format,orientation});
      else pdf.addPage(format,orientation);
      pdf.addImage(data,"JPEG",0,0,...format);
    }
  }
  return zip ? await zip.generateAsync({type:"blob",compression:"STORE"}) : pdf.output("blob");
}
