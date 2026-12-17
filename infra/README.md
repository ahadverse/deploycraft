# infra

পুরো platform একটা Docker Compose stack হিসেবে চলে। রোজকার development-এ এটা লাগে না (root [README](../README.md)); stack বা deploy যাচাই করতে লাগে।

## চালানো

Docker Engine ও Compose plugin লাগবে (Windows-এ WSL-এর ভেতরে বা Docker Desktop)। সব command repo root থেকে।

1. `cp infra/.env.example infra/.env`, তারপর পাঁচটা secret (`openssl rand -hex 32`) আর GitHub OAuth App-এর client ID ও secret বসান।
2. Env var encryption key বানান: `openssl rand -hex 32 > infra/env.key` (git-এ যায় না; অন্য জায়গায় রাখলে `SECRETS_KEY_PATH`-এ path দিন)। Server-এ file-টা uid 1000-এর পড়ার মতো হতে হবে। একটা offline copy রাখুন: হারালে save করা env var আর পড়া যাবে না।
3. `docker compose -f infra/docker-compose.yml up -d --build --wait`
4. বন্ধ করতে `docker compose -f infra/docker-compose.yml down` (`-v` দিলে data-ও মুছে যায়)।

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
| `caddy` | বাইরে খোলা একমাত্র service। `/api/*` ও `/webhooks/*` → `api`, `/admin/*` → `admin`, বাকি → `web` |
| `api`, `web`, `admin` | আমাদের তিনটা app |
| `migrate` | `prisma migrate deploy` ও plan seed চালিয়ে বন্ধ হয়; তারপর `api` চালু হয় |
| `postgres` | `deploycraft` ও `glitchtip` database |
| `redis` | Queue (BullMQ) |
| `registry` | build করা image রাখে (শুধু `127.0.0.1:5000`-এ) |
| `worker` | Build worker (T12, T13)। `--profile worker` দিলে তবেই চালু হয় |
| `prometheus`, `loki`, `grafana` | Metric ও log |
| `glitchtip` | Error tracking |

`loki` চালু আছে, কিন্তু এখনো কেউ log পাঠায় না (runtime log আসবে T24-এ)।

## Build worker ও site routing (T12, T13)

Deployment queue থেকে নিয়ে: clone → install → build → image push → container চালু → health check → Caddy route বদল → আগের container সরানো। একসাথে সর্বোচ্চ ২টা build, প্রতিটার সময়সীমা ১০ মিনিট। আপাতত শুধু **static site** (Node দিয়ে build হোক বা সরাসরি HTML); Node server ও Dockerfile আসবে T21-এ।

Stack-এর সাথে চালাতে (উপরের key file সহ):

```bash
docker compose -f infra/docker-compose.yml --profile worker up -d --build --wait
```

Code বদলানোর সময় worker host-এ চালানো যায় (`npm run dev:worker`)। তখনও Caddy, registry ও `deploycraft-apps` network Compose থেকেই আসে।

- Site-এর ঠিকানা `http://<project-slug>.<APPS_DOMAIN>` (ডিফল্ট `localhost`; browser নিজেই `*.localhost` চেনে)। Production ছাড়া অন্য environment: `<slug>--<environment>`।
- প্রতিটা environment-এর route `caddy/sites/env-<id>.caddy`-তে; মূল Caddyfile পুরো folder import করে।
- User-এর install ও build command শুধু `docker build`-এর ভেতরে চলে। Env var যায় BuildKit secret হিসেবে, image-এর `ARG`/`ENV`-এ থাকে না।
- Worker-এর খবর Redis channel `deployment:<id>`-এ যায় (status, step, log; secret mask করা)। Shape: `deploymentEventSchema` (`packages/shared`)। Log database-এ জমা হবে T24-এ।

যা এখনো নেই:

- Worker Docker socket সরাসরি পায় (host-এ root-এর সমান)। Socket proxy ও build-এর network isolation T22-এ। তার আগে অচেনা কারো repo build করবেন না।
- পুরনো image মোছা (T23)।
- Project delete করলে তার চলমান container ও route থেকে যায়।

## GitHub App (T08)

Login-এর OAuth App থেকে এটা আলাদা। GitHub → Settings → Developer settings → **GitHub Apps** → New।

| Field | মান |
|---|---|
| Webhook URL | `<site>/webhooks/github` (`/api/v1` ছাড়া) |
| Webhook secret | `openssl rand -hex 32`; একই মান `GITHUB_WEBHOOK_SECRET`-এ |
| Repository permissions | Contents: Read-only, Pull requests: Read-only, Metadata: Read-only |
| Subscribe to events | Push, Pull request |

তৈরির পর **App ID** → `GITHUB_APP_ID`, আর **Generate a private key**-তে পাওয়া `.pem` → `GITHUB_APP_PRIVATE_KEY` (এক লাইনে, line break-এর জায়গায় `\n`)। তারপর App-টা যে repo-তে লাগবে সেখানে install করুন। Commit status ও PR comment (T66)-এর সময় write permission যোগ করতে হবে।

Code কোথায়:

- `backend/src/core/github/app.ts`: installation token (clone-এর জন্য, T12)।
- `backend/src/modules/webhooks`: `handleGithubDelivery` HMAC যাচাই করে job queue করে। Route-টার **raw body** দরকার, তাই `app.ts`-এ সেটা `express.json()`-এর **আগে** বসানো।
- Queue `github-events`, job-এর shape `githubEventJobSchema` (`packages/shared`)। Delivery ID-ই job ID, তাই একই delivery দুবার এলে একটাই job।

## এখনো বাকি (server পেলে)

- Deploy workflow ও staging।
- User site-এর জন্য wildcard DNS ও certificate (`APPS_DOMAIN`, `APPS_SCHEME=https`)।
- Domain: `SITE_ADDRESS` ও DNS-01 wildcard certificate।
- Cloudflare-এর পেছনে Caddy-তে `trusted_proxies` ও `client_ip_headers CF-Connecting-IP`, নইলে API Cloudflare-এর IP দেখবে।
- Firewall: Docker-এর publish করা port `ufw` মানে না, তাই "শুধু Cloudflare" নিয়ম `DOCKER-USER` chain-এ দিতে হবে।
- API এখন Postgres-এর মূল user দিয়ে connect করে। T27-এর (audit log অপরিবর্তনীয়) আগে আলাদা app role লাগবে।
