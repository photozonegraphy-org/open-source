(() => {
    const demo = document.querySelector(".pz-voice .demo");
    if (!demo) return;
    const examples = [
        ["Open Notepad", "Untitled – Notepad", ""],
        ["Type remember the sunrise shoot", "Untitled – Notepad", "Remember the sunrise shoot."],
        ["Start dictation", "Untitled – Notepad", "Remember the sunrise shoot.\nPack the tripod and spare batteries."],
        ["Pause listening", "Untitled – Notepad", "Remember the sunrise shoot.\nPack the tripod and spare batteries."]
    ];
    const buttons = [...demo.querySelectorAll("button")];
    buttons.forEach((button,index) => button.addEventListener("click", () => {
        buttons.forEach((b,i) => b.setAttribute("aria-pressed",String(i === index)));
        const [phrase,title,body] = examples[index];
        demo.querySelector(".bar b").textContent = "PhotoZone AI    /    " + ["Listening","Listening","Dictation","Mic off"][index];
        demo.querySelector(".bar span").textContent = phrase;
        demo.querySelector(".paper header b").textContent = title;
        demo.querySelector(".paper p").textContent = body;
    }));
})();