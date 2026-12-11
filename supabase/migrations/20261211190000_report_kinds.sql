-- T1 reports and their decisions. Applied on its own, before the moderation migration, because new enum values
-- can't be used in the transaction that adds them.
alter type public.report_reason add value 'counterfeit';
alter type public.report_reason add value 'prohibited_item';
alter type public.notification_kind add value 'report_decided';
alter type public.notification_kind add value 'listing_removed';
alter type public.notification_kind add value 'listing_restored';
alter type public.notification_kind add value 'account_warning';
alter type public.notification_kind add value 'account_suspended';
alter type public.notification_kind add value 'account_restored';
