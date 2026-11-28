# ZeroDrop

**Share instantly. Built to expire.**

![ZeroDrop brand](public/brand/og.svg)

[Brand guide](BRAND.md) · [Live workspace](https://tempdrop.om-khalane-dev.workers.dev/workspace)

The existing TempDrop deployment hostname and internal identifiers are retained for compatibility.

Temporary file and text sharing and collaborative rooms, without an always-on server.

## Architecture

A statically exported Next.js UI and a same-origin Cloudflare Worker API run as one deployment. SQLite-backed Durable Objects hold isolated transfers and rooms, with alarms for expiration cleanup. No external database, R2 bucket, paid VM, or publicly exposed API key is required.

## Application quota and anonymous fair use

Every service API admission is checked atomically against a persistent global ledger, independent signed browser cookie and keyed IP hash. Daily/monthly credit budgets: system 10,000/150,000; browser 600/6,000; network 1,800/18,000. UTC day/month resets. Uploads reserve 64 credits, new sessions 8, other operations 1. Attempts admitted before later failures are charged. Separate per-minute IP burst limits protect creation, file requests, other APIs and status reads. HTTP 429 includes Retry-After and quota headers. When a global budget reaches zero, new server operations stop for everyone, including uploads, downloads, room actions and direct signaling; existing peer-to-peer connections cannot be remotely stopped. Static pages, status, expiry cleanup and health remain available subject to provider limits. Quota ledger failures fail closed. The application quota dashboard reports internal balances, not billing telemetry. Optional provider analytics are displayed separately, and may be sampled or delayed. No raw IP or invasive fingerprint is stored; cookie resets and network changes cannot be treated as strong identity. Provider quotas may be reached earlier due to other traffic and maintenance. Lower caps can be configured using QUOTA_SYSTEM_DAY, QUOTA_SYSTEM_MONTH, QUOTA_DEVICE_DAY, QUOTA_DEVICE_MONTH, QUOTA_NETWORK_DAY and QUOTA_NETWORK_MONTH. Production defaults are hard upper bounds.

## Optional security and telemetry

ZeroDrop is a web-only product, including PWA support. Native apps and app-store releases are out of scope. Existing sharing works without optional credentials. When both Turnstile keys are supplied, expensive creation/upload endpoints require a short-lived signed browser grant from `/verify.html`. Verification is isolated from secret and private-file pages. Node SDK/CLI creation requires a valid browser grant when protection is enabled; these developer tools are supplementary, not native apps. Read-only Cloudflare analytics are cached for 10 minutes; missing data is marked unavailable and never substituted for authoritative application credits. See DEPLOYMENT.md for bindings. TURN and R2 remain disabled.

## Features and limits

- Local settings, opt-in persistent sender-management history, keyboard shortcuts and a web/PWA guide. Persistent history stores management credentials on this browser; expired entries are pruned when opened and can be cleared.
- Web Share Target: compatible installed browsers can import bounded file/text drafts through the service worker, which stores only one short-lived local draft; review is required before any upload. Unsupported browsers can share manually. Expired local drafts are pruned on navigation, not by a guaranteed background timer.
- Safe rich text in rooms and snippets (headings, lists, bold, inline code and fenced keyword-highlighted code; no raw HTML or automatic external resources), contact vCards, permission-based location notes and cloud download progress with byte-count verification.

- Live Call (`/calls`): one-to-one WebRTC audio/video/screen sharing with explicit microphone/camera permissions, receive-only join, media controls, screen-track replacement, hang up and a symmetric DTLS fingerprint safety code for independent comparison. Temporary authenticated signaling reuses Direct Drop. No TURN, recording, group calling or cloud media storage; the signaling server is trusted unless peers compare the code out of band.
- Capture Studio (`/capture`): local-only camera or screen recording, optional audio, 60-second/20 MiB limits, preview, download and discard. Screen/audio capture support depends on the browser. No upload occurs automatically.

- Stream Drop (`/stream`) uses ordered WebRTC chunks, a bounded acknowledgement window, an incremental SHA-256 digest chain and a recipient-selected File System Access writer. Single file up to 2 GiB design limit, supported receiving browsers only; the test suite exercises smaller multi-window transfers with a simulated disk writer. No reconnect resume, TURN or cloud buffering. Interrupted uncommitted writes are aborted.
- Direct Drop supports browser folder selection and preserves relative paths inside a ZIP, including single-file folders. Empty directories are not represented. ZIP CRC is calculated in bounded chunks; path traversal and conflicting archive entries are rejected.

- Private Drop (`/private`): independent random AES-256-GCM key stays in the URL fragment; content, filename and original MIME type are inside the authenticated ciphertext. Server sees ciphertext size, timing and separate access credential. Up to 8 MiB including overhead; multiple files are packed into a ZIP; single retrieval optional. Requires trusted web client. Ordinary transfers and rooms remain distinct and are not all E2EE.
- Sender management: change or remove ordinary access passwords (not encrypted or sealed transfers), and extend newly created transfers up to 24 hours from creation. Existing older transfers cannot extend without creation metadata.
- Developer SDK and initial OpenAPI transfer specification: `sdk/zerodrop.mjs` and `public/openapi.json`. Covers upload, metadata, download, sender controls and quotas; encrypted workflows require the web client. Firefox and WebKit basic smoke tests are separate from Chromium's broader suite.

- Workspace overview, mobile navigation, font-size preferences, multiline chat composer, camera QR scanning when the browser supports BarcodeDetector, local image conversion/resizing and image zoom.
- Direct Drop supports up to 30 files in a client-generated ZIP (128 MiB including overhead), sender pause/resume within the same live connection, estimated remaining time and screen wake lock when supported. It is still memory-buffered; cross-connection recovery is not supported.
- Emergency operator pause: set `TEMPDROP_PAUSED=true` in Worker environment and redeploy/configure the binding. Service endpoints return 503; quota/status/health and expiration cleanup remain available. Remove the setting to restore service.

- Authenticated hibernating WebSockets notify rooms of changes; online presence and reconnect with polling fallback. Mutations remain authenticated HTTP requests.
- Receive-only file requests: public upload code, private owner credential, close/delete, 10 files / 8 MiB total per inbox.
- Snippet studio with safe text/keyword and basic Markdown preview, one-hour sharing; dark/light/system/high contrast appearance controls; PWA manifest and offline fallback (no private cache).
- Node 22+ CLI: `node cli/tempdrop.mjs send FILE`, `receive CODE OUTPUT`, `revoke CODE`, `status`. Optional `TEMPDROP_URL`, `TEMPDROP_PASSWORD`, `TEMPDROP_ADMIN_TOKEN` environment variables; use a trusted terminal. CLI is single-file only and encrypted transfers require the web client.

- Direct Drop: one-file WebRTC transfers up to 128 MiB, consent, chunk backpressure, SHA-256 verification and speed. Google STUN; no TURN relay. Both peers stay online.
- Secret Drop: random AES-256-GCM key in URL fragment, separate server access token, optional single retrieval. A trusted client is required; retrieval is consumed when bytes are issued.
- Sender management: opt-in tab-local history, title, per-file retrieval limit and counters. Room reactions, pins, lock/remove members, search, export and QR invitation.

- Mixed bundles combine documents, images, video, voice, and text/links. Paste copied files, use a mobile camera picker, or record a voice note (up to 60 seconds). Safe raster image, audio, video and plain-text previews are generated locally after download; other files are download-only. Download a whole bundle as a client-generated ZIP.
- Room message editing and authenticated attachment access; member departure API. Contact and support pages use real GitHub links instead of mock messaging or payment forms.

- Accessible keyboard-first sharing, paste a complete receive link, preview/copy text, download files, cancel an upload, revoke a new transfer from its result screen. Revocation cannot undo downloaded copies.

- File and text sharing, copyable links and QR codes, up to 10 files / 8 MiB per transfer (encrypted payload overhead counts).
- 5 minutes to 24 hours expiry, password access control, optional browser AES-GCM encryption with per-file salt and IV.
- Rooms lasting 1, 6 or 24 hours: 12 members, most recent 100 messages, 20 attachments / 16 MiB per room, replies, read receipts, typing status and voice recordings.
- Room WebSocket change notifications with polling fallback: 8 seconds active, 30 seconds background and 60 seconds when connected. No unlimited throughput claims.
- 16-character random hexadecimal share codes, authenticated room mutations, server-side validation, request rate limits.
- Room attachment downloads require an authenticated room member token.
- Passwords are transmitted over HTTPS for access control and stored as salted PBKDF2 hashes. Optional client-side encryption is not a zero-knowledge guarantee; rooms and ordinary transfers are not end-to-end encrypted. Expiration blocks API access immediately; alarms schedule deletion, but provider backups and logs are subject to provider policy.

## Deploy on the Cloudflare Workers Free plan

1. Create a Cloudflare account and remain on Workers Free. Enable a free workers.dev subdomain.
2. Clone this repository, install Node.js 22+ and run:

```sh
npm ci
npm run build
npx --yes wrangler@4 login
npx --yes wrangler@4 deploy
```

Wrangler creates the SQLite Durable Object namespace using the checked-in migration and uploads the static frontend. Open the workers.dev URL printed by Wrangler. No NEXT_PUBLIC_API_URL is needed; Vercel/GitHub Pages alone cannot serve the backend.

Alternatively, import this GitHub repository into Cloudflare Workers Builds with build command `npm run build` and deploy command `npx --yes wrangler@4 deploy`. Select the repository root.

## Local development and integration tests

```sh
npm ci
npm run build
npx --yes wrangler@4 dev --port 8787
```

Open http://localhost:8787. In a second terminal run `node --test tests/api.test.mjs`. Rebuild the frontend when editing UI code. Tests target a local Worker by default; do not run against production without permission.

Health check: `GET /api/health` (routing only). `/status` polls `GET /api/status` every minute when visible: a dedicated Durable Object performs isolated synthetic uploads, downloads, expiry enforcement, alarm scheduling, room creation/deletion, chat, and authorized attachment checks, cached for five minutes. No fabricated uptime, live provider quota or end-to-end availability guarantees.

## Updating an existing deployment

Run `git pull --ff-only`, `npm ci`, `npm run build`, then `npx wrangler@4 deploy` from the repository. Existing Durable Object migrations and namespace are unchanged. You can also connect the repository under Workers Builds in Cloudflare to deploy main automatically.

## Free-tier constraints

Cloudflare Workers Free currently provides 100,000 Worker requests/day and supports SQLite-backed Durable Objects subject to separate request, duration and storage limits. Free quota exhaustion can make the service unavailable until reset; there is no guarantee of unlimited transfers. Keep the account on Free to avoid usage-based charges. Rate limiting is approximate and not a complete abuse-prevention system. See [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## CI

Browser smoke tests run against a separately started local Worker, including keyboard navigation, file and text sharing, revocation and status. Automated accessibility checks are not a substitute for a manual assistive-technology audit.

The GitHub Actions workflow builds the exported frontend and runs API integration tests against a local Wrangler instance. Production deployment requires an authorized Cloudflare account.

## Strict free infrastructure safeguards

No payment method, subscription upgrade or billable storage/relay activation is required or permitted. A global rolling 48-hour upload reservation budget defaults to 256 MiB (operator can lower `STORAGE_RESERVATION_BYTES`). Reservations are conservative, are not refunded early, and include failed writes. They exclude isolated status probes. This is not physical database consumption and cannot prove delayed expiration cleanup. `/api/operations` reports the reservation budget and seven-day observed synthetic health samples. A 15-minute cron runs the existing isolated probe when not paused; missing samples are not counted as successful uptime. No third-party telemetry, user content or credentials are recorded in health history.

Local Media Lab includes center crop and rotation, local audio trimming, normalization, mono conversion and PCM WAV export, and read-only ZIP32 directory inspection. No cloud upload; codec and device limits apply.

## Local development container

Build the local-only development image with `docker build -t zerodrop-dev .` and run `docker run --rm -p 127.0.0.1:8787:8787 zerodrop-dev`. Open http://127.0.0.1:8787. Wrangler simulates the Worker and Durable Objects locally; no Cloudflare account credentials are needed. The container is not a production hosting target and stores ephemeral local test data. The build and Wrangler dependency download require internet access.

See [INFRASTRUCTURE.md](INFRASTRUCTURE.md) for optional operational bindings and production validation. The tracked-file secret scanner and syntax checks run in CI; they do not replace a full security audit or scan Git history.
