-- T5: telling sellers about a trader status review. Applied on its own, before the trader review migration.
alter type public.notification_kind add value 'trader_status_check';
alter type public.notification_kind add value 'seller_kind_changed';
