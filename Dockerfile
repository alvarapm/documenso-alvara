# Our Documenso image: the pinned upstream release plus four patches: patch-checkbox.mjs (a checkbox's square fills its
# field), patch-signing-ux.mjs (the signing page closer to PandaDoc's: no label in an empty optional field, the
# signature dialog on Type, the light page, "N required fields left", red/grey frames, the next-field tip from the
# start), patch-source-link.mjs (a "Source code" link to the public copy of these patches: Documenso is AGPL-3.0) and
# patch-resend.mjs (a person's Resend in the web app fires the webhook, so the OS emails the owner a fresh link).
# Built by ../build.sh --only image; the digest below must be the one the service ran before (read it with `gcloud run services describe documenso`), and
# a new Documenso release means a new digest here and a rebuild.
ARG UPSTREAM=docker.io/documenso/documenso@sha256:f9976d2142d34ee89506e161b0a5ec859a0c327f3fe0a398b46d3941fc8dd35e
FROM ${UPSTREAM}
COPY --chown=1001:65533 patch-checkbox.mjs patch-signing-ux.mjs patch-source-link.mjs patch-resend.mjs /tmp/
RUN node /tmp/patch-checkbox.mjs /app/apps/remix/build && node /tmp/patch-signing-ux.mjs /app/apps/remix/build \
 && node /tmp/patch-source-link.mjs /app/apps/remix/build && node /tmp/patch-resend.mjs /app/apps/remix/build \
 && rm /tmp/patch-checkbox.mjs /tmp/patch-signing-ux.mjs /tmp/patch-source-link.mjs /tmp/patch-resend.mjs
