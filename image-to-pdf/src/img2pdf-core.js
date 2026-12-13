'use strict';

(function (root) {
    const formats = {
        a4: [210, 297],
        letter: [216, 279],
        legal: [216, 356],
        a3: [297, 420],
        a5: [148, 210],
        a6: [105, 148],
        photo: [101.6, 152.4],
        portrait: [127, 177.8],
        square: [210, 210],
    };

    function pageLayout(
        width,
        height,
        { size = 'fit', orientation = 'portrait', margin = 0, dpi = 96, customWidth, customHeight } = {},
    ) {
        if (![width, height].every((value) => Number.isFinite(value) && value > 0)) {
            throw new RangeError('Image dimensions must be positive.');
        }
        if (!['portrait', 'landscape', 'auto'].includes(orientation)) throw new RangeError('Unknown orientation.');
        if (!Number.isFinite(dpi) || dpi < 36 || dpi > 1200) throw new RangeError('Enter 36–1200 DPI.');
        let pageWidth = (width * 25.4) / dpi;
        let pageHeight = (height * 25.4) / dpi;
        if (size !== 'fit') {
            if (size === 'custom') {
                if (![customWidth, customHeight].every((n) => Number.isFinite(n) && n >= 10))
                    throw new RangeError('Enter paper dimensions of at least 10 mm.');
                pageWidth = Math.min(customWidth, customHeight);
                pageHeight = Math.max(customWidth, customHeight);
            } else {
                if (!Object.hasOwn(formats, size)) throw new RangeError('Unknown page size.');
                [pageWidth, pageHeight] = formats[size];
            }
            if (orientation === 'landscape' || (orientation === 'auto' && width > height))
                [pageWidth, pageHeight] = [pageHeight, pageWidth];
        }
        if (Math.max(pageWidth, pageHeight) > 5080)
            throw new RangeError('Page exceeds the PDF size limit. Select a paper size.');
        if (!Number.isFinite(margin) || margin < 0 || margin * 2 >= Math.min(pageWidth, pageHeight)) {
            throw new RangeError('Reduce the margin to leave room for the image.');
        }
        const scale = Math.min((pageWidth - 2 * margin) / width, (pageHeight - 2 * margin) / height);
        return {
            pageWidth,
            pageHeight,
            width: width * scale,
            height: height * scale,
            x: (pageWidth - width * scale) / 2,
            y: (pageHeight - height * scale) / 2,
        };
    }

    // The preview and PDF use the same measurements in millimetres.
    function sheetLayout(items, options = {}) {
        const count = options.perSheet ?? 1;
        if (![1, 2, 4, 6, 9].includes(count) || !items.length || items.length > count)
            throw new RangeError('Invalid sheet layout.');
        const paper = { ...options };
        if (count > 1 && (!paper.size || paper.size === 'fit')) paper.size = 'a4';
        const first = items[0].canvas;
        const { pageWidth, pageHeight } = pageLayout(first.width, first.height, paper);
        const landscape = pageWidth > pageHeight;
        const columns = landscape ? Math.ceil(Math.sqrt(count)) : Math.floor(Math.sqrt(count));
        const rows = count / columns;
        const margin = options.margin ?? 0;
        const gap = count === 1 ? 0 : (options.gap ?? 4);
        if (!Number.isFinite(gap) || gap < 0) throw new RangeError('Enter a positive gap or zero.');
        const footer = options.numbers ? 9 : 0;
        const cellWidth = (pageWidth - 2 * margin - gap * (columns - 1)) / columns;
        const cellHeight = (pageHeight - 2 * margin - footer - gap * (rows - 1)) / rows;
        if (cellWidth <= 0 || cellHeight <= 0)
            throw new RangeError('Reduce the margins or spacing, or select larger paper.');
        const boxes = items.map(({ canvas }, index) => {
            const scale = Math.min(cellWidth / canvas.width, cellHeight / canvas.height);
            const width = canvas.width * scale,
                height = canvas.height * scale;
            const x = margin + (index % columns) * (cellWidth + gap) + (cellWidth - width) / 2;
            const y = margin + Math.floor(index / columns) * (cellHeight + gap) + (cellHeight - height) / 2;
            return { x, y, width, height };
        });
        return { pageWidth, pageHeight, boxes };
    }

    function footerColor(background) {
        const [r, g, b] = background
            .slice(1)
            .match(/../g)
            .map((part) => parseInt(part, 16));
        return r * 0.299 + g * 0.587 + b * 0.114 > 145 ? '#17212b' : '#ffffff';
    }

    function createPdf(items, options = {}) {
        if (!Array.isArray(items) || !items.length) throw new TypeError('Supply at least one image.');
        const { quality = 0.9, background = '#ffffff' } = options;
        if (!Number.isFinite(quality) || quality < 0 || quality > 1)
            throw new RangeError('Quality must be between 0 and 1.');
        if (!/^#[a-f0-9]{6}$/i.test(background)) throw new TypeError('Use a six-digit hex background color.');
        const count = options.perSheet ?? 1;
        let pdf;
        for (let start = 0; start < items.length; start += count) {
            const group = items.slice(start, start + count);
            const sheet = sheetLayout(group, options);
            const format = [sheet.pageWidth, sheet.pageHeight];
            const direction = sheet.pageWidth > sheet.pageHeight ? 'landscape' : 'portrait';
            if (pdf) pdf.addPage(format, direction);
            else pdf = new root.jspdf.jsPDF({ format, orientation: direction, unit: 'mm' });
            pdf.setFillColor(background);
            pdf.rect(0, 0, ...format, 'F');
            for (const [offset, { canvas }] of group.entries()) {
                const box = sheet.boxes[offset];
                const opaque = canvas.ownerDocument.createElement('canvas');
                opaque.width = canvas.width;
                opaque.height = canvas.height;
                const context = opaque.getContext('2d');
                context.fillStyle = background;
                context.fillRect(0, 0, opaque.width, opaque.height);
                context.drawImage(canvas, 0, 0);
                const lossless = options.encoding === 'png';
                pdf.addImage(
                    opaque.toDataURL(lossless ? 'image/png' : 'image/jpeg', quality),
                    lossless ? 'PNG' : 'JPEG',
                    box.x,
                    box.y,
                    box.width,
                    box.height,
                );
                opaque.width = opaque.height = 0;
                if (options.border) {
                    pdf.setDrawColor(options.border);
                    pdf.setLineWidth(0.35);
                    pdf.rect(box.x, box.y, box.width, box.height);
                }
                options.onProgress?.(Math.round(((start + offset + 1) / items.length) * 100));
            }
            if (options.numbers) {
                pdf.setFontSize(10);
                pdf.setTextColor(footerColor(background));
                pdf.text(
                    start / count + 1 + ' / ' + Math.ceil(items.length / count),
                    sheet.pageWidth / 2,
                    sheet.pageHeight - 3,
                    { align: 'center' },
                );
            }
        }
        pdf.setProperties({
            title: options.title || '',
            author: options.author || '',
            subject: options.subject || '',
        });
        return pdf.output('blob');
    }

    async function createZip(items, options = {}) {
        if (!Array.isArray(items) || !items.length) throw new TypeError('Supply at least one image.');
        const zip = new root.JSZip();
        const used = new Set();
        for (const [index, item] of items.entries()) {
            const base =
                (item.name || '')
                    .replace(/\.[^.]+$/, '')
                    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
                    .replace(/^[. ]+|[. ]+$/g, '') || 'image';
            let name = base + '.pdf';
            let suffix = 2;
            while (used.has(name.toLowerCase())) name = base + '-' + suffix++ + '.pdf';
            used.add(name.toLowerCase());
            const pdf = createPdf([item], { ...options, perSheet: 1, onProgress: undefined });
            zip.file(name, await pdf.arrayBuffer());
            options.onProgress?.(Math.round(((index + 1) / items.length) * 90));
        }
        const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
        options.onProgress?.(100);
        return blob;
    }
    const api = { pageLayout, sheetLayout, footerColor, createPdf, createZip };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.PhotoZonePDF = api;
})(globalThis);
