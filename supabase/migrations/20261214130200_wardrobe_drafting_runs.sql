-- W2: the AI cost log also records wardrobe pieces. The piece id is kept as a plain record (no link), so the cost
-- stays logged after the piece is deleted.
alter table public.ai_drafting_runs alter column listing_id drop not null;
alter table public.ai_drafting_runs add column wardrobe_piece_id uuid;
alter table public.ai_drafting_runs add constraint ai_drafting_runs_one_subject
  check ((listing_id is null) <> (wardrobe_piece_id is null));
