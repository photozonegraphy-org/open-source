// Load the 3D engine only when a player opens the hangar.
const launch = document.querySelector('#play');
let frame;
function route() {
  if (location.hash === '#hangar') {
    if (frame) return;
    frame = document.createElement('iframe');
    frame.title = 'AeroZone GunnerShip flight deck';
    frame.allow = 'fullscreen';
    frame.src = launch.href;
    document.body.append(frame);
    document.documentElement.style.overflow = 'hidden';
    frame.focus();
  } else if (frame) {
    frame.remove();
    frame = null;
    document.documentElement.style.overflow = '';
    launch.focus({ preventScroll: true });
  }
}
launch.onclick = (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  location.hash = 'hangar';
};
window.addEventListener('hashchange', route);
window.addEventListener('message', (e) => {
  if (
    frame &&
    e.source === frame.contentWindow &&
    e.origin === new URL(launch.href).origin &&
    e.data === 'aerozone:home'
  ) {
    history.replaceState(null, '', location.pathname + location.search);
    route();
  }
});
route();
