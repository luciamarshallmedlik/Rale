-- O4 and C4: tracking updates and sent payouts are told to buyers and sellers in their inbox.
-- New enum values need their own migration: they can't be used in the transaction that adds them.
alter type public.notification_kind add value 'collected';
alter type public.notification_kind add value 'out_for_delivery';
alter type public.notification_kind add value 'delivered';
alter type public.notification_kind add value 'delivery_failed';
alter type public.notification_kind add value 'payout_sent';
