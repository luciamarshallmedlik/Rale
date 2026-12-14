-- P1 and P3: the shared finishing step (finish-post.ts) reads a post's status and words with the service role, which
-- couldn't read posts or guide sections before.
grant select on public.posts, public.guide_sections to service_role;
