'use strict';

(function (root) {
    const formats = { a4: [210, 297], letter: [216, 279], legal: [216, 356], a3: [297, 420] };

    function pageLayout(width, height, { size = 'fit', orientation = 'portrait', margin = 0 } = {}) {
        if (![width, height].every(value => Number.isFinite(value) && value > 0)) {
            throw new RangeError('Image dimensions must be positive.');
        }
        if (!['portrait', 'landscape'].includes(orientation)) throw new RangeError('Unknown orientation.');
        let pageWidth = width * 25.4 / 96;
        let pageHeight = height * 25.4 / 96;
        if (size !== 'fit') {
            if (!Object.hasOwn(formats, size)) throw new RangeError('Unknown page size.');
            [pageWidth, pageHeight] = formats[size];
            if (orientation === 'landscape') [pageWidth, pageHeight] = [pageHeight, pageWidth];
        }
        if (Math.max(pageWidth, pageHeight) > 5080) throw new RangeError('Page exceeds the PDF size limit. Select a paper size.');
        if (!Number.isFinite(margin) || margin < 0 || margin * 2 >= Math.min(pageWidth, pageHeight)) {
            throw new RangeError('Reduce the margin to leave room for the image.');
        }
        const scale = Math.min((pageWidth - 2 * margin) / width, (pageHeight - 2 * margin) / height);
        return { pageWidth, pageHeight, width: width * scale, height: height * scale,
            x: (pageWidth - width * scale) / 2, y: (pageHeight - height * scale) / 2 };
    }

    function createPdf(items, options = {}) {
        if (!Array.isArray(items) || !items.length) throw new TypeError('Supply at least one image.');
        const { quality = 0.9, background = '#ffffff' } = options;
        if (!Number.isFinite(quality) || quality < 0 || quality > 1) throw new RangeError('Quality must be between 0 and 1.');
        if (!/^#[a-f0-9]{6}$/i.test(background)) throw new TypeError('Use a six-digit hex background color.');
        let pdf;
        for (const [index, {canvas}] of items.entries()) {
            const box = pageLayout(canvas.width, canvas.height, options);
            const format = [box.pageWidth, box.pageHeight];
            const direction = box.pageWidth > box.pageHeight ? 'landscape' : 'portrait';
            if (pdf) pdf.addPage(format, direction);
            else pdf = new root.jspdf.jsPDF({ format, orientation: direction, unit: 'mm' });
            pdf.setFillColor(background);
            pdf.rect(0, 0, ...format, 'F');
            const opaque = canvas.ownerDocument.createElement('canvas');
            opaque.width = canvas.width;
            opaque.height = canvas.height;
            const context = opaque.getContext('2d');
            context.fillStyle = background;
            context.fillRect(0, 0, opaque.width, opaque.height);
            context.drawImage(canvas, 0, 0);
            const lossless = options.encoding === 'png';
            pdf.addImage(opaque.toDataURL(lossless ? 'image/png' : 'image/jpeg', quality), lossless ? 'PNG' : 'JPEG', box.x, box.y, box.width, box.height);
            opaque.width = opaque.height = 0;
            options.onProgress?.(Math.round((index + 1) / items.length * 100));
        }
        return pdf.output('blob');
    }

    async function createZip(items, options = {}) {
        if (!Array.isArray(items) || !items.length) throw new TypeError('Supply at least one image.');
        const zip = new root.JSZip();
        const used = new Set();
        for (const [index, item] of items.entries()) {
            const base = (item.name || '').replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^[. ]+|[. ]+$/g, '') || 'image';
            let name = base + '.pdf';
            let suffix = 2;
            while (used.has(name.toLowerCase())) name = base + '-' + suffix++ + '.pdf';
            used.add(name.toLowerCase());
            const pdf = createPdf([item], { ...options, onProgress: undefined });
            zip.file(name, await pdf.arrayBuffer());
            options.onProgress?.(Math.round((index + 1) / items.length * 90));
        }
        const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
        options.onProgress?.(100);
        return blob;
    }
    const api = { pageLayout, createPdf, createZip };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PhotoZonePDF = api;
})(globalThis);
