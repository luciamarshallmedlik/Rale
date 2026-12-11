-- P1 and P3: list values for posts. Applied on its own, before the posts migration.
create type public.post_kind as enum ('images', 'article', 'guide', 'short_video', 'long_video', 'audio');
create type public.post_status as enum ('checking', 'processing', 'published', 'held');
alter type public.report_reason add value 'failed_automated_check';
alter type public.notification_kind add value 'post_published';
alter type public.notification_kind add value 'post_removed';
