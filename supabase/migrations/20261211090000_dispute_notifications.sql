-- R2 and R3: what buyers and sellers are told about a dispute. Applied on its own, before the disputes
-- migration, because new enum values can't be used in the same transaction that adds them.
alter type public.notification_kind add value 'dispute_opened';
alter type public.notification_kind add value 'dispute_answered';
alter type public.notification_kind add value 'dispute_return_due';
alter type public.notification_kind add value 'dispute_refunded';
alter type public.notification_kind add value 'dispute_escalated';
alter type public.notification_kind add value 'dispute_withdrawn';
