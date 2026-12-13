-- W7: the fit check reads a listing's public details (never the seller's private ones).
grant select (title, category, colours, fabric, size, description, status, brand_id) on public.listings to service_role;
