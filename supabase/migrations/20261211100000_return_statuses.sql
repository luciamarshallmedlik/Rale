-- Returning a disputed piece. Applied on its own, before the returns migration, because new enum values
-- can't be used in the same transaction that adds them.
alter type public.dispute_status add value 'refunded';
alter type public.notification_kind add value 'return_booked';
alter type public.notification_kind add value 'return_refunded';
