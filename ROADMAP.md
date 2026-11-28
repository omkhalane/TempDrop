# ZeroDrop web roadmap

Scope: responsive web application and installable PWA only. No native Android, iOS or desktop apps, extension distribution or app-store fees. Existing internal Worker/storage identifiers retained.

Implemented: temporary cloud and direct ZIP sharing, Secret and Private Drop, client-held file keys and encrypted metadata, rooms with authenticated WebSocket notifications, file requests, snippets, media lab, sender controls, status and application quotas, maintenance gate, initial SDK/OpenAPI and cross-engine smoke coverage. Dependency upgrades merged in PR #10.

This release adds optional Turnstile verification, provider request analytics and configuration documentation. Live credentials are deferred; mock tests cannot prove live provider access. No paid service activated.

Remaining: actual storage accounting and provider billing/DO storage/CPU/SQL telemetry, automatic rollback and historical uptime, large-file disk streaming and disconnected recovery, folder preservation, nearby pairing/trusted devices, calls and screen sharing, independently reviewed encrypted rooms, advanced chat/media tools, persistent opt-in history and notifications, settings/accessibility/localization, complete web API/SDK/MCP, PWA share target, cross-browser full regressions and physical/network/load/security testing. TURN/R2 are optional and disabled until separately approved and capped. Independent review remains an external requirement.
