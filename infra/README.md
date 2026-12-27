# infra

পুরো platform একটা Docker Compose stack হিসেবে চলে। রোজকার development-এ এটা লাগে না (root [README](../README.md)); stack বা deploy যাচাই করতে লাগে।

## চালানো

Docker Engine ও Compose plugin লাগবে (Windows-এ WSL-এর ভেতরে বা Docker Desktop)। সব command repo root থেকে।

1. `infra/.env` ফাইল বানান। তাতে পাঁচটা secret (প্রতিটা `openssl rand -hex 32`): `POSTGRES_PASSWORD`, `GLITCHTIP_DB_PASSWORD`, `GLITCHTIP_SECRET_KEY`, `GRAFANA_ADMIN_PASSWORD`, `JWT_SECRET`, আর GitHub OAuth App-এর `GITHUB_CLIENT_ID` ও `GITHUB_CLIENT_SECRET`।
2. Env var encryption key বানান: `openssl rand -hex 32 > infra/env.key` (git-এ যায় না; অন্য জায়গায় রাখলে `SECRETS_KEY_PATH`-এ path দিন)। Server-এ file-টা uid 1000-এর পড়ার মতো হতে হবে। একটা offline copy রাখুন: হারালে save করা env var আর পড়া যাবে না।
3. `docker compose -f infra/docker-compose.yml up -d --build --wait`
4. বন্ধ করতে `docker compose -f infra/docker-compose.yml down` (`-v` দিলে data-ও মুছে যায়)।

| ঠিকানা | কী |
|---|---|
| http://localhost/ | Dashboard |
| http://localhost:8080 | Admin panel |
| http://localhost/api/v1/health | API |
| http://localhost:3001 | Grafana (user `admin`, password `.env`-এ) |
| http://localhost:8000 | GlitchTip (প্রথম account বানানোর পর sign-up বন্ধ) |

## Service

| Service | কাজ |
|---|---|
| `caddy` | বাইরে খোলা একমাত্র service। `/api/*` ও `/webhooks/*` → `api`, বাকি → `web`; `ADMIN_ADDRESS`-এ (local `:8080`) → `admin` |
| `api`, `web`, `admin` | আমাদের তিনটা app |
| `worker` | GitHub event ও deployment queue; build, sandbox container চালানো, health check ও active deployment নির্বাচন |
| `migrate` | `prisma migrate deploy` ও plan seed চালিয়ে বন্ধ হয়; তারপর `api` চালু হয় |
| `postgres` | `deploycraft` ও `glitchtip` database |
| `redis` | Queue (BullMQ) |
| `registry` | build করা image রাখে (শুধু `127.0.0.1:5000`-এ) |
| `worker` | Build worker (T12, T13)। `--profile worker` দিলে তবেই চালু হয় |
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

## Build worker ও site routing (T12, T13)

Deployment queue থেকে নিয়ে: clone → install → build → image push → container চালু → health check → Caddy route বদল → আগের container সরানো। একসাথে সর্বোচ্চ ২টা build, প্রতিটার সময়সীমা ১০ মিনিট। আপাতত শুধু **static site** (Node দিয়ে build হোক বা সরাসরি HTML); Node server ও Dockerfile আসবে T21-এ।

Stack-এর সাথে চালাতে (উপরের key file সহ):

```bash
docker compose -f infra/docker-compose.yml --profile worker up -d --build --wait
```

Code বদলানোর সময় worker host-এ চালানো যায় (`npm run dev:worker`)। তখনও Caddy, registry ও `deploycraft-apps` network Compose থেকেই আসে।

- Site-এর ঠিকানা `http://<project-নাম>-<৪ digit>.<APPS_DOMAIN>`; প্রথম অংশটা Settings → Domains থেকে বদলানো যায় (ডিফল্ট `localhost`; browser নিজেই `*.localhost` চেনে)। Production ছাড়া অন্য environment: `<slug>--<environment>`।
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

## Server-এ deploy

নিচে `example.com` আপনার domain। Server: Ubuntu 24.04, কমপক্ষে 2 vCPU, 4 GB RAM, 60 GB SSD (ভালো: 4 vCPU, 8 GB)।

### ১. DNS

তিনটা A record, সবগুলো server-এর IPv4-এ:

| Record | কী |
|---|---|
| `example.com` | Dashboard ও API |
| `admin.example.com` | Admin panel |
| `api.example.com` | ঐচ্ছিক: বাইরে থেকে API ডাকার ঠিকানা (`API_ADDRESS`)। Dashboard নিজের ঠিকানাতেই `/api` ডাকে, তাই login callback `example.com`-এই থাকবে |
| `*.apps.example.com` | User-এর site (`<project-slug>.apps.example.com`) |

User site-এর জন্য `example.com` নয়, আলাদা `apps.example.com` ব্যবহার করুন: নইলে `admin` নামের project আর admin panel একই ঠিকানা চাইবে, আর Caddy পুরো config ফেলে দেবে।

Cloudflare হলে record-গুলো **DNS only** (ধূসর মেঘ) রাখুন: Caddy নিজেই HTTPS certificate নেয়, আর API তখন user-এর আসল IP দেখে।

### ২. GitHub

Production-এর জন্য local-এরগুলো থেকে আলাদা দুটো app:

- **OAuth App** (login): Homepage `https://example.com`, callback `https://example.com/api/v1/auth/github/callback`।
- **GitHub App**: উপরের [GitHub App (T08)](#github-app-t08) অংশ, Webhook URL `https://example.com/webhooks/github`। যে repo deploy হবে, সেখানে install করুন।
- Google login চাইলে Google Cloud Console-এ callback `https://example.com/api/v1/auth/google/callback`।

### ৩. Code server-এ আনা

Remote branch-গুলোতে বারবার malware ঢোকানো হয়েছে, তাই পরিষ্কার জানা local branch থেকে পাঠানোই নিরাপদ। PC-তে repo root থেকে:

```bash
git archive --format=tar.gz -o deploycraft.tar.gz ahad
scp deploycraft.tar.gz <user>@<server-ip>:~
```

Server-এ:

```bash
sudo mkdir -p /var/www/deploycraft && sudo chown "$USER" /var/www/deploycraft
tar -xzf ~/deploycraft.tar.gz -C /var/www/deploycraft && cd /var/www/deploycraft
```

`git clone` করলেও চলে। দুই ক্ষেত্রেই `deploy.sh` আগে চেনা malware খোঁজে, পেলে deploy করে না।

### ৪. Server একবার প্রস্তুত করা

```bash
sudo bash infra/scripts/server-setup.sh
```

এটা Docker ও Compose বসায়, user container-এর log-এর সীমা দেয়, 4 GB swap বানায় (না থাকলে), firewall-এ শুধু SSH, 80 ও 443 খোলে, আর রোজকার backup ও সাপ্তাহিক image পরিষ্কারের cron বসায়। শেষে logout করে আবার login করুন, যাতে `sudo` ছাড়া `docker` চলে।

### ৫. `infra/.env` ও key

```bash
openssl rand -hex 32 > infra/env.key
sudo chown 1000:1000 infra/env.key && sudo chmod 400 infra/env.key
```

`infra/.env` ফাইলে:

| Setting | মান |
|---|---|
| `POSTGRES_PASSWORD`, `GLITCHTIP_DB_PASSWORD`, `GLITCHTIP_SECRET_KEY`, `GRAFANA_ADMIN_PASSWORD`, `JWT_SECRET` | প্রতিটা `openssl rand -hex 32` |
| `SITE_ADDRESS` | `example.com` |
| `ADMIN_ADDRESS` | `admin.example.com` |
| `FRONTEND_URL` | `https://example.com` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Production OAuth App থেকে |
| `GITHUB_CALLBACK_URL` | `https://example.com/api/v1/auth/github/callback` |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` | Production GitHub App থেকে |
| `APPS_DOMAIN`, `APPS_SCHEME` | `apps.example.com`, `https` |
| `SERVER_IP` | Server-এর IPv4 |
| `GOOGLE_*` | ঐচ্ছিক |

`env.key` আর `infra/.env`-এর একটা copy server-এর বাইরে (password manager) রাখুন। Key হারালে save করা env var আর পড়া যাবে না।

### ৬. চালু করা

```bash
bash infra/scripts/deploy.sh
```

প্রথমবার ১০–১৫ মিনিট লাগে। Migration নিজে চলে। তারপর প্রথম admin account:

```bash
docker compose -f infra/docker-compose.yml --profile tools run --rm admin-create --email you@example.com --name "Your Name"
```

Password একবারই দেখায়। ভুলে গেলে একই command-এ `--name`-এর বদলে `--reset-password`।

### ৭. যাচাই

- `https://example.com/api/v1/health` → 200
- `https://example.com` → GitHub দিয়ে login
- `https://admin.example.com` → admin login
- একটা project import করে deploy → `https://<project-slug>.apps.example.com`। নতুন site-এর certificate প্রথমবার কয়েক সেকেন্ড নেয়।

Grafana ও GlitchTip শুধু server-এর ভেতরে খোলা। PC থেকে SSH tunnel দিয়ে:

```bash
ssh -L 3001:localhost:3001 -L 8000:localhost:8000 <user>@<server-ip>
```

তারপর http://localhost:3001 ও http://localhost:8000।

### CI/CD: `main` push করলেই deploy

Server-এ একবার `sudo bash infra/scripts/cd-setup.sh`। তারপর GitHub-এর `main`-এ push বা merge হলেই deploy হয়:

```bash
git push origin main
```

- Server প্রতি মিনিটে GitHub-এর `main` দেখে (`hooks/github.sh`, cron)। Repo public, তাই GitHub-এ কোনো secret বা SSH key লাগে না। Log: `/var/log/deploycraft-github.log`।
- GitHub-এ `main`-এর history বদলে গেলে (force push) server সেটা নেয় না।
- GitHub ছাড়া সরাসরি: PC-তে একবার `git remote add vps <user>@<server-ip>:/var/git/deploycraft.git`, তারপর `git push vps main`। Server শুধু `main` নেয়, অন্য branch ফিরিয়ে দেয়।
- আগে malware scan, তারপর typecheck, lint ও test (`infra/ci.Dockerfile`)। কোনোটা fail করলে push আটকে যায়, server আগের মতোই থাকে।
- পাস করলে `/var/www/deploycraft`-এ checkout করে `deploy.sh` চালায়। শুধু বদলানো service নতুন করে build ও restart হয়। Log: `/var/log/deploycraft-deploy.log`।
- আগের commit-এ ফিরতে `git push --force vps <commit>:main`। Database migration ফেরত যায় না।
- Hook বা `scan.sh` বদলালে server-এ `cd-setup.sh` আবার চালান: push নিজে থেকে এগুলো বদলায় না।

### Backup

প্রতিদিন রাত ৩টায় `/var/backups/deploycraft`-এ দুটো database-এর dump, `env.key` আর `infra/.env`; ১৪ দিনের dump থাকে। Log: `/var/log/deploycraft-backup.log`। হাতে: `sudo bash infra/scripts/backup.sh`।

এগুলো একই server-এ, তাই server গেলে backup-ও যায়। মাঝে মাঝে PC-তে নামান:

```bash
ssh <user>@<server-ip> "sudo tar -C /var/backups -cz deploycraft" > deploycraft-backup.tar.gz
```

Restore (stack চালু অবস্থায়):

```bash
docker compose -f infra/docker-compose.yml exec -T postgres pg_restore -U deploycraft -d deploycraft --clean --if-exists < deploycraft-<সময়>.dump
```

### জেনে রাখুন

Deploy আটকায় না, কিন্তু user বাড়ার আগে দেখতে হবে:

- Worker Docker socket সরাসরি পায়, যা host-এ root-এর সমান। উপরে যে socket proxy-র কথা আছে, সেটা compose-এ এখনো নেই (T22)।
- API Postgres-এর মূল user দিয়ে connect করে। T27-এর আগে আলাদা app role লাগবে।
- Registry পুরনো image কখনো মোছে না: `registry-data` volume বাড়তেই থাকে।
- প্রতিটা user site নিজের certificate নেয়। Let's Encrypt একটা domain-এ সপ্তাহে ৫০টা দেয়; এর বেশি নতুন site লাগলে wildcard certificate (DNS-01, DNS plugin সহ custom Caddy build) লাগবে।
- Path-ভিত্তিক routing-এর code (`caddy-routing.ts`, `CADDY_ADMIN_URL`) এখন কোথাও ডাকা হয় না; চালু routing subdomain-ভিত্তিক (`caddy.ts`)।
