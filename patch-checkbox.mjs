// Our first change to Documenso (BL-140, Andrey 2026-12-09): a checkbox's square fills its field. Upstream draws the square
// `checkboxFieldPadding` (8) points in from the field's left edge, so the frame the signing page draws around a field can
// never be the square; the W-9's boxes need the two to coincide. This sets that padding to 0 for CHECKBOXES only (radio
// buttons have their own constant and are untouched), in the three built files that draw a checkbox:
//   server/hono/.../render-checkbox-field.js and server/assets/server-build-*.js (the signed PDF), each `const
//   checkboxFieldPadding = 8;`, and client/assets/envelope-pdf-viewer-*.js (the signing page), where the minified call
//   reads `fieldPadding:<name>,direction:<x>?.direction||"vertical",type:"checkbox"` twice.
// And on the signing page only, the square's outline takes the colour of the field's frame (the recipient's green), so
// a box still to fill reads as one; the signed PDF keeps upstream's dark outline (mode "export" draws no frame). Andrey,
// 2026-12-09: the squares green, the tick unchanged. That is in the same client file: the square's `stroke:"#374151"`
// becomes `stroke:<mode>==="export"?"#374151":<frame>.stroke()`, with the function's own names for the mode and the frame.
// It refuses (exit 1, the image build fails) unless it finds exactly those occurrences, so a Documenso update that moves
// or renames them stops the build instead of shipping unpatched. Usage: node patch-checkbox.mjs <the app's build dir>.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) { console.error("usage: node patch-checkbox.mjs <build dir>"); process.exit(2); }

const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && files.push(p); } };
walk(root);

const RULES = [
  { name: "server: const checkboxFieldPadding = 8", re: /const checkboxFieldPadding = 8;/g, to: "const checkboxFieldPadding = 0;", want: 2 },
  { name: "client: fieldPadding:<name> in the checkbox calls", re: /fieldPadding:([A-Za-z_$][\w$]*),direction:([A-Za-z_$][\w$]*)\?\.direction\|\|"vertical",type:"checkbox"/g,
    to: 'fieldPadding:0,direction:$2?.direction||"vertical",type:"checkbox"', want: 2 },
];

// Rule 3 needs the minified names of the checkbox function's mode and frame, so it is code rather than one regex.
const SQUARE = 'name:"checkbox-square",';
function greenSquare(src) {
  const at = src.indexOf(SQUARE);
  if (at < 0 || src.indexOf(SQUARE, at + 1) >= 0) return null;
  const before = src.slice(0, at);
  const modes = [...before.matchAll(/mode:([A-Za-z_$][\w$]*),color:[A-Za-z_$][\w$]*\}=/g)];
  const rects = [...before.matchAll(/const ([A-Za-z_$][\w$]*)=[A-Za-z_$][\w$]*\([A-Za-z_$][\w$]*,[A-Za-z_$][\w$]*\);[A-Za-z_$][\w$]*\.add\(\1\)/g)];
  const mode = modes.at(-1), rect = rects.at(-1);
  // Both must belong to the same function: the frame is made after the mode is read, and close before the square.
  if (!mode || !rect || rect.index < mode.index || at - mode.index > 3000) return null;
  const tail = src.slice(at, at + 200);
  const m = tail.match(/^name:"checkbox-square",x:[A-Za-z_$][\w$]*,y:[A-Za-z_$][\w$]*,width:[A-Za-z_$][\w$]*,height:[A-Za-z_$][\w$]*,stroke:"#374151",/);
  if (!m) return null;
  const patched = m[0].replace('stroke:"#374151"', `stroke:${mode[1]}==="export"?"#374151":${rect[1]}.stroke()`);
  return src.slice(0, at) + patched + src.slice(at + m[0].length);
}

const plan = [];
for (const r of RULES) {
  let n = 0;
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    const hits = s.match(r.re)?.length ?? 0;
    if (hits) { n += hits; plan.push({ f, r, hits }); }
  }
  if (n !== r.want) { console.error(`patch-checkbox: "${r.name}" found ${n} time(s), expected ${r.want}; nothing written`); process.exit(1); }
}
// Rule 3 runs on the file rules 1-2 found the client calls in, and must succeed there and only there.
const clientFile = plan.find((p) => p.r === RULES[1])?.f;
const withSquare = files.filter((f) => readFileSync(f, "utf8").includes(SQUARE));
if (!clientFile || withSquare.length !== 1 || withSquare[0] !== clientFile) {
  console.error(`patch-checkbox: the checkbox square is drawn in ${withSquare.length} client file(s), expected the one with the checkbox calls; nothing written`); process.exit(1);
}
for (const { f, r, hits } of plan) {
  writeFileSync(f, readFileSync(f, "utf8").replace(r.re, r.to));
  console.log(`patch-checkbox: ${f.slice(root.length + 1)}: ${hits} × ${r.name}`);
}
const green = greenSquare(readFileSync(clientFile, "utf8"));
if (!green) { console.error("patch-checkbox: the square's outline is not where expected; the image is NOT patched (stop the build)"); process.exit(1); }
writeFileSync(clientFile, green);
console.log(`patch-checkbox: ${clientFile.slice(root.length + 1)}: 1 × client: the square's outline takes the frame's colour while signing`);
// Read back: the old forms are gone, the new ones are there.
const all = files.map((f) => readFileSync(f, "utf8")).join("\n");
if (/const checkboxFieldPadding = 8;/.test(all) || /fieldPadding:[A-Za-z_$][\w$]*,direction:[A-Za-z_$][\w$]*\?\.direction\|\|"vertical",type:"checkbox"/.test(all)) {
  console.error("patch-checkbox: an old form is still there after writing"); process.exit(1);
}
console.log("patch-checkbox: done");
