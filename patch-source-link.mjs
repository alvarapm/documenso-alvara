// Our third change to Documenso (BL-140, Andrey 2026-12-10): a "Source code" link on every page, to the public copy of
// our changes. Documenso is AGPL-3.0, we run a MODIFIED copy (patch-checkbox.mjs, patch-signing-ux.mjs) and owners use it
// over the network, so section 13 asks us to offer them the source of that copy; this link is the offer.
// It adds one small fixed link (bottom right, 11px, muted) as the body's first child of the root layout, in BOTH the
// server render (server/assets/server-build-*.js, unminified: `jsxs("body", { className: isRecipientRoute ? … ,
// children: [/* @__PURE__ */ jsx(NuqsAdapter, {`) and the client one (client/assets/root-*.js, minified:
// `<j>.jsxs("body",{className:<x>?"documenso-branded":void 0,children:[<j>.jsx(<NuqsAdapter>,{`), since a node only the
// server renders would be a hydration mismatch. Inline style, because the CSP allows style attributes
// (`style-src-attr 'unsafe-inline'`) and Tailwind keeps only the classes the app uses.
// SOURCE_URL must be the public repository before an image with this patch is deployed: a dead link offers nothing.
// It refuses (exit 1, the image build fails) unless each place is found exactly once. Usage: node patch-source-link.mjs <build dir>.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE_URL = "https://github.com/Alvarapm/documenso-alvara";
const STYLE = { position: "fixed", right: "8px", bottom: "4px", zIndex: 40, fontSize: "11px", opacity: 0.7, textDecoration: "underline" };

const root = process.argv[2];
if (!root) { console.error("usage: node patch-source-link.mjs <build dir>"); process.exit(2); }
const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && files.push(p); } };
walk(root);

const ID = "[A-Za-z_$][\\w$]*";
const props = (jsx) => `{href:${JSON.stringify(SOURCE_URL)},target:"_blank",rel:"noopener noreferrer",className:"text-muted-foreground",style:${JSON.stringify(STYLE)},children:"Source code"}`;
const RULES = [
  {
    name: "server: the source link in the root layout's body",
    file: /server\/assets\/server-build-[\w-]+\.js$/,
    re: /(jsxs\("body", \{\s*className: isRecipientRoute \? "documenso-branded" : void 0,\s*children: \[)(\/\* @__PURE__ \*\/ jsx\(NuqsAdapter, \{)/g,
    to: () => `$1/* @__PURE__ */ jsx("a", ${props()}), $2`,
  },
  {
    name: "client: the source link in the root layout's body",
    file: /client\/assets\/root-[\w-]+\.js$/,
    re: new RegExp(`((${ID})\\.jsxs\\("body",\\{className:${ID}\\?"documenso-branded":void 0,children:\\[)(\\2\\.jsx\\(${ID},\\{)`, "g"),
    to: () => `$1$2.jsx("a",${props()}),$3`,
  },
];

const plan = [];
for (const r of RULES) {
  let n = 0;
  for (const f of files) {
    const hits = readFileSync(f, "utf8").match(r.re)?.length ?? 0;
    if (!hits) continue;
    if (!r.file.test(f)) { console.error(`patch-source-link: "${r.name}" matched an unexpected file ${f.slice(root.length + 1)}; nothing written`); process.exit(1); }
    n += hits; plan.push({ f, r, hits });
  }
  if (n !== 1) { console.error(`patch-source-link: "${r.name}" found ${n} time(s), expected 1; nothing written`); process.exit(1); }
}
for (const { f, r } of plan) {
  writeFileSync(f, readFileSync(f, "utf8").replace(r.re, r.to()));
  console.log(`patch-source-link: ${f.slice(root.length + 1)}: 1 × ${r.name}`);
}
for (const { f } of plan) {
  if (!readFileSync(f, "utf8").includes(`children:"Source code"`)) { console.error(`patch-source-link: the link is not in ${f} after writing`); process.exit(1); }
}
console.log(`patch-source-link: done (${SOURCE_URL})`);
