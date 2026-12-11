-- O3: requests that run out of time lapse; standard orders not confirmed in time are cancelled and refunded.
-- New enum values need their own migration: they can't be used in the transaction that adds them.
alter type public.order_status add value 'lapsed';
alter type public.order_status add value 'cancelled';
alter type public.payout_status add value 'cancelled';
alter type public.notification_kind add value 'request_lapsed';
alter type public.notification_kind add value 'order_cancelled';
