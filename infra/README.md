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
| `migrate` | `prisma migrate deploy` ও plan seed চালিয়ে বন্ধ হয়; তারপর `api` চালু হয় |
| `postgres` | `deploycraft` ও `glitchtip` database |
| `redis` | Queue (BullMQ) |
| `registry` | build করা image রাখবে |
| `prometheus`, `loki`, `grafana` | Metric ও log |
| `glitchtip` | Error tracking |

`loki` চালু আছে, কিন্তু এখনো কেউ log পাঠায় না (runtime log আসবে T24-এ)।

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
