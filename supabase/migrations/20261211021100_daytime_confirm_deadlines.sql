-- Confirm deadlines: same day 2 hours, next day 5 hours, counted only during the day (8am to 8pm London
-- time) so night-time orders aren't cancelled while sellers sleep. Same day still ends at 2pm.
-- Standard keeps 48 hours. Every value is a business rule, so it can change without an app release.
insert into public.business_rules (key, value) values
  ('confirm_same_day_minutes', 120),
  ('confirm_next_day_minutes', 300),
  ('confirm_standard_hours', 48),
  ('confirm_day_starts_hour', 8),
  ('confirm_day_ends_hour', 20),
  ('same_day_cutoff_hour', 14);

-- p_from plus p_minutes, counting only the minutes between the day's start and end hours in London.
create function public.add_daytime_minutes(p_from timestamptz, p_minutes integer)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_starts integer := (select value from public.business_rules where key = 'confirm_day_starts_hour');
  v_ends integer := (select value from public.business_rules where key = 'confirm_day_ends_hour');
  v_at timestamp := p_from at time zone 'Europe/London';
  v_left interval := make_interval(mins => p_minutes);
  v_day_end timestamp;
begin
  loop
    if v_at < v_at::date + make_time(v_starts, 0, 0) then
      v_at := v_at::date + make_time(v_starts, 0, 0);
    end if;
    v_day_end := v_at::date + make_time(v_ends, 0, 0);
    if v_at + v_left <= v_day_end then
      return (v_at + v_left) at time zone 'Europe/London';
    end if;
    if v_at < v_day_end then
      v_left := v_left - (v_day_end - v_at);
    end if;
    v_at := (v_at::date + 1) + make_time(v_starts, 0, 0);
  end loop;
end;
$$;

create or replace function public.confirm_deadline(p_speed public.delivery_speed, p_placed_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case p_speed
    when 'same_day' then least(
      public.add_daytime_minutes(p_placed_at, (select value from public.business_rules where key = 'confirm_same_day_minutes')::integer),
      ((p_placed_at at time zone 'Europe/London')::date
        + make_time((select value from public.business_rules where key = 'same_day_cutoff_hour')::integer, 0, 0)) at time zone 'Europe/London'
    )
    when 'next_day' then
      public.add_daytime_minutes(p_placed_at, (select value from public.business_rules where key = 'confirm_next_day_minutes')::integer)
    else p_placed_at + make_interval(hours => (select value from public.business_rules where key = 'confirm_standard_hours')::integer)
  end;
$$;

revoke execute on function public.add_daytime_minutes from public, anon, authenticated;

-- Orders not yet confirmed get the new deadline. (No order can be confirmed yet: that's O2.)
update public.orders set confirm_by = public.confirm_deadline(delivery_speed, placed_at) where status = 'placed';
