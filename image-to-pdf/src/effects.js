// Render the same colour adjustments on the preview and on full-resolution exports.
const looks = {
    original: 'Original colour',
    gray: 'Grayscale',
    mono: 'Black and white',
    sepia: 'Sepia',
    document: 'Clean scan',
    vivid: 'Vivid',
    muted: 'Matte film',
    warm: 'Golden hour',
    cool: 'Cool daylight',
    noir: 'Noir',
    cyanotype: 'Cyanotype',
    faded: 'Faded print',
    pastel: 'Pastel',
    poster: 'Posterize',
    split: 'Teal shadows',
};

function applyEffects(context, width, height, settings) {
    const { filter, brightness, contrast, saturation, warmth, vignette, strength, invert, threshold } = settings;
    if (
        filter === 'original' &&
        brightness === 1 &&
        contrast === 1 &&
        saturation === 1 &&
        !warmth &&
        !vignette &&
        !invert
    )
        return;
    const adjust = (value) => ((invert ? 255 - value : value) * brightness - 128) * contrast + 128;
    for (let row = 0; row < height; row += 128) {
        const strip = context.getImageData(0, row, width, Math.min(128, height - row));
        const pixels = strip.data;
        for (let i = 0; i < pixels.length; i += 4) {
            const red = pixels[i],
                green = pixels[i + 1],
                blue = pixels[i + 2];
            const y = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
            let r = red,
                g = green,
                b = blue;
            switch (filter) {
                case 'gray':
                    r = g = b = y;
                    break;
                case 'mono':
                    r = g = b = y >= threshold ? 255 : 0;
                    break;
                case 'sepia':
                    r = 0.393 * red + 0.769 * green + 0.189 * blue;
                    g = 0.349 * red + 0.686 * green + 0.168 * blue;
                    b = 0.272 * red + 0.534 * green + 0.131 * blue;
                    break;
                case 'document':
                    r = g = b = (y - threshold) * 2.4 + 155;
                    break;
                case 'vivid':
                    r += (red - y) * 0.55;
                    g += (green - y) * 0.55;
                    b += (blue - y) * 0.55;
                    break;
                case 'muted':
                    r = red * 0.65 + y * 0.18 + 29;
                    g = green * 0.68 + y * 0.18 + 22;
                    b = blue * 0.66 + y * 0.18 + 26;
                    break;
                case 'warm':
                    r = red * 1.08 + 12;
                    g += 4;
                    b *= 0.82;
                    break;
                case 'cool':
                    r *= 0.88;
                    g *= 1.02;
                    b = blue * 1.09 + 9;
                    break;
                case 'noir':
                    r = g = b = (y - 128) * 1.55 + 115;
                    break;
                case 'cyanotype':
                    r = y * 0.93;
                    g = y * 0.88 + 27;
                    b = y * 0.72 + 68;
                    break;
                case 'faded':
                    r = red * 0.8 + 50;
                    g = green * 0.77 + 43;
                    b = blue * 0.73 + 43;
                    break;
                case 'pastel':
                    r = red * 0.55 + y * 0.16 + 74;
                    g = green * 0.55 + y * 0.16 + 74;
                    b = blue * 0.55 + y * 0.16 + 74;
                    break;
                case 'poster':
                    r = Math.round(red / 51) * 51;
                    g = Math.round(green / 51) * 51;
                    b = Math.round(blue / 51) * 51;
                    break;
                case 'split':
                    r += (y - 128) * 0.23;
                    g += (255 - y) * 0.08;
                    b += (128 - y) * 0.24;
                    break;
            }
            r = red + (r - red) * strength;
            g = green + (g - green) * strength;
            b = blue + (b - blue) * strength;
            const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            let light = 1;
            if (vignette) {
                const dx = (((i / 4) % width) + 0.5) / width - 0.5;
                const dy = (row + Math.floor(i / 4 / width) + 0.5) / height - 0.5;
                light -= vignette * 2 * (dx * dx + dy * dy);
            }
            pixels[i] = adjust(luma + (r - luma) * saturation + warmth) * light;
            pixels[i + 1] = adjust(luma + (g - luma) * saturation) * light;
            pixels[i + 2] = adjust(luma + (b - luma) * saturation - warmth) * light;
        }
        context.putImageData(strip, 0, row);
    }
}
