-- W9: up to three outfits the AI suggests from my own saved wardrobe pieces, shown under Wardrobe → Outfits as
-- "Suggested for you". Written only by the suggest-outfits edge function; I can read and dismiss mine.
create table public.outfit_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null constraint outfit_suggestions_title check (char_length(title) between 1 and 40),
  description text not null constraint outfit_suggestions_description check (char_length(description) between 1 and 120),
  wardrobe_piece_ids uuid[] not null constraint outfit_suggestions_pieces check (cardinality(wardrobe_piece_ids) between 2 and 4),
  position smallint not null constraint outfit_suggestions_position check (position between 0 and 2),
  created_at timestamptz not null default now()
);
create index outfit_suggestions_user on public.outfit_suggestions (user_id, position);
alter table public.outfit_suggestions enable row level security;
create policy "People see their own outfit suggestions" on public.outfit_suggestions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "People dismiss their own outfit suggestions" on public.outfit_suggestions
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.outfit_suggestions to authenticated;
grant select, insert, delete on public.outfit_suggestions to service_role;

-- Each time the AI suggests outfits, with its cost. At most 3 a day per person, counted by the edge function.
create table public.outfit_suggestion_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  model text not null,
  outcome text not null constraint outfit_suggestion_runs_outcome check (outcome in ('suggested', 'failed')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index outfit_suggestion_runs_user on public.outfit_suggestion_runs (user_id, created_at);
alter table public.outfit_suggestion_runs enable row level security;
grant select, insert on public.outfit_suggestion_runs to service_role;

-- A5: deleting an account removes outfit suggestions too.
create or replace function public.delete_account_data(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if cardinality(public.account_deletion_blockers(p_user_id)) > 0 then
    return false;
  end if;

  delete from public.listing_transcripts t using public.listings l where l.id = t.listing_id and l.seller_id = p_user_id;
  delete from public.listing_offer_floors f using public.listings l where l.id = f.listing_id and l.seller_id = p_user_id;
  update public.listings
  set status = 'deleted', front_photo_path = null, back_photo_path = null, description = ''
  where seller_id = p_user_id;

  -- M2: posts (with their photos' records, sections, links, likes, comments and saves), follows, likes, comments,
  -- References, skips, and notifications about what they did.
  delete from public.posts where author_id = p_user_id;
  delete from public.comments where author_id = p_user_id;
  delete from public.post_likes where user_id = p_user_id;
  delete from public.saved_posts where user_id = p_user_id;
  delete from public.quick_skips where user_id = p_user_id;
  delete from public.fittings where user_id = p_user_id;
  delete from public.outfits where owner_id = p_user_id;
  delete from public.notification_mutes where user_id = p_user_id;
  delete from public.wardrobe_pieces where owner_id = p_user_id;
  delete from public.style_rules where user_id = p_user_id;
  delete from public.outfit_suggestions where user_id = p_user_id;
  delete from public.follows where follower_id = p_user_id or followed_id = p_user_id;
  delete from public.notifications where actor_id = p_user_id;
  delete from public.saved_listings where user_id = p_user_id;
  delete from public.bag_items where user_id = p_user_id;
  delete from public.occasions where user_id = p_user_id;
  delete from public.notifications where user_id = p_user_id;
  delete from public.offers where buyer_id = p_user_id or seller_id = p_user_id;
  delete from public.blocks where blocker_id = p_user_id or blocked_id = p_user_id;
  delete from public.listing_views where viewer_id = p_user_id;
  delete from public.reports where reporter_id = p_user_id;
  delete from public.seller_settings where seller_id = p_user_id;
  delete from public.seller_misses where seller_id = p_user_id;
  -- Questions about a listing go; conversations about an order stay with the order.
  delete from public.conversations where (buyer_id = p_user_id or seller_id = p_user_id) and order_id is null;
  -- Date of birth stays only when HMRC has to be told about them.
  delete from public.account_details a
  where a.user_id = p_user_id and not exists (select 1 from public.seller_tax_details t where t.seller_id = p_user_id);

  update public.profiles
  set username = 'deleted_' || left(replace(id::text, '-', ''), 12),
      display_name = 'Deleted account',
      bio = '',
      style_tags = '{}',
      avatar_path = null,
      is_suspended = true,
      deleted_at = coalesce(deleted_at, now())
  where id = p_user_id;
  return true;
end;
$$;
