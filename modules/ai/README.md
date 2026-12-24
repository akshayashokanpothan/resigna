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

## Naming rule: engine names, never vendors

People only see the engine names **Resigna Basic** (Free), **Motif** (Pro) and **Chorus** (Atlas). Never print a vendor or model name (Sarvam, Claude, Gemini, OpenAI, `sarvam-105b`) in any UI string, toast, progress step, error, email or doc. Set a provider's `name` to its engine name, and show `engine.name` from `engine.ts`. Env vars, adapter ids and code comments may keep vendor names. The only exception is the privacy page, which names the providers behind each engine. `naming/vendor-names.test.ts` fails on a new vendor name in app strings; its `ALLOWED` list holds those exceptions and the known leaks marked TODO.

## Phase 4a: suggestions on a source

- **Engines by plan.** `workspace_plans.plan` (migration 0013) is `free` (default, no row needed) or `paid`. Members can read it; only the service role or the SQL editor can change it until billing exists. `providers/index.ts` picks the engine: paid + `ANTHROPIC_API_KEY` on the server gives Claude, everything else gives Resigna Basic. Labels for the app are in `engine.ts`.
- **Resigna Basic** (`providers/rules/`): no model, no network, no cost (`free = true`, so the monthly cap doesn't apply). Same tasks, same output shape, same pipeline and review flow as Claude. `signals.ts` holds the word lists (pain points, needs, workarounds, habits, feelings, expectations, goals). Evidence: sentences from participants that hit a signal, scored up when they share words with the study goal. Personal data: introductions ("my name is…"), workplaces ("I work at…") and street addresses, on top of the email and phone patterns. Observations: accepted evidence grouped by signal and shared word, written from templates ("People run into trouble with “booking”."). Tags: the project's own tags whose words appear in the quote, then a tag per signal.
- **Claude** (`providers/anthropic.provider.ts`): one model per tier (fast `claude-haiku-5-5`, balanced `claude-sonnet-5-5`, deep `claude-opus-5-5`; override with `AI_MODEL_FAST` / `_BALANCED` / `_DEEP`), structured outputs from the task's Zod schema, cached system prompt, cost from the reply's usage at list prices. To turn it on for a workspace: set `ANTHROPIC_API_KEY` in Vercel, then `insert into workspace_plans (workspace_id, plan) values ('<id>', 'paid') on conflict (workspace_id) do update set plan = 'paid';`.
- **Chorus on Bedrock** (`providers/bedrock.provider.ts`): the same Claude models through Amazon Bedrock, billed to AWS (AWS Activate credits). On when the server has `AWS_BEARER_TOKEN_BEDROCK` (a Bedrock API key) or `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`, plus `AWS_REGION` (default `ap-south-1`). From Mumbai the 5.5 models are only on the global cross-Region profiles (`global.anthropic.claude-sonnet-5-5`, same price as Anthropic's API); override with `BEDROCK_MODEL_FAST` / `_BALANCED` / `_DEEP`. With both Bedrock and `ANTHROPIC_API_KEY` set, Bedrock runs first and the direct key is the backup (`FallbackProvider`, only for route failures, never for refusals); `CHORUS_ROUTE=direct` flips the order. No Anthropic-only betas or `inference_geo` are sent to Bedrock. Model IDs for Opus 5.5 and Haiku 5.5 follow the Sonnet pattern and are untested.
- **Beta engines: Sarvam, OpenAI, Gemini** (`providers/openai-compatible.provider.ts`, one adapter with a preset each; `beta-engine.ts` picks). On when `AI_PROVIDER=sarvam|openai|gemini` and that engine's key (`SARVAM_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY`) are set, and never on Vercel production; it then runs for every workspace, whatever the plan, and the app labels the engine. Sarvam (`https://api.sarvam.ai/v2/chat/completions`, `api-subscription-key` header) defaults to `sarvam-105b` for every tier; try others with `SARVAM_MODEL_FAST` / `_BALANCED` / `_DEEP` (e.g. `deepseekv4.1-flash-1017`). Reasoning is switched off for Sarvam so replies fit the run deadline. Runs are priced from each preset's rates (Sarvam Rs10 / Rs25 per million tokens) and count toward the monthly limit. The task's JSON schema is sent in `response_format` and the prompt; a reply that misses the schema gets one repair retry (`AIRepair`). OpenAI and Gemini presets are thin defaults, untested. `AI_PROVIDER=claude` (with `ANTHROPIC_API_KEY`) forces Claude for every workspace on Beta, so Claude can be tried on BA whatever the plan; Claude stays the production engine for paid workspaces. Earlier test engines (OpenRouter, Groq, Ollama) were removed 5 Dec 2026.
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
