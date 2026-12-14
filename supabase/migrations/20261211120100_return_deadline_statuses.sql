-- A dispute return the buyer doesn't book within 10 days closes. Applied on its own, before the return deadline
-- migration, because new enum values can't be used in the transaction that adds them.
alter type public.dispute_status add value 'return_not_booked';
alter type public.notification_kind add value 'return_not_booked';
