-- T4: telling a brand its verification was decided. Applied on its own, before the brand verification migration.
alter type public.notification_kind add value 'brand_verification_approved';
alter type public.notification_kind add value 'brand_verification_rejected';
