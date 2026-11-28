# ZeroDrop web roadmap

Scope: responsive web application and installable PWA only. No native Android, iOS or desktop apps, extension distribution or app-store fees. Existing internal Worker/storage identifiers retained.

Implemented: temporary cloud and direct ZIP sharing, Secret and Private Drop, client-held file keys and encrypted metadata, rooms with authenticated WebSocket notifications, file requests, snippets, media lab, sender controls, status and application quotas, maintenance gate, initial SDK/OpenAPI and cross-engine smoke coverage. Dependency upgrades merged in PR #10.

This release adds optional Turnstile verification, provider request analytics and configuration documentation. Live credentials are deferred; mock tests cannot prove live provider access. No paid service activated.

Remaining: actual storage accounting and provider billing/DO storage/CPU/SQL telemetry, automatic rollback and historical uptime, large-file disk streaming and disconnected recovery, folder preservation, nearby pairing/trusted devices, calls and screen sharing, independently reviewed encrypted rooms, advanced chat/media tools, persistent opt-in history and notifications, settings/accessibility/localization, complete web API/SDK/MCP, PWA share target, cross-browser full regressions and physical/network/load/security testing. TURN/R2 are optional and disabled until separately approved and capped. Independent review remains an external requirement.

Next transfer release: Stream Drop with bounded chunk acknowledgement and disk writer, 2 GiB design limit (not a physical 2 GiB benchmark); direct folder ZIP preservation, bounded ZIP CRC and tighter direct completion checks. Disconnected recovery, native multi-file protocol, full cross-network and physical disk testing remain pending.

Live Call and Capture Studio added: one-to-one audio/video calls, screen-track sharing, explicit device consent, independently comparable peer fingerprint code, local camera/screen recordings. Group calling, relay, cross-network validation, real capture permission/device testing and encrypted group rooms remain pending.

Productivity suite: local settings, persistent opt-in management history, keyboard shortcuts, guide, local contact and location tools, bounded PWA share-target imports, safe chat/snippet rich text and cloud download progress. Still pending: actual storage accounting, rollback/uptime, reconnect recovery, trusted pairing, group calls and encrypted rooms, full document tools, notification delivery, recipient-level permissions, advanced developer integrations and final validation.

Free-only policy: no payment cards, autopay, paid-plan upgrades, R2, TURN or SFU. Direct peer-to-peer modes remain available with browser/network constraints. Conservative rolling upload reservation budget and seven-day synthetic health samples are added in the infrastructure safeguards release; physical storage reconciliation, independent uptime and other provider telemetry remain distinct work.

Local image crop and rotation, bounded WAV conversion/trimming and waveform, and ZIP32 inspection added in the media batch. PDF/Office tools, video transcoding and broader format support remain pending.

## Combined free-only batch (PR #20)
Adds per-transfer measured payload, same-tab 15-minute stream resume, sequential upload queue, verified device identity pairing, encrypted text-only rooms, four-browser mesh calls, PDF page tools, bounded Office text previews, local activity notifications, history search/export, read-only Python client and MCP prototype, expanded JavaScript status SDK, read-only API explorer, navigation translations (English/Hindi/Marathi/Arabic), RTL navigation and PWA shortcuts. Release depends on CI and deployment. Shared-key rooms are not independently audited; no forward secrecy, background sync, full Office layout, or relay. Still outstanding: provider-wide physical reconciliation and telemetry, rollback, persistent recovery, concurrent/multiple recipient transfer, encrypted attachments and advanced collaboration, full media transcoding, push/webhooks, production developer authentication, full localization, physical/device/load/security validation. No paid services or card.

## Follow-up free-only batch (phases 12–26, partial)
Implemented in this branch: device labels, camera-quality preferences for group calls, encrypted-message author deletion, browser PDF preview option, bounded bulk image conversion and archive repackaging, opt-in local notification history/filter/sound, Python SDK download/revoke, workspace empty state, service worker update notice, malformed identifier and SDK/browser regression tests. These changes require CI, physical browser and production validation. No new cloud services or credentials are activated.

Still open: provider-wide storage reconciliation and telemetry, automatic rollback, persistent transfer resume and recipient permissions, discovery/clipboard automation, encrypted attachments and key rotation, call reconnection and consent-based recording, full Office fidelity and advanced PDF compression, video transcoding, push/webhooks, granular developer authentication, full translations/accessibility and physical/load/security testing. Optional provider integrations require verified free-only eligibility and real product value. No promise of universal peer connectivity without a relay.
