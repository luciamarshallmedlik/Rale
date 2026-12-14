-- A6 Download my data, decided by the founder on 12 Dec 2026: the export downloads straight from Settings rather
-- than by an emailed link. It gathers everything RALE holds about the signed in person, as one JSON document.
-- Other people in shared records (orders, messages) are named by username only.
create function public.my_data_export()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'joined', u.created_at) from auth.users u where u.id = v_me),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = v_me),
    'account_details', (select to_jsonb(a) - 'user_id' from public.account_details a where a.user_id = v_me),
    'tax_details', (select to_jsonb(t) - 'seller_id' from public.seller_tax_details t where t.seller_id = v_me),
    'seller_settings', (select to_jsonb(s) - 'seller_id' from public.seller_settings s where s.seller_id = v_me),
    'payout_account', (select to_jsonb(pa) - 'seller_id' from public.payout_accounts pa where pa.seller_id = v_me),
    'listings', coalesce((select jsonb_agg(to_jsonb(l) - 'seller_id' order by l.created_at) from public.listings l where l.seller_id = v_me), '[]'),
    'saved_listings', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from public.saved_listings s where s.user_id = v_me), '[]'),
    'bag', coalesce((select jsonb_agg(to_jsonb(b) - 'user_id') from public.bag_items b where b.user_id = v_me), '[]'),
    'occasions', coalesce((select jsonb_agg(to_jsonb(o) - 'user_id') from public.occasions o where o.user_id = v_me), '[]'),
    'orders', coalesce((
      select jsonb_agg(
        to_jsonb(o) - 'buyer_id' - 'seller_id'
        || jsonb_build_object(
          'role', case when o.buyer_id = v_me then 'buyer' else 'seller' end,
          'buyer', (select username from public.profiles where id = o.buyer_id),
          'seller', (select username from public.profiles where id = o.seller_id),
          'items', (select jsonb_agg(to_jsonb(i) - 'order_id') from public.order_items i where i.order_id = o.id)
        ) order by o.created_at)
      from public.orders o where v_me in (o.buyer_id, o.seller_id)
    ), '[]'),
    'payouts', coalesce((select jsonb_agg(to_jsonb(p) - 'seller_id' order by p.created_at) from public.payouts p where p.seller_id = v_me), '[]'),
    'seller_charges', coalesce((select jsonb_agg(to_jsonb(c) - 'seller_id') from public.seller_charges c where c.seller_id = v_me), '[]'),
    'offers', coalesce((
      select jsonb_agg(to_jsonb(f) - 'buyer_id' - 'seller_id' || jsonb_build_object('role', case when f.buyer_id = v_me then 'buyer' else 'seller' end))
      from public.offers f where v_me in (f.buyer_id, f.seller_id)
    ), '[]'),
    'disputes', coalesce((
      select jsonb_agg(to_jsonb(d) - 'buyer_id' - 'seller_id' || jsonb_build_object('role', case when d.buyer_id = v_me then 'buyer' else 'seller' end))
      from public.disputes d where v_me in (d.buyer_id, d.seller_id)
    ), '[]'),
    'change_of_mind_returns', coalesce((
      select jsonb_agg(to_jsonb(c)) from public.change_of_mind_returns c join public.orders o on o.id = c.order_id where v_me in (o.buyer_id, o.seller_id)
    ), '[]'),
    'conversations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'listing_id', c.listing_id,
        'order_id', c.order_id,
        'with', (select username from public.profiles where id = case when c.buyer_id = v_me then c.seller_id else c.buyer_id end),
        'messages', (
          select jsonb_agg(jsonb_build_object('from', case when m.sender_id = v_me then 'me' else 'them' end, 'body', m.body, 'sent_at', m.created_at) order by m.created_at)
          from public.messages m where m.conversation_id = c.id
        )
      ))
      from public.conversations c where v_me in (c.buyer_id, c.seller_id)
    ), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) - 'user_id' order by n.created_at) from public.notifications n where n.user_id = v_me), '[]'),
    'blocked_accounts', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'since', b.created_at))
      from public.blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = v_me
    ), '[]'),
    'reports_made', coalesce((select jsonb_agg(to_jsonb(r) - 'reporter_id' - 'decided_by') from public.reports r where r.reporter_id = v_me), '[]'),
    'listings_viewed', coalesce((select jsonb_agg(to_jsonb(v) - 'viewer_id') from public.listing_views v where v.viewer_id = v_me), '[]'),
    'brand_verification_requests', coalesce((
      select jsonb_agg(to_jsonb(r) - 'user_id' - 'decided_by') from public.brand_verification_requests r where r.user_id = v_me
    ), '[]'),
    'trader_reviews', coalesce((select jsonb_agg(to_jsonb(t) - 'seller_id' - 'decided_by') from public.trader_reviews t where t.seller_id = v_me), '[]')
  );
end;
$$;

revoke execute on function public.my_data_export from public, anon, authenticated;
grant execute on function public.my_data_export to authenticated;
