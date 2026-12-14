-- R4: RALE decides escalated disputes. Applied on its own, before the decision migration, because new enum values
-- can't be used in the transaction that adds them.
alter type public.dispute_status add value 'rejected';
alter type public.notification_kind add value 'dispute_decided';
