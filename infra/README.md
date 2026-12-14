# infra

পুরো platform একটা Docker Compose stack হিসেবে চলে। রোজকার development-এ এটা লাগে না (root [README](../README.md)); stack বা deploy যাচাই করতে লাগে।

## চালানো

Docker Engine ও Compose plugin লাগবে (Windows-এ WSL-এর ভেতরে বা Docker Desktop)। সব command repo root থেকে।

1. `cp infra/.env.example infra/.env`, তারপর চারটা secret বসান (`openssl rand -hex 32`)।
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
| `migrate` | `prisma migrate deploy` চালিয়ে বন্ধ হয়; তারপর `api` চালু হয় |
| `postgres` | `deploycraft` ও `glitchtip` database |
| `redis` | Queue (BullMQ) |
| `registry` | build করা image রাখবে |
| `prometheus`, `loki`, `grafana` | Metric ও log |
| `glitchtip` | Error tracking |

`loki` চালু আছে, কিন্তু এখনো কেউ log পাঠায় না (runtime log আসবে T24-এ)।

## এখনো বাকি (server পেলে)

- Deploy workflow ও staging।
- Domain: `SITE_ADDRESS` ও DNS-01 wildcard certificate।
- Cloudflare-এর পেছনে Caddy-তে `trusted_proxies` ও `client_ip_headers CF-Connecting-IP`, নইলে API Cloudflare-এর IP দেখবে।
- Firewall: Docker-এর publish করা port `ufw` মানে না, তাই "শুধু Cloudflare" নিয়ম `DOCKER-USER` chain-এ দিতে হবে।
- API এখন Postgres-এর মূল user দিয়ে connect করে। T27-এর (audit log অপরিবর্তনীয়) আগে আলাদা app role লাগবে।
