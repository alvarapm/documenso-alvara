# Documenso, as run by Alvara Property Management

This is the source of the modified [Documenso](https://github.com/documenso/documenso) that Alvara Property
Management runs to collect signatures. Documenso is licensed under the GNU Affero General Public License v3
([LICENSE](LICENSE)), and so are our changes.

## What it is

Documenso **v2.22.0**, the official image pinned by digest in the [Dockerfile](Dockerfile)
(`documenso/documenso@sha256:f9976d2142d34ee89506e161b0a5ec859a0c327f3fe0a398b46d3941fc8dd35e`, built from the
upstream tag [`v2.22.0`](https://github.com/documenso/documenso/tree/v2.22.0)), plus four patches. Each patch edits
the built application inside the image and stops the build unless it finds exactly the code it changes.

| Patch | What it changes |
|---|---|
| [`patch-checkbox.mjs`](patch-checkbox.mjs) | A checkbox's square fills its field, so it lands on the box printed on a form. While signing, the square's outline takes the field frame's colour. |
| [`patch-signing-ux.mjs`](patch-signing-ux.mjs) | The signing page: an empty optional field shows no label inside it; empty required fields are framed red and empty optional ones grey; the "Click to insert field" tip shows from the start, and pressing it opens the field; the signature dialog opens on Type; the page is light unless a signed-in user chose dark; the counter reads "N required fields left"; the signing pages may be framed only by our owner portal. |
| [`patch-source-link.mjs`](patch-source-link.mjs) | The "Source code" link on every page, pointing here. |
| [`patch-resend.mjs`](patch-resend.mjs) | Resend, pressed by a person in the web app on a document sent with no email, fires the `DOCUMENT_REMINDER_SENT` webhook (carrying `alvaraResend: { id, by }`), so our own system can email the signer a fresh link. Upstream returns early there, sending nothing. A Resend made through the API does not fire it. |

Each file's header says exactly which code it changes and why.

## Build it

```bash
docker build --platform linux/amd64 -t documenso-alvara .
```

Everything else about running it (database, signing certificate, environment) is Documenso's own; see
[their self-hosting guide](https://docs.documenso.com/developers/self-hosting).

## Contact

Alvara Property Management, info@alvarapm.com.
