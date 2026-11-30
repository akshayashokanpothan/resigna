-- Migration: 0017_gap_and_contradiction_signals
-- Research gap and contradiction cards (roadmap Phase 5b) use the same card
-- table as pattern cards. A gap names a research question (or a theme) that
-- little evidence touches yet; a contradiction names a theme whose quotes
-- disagree. As with patterns, the counts on a card are worked out by the
-- server from the quotes it cites, and a dismissed card isn't suggested again.

alter table research_signals drop constraint if exists research_signals_kind_check;
alter table research_signals
  add constraint research_signals_kind_check check (kind in ('pattern', 'gap', 'contradiction'));
