-- Who a researcher speaker is. Until now a speaker could only be "a researcher" (yes/no).
-- Now it can be a named teammate (researcher_user_id) or a typed name for someone not on the
-- team (researcher_name). Either one only makes sense when is_researcher is true.
alter table source_speakers
  add column if not exists researcher_user_id uuid references auth.users(id) on delete set null,
  add column if not exists researcher_name text
    check (researcher_name is null or char_length(researcher_name) between 1 and 200);

alter table source_speakers
  drop constraint if exists source_speakers_researcher_who_check;
alter table source_speakers
  add constraint source_speakers_researcher_who_check
  check ((researcher_user_id is null and researcher_name is null) or is_researcher);
