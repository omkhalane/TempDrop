# Engineering roadmap

Implemented in this release: authenticated WebSocket invalidation and presence, file request inboxes, basic snippet previews, CLI, appearance options, manifest and safe offline fallback.

Remaining work: multi-file direct streaming/resume; QR camera scanning; trusted device and nearby discovery; TURN budget; voice/video/screen share; independently audited E2EE rooms; SDK/OpenAPI completeness, native clients, localization, manual assistive technology and real device tests; dependency remediation and load/incident metrics. No feature is declared complete without tests.

Application-level daily/monthly quota enforcement, signed anonymous identity, IP budgets, global pause, and status dashboard added. Cloudflare account analytics integration requires separate read-only credentials and is not implemented. CAPTCHA/Turnstile is optional future hardening; no device fingerprinting.

Workspace polish: multi-file direct ZIP, live pause/resume and ETA, QR camera scanning where supported, local media conversion, image zoom, mobile workspace navigation, text sizing, multiline composer, emergency maintenance switch. Still pending: disk streaming and cross-connection resumption, real account telemetry, TURN, calls, native apps, advanced device discovery, security dependency remediation, and external/manual testing.

ZeroDrop rebrand: public-facing product identity, shared blue design system, logo, install icons, social preview and brand guide. Infrastructure identifiers retained for continuity.

Private Drop, encrypted file metadata, password rotation, bounded expiry extension, initial transfer SDK/OpenAPI and Firefox/WebKit smoke tests added. Full browser-device interoperability, room E2EE and independent review are still pending.
