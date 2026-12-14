-- The plan-occasion edge function counts and records its runs and saves an occasion's brief and search terms.
-- Service role only gets what it's given in this project.
grant select, insert on public.occasion_plan_runs to service_role;
grant update (brief, looks_for) on public.occasions to service_role;
