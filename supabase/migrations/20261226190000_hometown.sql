-- Where someone is from, for the family's map. Optional, and relatives can read it like the name.
alter table public.profiles add column hometown text check (char_length(hometown) between 1 and 40);
