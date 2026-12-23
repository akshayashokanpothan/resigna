# modules/agent

R-Agent: ask about your research (`AgentPage`, `AskBox`), Home, and **runs** (Phase 10a).

## Runs

A run takes a goal and works through a plan. 10a has one goal, "Prepare findings": from the raw interviews of one study to a draft findings page.

- **Tables** (migration 0059): `agent_runs`, `agent_run_steps` (the plan), `agent_run_events` (the log; counts and titles, never research text). `ai_runs.agent_run_id` ties every AI call to its run, which is how spend is counted.
- **Plan** (`domain/run.domain.ts`, `server/plan.server.ts`): eight fixed steps. Two are stops where a person decides: `review_evidence` and `review_insights`.
- **Engine** (`server/run.server.ts`): `advanceRun()` does one piece of work under a lease and returns. It loads the run again each time, so pause, stop, withdrawn consent and lost access count before the next piece.
- **Who does the work** (`server/runner.server.ts`): Inngest when its keys, `SUPABASE_SECRET_KEY` and `RESIGNA_API_JWT_KEY` are set, so people can leave the page. Otherwise `inline`: the open run page asks for one piece after another, and the copy says so.
- **Reviews** (`server/review.server.ts`): read again through the consent filter each time. Ticked items are accepted; the rest stay suggestions.
- **Findings and self-check** (`server/findings.server.ts`): rules only, no AI. Counts and the note on disagreement are corrected; possible personal details are only pointed out.

## Rules

- R-Agent works as the person who started the run, with a token marked `resigna_actor: agent`. Database triggers refuse to let that token accept, publish, share or change what a person decided. Never give a run the service role for research data.
- Reviews always use the reviewer's own signed-in client.
- Runs stay on the everyday engine in 10a (`choice: 'standard'`).
- Without `RESIGNA_API_JWT_KEY` runs can't start, and the plan says so.

Tests: `domain/*.test.ts`, `server/run.server.test.ts`, `supabase/sql-tests/agent-runs/run.sh` (what the database refuses) and `e2e/agent-runs.spec.ts` (whole runs).
