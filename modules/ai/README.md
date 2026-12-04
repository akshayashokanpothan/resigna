# modules/ai

**Status:** Phase 3 hooks (29 Nov 2026) plus Phase 4a, the first AI features: suggested evidence, personal-data flags, observations and tags on a source, on two engines: Resigna Basic (free plan, rule-based) and Anthropic Claude (paid plan, decision AI3).

Follows the [AI Implementation Plan v1.0](https://claude.ai/artifact/LTT3TumQ5Sx6xay5Qxh4Hj).

## What is here

- **Tasks, not deliverables.** Each AI feature is a versioned task in `tasks/<task>.v<N>.ts` with a Zod input and output schema, stable system instructions, a prompt builder, and functions that say which evidence it sends and which it cites. `extract-observations` v1 is the first.
- **`AIProvider`** (`types.ts`): `runTask(task, input)` returns raw output, usage and model. `FakeAIProvider` returns whatever a test gives it.
- **Run pipeline** (`server/pipeline.ts`, `server/run-task.server.ts`). Every run, in order:
  1. AI is on for the workspace (`workspace_ai_settings.ai_enabled`, off by default);
  2. spend this month is under the cap (`workspace_ai_spend_this_month()`, default $5);
  3. input matches the task schema;
  4. every evidence id in the input passes `ai_eligible_evidence()` (consent and sensitivity filter);
  5. an `ai_runs` row records who, which task and version, which evidence (never the text);
  6. output matches the schema and cites only evidence it was given; usage and cost are saved.
- **Consent filter** `ai_eligible_evidence(project, study?)` (migration 0012): never withdrawn participants; limited consent only when the study turns on `ai_include_limited_consent` (decision AI6); sensitive sources only when the study turns on `ai_include_sensitive_sources`; only ready sources and evidence that wasn't rejected. Participants appear by label only.

## Rules (Engineering Constitution)

- No SDK calls outside a provider in this module. Components never call AI.
- AI output is saved as `origin = 'ai'`, `validation_status = 'suggested'` with `ai_rationale` and `ai_run_id`; a person accepts it.

## Phase 4a: suggestions on a source

- **Engines by plan.** `workspace_plans.plan` (migration 0013) is `free` (default, no row needed) or `paid`. Members can read it; only the service role or the SQL editor can change it until billing exists. `providers/index.ts` picks the engine: paid + `ANTHROPIC_API_KEY` on the server gives Claude, everything else gives Resigna Basic. Labels for the app are in `engine.ts`.
- **Resigna Basic** (`providers/rules/`): no model, no network, no cost (`free = true`, so the monthly cap doesn't apply). Same tasks, same output shape, same pipeline and review flow as Claude. `signals.ts` holds the word lists (pain points, needs, workarounds, habits, feelings, expectations, goals). Evidence: sentences from participants that hit a signal, scored up when they share words with the study goal. Personal data: introductions ("my name is…"), workplaces ("I work at…") and street addresses, on top of the email and phone patterns. Observations: accepted evidence grouped by signal and shared word, written from templates ("People run into trouble with “booking”."). Tags: the project's own tags whose words appear in the quote, then a tag per signal.
- **Claude** (`providers/anthropic.provider.ts`): one model per tier (fast `claude-haiku-5-5`, balanced `claude-sonnet-5-5`, deep `claude-opus-5-5`; override with `AI_MODEL_FAST` / `_BALANCED` / `_DEEP`), structured outputs from the task's Zod schema, cached system prompt, cost from the reply's usage at list prices. To turn it on for a workspace: set `ANTHROPIC_API_KEY` in Vercel, then `insert into workspace_plans (workspace_id, plan) values ('<id>', 'paid') on conflict (workspace_id) do update set plan = 'paid';`.
- **Ollama local engine** (`providers/ollama.provider.ts`): runs a model on your own computer, for local development and prompt experiments. Nothing leaves your machine, so real research data is fine here and only here. Output is constrained to the task's JSON schema (falls back to plain JSON mode on an older server). A 7–14B instruct model is the sweet spot on a laptop; `gemma4:26b` needs a lot of memory. Setup: install Ollama (ollama.com), `ollama pull <model>` (a 7–14B Qwen or Gemma tag from ollama.com/library; `ollama pull nomic-embed-text` too, for the embeddings Resigna will use later; nothing uses it yet), keep it running (`ollama serve`), then in `.env.local` set `AI_PROVIDER=ollama` and optionally `OLLAMA_MODEL` (default `gemma4:26b`, or per tier `OLLAMA_MODEL_FAST` / `_BALANCED` / `_DEEP`) and `OLLAMA_BASE_URL` (default `http://localhost:11434/v1`). No API key. Locally it needs nothing. On Vercel it is off, except on Preview (BA) when `OLLAMA_BASE_URL` is an https tunnel URL and `OLLAMA_ACCESS_CLIENT_ID` / `OLLAMA_ACCESS_CLIENT_SECRET` (a Cloudflare Access service token) are set; never on production (`test-engine.ts`). BA tunnel setup: `cloudflared tunnel --url http://localhost:11434 --http-host-header=localhost:11434` behind a named tunnel with a Cloudflare Access policy that requires the service token. Only works while your computer is on. Requests are kept to about 12K characters; runs stop after about 105 s, so use a smaller model if your computer is slow.
- **Groq test engine** (`providers/groq.provider.ts`): free-plan gpt-oss for testing on Beta. `AI_PROVIDER=groq` and `GROQ_API_KEY`, never on production. Paced to 8K tokens a minute and batched to about 9K characters per request; synthetic data only.
- **OpenRouter test engine** (`providers/openrouter.provider.ts`): free `:free` models for testing AI on Beta at no cost. On when `AI_PROVIDER=openrouter` and `OPENROUTER_API_KEY` are set, and never on Vercel production (`test-engine.ts`); it then runs for every workspace, whatever the plan, and the app labels the engine "OpenRouter (test)". Models: fast `google/gemma-4-26b-a4b-it:free`, balanced and deep `nvidia/nemotron-3-ultra-550b-a55b:free`, then tried in order when one is busy: backup `google/gemma-4-31b-it:free`, quick `nvidia/nemotron-3.5-lightning:free` and `nvidia/nemotron-3-super-120b-a12b:free` (NVIDIA-hosted, so not held up by Google's free limits), the other default, then `openrouter/free` (any free model that is up); a model that replies without valid JSON is skipped too; override with `OPENROUTER_MODEL_FAST` / `_BALANCED` / `_DEEP` / `_BACKUP` / `_QUICK`. Reasoning effort is low / medium / high by tier. For faster Gemma, add your own free Google AI Studio key to OpenRouter (Settings → Integrations, BYOK). JSON schema goes in `response_format` and in the prompt; the pipeline's schema and citation checks and the quote locator still apply. Free endpoints may log prompts: use synthetic research data only. Free models are rate limited (about 20 requests a minute, and a small daily limit on a $0 balance).
- **Tasks.** `analyze-source@1` (quotes + personal data from a source's segments), `extract-observations@2` and `suggest-tags@1` (from accepted evidence). Prompts show short refs (`S3`, `E5`), never UUIDs; a ref resolves only to something the input sent.
- **Source text.** Read through `ai_eligible_segments()` (migration 0013): consent per speaker, sensitive sources, researcher turns marked. Confirmed personal data is masked as `[personal data]` before sending.
- **Saving.** `server/suggestions.server.ts` finds each quote's exact position (`text/locate.ts`, tolerant of whitespace and quote marks), saves it as `origin = 'ai'`, `validation_status = 'suggested'` with the reason and run id. The database checks the text matches the source. Emails and phone numbers are also found by pattern (`text/pii-patterns.ts`), with no AI.
- **Route.** `POST /api/ai/sources/[sourceId]/suggestions` with `{ kind: 'evidence' | 'observations' | 'tags' }`. Runs in the request for now (up to 300 s); moves to Inngest with the other jobs.
- **Review.** The source page's AI suggestions tab (`modules/knowledge/components/AISuggestionsPanel.tsx`): accept, edit (observations) or dismiss. Dismissed suggestions stay as `rejected` so they aren't suggested again; lists of research show accepted items only.
- **Consent (pending).** Since 0013, participants whose consent is still pending are treated like limited consent: left out unless the study allows it.

## Evaluation set

`modules/ai/eval/` runs made-up studies through the whole chain the way the app
does (quotes and personal data, tags, observations, themes, insights, pattern
cards) and reports two things:

- **Grounding errors**, which must be zero for every engine: output that doesn't
  match the task's schema, a quote that isn't word for word, a quote from the
  researcher, a citation of something the step wasn't given, an observation or
  insight with no quote, a theme with fewer than two observations, or a pattern
  resting on fewer than two interviews.
- **Recall** against what a researcher would pick out by hand (`expect` in each
  fixture): quotes, personal data and cross-interview patterns.

`npm run eval` prints the report. `eval.test.ts` runs in `npm test` with
Resigna Basic and fails if grounding breaks or recall drops below today's
floors. To evaluate another engine (Claude for the paid plan), pass its
`AIProvider` to `runEval`; add a fixture per new kind of study.
