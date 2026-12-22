# DeployCraft

A self-hosted platform to deploy apps from GitHub, manage releases and incidents, and track delivery metrics.

## Features

### Sign in
- Sign in with GitHub or Google.

### Projects and environments
- Create a project straight from a GitHub repository.
- Build settings per project: framework, install command, build command, output directory, root directory, Node version.
- Several environments per project (for example production and staging), each tied to its own branch, with a live status.

### Environment variables
- Add, edit and delete variables per environment, or paste a whole `.env` file.
- Values are encrypted in the database (AES-256-GCM); secret values are never shown again and are masked in logs.
- Compare the variables of two environments side by side.

### Deployments
- Push to deploy: a push or pull request on GitHub starts a deployment automatically; manual deploys are also possible.
- Builds with the repository's Dockerfile, or with Nixpacks when there is none; static sites and Node apps are supported.
- Step-by-step progress: clone, install, build, push, start, health check, traffic switch, cleanup.
- Live build log in the browser, with auto-scroll and search.
- Runtime logs of the running app.
- Cancel, retry, redeploy and one-click rollback to an earlier deployment.
- Preview deployments for pull requests.

### Domains and HTTPS
- Every project gets its own subdomain on the platform.
- Connect a custom domain; ownership is checked through DNS (TXT plus CNAME or A record).
- Automatic HTTPS certificates for verified domains.
- Redirects between domains, such as `www` to the bare domain.

### Releases
- Versioned releases with title, tag and notes.
- Link deployments to a release and publish it.
- Release checklist and changelog.

### Incidents
- Report incidents with severity (SEV1 to SEV4) and track them from open to closed.
- Timeline of every change and comment.
- Post-mortem with root cause, resolution, lessons and action items.
- Traceability: see which release and deployment led to which incident.

### Analytics
- The four DORA metrics: deployment frequency, lead time for changes, change failure rate and time to restore.
- Usage and request statistics per project, rolled up by day and hour.

### Audit log
- Every change is recorded with who, what, when and from where, including the before and after values.
- Entries are hash-chained, so tampering can be detected.
- Filter the log and export it as CSV.

### Cron jobs
- Scheduled jobs per environment with standard cron expressions, an on/off switch and run history.

### Admin panel
- Users: search, suspend and unsuspend.
- Projects: search, disable and enable.
- Sub-admins with per-area permissions.
- Plans with limits on projects, build minutes, bandwidth, memory and CPU.
- System health: database, Redis and build queue.
- Abuse reports: review, resolve or dismiss.
- Platform-wide audit log with CSV export.

### Operations
- Monitoring and alerts with Prometheus, Grafana and Loki.
- Daily database backups.
