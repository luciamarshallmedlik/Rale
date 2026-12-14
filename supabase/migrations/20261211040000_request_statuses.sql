-- Same day and next day orders start as a request the seller accepts before the buyer pays.
-- New enum values need their own migration: they can't be used in the transaction that adds them.
alter type public.order_status add value 'requested';
alter type public.order_status add value 'accepted';
alter type public.order_status add value 'declined';
alter type public.notification_kind add value 'request';
alter type public.notification_kind add value 'request_accepted';
alter type public.notification_kind add value 'request_declined';
