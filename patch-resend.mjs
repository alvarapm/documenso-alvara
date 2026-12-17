// Our fourth change to Documenso (Andrey, 2026-12-17): the web app's Resend reaches the owner, through the OS.
//
// Why: the OS creates every W-9/ACH envelope with distributionMethod NONE, so the owner gets the OS's own email and never
// one from Documenso (the server has no mail at all). With NONE, Documenso forces the signing-request email off
// (extractDerivedDocumentEmailSettings), and resendDocument then returns early: Resend in the web app answered "sent"
// and nothing went. Staff have to be able to resend a link the way they did in PandaDoc, with no restrictions.
//
// What: at that early return, a Resend pressed by a PERSON in the web app (requestMetadata.auth === 'session') with at
// least one signer still to sign fires the DOCUMENT_REMINDER_SENT webhook, as an emailed resend does further down. The
// OS hears it (its Documenso webhook route) and emails the owner its own "fresh W-9 link"
// email, logged under the person who pressed. The data carries `alvaraResend: { id, by }`: a random id per press (the
// webhook job stores its data, so a retried delivery carries the same id and the OS sends once) and the presser's email.
//
// ⚠️ Only 'session'. The OS's own fresh link calls POST /api/v2/envelope/redistribute (auth 'api'), which runs this same
// function: firing on that too would make the OS's send ask the OS to send again, without end.
//
// The server build is unminified (server/hono/packages/lib/server-only/document/resend-document.js). It refuses (exit 1,
// the image build fails) unless the early return is found exactly once and the names it uses are imported in that file.
// Usage: node patch-resend.mjs <build dir>.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) { console.error("usage: node patch-resend.mjs <build dir>"); process.exit(2); }
const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && files.push(p); } };
walk(root);

const FILE = /server\/hono\/packages\/lib\/server-only\/document\/resend-document\.js$/;
const RE = /(\n(\s*)if \(!isRecipientSigningRequestEmailEnabled\) \{\n)(\s*)return envelope;\n/g;
const MARK = "alvaraResend";
const NEEDS = ["triggerWebhook", "WebhookTriggerEvents", "ZWebhookDocumentSchema", "mapEnvelopeToWebhookDocumentPayload", "recipientsToRemind", "requestMetadata"];

const to = (_m, head, _ind, inner) => `${head}${inner}// Alvara (patch-resend.mjs): a person's Resend reaches the owner through the OS's webhook.
${inner}if (requestMetadata?.auth === 'session' && recipientsToRemind.length > 0) {
${inner}  await triggerWebhook({
${inner}    event: WebhookTriggerEvents.DOCUMENT_REMINDER_SENT,
${inner}    data: { ...ZWebhookDocumentSchema.parse(mapEnvelopeToWebhookDocumentPayload(envelope)), ${MARK}: { id: globalThis.crypto.randomUUID(), by: requestMetadata?.auditUser?.email ?? null } },
${inner}    userId: envelope.userId,
${inner}    teamId: envelope.teamId
${inner}  });
${inner}}
${inner}return envelope;
`;

let n = 0;
let target = null;
for (const f of files) {
  const hits = readFileSync(f, "utf8").match(RE)?.length ?? 0;
  if (!hits) continue;
  if (!FILE.test(f)) { console.error(`patch-resend: the early return matched an unexpected file ${f.slice(root.length + 1)}; nothing written`); process.exit(1); }
  n += hits; target = f;
}
if (n !== 1 || !target) { console.error(`patch-resend: the early return found ${n} time(s), expected 1; nothing written`); process.exit(1); }
const src = readFileSync(target, "utf8");
for (const name of NEEDS) {
  if (!src.includes(name)) { console.error(`patch-resend: ${name} is not in ${target.slice(root.length + 1)}; nothing written`); process.exit(1); }
}
if (!/const resendDocument = async \(\{[^}]*requestMetadata/.test(src)) { console.error("patch-resend: resendDocument no longer takes requestMetadata; nothing written"); process.exit(1); }
const out = src.replace(RE, to);
writeFileSync(target, out);
if (!readFileSync(target, "utf8").includes(`${MARK}: { id: globalThis.crypto.randomUUID()`)) { console.error(`patch-resend: the webhook is not in ${target} after writing`); process.exit(1); }
console.log(`patch-resend: ${target.slice(root.length + 1)}: 1 × the Resend webhook`);
