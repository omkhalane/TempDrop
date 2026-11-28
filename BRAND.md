# ZeroDrop brand guide

**Product name:** ZeroDrop. **Tagline:** Share instantly. Built to expire.

ZeroDrop is accountless, temporary sharing. Do not claim zero retention, zero knowledge or guaranteed privacy for all modes. Direct sharing and Secret Drop have different security properties from ordinary cloud transfers and rooms.

| Token | Dark value |
|---|---|
| Background | #05070A |
| Surface | #0B1117 |
| Elevated surface | #101822 |
| Border | #25364A |
| Text | #F5F7FA |
| Muted | #AEBED2 |
| Accent | #8BB0FF |
| Accent secondary | #00D1FF |

The mark combines an outlined drop and a Z. Use the SVG master in public/logo.svg, and the generated PNG install icons and OG image. Build generates raster assets using Next.js's installed sharp dependency. Keep explicit error and success labels; color alone is not a status indicator. Light and high contrast themes remain supported.

## Compatibility
The existing Worker name, deployed hostname, GitHub repository URL, storage IDs, cookie names, WebSocket protocol, CLI path and environment variables are deliberately unchanged. Renaming them without migration could break existing access or reset quotas. Public product text is ZeroDrop. The old name in these technical identifiers is intentional.
