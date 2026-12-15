'use strict';
// The worklet is serialized into a Blob. Keep it independent of editor state.
function voiceGate() {
    class LocalGate extends AudioWorkletProcessor {
        constructor() {
            super();
            this.window = new Float32Array(Math.round(sampleRate / 50));
            this.offset = this.peak = this.clock = this.input = this.output = 0;
            this.highpass = Math.exp((-2 * Math.PI * 95) / sampleRate);
            this.pause = 170;
            this.level = 0.0012;
            this.floor = 0;
            this.history = [];
            this.lead = [];
            this.reset();
            this.port.onmessage = ({ data }) => {
                this.pause = data.pause;
                this.level = data.level;
            };
        }
        reset() {
            this.levels = [];
            this.frames = [];
            this.voiced = this.last = this.quiet = this.start = this.run = this.longest = 0;
        }
        process(inputs) {
            const mono = inputs[0]?.[0];
            if (!mono) return true;
            for (const x of mono) {
                this.output = this.highpass * (this.output + x - this.input);
                this.input = x;
                this.window[this.offset++] = this.output;
                if (this.offset === this.window.length) {
                    this.frame(this.window);
                    this.offset = 0;
                    this.window = new Float32Array(this.window.length);
                }
            }
            return true;
        }
        frame(samples) {
            let power = 0,
                crossings = 0,
                prior = 0;
            for (const x of samples) {
                power += x * x;
                if (prior * x < 0) crossings++;
                prior = x;
            }
            const rms = Math.sqrt(power / samples.length);
            this.peak = Math.max(this.peak, rms);
            this.history.push(rms);
            if (this.history.length > 150) this.history.shift();
            if (++this.clock % 8 === 0) {
                this.port.postMessage({ level: this.peak });
                this.peak = 0;
                // Lower decile avoids adapting to ordinary syllables. During speech,
                // let the threshold rise slowly unless the input is almost constant.
                const sorted = [...this.history].sort((a, b) => a - b);
                const base = sorted[Math.floor(sorted.length * 0.1)];
                const steady = sorted[Math.floor(sorted.length * 0.85)] < base * 1.55;
                if (this.history.length >= 32) {
                    const rate = steady ? 0.55 : base < this.floor ? 0.45 : this.frames.length ? 0.025 : 0.14;
                    this.floor += rate * (base - this.floor);
                }
            }
            const gate = Math.max(this.level, this.floor * (this.voiced >= 6 ? 1.75 : 2.6));
            const loud = rms > gate && crossings >= 2 && crossings / samples.length < 0.39;
            if (!this.frames.length) {
                this.lead.push(samples);
                if (this.lead.length > 20) this.lead.shift();
                if (!loud) return;
                this.frames = this.lead;
                this.lead = [];
                this.start = this.frames.length;
            } else this.frames.push(samples);
            this.levels.push(rms);
            if (loud) {
                this.voiced++;
                this.last = this.frames.length;
                this.quiet = 0;
                this.longest = Math.max(this.longest, ++this.run);
                if (this.voiced === 6) this.port.postMessage({ talk: true });
            } else {
                this.quiet++;
                this.run = 0;
            }
            const short = this.voiced < 6 && this.quiet > 18;
            if (short || this.quiet >= this.pause || this.frames.length >= 1250) {
                const count = Math.min(this.frames.length, this.last + 15);
                const span = this.last - this.start + 1;
                const power = this.levels.slice(0, span).sort((a, b) => a - b);
                const varied = power[Math.floor(span * 0.9)] > 1.18 * power[Math.floor(span * 0.1)];
                if (this.frames.length >= 1250) this.port.postMessage({ noisy: true });
                else if (
                    varied &&
                    this.voiced >= 7 &&
                    this.longest >= 3 &&
                    span >= 8 &&
                    this.voiced >= span * 0.08
                ) {
                    const audio = new Float32Array(count * samples.length);
                    for (let i = 0; i < count; i++) audio.set(this.frames[i], i * samples.length);
                    this.port.postMessage({ audio, rate: sampleRate }, [audio.buffer]);
                } else if (!short) this.port.postMessage({ quiet: true });
                this.lead = this.frames.slice(-Math.min(15, this.quiet || 1));
                this.reset();
            }
        }
    }
    registerProcessor('pz-gate', LocalGate);
}
function prepareSpeech(audio, rate) {
    if (!audio.length || !Number.isFinite(rate) || rate < 8000) return;
    // Low-pass before conversion to Whisper's 16 kHz input. Keep a little
    // silence on each end and derive gain from frames instead of single pops.
    const n = Math.floor((audio.length * 16000) / rate);
    const samples = new Float32Array(n + 3200);
    const cutoff = Math.min(0.46, 7200 / rate);
    const a = 1 - Math.exp(-2 * Math.PI * cutoff);
    let f = 0,
        g = 0,
        j = 0,
        sum = 0;
    const levels = [];
    for (let i = 0; i < n; i++) {
        const end = Math.min(audio.length, Math.ceil(((i + 1) * rate) / 16000));
        while (j < end) {
            f += a * (audio[j++] - f);
            g += a * (f - g);
        }
        samples[i + 1600] = g;
        sum += g * g;
        if (i % 320 === 319) {
            levels.push(Math.sqrt(sum / 320));
            sum = 0;
        }
    }
    levels.sort((a, b) => a - b);
    const strong = levels[Math.floor(levels.length * 0.95)] || 0;
    if (strong < 0.00022) return;
    const gain = Math.min(100, 0.155 / strong);
    for (let i = 1600; i < n + 1600; i++) samples[i] = Math.tanh(samples[i] * gain);
    return samples;
}
function speechCommand(text) {
    // Strip caption cues before any editor, planner, history or storage call.
    let s = String(text || '')
        .replace(/\[[^\]]{0,120}\]|\([^)]{0,120}\)|<\|[^|]*\|>|[♪♫]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[\s,.\-–—:]+|[,.!?]+$/g, '')
        .replace(
            /^(?:(?:um+|uh+|okay|ok|hey|please|photo\s*zone(?: ai)?|can you|could you|would you|i want you to|i need you to)[ ,]+)+/i,
            '',
        )
        .replace(/^(?:go ahead and |let'?s )/i, '');
    if (
        !s ||
        s.length > 600 ||
        /^(?:blank[ _-]?audio|music|silence|background noise|noise|inaudible|unintelligible|applause|no speech|footsteps?|thank you(?: for watching)?|thanks(?: for watching)?|you|bye|sighs?|clicking|coughing|laughter|door closes?)$/i.test(
            s,
        )
    )
        return '';
    if (/(.{4,30})(?:\s*\1){3,}/i.test(s)) return '';
    const numbers =
        'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
            ' ',
        );
    const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
    s = s
        .replace(/\b(?:cue|queue|q)[ .-]*(?:are|ar|r)\b(?:[ -]+coat\b)?/gi, 'QR')
        .replace(/\b(?:millimeters?|millimetres?|m m)\b/gi, 'mm')
        .replace(/\bcentimet(?:er|re)s?\b/gi, 'cm')
        .replace(/\b(?:degrees?|°)\b/gi, 'degrees')
        .replace(
            /\b(?:one hundred|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b(?=\s*(?:degrees|points?|pt|mm|cm|percent|pixels?|stars?|circles?|lines?|boxes|rectangles?|copies|triangles?|hexagons?)\b)/gi,
            (w) => {
                const [v, u] = w.toLowerCase().split(/[ -]/);
                return u === 'hundred'
                    ? 100
                    : numbers.includes(v)
                      ? numbers.indexOf(v)
                      : tens.indexOf(v) * 10 + Math.max(0, numbers.indexOf(u));
            },
        )
        .replace(/\b(\d+) point (\d+)\b/gi, '$1.$2')
        .replace(/\b(\d+) pixels?\b/gi, '$1 px')
        .replace(/\b(\d+) points?\b/gi, '$1 pt')
        .replace(
            /^(?:at|had|ad|and) (?=(?:a |an |the )?(?:red|green|blue|navy|gold|black|white|circle|straight|triangle|line|square|rectangle|hexagon|star|qr|shape)\b)/i,
            'add ',
        )
        .replace(
            /^(?:put|give me|insert|draw|create) (?:a |an )?(?!certificate\b)(?=(?:red|green|blue|navy|gold|black|white|circle|straight|triangle|line|square|rectangle|hexagon|star|qr|shape)\b)/i,
            'add ',
        )
        .replace(/^(?:make|create|design|give me) (?:a |an )?(certificate of )/i, 'make $1')
        .replace(/\b(?:top|upper) (?:write|ride)\b/gi, 'top right')
        .replace(/\b(?:bottom|lower) (?:write|ride)\b/gi, 'bottom right')
        .replace(/^un do\b/i, 'undo')
        .replace(/^re do\b/i, 'redo')
        .replace(
            /(?:[.,]\s*|\s+(?:and then|then) )(?=(?:change|set|add|make|move|remove|delete|rotate|select|group|align|insert|place|draw)\b)/gi,
            '; ',
        );
    return s;
}
