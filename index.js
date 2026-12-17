"use strict";
const form = document.querySelector("#search");
const query = document.querySelector("#query");
const category = document.querySelector("#category");
const cards = Array.from(document.querySelectorAll(".catalog article"), element => ({
    element,
    text: (element.textContent + " " + element.dataset.keywords).toLowerCase(),
    hasAI: /\bai\b/i.test(element.dataset.keywords),
    category: element.dataset.kind
}));

function filterTools() {
    const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const card of cards) {
        const visible = (!category.value || category.value === card.category)
            && terms.every(term => term === "ai" ? card.hasAI : card.text.includes(term));
        card.element.hidden = !visible;
        if (visible) matches++;
    }
    document.querySelector("#count").textContent = matches + " of " + cards.length + " tools";
    document.querySelector("#empty").hidden = matches > 0;
}
form.addEventListener("input", filterTools);
form.addEventListener("submit", event => { event.preventDefault(); filterTools(); });
form.addEventListener("reset", () => requestAnimationFrame(filterTools));
form.hidden = false;
filterTools();
