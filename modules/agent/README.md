# modules/agent

R-Agent: ask about your research (`AgentPage`, `AskBox`), Home, and **runs** (Phases 10a and 10b).

## Runs

A run takes a goal and works through a plan. There is one goal so far, "Prepare findings": from the raw interviews of one study to a draft findings page.

- **Tables** (migrations 0059 and 0060): `agent_runs`, `agent_run_steps` (the plan), `agent_run_events` (the log; counts and titles, never research text). `ai_runs.agent_run_id` ties every AI call to its run, which is how spend is counted.
- **Plan** (`domain/run.domain.ts`, `server/plan.server.ts`): eight fixed steps, and a ninth when tickets are on. The stops where a person decides are `review_evidence`, `review_insights` and `review_tickets`.
- **Options** (`agent_runs.options`, set when the run starts): Chorus for insights (uses one deep run; Motif drafts them if Chorus fails), the Chorus claim check (Atlas) and Linear tickets.
- **Limits**: a run stops at its spending limit and offers choices: raise it, or finish on rules (`canFinishOnRules`), which costs nothing. Defaults are set in Settings, R-Agent.
- **Engine** (`server/run.server.ts`): `advanceRun()` does one piece of work under a lease and returns. It loads the run again each time, so pause, stop, withdrawn consent and lost access count before the next piece.
- **Who does the work** (`server/runner.server.ts`): Inngest when its keys, `SUPABASE_SECRET_KEY` and `RESIGNA_API_JWT_KEY` are set, so people can leave the page. Otherwise `inline`: the open run page asks for one piece after another, and the copy says so.
- **Reviews** (`server/review.server.ts`): read again through the consent filter each time. Ticked items are accepted; the rest stay suggestions.
- **Findings and self-check** (`server/findings.server.ts`): rules, plus two optional AI steps. Motif may write the introduction; `introProblem()` rejects one with wrong numbers or claims and the plain one stays. Chorus may point out a finding that says more than its quotes (`agent_runs.claims`); a person takes the suggested wording or keeps their own. Counts and the note on disagreement are corrected; possible personal details are only pointed out.
- **Tickets** (`modules/actions/server/tickets.server.ts`): sent by the person's own click with their own client, at most 10 a run, quotes off at first and only with full consent. `insight_tickets` refuses R-Agent's token.

## Rules

- R-Agent works as the person who started the run, with a token marked `resigna_actor: agent`. Database triggers refuse to let that token accept, publish, share or change what a person decided. Never give a run the service role for research data.
- Reviews always use the reviewer's own signed-in client.
- Without `RESIGNA_API_JWT_KEY` runs can't start, and the plan says so.

Tests: `domain/*.test.ts`, `server/run.server.test.ts`, `supabase/sql-tests/agent-runs/run.sh` (what the database refuses) and `e2e/agent-runs.spec.ts` (whole runs).
