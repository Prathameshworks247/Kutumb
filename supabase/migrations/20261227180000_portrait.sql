-- The shape someone's voice made as they recorded it: loudness by pitch and time, 192 digits. It is their picture, so
-- relatives can read it like the name. It is far too coarse to hear or copy the voice from.
alter table public.profiles add column portrait text check (portrait ~ '^[0-9]{192}$');
