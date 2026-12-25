# The clock, from Supabase

SAGE needs something to call `/api/beat` once a minute. Without it there are no
timely reminders, no price alerts and no night shift, and Vercel's two daily
crons are all that is left.

This is the way with nothing to sign up for: your Supabase project calls it.

1. Open [`clock.sql`](clock.sql) and set the two values marked `CHANGE ME`:
   your deployment's URL, and the same `CRON_SECRET` that is set in Vercel.
2. Paste it into **Supabase → SQL Editor** and run it.
3. Open `/pulse` in SAGE. **Clock** should say `running` within two minutes.

Don't commit the file once your secret is in it.

## If it doesn't start

What came back from the last few calls:

```sql
select created, status_code, error_msg, left(content, 200)
from net._http_response order by created desc limit 5;
```

- `401` — the secret doesn't match the one in Vercel. Fix it and run
  `clock.sql` again.
- `503` — SAGE is up and can't reach its database.
- No rows — the schedule isn't running:
  `select * from cron.job_run_details order by start_time desc limit 5;`

## To stop it

```sql
select cron.unschedule('sage-beat');
select cron.unschedule('sage-beat-tidy');
```

## The others

`ops/heartbeat-worker` does the same from Cloudflare, and
`.github/workflows/scheduler.yml` does it every five minutes from GitHub. One is
enough. Running two is harmless: jobs are claimed before they run, so the
second caller finds nothing to do.
