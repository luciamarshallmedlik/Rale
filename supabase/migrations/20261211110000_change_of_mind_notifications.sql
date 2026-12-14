-- R1: what the seller and buyer are told about a change of mind return. Applied on its own, before the
-- business sellers migration, because new enum values can't be used in the transaction that adds them.
alter type public.notification_kind add value 'change_of_mind_return';
alter type public.notification_kind add value 'change_of_mind_refunded';
