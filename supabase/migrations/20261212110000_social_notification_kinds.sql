-- M2 social notifications (N1): new followers, new posts from people I follow, likes, comments and replies.
-- Applied on its own, before the migrations that use them.
alter type public.notification_kind add value 'new_follower';
alter type public.notification_kind add value 'followed_post';
alter type public.notification_kind add value 'post_liked';
alter type public.notification_kind add value 'post_commented';
alter type public.notification_kind add value 'comment_replied';
