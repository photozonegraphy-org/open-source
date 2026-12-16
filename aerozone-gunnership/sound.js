// One listener and one mixer per tab. Downloads begin on the first play gesture.
let ctx, master, cabin;
const buffers = new Map(),
  loops = new Map();
const effects = {
  report: 'report',
  heavy: 'heavy',
  distant: 'distant',
  blast: 'explosionCrunch_002',
  bass: 'lowFrequency_explosion_001',
};
const beds = ['jet', 'rotor', 'prop', 'wind', 'steps', 'motor'];
let listener,
  side,
  voices = 0,
  lastBlast = -1;
function loopBuffer(raw) {
  // Overlap the end with the beginning to suppress clicks in field recordings.
  const n = Math.round(0.18 * raw.sampleRate),
    size = raw.length - n;
  const b = ctx.createBuffer(1, size, raw.sampleRate);
  const data = b.getChannelData(0),
    a = raw.getChannelData(0);
  data.set(a.subarray(n));
  for (let i = 0; i < n; i++) data[size - n + i] = a[size + i] * (1 - i / n) + a[i] * (i / n);
  let rms = 0;
  for (const value of data) rms += value * value;
  const gain = Math.min(10, 0.12 / Math.max(0.001, Math.sqrt(rms / data.length)));
  for (let j = 0; j < size; j++) data[j] *= gain;
  return b;
}
async function load(name) {
  const loop = beds.includes(name);
  const f = loop ? name + '.wav' : effects[name] + '.ogg';
  try {
    const response = await fetch(new URL('./assets/' + f, import.meta.url));
    if (!response.ok) throw Error(f);
    const b = await ctx.decodeAudioData(await response.arrayBuffer());
    if (!loop) {
      buffers.set(name, b);
      return;
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = loopBuffer(b);
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(cabin);
    source.start();
    loops.set(name, { source, gain });
  } catch (e) {
    console.warn('Audio clip unavailable', f);
  }
}
export function volume(value) {
  if (master) {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(value / 100, ctx.currentTime, 0.018);
  }
}
export function startAudio(value) {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    cabin = ctx.createBiquadFilter();
    cabin.type = 'lowpass';
    cabin.connect(master).connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    for (const n of [...beds, ...Object.keys(effects)]) load(n);
  }
  volume(value);
  ctx.resume().catch(() => {});
}
export function mix(s, cam) {
  if (!ctx) return;
  const now = ctx.currentTime,
    ground = s.view === 2;
  const rpm = Math.abs(s.speed) / s.spec.speed;
  listener = s.view === 0 ? s.pan : cam.position;
  side = cam.matrixWorld.elements;
  cabin.frequency.setTargetAtTime(ground ? 16500 : s.view === 0 ? 3400 : 1500, now, 0.15);
  const engine = ['prop', 'rotor'][s.o.plane] || 'jet';
  const nearby = ground && s.enemies.some((u) => u.kind !== 'Scout' && u.p.distanceTo(listener) < 75);
  for (const [name, { source, gain }] of loops) {
    const level =
      name === engine
        ? ground
          ? 0.09
          : 0.88
        : name === 'wind'
          ? ground
            ? 0.32
            : 0.18 + rpm * 0.14
          : name === 'steps'
            ? ground && s.walking
              ? 0.89
              : 0
            : name === 'motor' && nearby
              ? 0.64
              : 0;
    gain.gain.setTargetAtTime(level, now, name === 'steps' ? 0.055 : 0.22);
    source.playbackRate.setTargetAtTime(
      name === engine ? 0.74 + rpm * 0.29 : name === 'steps' && s.walking ? s.walking : 1,
      now,
      0.15,
    );
  }
}
export function tone(name, level, p) {
  if (!ctx || voices > 22) return;
  const t = ctx.currentTime,
    g = ctx.createGain();
  if (typeof name === 'number') {
    const voice = ctx.createOscillator();
    voice.frequency.value = name;
    g.gain.value = 0.13;
    g.gain.exponentialRampToValueAtTime(0.0001, t + level);
    voice.connect(g).connect(master);
    voice.start();
    voice.stop(t + level);
    return;
  }
  if (name === 'blast') {
    if (t - lastBlast < 0.064) return;
    lastBlast = t;
    tone('bass', level * 0.8, p);
  }
  const b = buffers.get(name);
  if (!b) return;
  const source = ctx.createBufferSource();
  source.buffer = b;
  source.playbackRate.value = 0.91 + Math.random() * 0.17;
  g.gain.value = level * (name === 'report' ? 0.84 : 1.35);
  source.connect(g);
  if (p && listener && ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.tanh(((p.x - listener.x) * side[0] + (p.z - listener.z) * side[2]) / 80);
    g.connect(pan).connect(master);
  } else g.connect(master);
  voices++;
  source.onended = () => voices--;
  source.start();
}
