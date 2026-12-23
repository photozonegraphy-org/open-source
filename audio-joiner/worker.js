importScripts("./engine.js?v=1");
const sources = new Map();
onmessage = ({ data }) => {
  const { id, clips, options, add, retain } = data;
  if (add) {
    sources.set(add.key, add.channels);
    return;
  }
  if (retain) {
    for (const key of sources.keys()) if (!retain.includes(key)) sources.delete(key);
    return;
  }
  try {
    const result = PhotoZoneJoin.render(clips, sources, options);
    postMessage({ id, ...result }, [result.buffer, result.peaks.buffer]);
  } catch (error) {
    postMessage({ id, error: error.message });
  }
};
