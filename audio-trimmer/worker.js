importScripts("./engine.js?v=1");
let source, analysis;
self.onmessage = ({ data: { id, channels, example, options, dry } }) => {
  try {
    if (!options) {
      const next = example ? PhotoZoneAudio.example() : channels;
      analysis = PhotoZoneAudio.analyze(next);
      source = next;
      self.postMessage({ id, analysis });
    } else {
      const edit = PhotoZoneAudio.plan(analysis, dry ? { ...options, shorten: false } : options);
      const audio = PhotoZoneAudio.render(source, edit, dry ? {} : options);
      self.postMessage({ id, ...audio }, [audio.buffer]);
    }
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
