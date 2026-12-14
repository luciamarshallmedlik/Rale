-- N1 (from M3): telling people when a new piece matches one of their occasions. Applied on its own, before the
-- occasion matches migration, because new enum values can't be used in the transaction that adds them.
alter type public.notification_kind add value 'occasion_match';
