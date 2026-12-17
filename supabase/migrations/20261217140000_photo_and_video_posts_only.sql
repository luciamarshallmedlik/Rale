-- Posts are photos or videos of any length. Audio, articles and guides are taken down the way RALE removes any
-- post (removed_at), so they drop out of every list, page and saved collection but stay stored, and this can be
-- undone by clearing removed_at.
update public.posts
set removed_at = now()
where kind in ('audio', 'article', 'guide') and removed_at is null;

-- From now on only photo and video posts can be live, whatever the app or an older posts function sends.
alter table public.posts
  add constraint posts_photos_and_videos_only
  check (kind in ('images', 'short_video', 'long_video') or removed_at is not null);
