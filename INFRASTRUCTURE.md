# Infrastructure operations

This release keeps the existing Workers Free architecture and admission limits. No R2, paid relay, external VM, or paid database is required. Optional bindings are disabled until the owner verifies the account is on Workers Free. Do not enable paid plans or billing methods for this project.

## Default behavior

- Every file-bearing object admitted after this release is registered in the storage inventory for 48 hours. Up to eight objects are sampled every 15 minutes, oldest sample first. SQLite database size and file payload bytes are separate. The public aggregate covers only fresh observations from the last hour; it is not an account-wide total. Older objects, non-file-bearing rooms, quota/analytics objects and provider backups are not counted. The rolling admission budget never releases reservations early.
- Actual application-level deletion sends a best-effort cleanup acknowledgement to the registry. The first acknowledgement per active registration is recorded transactionally; duplicates do not increase the count. Daily aggregate counts (expired and removed) are retained for seven calendar days, independent of registration pruning. Legacy acknowledgements are not retroactively counted. An empty observed payload is not proof of deletion or backup erasure. Samples and audit counts can be incomplete during outages.
- GET /api/resources returns cached, independent account-level UTC daily provider queries. CPU is microseconds; duration is GB-seconds; SQL read/write counts and storage peaks are separately reported. KV/D1 metrics are read-only, even if no corresponding binding is configured. Errors are represented by fixed diagnostic codes and null values. See /status. Provider analytics never drive quota admissions.
- Explicit operational console records contain only the maintenance bucket, bounded counts and probe success flag. Wrangler invocation logging and tracing are disabled. Platform-level error metadata is controlled by the provider; review retention and access in the dashboard.
- GET /api/operator is disabled without OPERATOR_TOKEN. Generate 32 random bytes locally (e.g. openssl rand -hex 32) and configure it with wrangler secret put OPERATOR_TOKEN. Never commit it or pass it in a URL. /operator is a read-only diagnostics client, with no local credential storage.
- External read-only GitHub Actions uptime checks run hourly. Existing isolated synthetic probes run every 15 minutes. Neither is proof of continuous uptime.
- The default cron uses a durable deduplication bucket; it continues storage reconciliation during an operator pause but skips synthetic writes. Public sharing retains its existing quota behavior. Local tools may be available without sharing admission credits.
- Existing provider telemetry token must have account Analytics Read permission. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_ANALYTICS_TOKEN securely per DEPLOYMENT.md. Missing credentials/datasets remain unavailable, not zero.

## Optional integrations

Confirm the Free plan and quotas in the Cloudflare dashboard first. No account resources are provisioned by this repository or by the config generator. For only the features wanted, create a free KV namespace, free D1 database named zerodrop-operations, or queue named zerodrop-maintenance through the Cloudflare dashboard. Apply ops/d1/0001_maintenance.sql to that database before enabling D1. Do not provision unused resources.

Set the following GitHub repository Actions variables (not secrets for resource IDs):
- CONFIRM_WORKERS_FREE=yes — opt-in gate.
- OPERATIONS_KV_ID — existing KV namespace ID; caches the last aggregate maintenance event with one-day TTL.
- OPERATIONS_D1_ID — existing database UUID; records aggregate operational summaries, pruned to seven days on daily maintenance.
- ENABLE_ANALYTICS_ENGINE=yes — fixed maintenance event points only.
- MAINTENANCE_DISPATCH=direct (default), queue, or workflow. Queue and Workflow modes are alternatives, not concurrent dispatch; queue requires existing queue. Workflow mode uses the separate WorkflowEntrypoint wrapper. Both use bounded retries and durable time-bucket deduplication; neither processes user files.

Local configuration: run node scripts/infra-config.mjs with the same environment variables; it writes wrangler.infrastructure.jsonc (ignored by Git). The normal CI deploy generates it only when the explicit free-plan confirmation is present. Validate the optional config with Wrangler dry-run before deployment. Queue/Workflow optional integration must be tested on the real account. Telemetry sinks are best-effort: a successful reconciliation can still have a missing optional event.

## Rollback

Set ENABLE_AUTO_ROLLBACK=true only after checking rollback compatibility with the current schema, bindings and any migrations. The deployment workflow captures a healthy prior version, validates the exact newly deployed version, and only rolls back after repeated failure of the basic health endpoint and confirmation the active version has not changed. Quota exhaustion or failed synthetic status alone does not trigger rollback. It cannot undo storage mutations; never use it as database recovery. Test in a non-production environment before enabling. The default is disabled.

## Validation and free-only boundaries

The new tests cover deterministic inventory, cleanup acknowledgement, provider diagnostics, operator authentication and maintenance dispatch. Production provider queries, credentials, optional resource bindings, rollback, external uptime scheduling, load limits, and audit coverage still require real deployment validation. No guarantee of provider billing or backup erasure is made.

Cloudflare references:
- https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
- https://developers.cloudflare.com/kv/observability/metrics-analytics/
- https://developers.cloudflare.com/d1/observability/metrics-analytics/
- https://developers.cloudflare.com/workers/observability/logs/workers-logs/
- https://developers.cloudflare.com/queues/platform/pricing/
- https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/

### Optional legacy and namespace-wide inventory
Configure the Worker secret CLOUDFLARE_INVENTORY_TOKEN with the narrowest supported Workers read permission and the CLOUDFLARE_DROPS_NAMESPACE_ID variable with the actual Drop namespace ID. The existing account ID is also required. The optional scanner requests ten objects per maintenance interval, samples objects with stored data only, and uses a durable pagination cursor; a fully measured pass is cached for a day; a traversal with failed measurements is labelled partial and retried no earlier than one hour later. It stops a pass after 500 pages or seven days. A traversal can be incomplete and samples are not simultaneous; failed objects and the measured/listed counts are reported separately. No IDs, raw cursors or credentials are returned by the public API. It is not a cross-account billing total and does not alter admission reservations. Leave disabled until the token, namespace and free-tier headroom are verified.

The status endpoint also distinguishes matched physical SQLite samples, observed non-payload bytes (physical minus payload, not a billing measurement), and inconsistent size observations. Cleanup aggregate history contains no object identifiers and does not change upload reservations. Delivery of deletion acknowledgements remains best-effort; missing acknowledgements and provider backup retention are not inferred from these counters.
