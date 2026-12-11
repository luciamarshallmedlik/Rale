-- T3: telling sellers a brand they list was banned. Applied on its own, before the banned brands migration,
-- because new enum values can't be used in the transaction that adds them.
alter type public.notification_kind add value 'brand_banned';
