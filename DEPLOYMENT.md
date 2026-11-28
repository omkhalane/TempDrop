# Automatic Cloudflare deployment

Production: https://tempdrop.om-khalane-dev.workers.dev

The **Deploy ZeroDrop to Cloudflare** workflow runs after the **Build and integration tests** workflow succeeds on main. It deploys the verified commit, skips superseded commits, and checks production health and status. Pull requests never receive deployment credentials.

## One-time setup

1. In Cloudflare, create an API token using the Edit Cloudflare Workers template (scope it to the correct account; prefer worker-specific scope when supported). Obtain the account ID from the Workers dashboard or `npx wrangler@4 whoami`.
2. In GitHub, open Settings → Secrets and variables → Actions → New repository secret. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Do not put credentials in the repository or chat.
3. In Actions, run **Build and integration tests** on main using Run workflow. A successful run triggers deployment automatically.
4. Check **Deploy ZeroDrop to Cloudflare** in Actions and visit /status after success.

Direct links:
- https://dash.cloudflare.com/profile/api-tokens
- https://github.com/omkhalane/TempDrop/settings/secrets/actions
- https://github.com/omkhalane/TempDrop/actions

Alternatively, use Cloudflare Workers Builds for native Git integration. Use only one production deployment method to avoid duplicate deployments. If using Workers Builds instead, disconnect/disable this GitHub deploy workflow. Keep the Cloudflare account on Workers Free. No database, domain or extra paid service is required.

If a post-deployment check fails, inspect workflow logs and Cloudflare deployment history; the workflow reports the failure but does not automatically roll back.

## Branding compatibility
The public product is ZeroDrop. Keep the `tempdrop` Worker name, Durable Object identifiers and existing hostname until a deliberate migration is approved. The GitHub repository URL and credentials remain unchanged.

## Optional runtime credentials (web only)
Add these directly as encrypted Worker secrets on the existing `tempdrop` Worker, not in the repository, client bundle, or chat. Existing GitHub deployment credentials stay unchanged.

| Binding | Purpose |
|---|---|
| CLOUDFLARE_ANALYTICS_TOKEN | Read-only Account Analytics API token |
| CLOUDFLARE_ACCOUNT_ID | Existing 32-character account identifier |
| TURNSTILE_SITE_KEY | Public managed widget key, hostname tempdrop.om-khalane-dev.workers.dev |
| TURNSTILE_SECRET_KEY | Private Siteverify key |

No optional binding is required for deployment. Both keys in each pair activate their integration. Partial configuration is shown as incomplete; it does not lock out existing users. Turnstile is validated server-side with hostname/action verification and issues a 10-minute HttpOnly signed grant bound to the connection network. Existing admission quotas still apply. Never put master keys into `wrangler.jsonc`. `keep_vars` retains operator dashboard variables. Provider metrics are advisory, not billing-grade or used to permit requests. Live credential validation and real challenge completion must be tested after setup. No R2 or TURN activation is authorized. Remove the pair of optional keys to disable that integration.

### Analytics troubleshooting
The provider endpoint queries each dataset and time window separately. It returns only fixed diagnostic categories such as authentication, permissions, dataset_access, range_limit, no_data, timeout and query_error; raw upstream errors and tokens are never exposed. Check `/api/provider` and `/status` after deployment. A 401/authentication result requires checking the active token; permissions requires Account Analytics Read scoped to the same account; dataset/range failures may be provider plan restrictions. Do not upgrade the plan merely to enable optional telemetry. Missing samples remain null, not zero. Failed and partial snapshots are cached for two minutes, successful snapshots for ten minutes.

### Free-tier reference denominators
The provider dashboard shows measured requests against the published 100,000/day account Workers and 100,000/day account Durable Objects Free allowances. The individual ZeroDrop Worker shares the account limit, not a separate quota. Monthly denominators are calendar-day reference capacities only (not an official monthly quota or rollover); remaining daily headroom is an estimate. Provider analytics may be sampled or delayed. No admission or billing logic is changed.
