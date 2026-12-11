-- M1 Offers: buyers and sellers hear about offers in their inbox.
-- New enum values need their own migration: they can't be used in the transaction that adds them.
alter type public.notification_kind add value 'offer';
alter type public.notification_kind add value 'offer_countered';
alter type public.notification_kind add value 'offer_accepted';
alter type public.notification_kind add value 'offer_declined';
