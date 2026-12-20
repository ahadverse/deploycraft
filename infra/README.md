# infra

পুরো platform একটা Docker Compose stack হিসেবে চলে। রোজকার development-এ এটা লাগে না (root [README](../README.md)); stack বা deploy যাচাই করতে লাগে।

## চালানো

Docker Engine ও Compose plugin লাগবে (Windows-এ WSL-এর ভেতরে বা Docker Desktop)। সব command repo root থেকে।

1. `cp infra/.env.example infra/.env`, তারপর পাঁচটা secret (`openssl rand -hex 32`) আর GitHub OAuth App-এর client ID ও secret বসান।
2. `docker compose -f infra/docker-compose.yml up -d --build --wait`
3. বন্ধ করতে `docker compose -f infra/docker-compose.yml down` (`-v` দিলে data-ও মুছে যায়)।

| ঠিকানা | কী |
|---|---|
| http://localhost/ | Dashboard |
| http://localhost/admin/ | Admin panel |
| http://localhost/api/v1/health | API |
| http://localhost:3001 | Grafana (user `admin`, password `.env`-এ) |
| http://localhost:8000 | GlitchTip (প্রথম account বানানোর পর sign-up বন্ধ) |

## Service

| Service | কাজ |
|---|---|
| `caddy` | বাইরে খোলা একমাত্র service। `/api/*` → `api`, `/admin/*` → `admin`, বাকি → `web` |
| `api`, `web`, `admin` | আমাদের তিনটা app |
| `worker` | GitHub event ও deployment queue; build, sandbox container চালানো, health check ও active deployment নির্বাচন |
| `migrate` | `prisma migrate deploy` ও plan seed চালিয়ে বন্ধ হয়; তারপর `api` চালু হয় |
| `postgres` | `deploycraft` ও `glitchtip` database |
| `redis` | Queue (BullMQ) |
| `registry` | build করা image রাখবে |
| `prometheus`, `loki`, `grafana` | Metric ও log |
| `glitchtip` | Error tracking |

`loki` runtime app container log গ্রহণ করে। Build log Postgres-এ batch আকারে থাকে এবং Redis Pub/Sub দিয়ে live SSE stream-এ যায়।

Deployment-এর build log live দেখতে authenticated API endpoint: `GET /api/v1/deployments/:id/logs/stream`। EventSource reconnect-এর `Last-Event-ID` এবং প্রথম সংযোগের `?after=<seq>` cursor সমর্থিত। Grafana-র Loki datasource-এ runtime app log খুঁজুন: `{service="deploycraft-app"}`; line-এর শুরুতে `deployment_id` ও `project_id` থাকে। Secret environment value Loki-তে পাঠানোর আগে mask করা হয়।

Worker project image তৈরি করতে Docker Engine API ব্যবহার করে এবং source repo পড়তে GitHub App installation token লাগে। `worker` এখন `node` non-root user-এ চলে; Docker socket সরাসরি পায় না। `docker-socket-proxy` শুধু `worker`-এর private `docker-api` network-এ Docker API দেয়; proxy-র port host-এ publish করা নেই। Container lifecycle API এখন চালু, কারণ runner-কে deployment container তৈরি, চালু, inspect ও সরাতে হয়; exec API বন্ধ আছে। তাই socket proxy ঝুঁকি কমালেও trusted worker-কে Docker host-এর ক্ষমতা দেওয়া থাকে।

T22 sandbox policy: deployment runtime-এ T23 runner-কে `backend/src/worker/core/sandbox.ts`-এর `ensureUserNetwork(userId)` এবং `getSandboxRunArgs(userId)` ব্যবহার করতে হবে। প্রতি user-এর আলাদা egress-enabled Docker bridge থাকবে (তাই outbound internet খোলা), কিন্তু অন্য user network-এ সরাসরি যোগাযোগ থাকবে না। Container-এর default resource limit 1 CPU, 512 MiB RAM, 128 PID; UID/GID `10001:10001`, সব Linux capability বাদ, `no-new-privileges`, read-only root filesystem এবং সীমিত `/tmp`। Worker নিজে 2 CPU, 2 GiB RAM, 512 PID-এ সীমাবদ্ধ।

T23 runner image build-এর পরে deployment container চালায় এবং Node HTTP health check পাস করা পর্যন্ত অপেক্ষা করে। T25-এর Caddy route ও database pointer update মিলেই healthy deployment-কে traffic দেয়। আগের healthy container রাখা হয়—rollback task T32 এলে সেটি কাজে লাগবে।

T25-এ `http://localhost/apps/<project-slug>/env-<environment-id>/` public app URL। Caddy-র private Admin API-তে প্রতি environment-এর stable-ID route থাকে। নতুন deployment healthy হওয়ার পরে worker সেটির gateway প্রস্তুত করে, তারপর Caddy route gracefulভাবে বদলায় এবং শেষে DB-এর current deployment pointer commit করে। Caddy restart হলে worker active deployment থেকে route পুনর্গঠন করে। App runtime container শুধু নিজের user network-এ থাকে; সীমিত Nginx gateway-ই app network ও private Caddy ingress network—দুটিতে যুক্ত।

Dockerfile/Nixpacks build-এর ভিতরের প্রতিটি RUN process-এ CPU/RAM/PID cap একইভাবে enforce করার portable BuildKit interface নেই; worker process-এর cap আছে, কিন্তু build sandbox-এর hard per-step limits আলাদা BuildKit/host configuration ছাড়া নিশ্চিত নয়।

Encrypted project env var পড়তে API ও worker একই key file পায়। `infra/.env`-এ `SECRETS_KEY_HOST_FILE`-কে repo-এর বাইরে রাখা key file-এর absolute path দিন; project env var ব্যবহার না করলে এটি unset রাখা যায়।

## GitHub App (T08)

Login-এর OAuth App থেকে এটা আলাদা। GitHub → Settings → Developer settings → **GitHub Apps** → New।

| Field | মান |
|---|---|
| Webhook URL | `<site>/api/v1/webhooks/github` (route আসবে T09-এ) |
| Webhook secret | `openssl rand -hex 32`; একই মান `GITHUB_WEBHOOK_SECRET`-এ |
| Repository permissions | Contents: Read-only, Pull requests: Read-only, Metadata: Read-only |
| Subscribe to events | Push, Pull request |

তৈরির পর **App ID** → `GITHUB_APP_ID`, আর **Generate a private key**-তে পাওয়া `.pem` → `GITHUB_APP_PRIVATE_KEY` (এক লাইনে, line break-এর জায়গায় `\n`)। তারপর App-টা যে repo-তে লাগবে সেখানে install করুন। Commit status ও PR comment (T66)-এর সময় write permission যোগ করতে হবে।

Code কোথায়:

- `backend/src/core/github/app.ts`: installation token (clone-এর জন্য, T12)।
- `backend/src/modules/webhooks`: `handleGithubDelivery` HMAC যাচাই করে job queue করে। T09-এর route-কে **raw body** দিতে হবে, তাই route-টা `app.ts`-এ `express.json()`-এর **আগে** `express.raw({ type: 'application/json' })` দিয়ে বসবে।
- Queue `github-events`, job-এর shape `githubEventJobSchema` (`packages/shared`)। Delivery ID-ই job ID, তাই একই delivery দুবার এলে একটাই job।

## এখনো বাকি (server পেলে)

- Deploy workflow ও staging।
- Domain: `SITE_ADDRESS` ও DNS-01 wildcard certificate।
- Cloudflare-এর পেছনে Caddy-তে `trusted_proxies` ও `client_ip_headers CF-Connecting-IP`, নইলে API Cloudflare-এর IP দেখবে।
- Firewall: Docker-এর publish করা port `ufw` মানে না, তাই "শুধু Cloudflare" নিয়ম `DOCKER-USER` chain-এ দিতে হবে।
- API এখন Postgres-এর মূল user দিয়ে connect করে। T27-এর (audit log অপরিবর্তনীয়) আগে আলাদা app role লাগবে।
