-- T6: telling sellers they've reached HMRC's reporting threshold. Applied on its own, before the tax migration,
-- because new enum values can't be used in the transaction that adds them.
alter type public.notification_kind add value 'tax_details_needed';
alter type public.notification_kind add value 'tax_payouts_held';
