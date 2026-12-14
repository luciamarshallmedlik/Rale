-- P6 Save to References. Saving a post records what I like about it: its colour, its material or texture, or its
-- silhouette, each with optional detail. Only I can see my References. In M3 these answers suggest rules (W5).
create table public.saved_posts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  likes_colour boolean not null default false,
  colours text[] not null default '{}',
  likes_texture boolean not null default false,
  textures text[] not null default '{}',
  likes_shape boolean not null default false,
  shapes text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (user_id, post_id),
  constraint saved_posts_something_liked check (likes_colour or likes_texture or likes_shape),
  constraint saved_posts_colours check (cardinality(colours) <= 12 and (likes_colour or cardinality(colours) = 0)),
  constraint saved_posts_textures check (
    textures <@ array['Knit', 'Fluffy', 'Sheen', 'Crisp', 'Sheer', 'Structured', 'Soft'] and (likes_texture or cardinality(textures) = 0)),
  constraint saved_posts_shapes check (
    shapes <@ array['Shoulders', 'Waist', 'Length', 'Sleeves', 'Volume', 'Neckline'] and (likes_shape or cardinality(shapes) = 0))
);

create index saved_posts_recent on public.saved_posts (user_id, created_at desc);

alter table public.saved_posts enable row level security;

create policy "People see their own References" on public.saved_posts for select to authenticated
  using (user_id = (select auth.uid()));

create policy "People save visible posts to their References" on public.saved_posts for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and p.removed_at is null)
    and colours <@ coalesce((select array_agg(o.value) from public.listing_options o where o.kind = 'colour'), '{}')
  );

create policy "People remove their own References" on public.saved_posts for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.saved_posts to authenticated;
grant insert (user_id, post_id, likes_colour, colours, likes_texture, textures, likes_shape, shapes) on public.saved_posts to authenticated;
