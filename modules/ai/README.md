# modules/ai

**Status:** Phase 3 hooks, built 29 Nov 2026. No AI calls yet: the first real provider (Claude) arrives in Phase 4 (decision AI3).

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
