-- SAGE's clock, running inside the database it already has.
--
-- Vercel's free plan runs a cron twice a day. Supabase will run one every
-- minute, free, from the project SAGE is already using — no second account, no
-- Worker to deploy, nothing to keep alive.
--
-- 1. Change the two values marked CHANGE ME.
-- 2. Paste the whole file into Supabase → SQL Editor → Run.
-- 3. Open /pulse. "Clock" turns to "running" within two minutes.
--
-- Safe to run again: it updates the values and replaces the schedule.
--
-- Do not commit this file with your secret in it.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
declare
  -- CHANGE ME: where SAGE lives. No trailing slash.
  sage_url    text := 'https://your-app.vercel.app';
  -- CHANGE ME: the same CRON_SECRET that is set in Vercel.
  cron_secret text := 'paste-your-cron-secret-here';

  pair record;
  existing uuid;
begin
  if sage_url like '%your-app%' or cron_secret like 'paste-your%' then
    raise exception 'Set sage_url and cron_secret at the top of this script first.';
  end if;

  -- Into the vault rather than into the schedule: a cron command is readable
  -- in the dashboard by anyone who can open it, and so is every past run.
  for pair in
    select * from (values
      ('sage_url', rtrim(sage_url, '/')),
      ('sage_cron_secret', cron_secret)
    ) as t(name, value)
  loop
    select id into existing from vault.secrets where name = pair.name;
    if existing is null then
      perform vault.create_secret(pair.value, pair.name);
    else
      perform vault.update_secret(existing, pair.value);
    end if;
    existing := null;
  end loop;
end $$;

-- The knock. SAGE decides what is due; this only has to turn up.
--
-- The timeout is longer than a beat's own budget, so a slow one is recorded as
-- slow instead of being cut off here and looking like a failure.
select cron.schedule('sage-beat', '* * * * *', $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'sage_url') || '/api/beat',
    params := '{"by":"supabase"}'::jsonb,
    headers := jsonb_build_object(
      'authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sage_cron_secret')
    ),
    timeout_milliseconds := 58000
  );
$$);

-- pg_cron keeps a row for every run and never deletes one. At one a minute
-- that is half a million a year on a 500MB plan.
select cron.schedule('sage-beat-tidy', '17 21 * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '3 days';
$$);

select jobname, schedule, active from cron.job where jobname like 'sage-%';
