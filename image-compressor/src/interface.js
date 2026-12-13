// Shared UI for the standalone app and the PhotoZone tools page.
document.querySelector('#compressor').innerHTML = `
<div class="bench">
<section class="studio">
<header><h2>Images <span id="count">0</span></h2><button id="add">+ Add images</button><button id="clear" disabled>Clear</button></header>
<input type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,image/bmp" id="files">
<div id="queue"></div>
<div id="drop">
<div id="welcome">
<span class="upload" aria-hidden="true">↑</span>
<h2>Drop images here</h2><p>JPG, PNG, WebP, GIF or BMP · Paste with Ctrl+V</p>
<button class="primary" id="choose">Choose images</button>
</div>
<div id="desk" hidden>
<div id="stage">
<div id="surface"><canvas id="before"></canvas><img alt="Encoded preview" id="after"><div id="divider"></div><div id="region"><i data-edge="nw"></i><i data-edge="ne"></i><i data-edge="sw"></i><i data-edge="se"></i></div></div>
</div>
<div class="compare" id="compare"><button id="beforeView">Before</button><button id="splitView">Split</button><input id="split" type="range" min="0" max="100" value="0" aria-label="Before and after divider"><button id="afterView">After</button></div>
<div class="actions"><button id="minus" aria-label="Zoom out">−</button><button id="fit">Fit</button><button id="plus" aria-label="Zoom in">+</button><button id="actual">1:1 pixels</button><button id="quickCrop">Crop</button><span id="size"></span></div>
</div></div>
<div class="actions" id="cropBar" hidden><button id="applyCrop" class="primary">Apply crop</button><button id="cancelCrop">Cancel</button><button id="fullCrop">Select all</button></div>
<div id="stats" hidden><div>Original<strong id="original"></strong></div><div>Output<strong id="output"></strong></div><div>Difference<strong id="savings"></strong></div></div>
<div id="choices" hidden><h3>Compare formats</h3><p>Choose an encoded result at the current dimensions and quality. JPEG uses your background color.</p><div id="formats"></div></div>
<footer><span id="message" role="status">Images are processed on this device.</span><progress id="progress" hidden></progress></footer>
<div class="actions" id="downloads" hidden><button id="download" class="primary">Download image</button><button id="cloud" hidden title="Upload only the compressed image and its filename to PhotoZone Cloud">Save to Cloud</button><button id="originalFile">Download original</button><button id="inspect">Compare formats</button></div>
</section>
<aside>
<header><h2>Settings</h2><button id="undo" disabled>Undo</button><button id="redo" disabled>Redo</button><button id="reset">Reset</button></header>
<form id="options">
<div class="tabs" aria-label="Settings"><button type="button" data-panel="export">Compress</button><button type="button" data-panel="geometry">Resize & crop</button><button type="button" data-panel="color">Effects</button><button type="button" data-panel="info">Info</button></div>
<section id="export">
<label>Preset<select id="preset"><option value="">Custom</option><option value="web">Web · 1600 px</option><option value="portfolio">Portfolio · 2560 px</option><option value="small">Email · 500 KB</option><option value="form">Application · 100 KB</option><option value="thumb">Thumbnail · 400 px</option><option value="archive">PNG · lossless encoding</option></select></label>
<details><summary>My presets</summary>
<label>Preset name<input type="text" autocomplete="off" id="profile" maxlength="45" placeholder="Portfolio exports"></label>
<div class="pair"><button type="button" id="savePreset">Save settings</button><button type="button" id="removePreset">Delete preset</button></div>
<small>Saved in this browser. Filenames and crops are excluded.</small></details>
<div class="seg" aria-label="File format"><button type="button" data-format="jpeg">JPG</button><button type="button" data-format="webp">WebP</button><button type="button" data-format="png">PNG</button></div>
<label id="qualityBox"><span>Quality <output for="quality"></output></span><input type="range" id="quality" min="1" max="100" value="82"></label>
<label>Compression mode<select id="mode"><option value="quality">Use quality setting</option><option value="bytes">Maximum file size</option><option value="percent">Reduce original by %</option></select></label>
<div class="pair" hidden id="limit"><label><span id="targetLabel">Maximum size</span><input type="number" id="target" min="0.01" step="any" value="200" required></label><label id="units">Unit<select id="unit"><option>KB</option><option>MB</option></select></label></div>
<label hidden id="shrinkLabel" class="check"><input type="checkbox" id="shrink">Allow smaller dimensions to meet target</label>
<label id="matte">JPEG background<input type="color" id="background" value="#ffffff"></label>
<details><summary>File naming</summary><label>Filename<select id="naming"><option value="{name}_compressed">Original + compressed</option><option value="{name}">Original name</option><option value="{name}_photozonegraphy_compressed">PhotoZone branding</option><option value="custom">Custom pattern</option></select></label><label hidden id="patternLabel">Pattern<input id="pattern" value="photo-{n}" maxlength="100"><small>Use {name} for the original and {n} for a sequence.</small></label><p id="example"></p></details>
</section>
<section id="geometry" hidden>
<label>Output dimensions<select id="dimensions"><option value="0">Original size</option><option>2560×1440</option><option>1920×1080</option><option>1280×720</option><option>1080×1350</option><option>1080×1080</option><option>800×600</option><option>600×600</option><option>400×400</option><option>150×150</option><option value="custom">Custom</option></select></label>
<div class="pair"><label>Width (px)<input id="width" type="number" min="1" max="16384" placeholder="Auto"></label><label>Height (px)<input id="height" type="number" min="1" max="16384" placeholder="Auto"></label></div>
<label>Scaling<select id="scale"><option value="contain">Fit within bounds</option><option value="exact">Stretch to exact dimensions</option></select></label>
<label class="check"><input id="upscale" type="checkbox">Allow enlargement when fitting</label>
<div class="pair"><label>Rotate<select id="rotation"><option value="0">Original</option><option value="90">90° right</option><option value="180">180°</option><option value="270">90° left</option></select></label><label>Flip<select id="flip"><option value="">None</option><option value="x">Horizontal</option><option value="y">Vertical</option><option value="xy">Both axes</option></select></label></div>
<label>Crop ratio<select id="ratio"><option value="free">Free</option><option>1:1</option><option>4:3</option><option>3:2</option><option>2:3</option><option>4:5</option><option>5:4</option><option>16:9</option><option>9:16</option><option>3:4</option><option>21:9</option><option value="custom">Custom ratio</option></select></label>
<div class="pair" id="customRatio" hidden><label>Ratio width<input type="number" min="1" max="16384" value="3" id="ratioW"></label><label>Ratio height<input type="number" min="1" max="16384" value="2" id="ratioH"></label></div>
<div class="pair" id="cropFields" hidden><label>Left (px)<input type="number" min="0" id="cropX"></label><label>Top (px)<input type="number" min="0" id="cropY"></label><label>Crop width<input type="number" min="1" id="cropW"></label><label>Crop height<input type="number" min="1" id="cropH"></label></div>
<div class="pair"><button type="button" id="crop">Crop original</button><button type="button" id="uncrop">Reset crop</button></div>
<p id="cropHelp" hidden>Drag corners to resize, drag inside to move, or enter precise source pixels. Crops are saved per image.</p>
</section>
<section id="color" hidden><label>Filter<select id="look"></select></label><button type="button" id="showEffects">View full effect</button><small>Double-click a slider to reset it.</small><div id="adjustments"></div><button type="button" id="neutral">Reset effects</button></section>
<section id="info" hidden><h3>Original image</h3><p id="metaStatus"></p><p>The compressor reads these details in memory and never saves your EXIF data. Compressed copies omit the original tags. The original file still contains them.</p><p>Before sharing an original, open <a href="https://photozonegraphy.com/tools/exif-extractor" target="_blank" rel="noopener noreferrer">EXIF Extractor &amp; Remover</a>, select it there and download a cleaned copy. Your file is not transferred to the tool automatically.</p><dl id="meta"></dl></section>
</form>
<div class="bottom"><label class="check"><input type="checkbox" id="live" checked>Live preview</label>
<button class="primary" id="run" disabled>Compress image</button><button id="batch" disabled>Compress all & download ZIP</button><button id="stop" hidden>Cancel processing</button>
<small>Batch exports use the current settings for every image, with individual crops.</small>
</div>
</aside>
</div>`;
