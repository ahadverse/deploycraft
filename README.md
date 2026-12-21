# DeployCraft

Self-hosted deployment ও release প্ল্যাটফর্ম। `docs/`-এ project-টা KZ7-12 নামে আছে; কী বানাব তা সেখানকার PRD-তে।

| Folder | কী | Stack |
|---|---|---|
| `frontend/` | ইউজার ড্যাশবোর্ড | Next.js, TypeScript, Tailwind, TanStack Query |
| `admin/` | Admin panel | React, Vite, React Router, Tailwind, TanStack Query |
| `backend/` | API ও worker | Node.js, Express, TypeScript, Zod, Prisma, PostgreSQL |
| `packages/` | তিনটার ভাগ করা code | `shared` (Zod, type), `api-client`, `ui` |

## প্রথমবার setup

লাগবে: Node 24, PostgreSQL, Redis, Docker Engine/Desktop, Git ও Nixpacks। GitHub repo clone/build-এর জন্য OAuth App থেকে আলাদা GitHub App-এর installation access-ও লাগবে।

1. `npm run all` (root থেকে, সব folder-এর package একবারে)
2. তিনটা env file বানান (নিচের table), আর `backend/.env`-এর `DATABASE_URL`-এ নিজের password দিন।
3. `npm run db:setup` (database না থাকলে বানিয়ে নেবে)
4. macOS-এ একবার `brew install nixpacks` চালান; Docker Desktop চালু রাখুন। তারপর `npm run dev` চালান।

| Env file | কোথা থেকে বানাবেন | কী রাখবেন |
|---|---|---|
| `backend/.env` | `backend/.env.example` | সব secret: database, token, key |
| `frontend/.env.local` | `frontend/.env.example` | server-এর value; `NEXT_PUBLIC_` দিলে browser-এ যায় |
| `admin/.env.local` | `admin/.env.example` | কোনো secret নয়, সবই browser-এ যায় |

| ঠিকানা | |
|---|---|
| Frontend | http://localhost:3000 |
| Admin | http://localhost:5173/admin/ |
| API health | http://localhost:4000/api/v1/health |
| SSE demo | http://localhost:4000/api/v1/dev/sse |

## Command

| Command | কাজ |
|---|---|
| `npm run all` | সব folder-এর package install |
| `npm run dev` | API, worker, frontend ও admin একসাথে |
| `npm run dev:backend` | শুধু backend (পরিষ্কার log) |
| `npm run worker` | শুধু queue worker |
| `npm run dev:frontend`, `npm run dev:admin` | শুধু ওই app |
| `npm run dev:worker` | Build worker; Docker ও Redis লাগে ([infra/README.md](infra/README.md)) |
| `npm run typecheck` / `lint` / `test` / `build` | Code যাচাই |
| `npm run format` | Prettier |
| `npm run db:migrate` | Prisma migration |

নতুন package যোগ করতে root থেকে: `npx pnpm --filter backend add <name>` (`frontend`, `admin`-ও একইভাবে)। কোনো app folder-এ ঢুকে `npm i` দেবেন না।

## Env var-এর encryption key

User-এর env var database-এ AES-256-GCM দিয়ে encrypted থাকে। Key `.env`-এ রাখবেন না: repo-র বাইরে আলাদা file-এ রাখুন, আর `backend/.env`-এর `SECRETS_KEY_FILE`-এ শুধু তার path দিন। File বানাতে:

```bash
node -e "require('fs').writeFileSync(require('os').homedir() + '/.deploycraft.key', require('crypto').randomBytes(32).toString('hex'), { flag: 'wx' })"
```

- Key হারালে আগে save করা env var আর পড়া যাবে না। একটা offline copy রাখুন।
- Code: `encryptSecret` / `decryptSecret` (`core/secrets.ts`), build step-এর env আর log mask-এর জন্য `prepareBuildEnv` (`worker/core`)।

## Google OAuth login

Frontend-এর `/login` page থেকে Google বা GitHub দিয়ে sign in করুন। Google login চালাতে Google Cloud Console-এ OAuth client তৈরি করে `backend/.env`-এ `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, এবং `GOOGLE_CALLBACK_URL` সেট করুন। Local callback URL হলো `http://localhost:3000/api/v1/auth/google/callback`; Google OAuth client-এর authorized redirect URI-তেও এটি যোগ করুন। Google-only account দিয়ে login করা যাবে, তবে GitHub repository access-এর জন্য GitHub identity লাগে। Provider account linking এখনো নেই; Google ও GitHub দিয়ে sign in করলে আলাদা user তৈরি হবে।

## Response ও error

- সফল: `{ success: true, message?, data, meta? }`
- ব্যর্থ: `{ success: false, error: { code, message, details? } }`

**Backend**

- Response: `sendSuccess`, `sendCreated`, `sendPaginated`, `sendNoContent` (`core/http/api-response.ts`)।
- Error: `badRequest()`, `notFound()`, `conflict()` ইত্যাদি throw করুন (`core/errors/app-error.ts`)। `try/catch` লাগে না।
- সব error `core/errors/global-error-handler.ts` সামলায়: Zod → 400, duplicate → 409, অজানা error → 500 (ভেতরের তথ্য বাইরে যায় না)।

**Frontend ও admin**

- `apiFetch` শুধু `data` দেয়, list-এর জন্য `apiFetchPage` (`@deploycraft/api-client`)।
- API error নিজে থেকেই toast হয়; page crash করলে error page দেখায়।

## Backend-এ কাজের নিয়ম

- **SSE:** আগে permission যাচাই, তারপর `openSse(req, res)` (`core/http/sse.ts`)। Client-এ `subscribeToEvents`।
- **Router:** auth middleware প্রতিটি route-এ দিন, `router.use()`-এ নয়।
- **Module:** অন্য module শুধু `@/modules/<name>` দিয়ে import করবেন। ভুল হলে `npm run lint` ধরবে।

## Type কোথায় রাখবেন

নিয়ম: একটা type একবারই লেখা হবে, অন্য জায়গায় import / re-export হবে।

| Type | জায়গা |
|---|---|
| Entity ও API contract (তিন app-এর) | `packages/shared/src/types/<name>.ts` (Zod schema: `schemas`) |
| এক backend module-এর | `modules/<name>/<name>.types.ts` |
| এক frontend বা admin feature-এর | `features/<name>/types.ts` |
| এক app-এর অনেক জায়গার | ওই app-এর `src/types/` |

```ts
// packages/shared/src/types/project.ts
export interface Project {
  id: Id;
}

// backend/src/modules/projects/projects.types.ts
export type { Project } from '@deploycraft/shared';

// backend/src/modules/projects/index.ts
export type * from './projects.types';

// অন্য module থেকে (শুধু index দিয়ে)
import type { Project } from '@/modules/projects';
```

- ID: `Id` (number), আর BIGINT table-এর জন্য `BigId` (string)।
- `npm run lint` type দেখে যাচাই করে: `any` ব্যবহার, `await` ছাড়া promise ইত্যাদি ধরে।

## Build worker (T21)

GitHub push ও same-repository PR থেকে তৈরি deployment `deployment-builds` queue-তে যায়। Worker GitHub App token দিয়ে নির্দিষ্ট commit আনে। `rootDirectory`-তে Dockerfile থাকলে Docker build চলে; না থাকলে Nixpacks build চলে। তৈরি image `deploycraft/project-<id>:deployment-<id>` নামে Docker Engine-এ থাকে।

`ENV_CHANGE` trigger-সহ deployment-এ Docker এবং Nixpacks দুটোই `--no-cache` দিয়ে চলে। অন্য build-এ cache ব্যবহার করা যায়। Build log `build_logs` table-এ জমা হয় এবং secret value mask করা হয়। Build সফল হলে image reference ও BUILD step-এর status সংরক্ষিত হয়; সম্পূর্ণ deployment সফল কি না পরের deploy worker ঠিক করবে।

Docker Compose-এর worker image তৈরির জন্য `/var/run/docker.sock` ব্যবহার করে। এতে Docker Engine-এর build access লাগে, তাই কেবল বিশ্বস্ত project build করার পরিবেশে worker চালাবেন। Worker image-এ Docker CLI ও Nixpacks আছে।
