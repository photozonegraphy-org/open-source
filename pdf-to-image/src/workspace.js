// The hosted page and standalone shell share this markup. Only static strings go here.
export function mountWorkspace(root) {
    root.innerHTML = `
    <section class="stage" aria-label="Source documents">
        <header><h2>Documents <span id="fileCount">0</span></h2>
            <button id="pickMore" hidden>+ Add PDF</button>
        </header>
        <input hidden id="files" type="file" multiple accept="application/pdf,.pdf">
        <div id="drop">
            <div id="welcome">
                <div class="print" aria-hidden="true"><i></i><i></i><i><b></b></i></div>
                <h2>Drop your PDFs here</h2>
                <p>Up to 5 files, 100 MB each</p>
                <button id="pick" class="primary"><span aria-hidden="true">↑</span> Choose PDFs</button>
            </div>
            <div id="sources" hidden>
                <ul id="queue" aria-label="PDF queue"></ul>
                <div class="viewer">
                    <canvas id="pagePreview" aria-label="Source page preview"></canvas>
                    <p id="previewMessage" role="status"></p>
                </div>
                <div class="pager"><button id="before" aria-label="Previous source page">←</button>
                    <label>Page <input id="page" type="number" min="1" value="1"> of <span id="total">1</span></label>
                    <button id="after" aria-label="Next source page">→</button>
                    <span id="dimensions"></span>
                </div>
            </div>
        </div>
        <footer><span class="lock" aria-hidden="true"></span> Conversion runs on this device.</footer>
    </section>
    <aside class="controls">
        <header><h2>Export settings</h2><button id="reset">Reset</button></header>
        <fieldset id="settings">
            <legend class="sr">Image settings</legend>
            <label class="sr">Format<select id="format" tabindex="-1" aria-hidden="true">
                <option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option>
            </select></label>
            <div class="switch" role="group" aria-label="Output format">
                <button data-format="jpeg">JPG</button><button data-format="png">PNG</button><button data-format="webp">WebP</button>
            </div>
            <div class="pair">
                <label>Size by<select id="sizing"><option value="dpi">Resolution</option><option value="edge">Longest edge</option></select></label>
                <label id="dpiField">DPI<input id="dpi" type="number" min="72" max="300" value="144" list="resolutions" required></label>
                <label id="edgeField" hidden>Pixels<input id="edge" type="number" min="1" max="16384" value="1920" required></label>
            </div>
            <datalist id="resolutions"><option>72</option><option>96</option><option>144</option><option>200</option><option>300</option></datalist>
            <div id="qualityField"><label class="quality">Quality <input id="slider" type="range" min="1" max="100" value="85" aria-label="Image quality">
                <input type="number" id="quality" min="1" max="100" value="85" required aria-label="Quality percentage">%</label></div>
            <label class="check" id="alpha" hidden><input type="checkbox" id="transparent">Transparent background</label>
            <div class="pair">
                <label>Pages<select id="subset"><option value="all">All pages</option><option value="odd">Odd pages</option><option value="even">Even pages</option><option value="custom">Custom range</option></select></label>
                <label>Rotation<select id="rotation"><option value="0">Original</option><option value="90">90° right</option><option value="180">180°</option><option value="270">90° left</option></select></label>
            </div>
            <label id="rangeField" hidden>Range for each PDF<input id="range" maxlength="300" placeholder="1–4, 8, 12" required></label>
            <details><summary>Presets &amp; filenames</summary>
                <label>Apply preset<select id="preset"></select></label>
                <label>Preset name<input id="presetName" maxlength="40" placeholder="My settings"></label>
                <div class="row"><button id="storePreset">Save preset</button><button id="deletePreset">Delete preset</button></div>
                <label>Filename prefix<input id="prefix" maxlength="70" placeholder="Use PDF filename"></label>
                <label>Page numbering<select id="digits"><option value="1">1, 2, 3</option><option value="2">01, 02, 03</option><option value="3">001, 002, 003</option><option value="4">0001, 0002, 0003</option></select></label>
                <label class="check"><input type="checkbox" id="reverse">Reverse page order</label>
            </details>
            <label class="check"><input type="checkbox" id="remember">Keep images in this browser for 6 hours</label>
            <button id="convert" class="primary" disabled>Convert pages <span aria-hidden="true">→</span></button>
        </fieldset>
        <button hidden id="cancel">Stop after this page</button>
        <progress hidden id="progress" aria-label="Current PDF"></progress>
        <p id="status" role="status"></p>
    </aside>
    <dialog id="unlock" aria-labelledby="unlockTitle"><form method="dialog">
        <h2 id="unlockTitle">Unlock PDF</h2><p id="passwordHint"></p>
        <label>Password<input type="password" id="password" autocomplete="off"></label>
        <div class="row"><button value="cancel" type="button" id="skip">Skip PDF</button><button class="primary" value="unlock">Unlock</button></div>
    </form></dialog>
    `;
}
