<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/logo-mark-dark.svg">
    <img src="frontend/public/brand/logo-mark-light.svg" width="72" height="72" alt="Archie logo: the letter A drawn as a three-node architecture graph">
  </picture>
</p>

<h1 align="center">Archie</h1>

<p align="center"><strong>Talk through a system. Watch it run. Watch it break.</strong></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2a44c8" alt="MIT license"></a>
</p>

**Watch the build: [demo video (6 min)](docs/assets/ARCHIE_3PIXLE.mp4)**, Archie being built by voice with Wispr Flow.

**Try it live: <https://archie-rb2x.onrender.com>** (free hosting: if nobody has used it for a while, the first load can take about a minute).

Archie is a system-design board you talk to. You describe changes out loud ("five replicas of the API", "kill Redis"), the diagram updates, and a simulator shows where the system saturates, which requests fail, and why, with the numbers behind every red component. It's built for engineers sketching a design and for students practising system-design interviews.

![The three-tier template at 50,000 requests per second: Postgres is saturated at ρ 1.40 and the bottleneck note explains why](docs/assets/board-bottleneck.png)

> Built by voice with [Wispr Flow](https://ref.wisprflow.ai/hhg) for Hacker House Goa 2026. **Status:** Phases 0–7 are done and the app is deployed (1.2.0: chat with conversation memory, diagram shapes and logos); Phase 8 (record and submit) is next.

## What works today

- **Voice commands, applied locally.** Dictate with Wispr Flow (or type) into the command bar. A deterministic parser turns commands like *"Kill Redis"*, *"Shard Postgres into two"* or *"Send fifty thousand requests a second, ninety percent reads"* into graph edits. Anything it isn't certain about is **not guessed** locally: it goes to the AI tier instead.
- **An AI tier for everything else.** Full descriptions (*"users hit two load balancers, thirty API servers, Postgres with two read replicas, and Redis"*) become validated edits. When a reference is ambiguous it asks (*"Which database?"* with tappable answers), big deletions wait for your confirmation, questions get answers that cite the simulator's numbers and highlight the components, and off-topic requests change nothing. The model only ever proposes operations: every one is validated, invalid ones get one repair attempt, and the guardrails are enforced in code.
- **A chat that remembers.** The **Chat** tab keeps every message and Archie's reply with the board, labelled with how each was handled (local, AI change, answer, question). The last 10 turns go to the AI with each command, so *"What's the bottleneck?"* followed by *"fix it"* just works. You can type there too: it runs the same pipeline as the command bar. The chat stays in your browser and is never put in share links or exports.
- **Hands-free mode.** The command sends itself once your dictation has been still for 1.2 seconds.
- **Diagrams that read like diagrams.** Every component is a paper folder in its family's colour: databases and caches are green, services and workers blue, load balancers, gateways and CDNs purple, queues yellow, and external APIs have a dotted outline. Red and amber are kept for load. Name a product in a label (*"Redis"*, *"Kafka"*, *"Stripe"*, *"Cloudflare"*) and its logo replaces the generic icon.
- **A live simulator.** Every change re-runs a queueing model: per-component load and utilization (ρ), cache-aside reads, read replicas, sharding, queues with backlog, failover, end-to-end success rate, p50/p95/p99 latency, throughput and a monthly cost estimate.
- **Explanations with the math.** The bottleneck gets a note such as *"1,500 reads/s + 5,000 writes/s on 1 shard (capacity 10,000 reads / 4,000 writes per shard) → ρ = 1.40 → 28.6% of its requests dropped."*
- **Failure injection and blast radius.** *"Kill Redis"* shows success falling from 96.3% to 54.5% and which components became hot.
- **Edit by hand, no AI needed.** **Add ▾** puts any component type on the board, and *"add a Redis cache"* or *"add an orders service"* by voice does the same locally, in under a millisecond. The new component opens in the Inspector, where you can **Connect** it (direction, component, reads or writes). On the canvas, drag from one component's handle to another to connect them, and select a connection to remove it (× or Delete). Everything can be undone.
- **An Inspector for every component.** Select a node (click, or Tab + Enter) to edit its label, replicas, shards, hit rate, capacity, latency, role and failover, fail or recover it, connect it, and disconnect its edges. Every edit goes through the same validated operations as voice, so bad values show the exact limit and Undo always works.
- **Compare designs.** Save a design, keep editing, and see what changed: success rate, p99, cost, single points of failure, and which components differ. Both run at the same traffic, and latency differences that could be chance are not called better or worse.
- **Interview practice.** Pick one of six problems (URL shortener to video streaming). The requirements set the load, and a live checklist shows which SLOs your design meets at peak: success rate, read and write p99, headroom, surviving any single failure, and cost. Every pass or fail is computed by the simulator. An interviewer asks one question at a time, aimed at your weakest point and grounded in your board (read aloud if you like). **Finish** gives a scorecard: the computed checks plus a five-part rubric where every score cites evidence, and an area without any is marked not assessed.
- **Broken-system challenges.** Ten designs with something wrong: an overloaded database, a single load balancer, a slow payment provider, a bill far above its budget. Guess what fails first, then repair the design within a budget. The simulator grades every change live, with no AI call, and a fix that deletes or bypasses part of the original system does not count.
- **Design review and single points of failure.** Every board shows which components can't survive losing one instance. **Review** lists ranked findings, each with a fix the simulator has proven clears it, plus AI findings when the model is available. Apply a fix in one click, then undo it if you change your mind.
- **Works on phones, by keyboard and without Wispr Flow.** Under 768 px the panel becomes a bottom sheet that peeks with the bottleneck, and graphs lay out top to bottom so labels stay legible. Every action is keyboard-reachable, with visible focus. Browsers with the Web Speech API get a mic button as a fallback for Wispr Flow.
- **Share, export and replay.** **Share** copies a link that opens a read-only copy with the live simulation; the design travels in the link's `#` fragment, which browsers never send to the server, and **Duplicate** saves an editable copy. **Export** downloads JSON (re-importable with **Open file** on the home page), a Mermaid diagram, a Markdown design doc with the simulator's numbers and the review findings, or an SVG/PNG image. **Replay** steps through a session's changes, undo included.
- **Boards in your browser.** Templates (three-tier, URL shortener, chat), undo/redo, change history, automatic layout. Boards are saved in IndexedDB and never leave your browser unless you share or export them.
- **Chaos and zones.** The **Chaos** panel and commands slow a component down, make it fail part of its requests, cut a connection or lose a whole zone, and show the blast radius against the healthy board.
- **How far it goes.** The metrics show the request rate the design holds before success drops below 99%, the path of one slow request step by step, and an estimate of availability and downtime per month.
- **Resilience settings.** Components can shed load; each call can have a timeout, retries and a circuit breaker, so retry storms and fallbacks show up in the numbers. Breakers are shown open, not opening and closing over time.
- **A Docker Compose lab.** **Export → Docker Compose lab** writes one file with real Postgres, Redis and RabbitMQ, small stand-ins for your services, Toxiproxy for slow and cut links, and a k6 load test. You run it; Archie only generates it (Docker Compose 2.23.1 or newer).
- **A public eval report.** [`/evals`](docs/01-evaluation.md) renders the committed results: accuracy per category on the held-out test split, false actions, cases with no answer from any free-tier provider, and latency percentiles for every tier.

![The Chat tab: a question, an answer citing the simulator, and "do what you suggested" sharding Postgres because Archie remembers the conversation; the board shows cylinders for databases, a pipe for Kafka and product logos](docs/assets/board-chat.png)

![After "Kill Redis": the blast radius panel shows success falling from 96.3% to 54.5% and both replicas saturating](docs/assets/board-blast-radius.png)

<p align="center">
  <img src="docs/assets/board-inspector.png" width="68%" alt="The Inspector on Redis while it is down: editable label, replicas, capacity, latency, cost and hit rate, a Recover button, live load and the simulator's explanation">
  &nbsp;
  <img src="docs/assets/board-phone.png" width="24%" alt="Archie on a phone: the graph laid out top to bottom and a bottom sheet showing the bottleneck line and metrics">
</p>

![Interview mode: the URL shortener's live SLO checklist (1 of 6 passing) and the interviewer's question about the saturated API, with chips that highlight the nodes it refers to](docs/assets/board-interview.png)

<p align="center">
  <img src="docs/assets/board-scorecard.png" width="49%" alt="The scorecard: 3.4 out of 5, the computed SLO checks, and rubric bars with evidence; one dimension marked not enough evidence">
  <img src="docs/assets/board-review.png" width="49%" alt="Design review on the three-tier board: Redis is a single point of failure and Postgres is saturated, each with an Apply fix button">
</p>

<p align="center">
  <img src="docs/assets/board-shared.png" width="49%" alt="A shared link opened in another browser: the board read-only with its live simulation, the bottleneck note and a Duplicate button">
  <img src="docs/assets/board-replay.png" width="49%" alt="Replay at step 2 of 4, Kill Redis: Redis is down, Postgres saturates at ρ 2.75, and the list of changes on the right">
</p>

### Planned

| Phase | Feature | Status |
|-------|---------|--------|
| 4 | AI tier: full descriptions ("users hit two load balancers…"), clarifying questions, confirmations, grounded answers | ✅ Done (#7) |
| 5 | Design pass: Inspector, phone layout, mic fallback, access-code dialog, accessibility gate | ✅ Done |
| 6 | Interview mode with simulator-checked SLOs and a scorecard, design review, SPOF scan | ✅ Done |
| 7 | 92 eval cases, `/evals`, share links, exports and Open file, replay, deployment on Render | ✅ Done (#12) |
| 1.1 | Apple-inspired redesign, manual editing (Add ▾, canvas connect), legal pages | ✅ Done (#16–#21) |
| 1.2 | Chat tab with conversation memory, node shapes by family, brand logos | ✅ Done (#22) |
| Next | Shapes in the SVG/PNG export; a multi-turn eval category | Planned |

## Results

Measured with the scripts in this repository (`npm run bench:fast`, `npm run bench:sim`; Apple M4, Node 22). Raw results are in [`evals/results/`](evals/results/).

| What | Result | Target |
|------|--------|--------|
| Voice command, parse + apply (fast path) | P50 0.006 ms · P100 0.138 ms over 14,000 runs | P50 < 10 ms |
| Full simulation incl. 10,000-sample Monte Carlo, 100 components | P95 2.39 ms | P95 < 5 ms |
| SPOF scan (one what-if per component), 100 components | P95 21.3 ms | P95 < 600 ms |
| Interview question / scorecard / review, live (free-tier Gemini) | 1.8–2.9 s / 3.6 s / 8.5 s (review included a provider failover) | — |
| AI command, **deployed** (6 held-out cases sent to the live site from India, network included) | 6/6 correct · 0 false actions · warm P50 2.4 s, P95 3.9 s · first call 6.7 s | P50 < 3 s |
| **AI command understanding, held-out test split, run 2** (34 cases, free-tier models, 2026-10-04) | **task accuracy 97.1%** (33/34) · **0 false actions** · over-clarify 0% · warm P50 2.4 s, P95 5.4 s · answers citing only simulator numbers: 2 of 3 | ≥ 90% ✅ · false actions ≤ 2% ✅ · P50 < 3 s ✅ · P95 < 6 s ✅ · groundedness ≥ 95% ❌ |
| Held-out test split, run 1 (before the fix) | 91.2% (31/34) · 1 false action: "connect the workers to the database" picked one of two databases. That led to a guard in code that asks instead (G-13); part of run 2's gain is run-to-run variance ([notes](evals/notes.md)) | — |
| AI command understanding, dev split of the 92-case dataset (58 cases, 2026-10-04) | 48/48 answered cases correct · **0 false actions** · 10 got no answer: every free-tier model timed out, before the fallback fix | Phase 7: test split ≥ 90%, run once at the end |
| Fast path alone on all 92 cases (no AI) | handles 8, all correct (precision 100%); abstains on the rest | precision 100% |
| Unit, property and contract tests | `npm test`, run in CI | — |
| End-to-end tests (desktop + mobile Chromium) | `npm run test:e2e`, AI responses mocked | — |
| Accessibility: axe, WCAG 2.2 A/AA, 15 states × desktop/phone, plus `/design` | **0 serious or critical** violations; keyboard-only journey passes | 0 |
| Board route initial JS, gzipped (`npm run bundle:size`) | 297.3 KB, with interview, review and export code loaded on demand | < 300 KB, enforced in CI |

![The /evals page: 97.1% task accuracy on the 34 held-out cases, 0% false actions, warm AI P50 2.39 s, and passes per category for dev and test](docs/assets/evals.png)

The simulator's headline numbers are golden-tested against hand calculations. It is a teaching model (M/M/1 per replica, steady state), not a vendor benchmark.

## How it works

```mermaid
flowchart LR
    V[Wispr Flow dictation] --> C[Command bar]
    C <--> H[(Chat log<br/>last 10 turns)]
    C --> F{Fast path<br/>deterministic parser}
    F -- understood --> O[Validated graph ops]
    F -- unsure --> A[AI tier · /api/command<br/>Gemini → Groq fallback<br/>+ validation + guardrails]
    A -- ops --> O
    A -- clarify · confirm · answer · noop --> C
    O --> G[(Board graph)]
    G --> S[Simulator<br/>queueing + Monte Carlo]
    S --> U[Canvas · metrics · explanations]
    G --> D[(IndexedDB)]
```

1. You speak a command; Wispr Flow types it into the command bar.
2. The fast path matches it against an anchored grammar and resolves component names ("the db", "it", "postgres replica one"). It returns nothing unless it is certain.
3. Otherwise `/api/command` sends the board (as a compact text form), the simulator summary, the last few chat turns and the utterance to the model (a ladder of Gemini free-tier models, each with its own daily quota, then Groq's free tier when Gemini is busy or out of quota; Claude optional), which returns structured output: edits, a question, a confirmation request, an answer or a no-op. Edits are validated; invalid ones get one repair turn and then become a question.
4. The result is a batch of typed operations, validated as a whole and applied atomically, so one bad operation changes nothing.
5. The simulator re-runs on the new graph in a few milliseconds, and the canvas, metrics and explanations update.

## Tech stack

| Role | Technology |
|------|------------|
| App | Next.js 16 (App Router), React 19, TypeScript 6 |
| Canvas | React Flow, ELK layered layout in a Web Worker |
| State and storage | Zustand, IndexedDB (`idb`) |
| API | Hono, mounted at `/api` inside Next.js |
| Validation and contracts | Zod, JSON Schema + OpenAPI in [`specs/`](specs/) |
| Design | Source Serif 4 headings, Schibsted Grotesk UI and SF Mono numbers (Geist Mono elsewhere), Phosphor icons, Simple Icons brand marks, CSS custom properties (tokens in `globals.css`) |
| Testing | Vitest, fast-check, Playwright |
| Voice | Wispr Flow (system-wide dictation) |

## Project structure

```text
frontend/    Next.js app: pages, canvas (family shapes, brand logos), command bar, chat, metrics panel
backend/     Hono API: /api/health and /api/command (rate limit, optional access code)
simulator/   graph model, operations and the simulation engine (pure TypeScript)
ai/          fastpath/ command parser (browser-safe); llm/ server-only model harness (Gemini → Groq, or Claude) with quota guards
database/    IndexedDB repository (boards, events, chat log) and share-link codec
evals/       eval runner, cases, fixtures, benchmarks and results
specs/       JSON Schemas, OpenAPI and fixtures (machine-readable contracts)
tests/       contract and end-to-end tests
docs/        product and engineering documentation (evaluation, latency, operations, legal)
```

## Getting started

**Prerequisites:** Node.js 22 or newer (see `.nvmrc`) and npm.

```bash
git clone https://github.com/im-shourya/Archie.git
cd Archie
npm install
npm run dev
```

Open <http://localhost:3000>, pick **Open the 50k rps demo**, and try saying *"Shard Postgres into two."*

Local commands and the simulator need no environment variables. AI commands (anything the fast path doesn't understand) need a free `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) in `.env.local`, plus an optional free `GROQ_API_KEY` from [Groq](https://console.groq.com/keys) as the fallback. Keys are server-only and never sent to the browser. Per-provider quota guards keep usage under the free tiers: when both are full, the API answers 429 rather than failing upstream. To use Claude instead, set `ANTHROPIC_API_KEY` and `ARCHIE_PROVIDER=anthropic`. Note that Google may use prompts sent on its free tier to improve its products. [`.env.example`](.env.example) lists the optional ones: `ARCHIE_PROVIDER`, `ARCHIE_FALLBACK`, `ARCHIE_MODEL`, the quota overrides (`GEMINI_RPM`, `GROQ_TPM`, …), `ARCHIE_DAILY_CAP`, `ARCHIE_VISITOR_DAILY_CAP`, `ARCHIE_ACCESS_CODE`, `ARCHIE_IP_SALT`, `NEXT_PUBLIC_SITE_URL` and, behind a host's proxy, `ARCHIE_CLIENT_IP_HEADER`.

### Run with Docker

```bash
docker compose up --build        # http://localhost:3000, keys read from .env.local at runtime
```

One container is the production setup: the AI quota guards and rate limits live in memory, so a single long-running process keeps them exact. The image is non-root, has no secrets baked in, and is built and smoke-tested in CI on every PR. [`render.yaml`](render.yaml) deploys it to Render's free tier.

### Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Development server with the API at `/api` |
| `npm run build` · `npm start` | Production build and server |
| `npm run lint` · `npm run typecheck` | ESLint and TypeScript across all workspaces |
| `npm test` | Unit, property and contract tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (run `npx playwright install chromium` once first) |
| `npm run bench:fast` · `npm run bench:sim` | Latency benchmarks, written to `evals/results/` |
| `npm run bundle:size` | Gzipped initial JS of the board route, after `npm run build` (CI fails above 300 KB) |
| `docker compose up --build` | Production image on <http://localhost:3000> |
| `npx tsx scripts/screenshots.ts --base <url> [--readme]` | Visual QA screenshots at 360/768/1280/1440 px; `--readme` refreshes `docs/assets` |
| `npm run eval` | Command-understanding eval against the real model (needs `GEMINI_API_KEY`; `GROQ_API_KEY` adds the fallback; paces itself to the free quotas); `-- --fastpath-only` for the no-AI baseline, `-- --split test` for the held-out split, `-- --show` to print failing results |
| `npm run dev:backend` | The API alone on <http://localhost:8787/api> |

## Built with Wispr Flow

Archie is being built for the Wispr Flow challenge: the coding agent receives its instructions by dictation, and the product itself is designed for dictation, with one command bar and a hands-free mode.

The [demo video](docs/assets/ARCHIE_3PIXLE.mp4) (6 min) shows Archie being built by voice with Wispr Flow.

## Documentation

Privacy, terms, accessibility and third-party notices are in [docs/legal](docs/legal/README.md).

## Contributing, security, license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

Privacy, terms, third-party services and accessibility: [docs/legal](docs/legal/README.md), also on the site at `/legal`. In short: no accounts, cookies or tracking; boards stay in your browser; AI features send your command and board to the AI provider.

Licensed under the [MIT License](LICENSE). Source Serif 4, Schibsted Grotesk and Geist Mono are used under the SIL Open Font License.
