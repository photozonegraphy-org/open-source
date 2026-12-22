/* Only accept a numeric panel height from the analyzer. */
(() => {
  const panel = document.getElementById("eh-frame");
  window.addEventListener("message", (e) => {
    if (
      e.source !== panel.contentWindow ||
      e.origin !== "https://opensource.photozonegraphy.com" ||
      e.data?.type !== "pz-header-size"
    )
      return;
    const height = e.data.height;
    if (!Number.isInteger(height) || height < 200 || height > 5000) return;
    panel.style.height = height + 2 + "px";
  });
  panel.src = "https://opensource.photozonegraphy.com/email-header-analyzer/panel.html?v=1";
})();
