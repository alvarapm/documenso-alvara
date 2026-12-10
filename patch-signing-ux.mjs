// Our second change to Documenso (BL-140, Andrey 2026-12-10): the signing page closer to PandaDoc's, which owners find
// easier (docs/research/pandadoc-signing-ux at the repo root). Eight small changes to the built app, each found exactly:
//   1. client/assets/envelope-pdf-viewer-*.js: on the signing page (mode "sign") an EMPTY OPTIONAL field draws nothing
//      inside its frame, where upstream writes the field's label ("Tax", "Exe", "FATCA reporting" on the W-9). A required
//      field keeps its label, and every field still opens its dialog under its label; the label is also what the OS reads
//      a value back by, so it cannot simply be renamed. Upstream: `let textToRender = fieldMeta?.label || fieldTypeName`,
//      then `if (mode === 'export') textToRender = ''` (render-generic-text-field.ts); the patch widens that condition.
//   2. client/assets/signature-pad-dialog-*.js: the signature dialog opens on Type (the name already written in script),
//      as PandaDoc's does, where upstream opens on Draw. Only the fallback order changes: a tab that already holds a
//      signature still opens first (signature-pad.tsx, the second pass of the tab chooser).
//   3. server/assets/server-build-*.js: a visitor with no theme cookie gets the light page, as on PandaDoc, where
//      upstream follows the device's dark mode (root.tsx loader, `theme: getTheme()`). A signed-in user who picks a theme
//      still gets theirs (the cookie wins).
//   4. client/ and server/assets/web-*.js (the English catalogues, three each; the server renders the page first): the
//      counter reads "N required fields left" where upstream reads "N Fields Remaining", since it counts only required
//      fields.
//   5. client/assets/envelope-pdf-viewer-*.js: on the signing page a field's frame says what is left to do, as
//      PandaDoc's colours do: an empty required field (a signature always is) red, an empty optional one grey, a filled
//      one the recipient's green as before. Upstream: `stroke: fieldCanvasStyle?.borderColor ?? <recipient colour>`
//      (field-generic-items.ts upsertFieldRect); custom embed CSS still wins. The checkbox square takes the frame's
//      colour (patch-checkbox.mjs), so it follows.
//   6. client/assets/document-signing-page-view-v2-*.js: the "Click to insert field" tip at the next required field
//      shows from the start, like PandaDoc's pointer, where upstream shows it only after Next Field is pressed. It moves
//      to the next field as each is filled, and goes when none is left (envelope-signing-provider.tsx,
//      `useState(false)` for showPendingFieldTooltip).
//   7. server/hono/server/security-headers.js and server/assets/server-build-*.js: the signing pages may be framed only by
//      our owner portal (FRAME_ANCESTORS), where upstream lets any site frame them (`frame-ancestors *` for the embed and
//      the frameable /sign routes). The portal shows the W-9/ACH inside step 5 (embedded signing, BL-140); nobody else
//      needs to frame them, and a page that frames a signing link could dress it up.
//   8. client/assets/document-signing-page-view-v2-*.js: pressing that "Click to insert field" tip acts as pressing the
//      field (Andrey, 10 Dec: on a phone the tip is what people press), where upstream's tip takes no click.
// It refuses (exit 1, the image build fails) unless every rule finds exactly what it expects, so a Documenso update that
// moves this code stops the build instead of shipping half-patched. Usage: node patch-signing-ux.mjs <the app's build dir>.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) { console.error("usage: node patch-signing-ux.mjs <build dir>"); process.exit(2); }

const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && files.push(p); } };
walk(root);

const ID = "[A-Za-z_$][\\w$]*";
/** Who may frame a signing page: the owner portal (production domain and its Vercel address). */
const FRAME_ANCESTORS = "'self' https://owner.alvarapm.com https://alvara-owner-dashboard.vercel.app";
const RULES = [
  {
    name: "client: an empty optional field draws no label while signing",
    file: /client\/assets\/envelope-pdf-viewer-[\w-]+\.js$/,
    // `let <isLabel>=!0,<text>=<meta>?.label||<typeName>,` … `if(<mode>==="export"&&(<text>=""),`
    re: new RegExp(`(let ${ID}=!0,(${ID})=(${ID})\\?\\.label\\|\\|${ID},[^]{0,700}?)if\\((${ID})==="export"&&\\(\\2=""\\),`, "g"),
    to: '$1if(($4==="export"||$4==="sign"&&!$3?.required)&&($2=""),',
    want: 1,
  },
  {
    name: "client: the signature dialog opens on Type",
    file: /client\/assets\/signature-pad-dialog-[\w-]+\.js$/,
    re: new RegExp(`if\\((${ID})\\)return"draw";if\\((${ID})\\)return"text";if\\((${ID})\\)return"image";throw`, "g"),
    to: 'if($2)return"text";if($1)return"draw";if($3)return"image";throw',
    want: 1,
  },
  {
    name: "server: no theme cookie means the light page",
    file: /server\/assets\/server-build-[\w-]+\.js$/,
    re: /theme: getTheme\(\),/g,
    to: 'theme: getTheme() ?? "light",',
    want: 1,
  },
  {
    name: "the counter says required fields left",
    file: /(client|server)\/assets\/web-[\w-]+\.js$/,
    re: /"one":\["1 Field Remaining"\],"other":\["#"," Fields Remaining"\]/g,
    to: '"one":["1 required field left"],"other":["#"," required fields left"]',
    want: 6,
  },
  {
    name: "server: signing pages may be framed only by the owner portal",
    file: /server\/(hono\/server\/security-headers\.js|assets\/server-build-[\w-]+\.js)$/,
    re: /directives\.push\(`frame-ancestors \*`\);/g,
    to: `directives.push(\`frame-ancestors ${FRAME_ANCESTORS}\`);`,
    want: 2,
  },
  {
    name: "client: a field's frame is red while required and empty, grey while optional and empty",
    file: /client\/assets\/envelope-pdf-viewer-[\w-]+\.js$/,
    // `(<field>,<opts>)=>{const{pageWidth:…,pageHeight:…,mode:<mode>,pageLayer:…,color:<color>}=…` … `name:"field-rect"})`
    // … `stroke:<style>?.borderColor??(<color>?<fn>(<color>).baseRing:"#e5e7eb")`
    re: new RegExp(`(\\((${ID}),${ID}\\)=>\\{const\\{pageWidth:${ID},pageHeight:${ID},mode:(${ID}),pageLayer:${ID},color:(${ID})\\}=[^]{0,400}?name:"field-rect"\\}\\);return ${ID}\\.setAttrs\\(\\{[^]{0,160}?stroke:${ID}\\?\\.borderColor\\?\\?)\\(\\4\\?(${ID})\\(\\4\\)\\.baseRing:"#e5e7eb"\\)`, "g"),
    to: '$1($3==="sign"&&!$2.inserted?($2.type==="SIGNATURE"||$2.fieldMeta?.required?"#ef4444":"#cbd5e1"):($4?$5($4).baseRing:"#e5e7eb"))',
    want: 1,
  },
  {
    name: "client: pressing the next-field tip acts as pressing the field",
    file: /client\/assets\/document-signing-page-view-v2-[\w-]+\.js$/,
    // The tip (EnvelopeFieldToolTip) is a Radix tooltip drawn beside the field, and upstream gives it no click, so a
    // press on it does nothing. The field itself lives on the Konva canvas and opens on Konva's `pointerclick`, which
    // Konva fires for a pointerdown and pointerup on the same shape. So a press on the tip sends that pair to the canvas
    // at the centre of the field: the #field-tooltip box the component positions over the field (measured 10 Dec on our
    // server: it opened the signature dialog exactly as a press on the field does). Mobile taps are clicks too.
    // `<jsx>.jsxs(<Content>,{className:<variants>({color:<c>,className:<cn>(<cls>,"z-40")}),sideOffset:2,children:`
    re: new RegExp(`(${ID}\\.jsxs\\(${ID},\\{className:${ID}\\(\\{color:${ID},className:${ID}\\(${ID},"z-40"\\)\\}\\),sideOffset:2,)children:`, "g"),
    to: '$1style:{cursor:"pointer"},onClick:()=>{const tip=document.getElementById("field-tooltip"),canvas=tip?.parentElement?.querySelector(".konvajs-content");if(!tip||!canvas)return;const box=tip.getBoundingClientRect(),at={bubbles:!0,cancelable:!0,clientX:box.left+box.width/2,clientY:box.top+box.height/2,pointerId:1,pointerType:"mouse",isPrimary:!0};canvas.dispatchEvent(new PointerEvent("pointerdown",at));canvas.dispatchEvent(new PointerEvent("pointerup",at))},children:',
    want: 1,
  },
];

const plan = [];
for (const r of RULES) {
  let n = 0;
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    const hits = s.match(r.re)?.length ?? 0;
    if (!hits) continue;
    if (!r.file.test(f)) { console.error(`patch-signing-ux: "${r.name}" matched an unexpected file ${f.slice(root.length + 1)}; nothing written`); process.exit(1); }
    n += hits; plan.push({ f, r, hits });
  }
  if (n !== r.want) { console.error(`patch-signing-ux: "${r.name}" found ${n} time(s), expected ${r.want}; nothing written`); process.exit(1); }
}
for (const { f, r, hits } of plan) {
  writeFileSync(f, readFileSync(f, "utf8").replace(r.re, r.to));
  console.log(`patch-signing-ux: ${f.slice(root.length + 1)}: ${hits} × ${r.name}`);
}
// Rule 6 needs the provider's own names for the tooltip state, so it is code rather than one regex: the object the
// provider hands down names them (`showPendingFieldTooltip:<a>,setShowPendingFieldTooltip:<b>`), and `[<a>,<b>]=
// <react>.useState(!1)` must occur exactly once in that file.
const TIP_FILE = /client\/assets\/document-signing-page-view-v2-[\w-]+\.js$/;
const tipFiles = files.filter((f) => TIP_FILE.test(f));
if (tipFiles.length !== 1) { console.error(`patch-signing-ux: ${tipFiles.length} signing-page-view-v2 file(s), expected 1; the image is NOT fully patched (stop the build)`); process.exit(1); }
{
  const f = tipFiles[0];
  const src = readFileSync(f, "utf8");
  const names = [...src.matchAll(new RegExp(`showPendingFieldTooltip:(${ID}),setShowPendingFieldTooltip:(${ID})`, "g"))];
  const pair = new Set(names.map((m) => `${m[1]},${m[2]}`));
  if (pair.size !== 1) { console.error(`patch-signing-ux: the tooltip state is named ${pair.size} ways, expected 1; the image is NOT fully patched (stop the build)`); process.exit(1); }
  const [a, b] = [...pair][0].split(",");
  const esc = (x) => x.replace(/\$/g, "\\$");
  const re = new RegExp(`\\[${esc(a)},${esc(b)}\\]=(${ID})\\.useState\\(!1\\)`, "g");
  const hits = src.match(re)?.length ?? 0;
  if (hits !== 1) { console.error(`patch-signing-ux: the tooltip's useState found ${hits} time(s), expected 1; the image is NOT fully patched (stop the build)`); process.exit(1); }
  writeFileSync(f, src.replace(re, `[${a},${b}]=$1.useState(!0)`));
  console.log(`patch-signing-ux: ${f.slice(root.length + 1)}: 1 × client: the next-field tip shows from the start`);
}
// Read back: every rule's old form is gone.
for (const { f, r } of plan) {
  if (readFileSync(f, "utf8").match(r.re)) { console.error(`patch-signing-ux: "${r.name}" still matches ${f} after writing`); process.exit(1); }
}
console.log("patch-signing-ux: done");
