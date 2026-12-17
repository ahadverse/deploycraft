# KZ7-12 টিম টাস্ক প্ল্যান v2

খসড়া · Dec 17, 2026 · টিমের সম্মতি পেলে [আগের plan](<KZ7-12 টিম টাস্ক প্ল্যান.pdf>)-এর বদলি হবে।
কী বানাতে হবে তা PRD-তে; ticket নম্বর (T01–T74) আগেরগুলোই।

**মূল কথা:** কাজ শুরু করতে অন্যের code-এর জন্য বসে থাকা নয়। আগে চারটা ছোট কাজ (S1–S4), তারপর প্রত্যেকে
নিজের তালিকা ধরে seed data, fake worker আর shared type দিয়ে এগোবে। আসল জিনিস তৈরি হলে পরে জোড়া লাগবে।
Dependency পুরো উঠে যায় না; "শুরুর আগে লাগবে" থেকে "পরে জোড়া লাগবে" হয়।

> ⚠️ S1 শেষ না হওয়া পর্যন্ত GitHub-এর `main` আর `mehadi` pull বা checkout করবেন না: ওগুলোতে malware আছে।

## আগের plan-এ কোথায় আটকাচ্ছিল

- আজকের অবস্থায় ওই plan মানলে Dev 3, Dev 4 আর Dev 6 **একটা ticket-ও ধরতে পারেন না**। তিনজনই Dev 2-এর
  API (T11, T28)-এর পেছনে।
- "নম্বরের ক্রমেই কাজ এগোবে" আর `T01 > T02 > …` তালিকা পড়ে মনে হয়, আগের নম্বর শেষ না হলে পরেরটা ধরা যাবে না।
- সবার code জমার এক জায়গা (`develop`) নেই, তাই একজনের কাজ অন্যজন সময়মতো পান না।
- Definition of Done-এ "staging-এ চালিয়ে দেখা" আছে, কিন্তু staging এখনও নেই।

## নতুন নিয়ম

1. **নম্বর শুধু নাম।** নিজের তালিকার পরেরটা ধরুন; sprint শেষ হওয়ার অপেক্ষা নেই।
2. **Contract আগে।** Request আর response-এর shape `packages/shared`-এ প্রায় সবই আছে। ওটা ধরে UI আর API আলাদাভাবে
   বানান। বদলাতে হলে ছোট আলাদা PR দিন, আর যারা ব্যবহার করে তাদের জানান।
3. **অন্যের জিনিস না থাকলে নকল দিয়ে চালান:** seed data, fake worker, বা shared type দিয়ে লেখা mock।
4. **ছোট PR, প্রতিদিন `develop`-এ।** রিভিউ একদিনের মধ্যে; জোড়ার মানুষ না পারলে অন্য যে কেউ।
5. **জোড়া লাগানো:** দুই দিকের ticket যে sprint-এ শেষ হয়, সেই sprint-এই নকল সরিয়ে আসলটা বসাবেন যিনি নকল ব্যবহার করেছেন।
6. আটকে গেলে standup-এর অপেক্ষা না করে সাথে সাথে জানান।

## Step 0: আগে এই চারটা

| ID | কাজ | কে | কার জন্য |
|---|---|---|---|
| S1 | `main` ও `mehadi` থেকে malware সরানো (পরিষ্কার commit: `aed41f0`, `02f3bcd`), যে account থেকে force-push হয়েছে তার token ও session বাতিল, সবার PC পরীক্ষা। তারপর পরিষ্কার `ahad` থেকে `develop` (T09-এর fix আর T10 সহ)। | Dev 1 | সবার |
| S2 | Demo seed: user, project, ৩টি environment, env var (`encryptSecret` দিয়ে), deployment (step ও log সহ), release, incident, audit row, usage। | Dev 2 | Dev 3, 4, 5, 6 |
| S3 | Dev login (production-এ বন্ধ, seed user হয়ে ঢোকা), `core`-এ project মালিকানা যাচাইয়ের helper, আর আপাতত খালি `recordAudit()`। | Dev 2 | সবার |
| S4 | Deployment event contract (Redis channel ও payload, `packages/shared`-এ) আর fake worker: একটা deployment ধাপে ধাপে চালিয়ে step ও log লেখে। | Dev 3 (contract রিভিউ Dev 1) | Dev 1, 3, 6 |

সবার PC-তে PostgreSQL আর Redis লাগবে। Env var seed করতে `SECRETS_KEY_FILE` লাগবে (README দেখুন)।

**Step 0 চলার সময়ও বসে থাকা নেই।** আজই ধরা যায়: Dev 5-এর T19 ও T53, Dev 6-এর T36 ও T39। Dev 3 (T16) আর
Dev 4 (T17) নিজেদের UI shared type দিয়ে mock data-তে শুরু করতে পারেন।

## কী হয়ে গেছে

T03, T04, T05, T06, T08, T09, T10। আংশিক: T02 (staging বাকি), T07 (বেশিরভাগ endpoint-এর OpenAPI বাকি;
যার যার ticket-এর সাথে লেখা হবে)।

## প্রত্যেকের কাজের তালিকা

উপর থেকে নিচে ক্রম। "শুরুর আগে" মানে নিজের ticket বা Step 0; "পরে জোড়া" মানে অন্যের যে কাজ তৈরি হলে নকল
সরাতে হবে। শুরু করতে সেটা লাগে না।

### Dev 1 · Ahad Hossain: Platform ও DevOps

| Ticket | কাজ | Sprint | শুরুর আগে | পরে জোড়া |
|---|---|---|---|---|
| S1 | GitHub পরিষ্কার করা ও `develop` branch | 1 | — | — |
| T12 | Static build worker (S4-এর contract মেনে) | 1–2 | — | T29 (Dev 3) |
| T13 | Caddy routing (static) | 1–2 | T12 | — |
| T21 | Node/Dockerfile build worker | 3 | T12 | — |
| T22 | Sandbox ও isolation | 3 | T21 | — |
| T23 | Container runner, traffic switch | 3 | T21 | — |
| T24 | Live log pipeline | 3 | T12 | — |
| T25 | Caddy routing, zero-downtime | 3 | T13, T23 | — |
| T40 | Custom domain ও TLS | 4 | T25 | — |
| T41 | Rollback ও preview infra | 4 | T23 | — |
| T54 | Usage metering | 5 | T23 | — |
| T55 | Monitoring ও alert | 5 | T01 | — |
| T56 | Backup ও recovery | 5 | T01 | — |
| T68 | Rate limit ও abuse control | 6 | T54 | — |
| T69 | Load ও failure test | 6 | T22, T41 | T42 (Dev 3) |
| T01 | VPS setup (পিছানো; T55, T56-এর আগে লাগবে) | পরে | — | — |

### Dev 2 · Mehedi Shisir: Auth, Project ও Admin API

| Ticket | কাজ | Sprint | শুরুর আগে | পরে জোড়া |
|---|---|---|---|---|
| S2 | Demo seed data | 1 | — | — |
| S3 | Dev login, মালিকানা helper, `recordAudit()` stub | 1 | — | — |
| T11 | Project ও Environment API | 1–2 | S3 | — |
| T26 | Env API (encrypted, masked) | 3 | T11 | — |
| T28 | Admin API: user, project, suspend | 3 | S3 | — |
| T43 | Sub Admin API | 4 | T28 | — |
| T44 | API token | 4 | S3 | — |
| T45 | Plans API | 4 | T28 | — |
| T57 | System, abuse, announcement API | 5 | T28 | T54 (Dev 1) |
| T70 | API integration test ও security review | 6 | T26, T44, T57 | T58 (Dev 5) |

### Dev 3 · Abu Taher: Deployment, log ও cron

| Ticket | কাজ | Sprint | শুরুর আগে | পরে জোড়া |
|---|---|---|---|---|
| S4 | Deployment event contract ও fake worker | 1 | — | — |
| T14 | Deployment record API | 1–2 | S2 (Dev 2), S3 (Dev 2) | T11 (Dev 2) |
| T15 | Webhook event থেকে deployment | 1–2 | T14 | — |
| T16 | Deployment history UI | 1–2 | T14 | — |
| T29 | Stepper UI | 3 | T16, S4 | T12 (Dev 1) |
| T30 | SSE endpoint | 3 | S4 | T24 (Dev 1) |
| T31 | Log viewer | 3 | T30 | — |
| T32 | Cancel, retry, redeploy, rollback | 3 | T16, S4 | T23 (Dev 1) |
| T42 | Cron runner (আগে endpoint call) | 4 | T14 | T23 (Dev 1) |
| T46 | Cron job API ও UI | 4 | T42 | — |
| T59 | Preview deployment UI | 5 | T16 | T41 (Dev 1) |
| T60 | Runtime log viewer | 5 | T31 | T24 (Dev 1) |
| T71 | পলিশ ও Playwright E2E | 6 | T32 | T25 (Dev 1) |

### Dev 4 · Shahariar Bhuiyan: Release ও Incident

| Ticket | কাজ | Sprint | শুরুর আগে | পরে জোড়া |
|---|---|---|---|---|
| T17 | Release API ও UI | 1–2 | S2 (Dev 2), S3 (Dev 2) | T11 (Dev 2) |
| T18 | Incident API | 1–2 | T17 | T14 (Dev 3) |
| T33 | Incident timeline | 3 | T18 | — |
| T34 | Incident list ও detail | 3 | T18 | — |
| T47 | Checklist, changelog, calendar, compare | 4 | T17 | — |
| T61 | Traceability view | 5 | T33 | — |
| T62 | Post-mortem | 5 | T33 | — |
| T72 | Public status page | 6 | T33 | — |

### Dev 5 · Roxy Bhuiyan: Audit, Analytics ও DORA

| Ticket | কাজ | Sprint | শুরুর আগে | পরে জোড়া |
|---|---|---|---|---|
| T19 | Audit data model (schema আছে; মিলিয়ে দেখা) | 1 | — | — |
| T27 | Audit middleware, hash chain | 1–2 | T19 | S3 (Dev 2) |
| T20 | DORA SQL design | 1–2 | — | S2 (Dev 2) |
| T35 | Audit log page | 3 | T27 | — |
| T48 | Environment comparison | 4 | S2 (Dev 2), S3 (Dev 2) | T26 (Dev 2) |
| T49 | Audit CSV export | 4 | T35 | — |
| T53 | Analytics ingest (নমুনা Caddy log দিয়ে) | 4 | — | T25 (Dev 1) |
| T58 | Admin audit log ও export | 5 | T27 | — |
| T63 | Request ও usage rollup | 5 | T53 | T54 (Dev 1) |
| T64 | Analytics, usage, DORA page | 5 | T20, T63 | — |
| T73 | Report query tuning | 6 | T64 | — |

### Dev 6 · Mohsin Hossain: Frontend, Admin UI ও notification

| Ticket | কাজ | Sprint | শুরুর আগে | পরে জোড়া |
|---|---|---|---|---|
| T36 | Project তৈরির flow (UI) | 1–2 | — | T11 (Dev 2) |
| T37 | Project overview ও settings | 1–2 | T36 | T11 (Dev 2) |
| T38 | Env editor | 3 | T37 | T26 (Dev 2) |
| T39 | Admin UI: user ও project | 3 | — | T28 (Dev 2) |
| T50 | Domains UI | 4 | T37 | T40 (Dev 1) |
| T51 | Onboarding ও outbound IP | 4 | T37 | — |
| T52 | Admin UI: Sub Admin ও plans | 4 | T39 | T43 (Dev 2), T45 (Dev 2) |
| T65 | Notifications API ও UI | 5 | S2 (Dev 2), S3 (Dev 2) | T14 (Dev 3) |
| T66 | GitHub commit status ও PR comment | 5 | S2 (Dev 2), S4 (Dev 3) | T14 (Dev 3) |
| T67 | Admin UI: health, abuse, announcement | 5 | T39 | T57 (Dev 2) |
| T74 | UI পলিশ, a11y, mobile | 6 | T50, T51, T67 | — |

## আগের plan থেকে যা বদলাল

| কী | আগে | এখন | কেন |
|---|---|---|---|
| T27, T58 (audit) | Dev 2 | Dev 5 | Audit পুরোটা একজনের হাতে; Dev 2 ↔ Dev 5 আসা-যাওয়া বন্ধ |
| T42 (cron runner) | Dev 1 | Dev 3 | Cron পুরোটা একজনের হাতে। আগে endpoint call; command চালানো T23-এর পর |
| T53 (analytics ingest) | Dev 1 | Dev 5 | Analytics pipeline একজনের হাতে; নমুনা log দিয়ে বানানো যায় |
| T27, T36, T37 | Sprint 3 | Sprint 1–2 | আগে ধরা যায় |
| T53 | Sprint 5 | Sprint 4 | T63-এর আগে লাগে |
| OpenAPI (T07-এর বাকি) | Dev 2 | যার যার module | একজনের জন্য সবার অপেক্ষা নেই |

## যে ঝুঁকি থেকে যায়

- আসল deploy pipeline (T12, T13, T21–T25) একা Dev 1-এর, আর VPS ও Docker-এর কাজ আপাতত পিছানো। Fake worker
  অন্যদের আটকাবে না, কিন্তু এগুলো সময়মতো শুরু না হলে **Sprint 3-এর MVP পিছাবে**।
- শেষের তিনটা test (T69, T70, T71) সবার আসল কাজ ছাড়া শেষ করা যাবে না।
- Server না হলে T55, T56 ধরা যাবে না।

## Definition of Done

- PR `develop`-এ merge, ১ জনের অনুমোদন, CI সবুজ
- API হলে OpenAPI-তে লেখা, Zod validation আছে
- মালিকানা যাচাই আর `recordAudit()` যেখানে দরকার
- Unit বা integration test
- UI-তে loading, খালি আর error অবস্থা
- Staging না হওয়া পর্যন্ত নিজের PC-তে চালিয়ে দেখা
- README বা doc update

ব্যাকআপ জোড়া আগের মতোই: Dev 2 ↔ Dev 4, Dev 3 ↔ Dev 6, Dev 1 ↔ Dev 5।
