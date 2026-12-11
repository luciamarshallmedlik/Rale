-- D6: telling people when a piece they saved gets cheaper. Applied on its own, before the price drop migration,
-- because new enum values can't be used in the transaction that adds them.
alter type public.notification_kind add value 'price_drop';
