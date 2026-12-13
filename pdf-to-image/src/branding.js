import settings from "../config.js";

const find = (id) => document.getElementById(id);
const root = document.documentElement;
const picker = find("layoutChoice");
const layouts = [...picker.options].map((option) => option.value);

function links(target, items) {
    for (const { label, href } of items) {
        const url = new URL(href, document.baseURI);
        if (!["https:", "http:"].includes(url.protocol)) continue;
        const link = document.createElement("a");
        link.textContent = label;
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        target.append(link);
    }
}

if (!document.querySelector("[data-hosted]")) {
    document.title = "PDF to Image | " + settings.name;
    find("brandName").textContent = settings.name;
    find("brandHome").href = settings.home;
    const logo = find("brandLogo");
    logo.hidden = !settings.logo;
    logo.onerror = () => {
        logo.hidden = true;
    };
    if (settings.logo) logo.src = settings.logo;
    find("siteHeader").hidden = !settings.showNavbar;
    find("siteFooter").hidden = !settings.showFooter;
    find("footerText").textContent = settings.footerText;
    links(find("navLinks"), settings.navigation);
    links(find("footerLinks"), settings.footerLinks);
    if (CSS.supports("color", settings.accent)) {
        document.querySelector(".pdf-workspace").style.setProperty("--blue", settings.accent);
        root.style.setProperty("--brand-accent", settings.accent);
    }
}
picker.value = layouts.includes(settings.defaultLayout) ? settings.defaultLayout : "workspace";
root.dataset.layout = picker.value;
picker.onchange = () => {
    root.dataset.layout = picker.value;
};
