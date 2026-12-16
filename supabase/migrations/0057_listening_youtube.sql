-- LISTENING: YouTube como fonte de coleta.
alter table public.listening_item drop constraint if exists listening_item_fonte_check;
alter table public.listening_item
  add constraint listening_item_fonte_check
  check (fonte in ('instagram','tiktok','youtube','news','reddit'));
