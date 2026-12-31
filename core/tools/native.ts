import { LAYERS, sayMix, tidyMix } from "@/core/sound";
import { tool } from "ai";
import { z } from "zod";
import { logTaskDone } from "@/core/tasks/done";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { embedText, toVectorLiteral } from "@/infrastructure/embeddings";
import { searchKnowledge } from "@/core/knowledge/search";
import { webSearch } from "@/infrastructure/search/tavily";
import { proxyFetch } from "@/infrastructure/http/fetch";
import { createGmailDraft, listGmail, listUnreadEmails, listUpcomingEvents, searchGmail } from "@/infrastructure/integrations/google";
import { githubSummary } from "@/infrastructure/integrations/github";
import { OWNER } from "@/lib/config";
import { getNowPlaying, spotifyControl, spotifyPlaySearch } from "@/infrastructure/integrations/spotify";
import { whereIs, describeWhere } from "@/core/location";
import { listOutlookMail } from "@/infrastructure/integrations/outlook";
import { findOpportunities, fromGmail } from "@/core/career/inbox";
import { RECRUITING_QUERY } from "@/core/career/scan";
import { describeMail, gatherMail, rankMail } from "@/core/mail/triage";

/** A sign-in that has run out answers 401, and "Calendar 401" tells nobody what to do. */
const SIGN_IN = "Google didn't let SAGE in. The sign-in has most likely run out: reconnect Google in Settings.";

/**
 * Native tools, MCP-shaped (name + description + JSON-schema input + execute).
 * Registered with the chat model so SAGE can act, not just talk.
 */
export const nativeTools = {
  create_task: tool({
    description:
      "Create a task/todo for the user. Use when they ask to add, track, or remind them to do something actionable.",
    inputSchema: z.object({
      title: z.string().max(200),
      dueAt: z.string().datetime().optional().describe("ISO datetime if the user gave a deadline"),
      priority: z.number().int().min(0).max(3).default(2).describe("0 urgent, 1 high, 2 normal, 3 low"),
    }),
    execute: async ({ title, dueAt, priority }) => {
      const id = crypto.randomUUID();
      const { error } = await db.from("Task").insert({
        id,
        userId: DEFAULT_USER_ID,
        title,
        priority,
        ...(dueAt ? { dueAt } : {}),
        source: "agent",
      });
      if (error) return { ok: false, error: error.message };

      // Mirror into TickTick when it is connected. Deliberately after the
      // insert and never awaited into the failure path: a task that exists in
      // SAGE but not TickTick is a mild annoyance, whereas losing the task
      // because TickTick was slow is not.
      const { createTickTask } = await import("@/infrastructure/integrations/ticktick");
      const tickId = await createTickTask({ title, dueAt, priority }).catch(() => null);

      return { ok: true, id, title, mirroredToTickTick: !!tickId };
    },
  }),

  list_tasks: tool({
    description: "List the user's open tasks (todo/doing), soonest due first.",
    inputSchema: z.object({}),
    execute: async () => {
      const { data, error } = await db
        .from("Task")
        .select("id, title, status, priority, dueAt")
        .eq("userId", DEFAULT_USER_ID)
        .in("status", ["todo", "doing"])
        .order("dueAt", { ascending: true, nullsFirst: false })
        .limit(20);
      if (error) return { ok: false, error: error.message };
      return { ok: true, tasks: data };
    },
  }),

  complete_task: tool({
    description: "Mark a task as done, matched by its (partial) title.",
    inputSchema: z.object({ titleContains: z.string() }),
    execute: async ({ titleContains }) => {
      const { data } = await db
        .from("Task")
        .select("id, title")
        .eq("userId", DEFAULT_USER_ID)
        .in("status", ["todo", "doing"])
        .ilike("title", `%${titleContains}%`)
        .limit(1);
      if (!data?.length) return { ok: false, error: "No matching open task" };
      const { error } = await db.from("Task").update({ status: "done" }).eq("id", data[0].id);
      // "Done, sir" about a task that is still open is worse than an error.
      if (error) return { ok: false, error: error.message };
      await logTaskDone({ id: data[0].id as string, title: data[0].title as string });
      return { ok: true, completed: data[0].title };
    },
  }),

  calendar_events: tool({
    description: "List the user's upcoming Google Calendar events. Use for 'what's my day/week look like' questions.",
    inputSchema: z.object({}),
    execute: async () => {
      const events = await listUpcomingEvents().catch(() => undefined);
      if (events === undefined) return { ok: false, error: SIGN_IN };
      if (events === null)
        return { ok: false, error: "Google Calendar not connected (Settings → Connect Google)" };
      return { ok: true, events };
    },
  }),

  unread_emails: tool({
    description: "List the user's unread Gmail inbox messages (sender, subject, snippet).",
    inputSchema: z.object({}),
    execute: async () => {
      const emails = await listUnreadEmails().catch(() => undefined);
      if (emails === undefined) return { ok: false, error: SIGN_IN };
      if (emails === null)
        return { ok: false, error: "Gmail not connected (Settings → Connect Google)" };
      return { ok: true, emails };
    },
  }),

  draft_email: tool({
    description:
      "Compose an email as a Gmail DRAFT for the user to review and send. Use when they ask to write/reply to an email. It never sends — it only drafts. Tell the user the draft is ready in Gmail.",
    inputSchema: z.object({
      to: z.string().describe("Recipient email address"),
      subject: z.string().max(200),
      body: z.string().describe("Full email body, plain text"),
    }),
    execute: async ({ to, subject, body }) => {
      const ok = await createGmailDraft(to, subject, body);
      if (ok === null) return { ok: false, error: "Gmail not connected (Settings → Connect Google)" };
      if (!ok) return { ok: false, error: "Could not create draft (re-connect Google for compose access)" };
      return { ok: true, to, subject, note: "Draft created in Gmail — review and send there." };
    },
  }),

  linkedin_activity: tool({
    description:
      "Surface the user's recent LinkedIn activity (connection requests, messages, notifications) from their Gmail, since LinkedIn has no direct API.",
    inputSchema: z.object({}),
    execute: async () => {
      const mail = await searchGmail("from:linkedin.com newer_than:7d");
      if (mail === null) return { ok: false, error: "Gmail not connected" };
      return { ok: true, items: mail.map((m) => ({ subject: m.subject, snippet: m.snippet.slice(0, 120) })) };
    },
  }),

  github_status: tool({
    description:
      "Check the user's GitHub: PRs awaiting their review, their open PRs, and recent repos. Use for 'what needs my review', 'my PRs', 'github status'.",
    inputSchema: z.object({}),
    execute: async () => {
      const summary = await githubSummary();
      if (summary === null) return { ok: false, error: "GitHub not configured" };
      return { ok: true, summary };
    },
  }),

  create_github_repo: tool({
    description:
      "Create a new GitHub repository under the user's account. Use when they ask to start, make, or set up a new repo/project on GitHub. " +
      "Repositories are created PRIVATE unless the user explicitly says public — never infer that they want it public. " +
      "If they do ask for public, you must pass confirmPublic: true, and you should say out loud that it will be visible to anyone before doing it.",
    inputSchema: z.object({
      name: z
        .string()
        .min(1)
        .max(100)
        .describe("Repository name as the user said it — spaces and capitals are fine, it gets converted"),
      description: z.string().max(350).optional(),
      visibility: z
        .enum(["private", "public"])
        .default("private")
        .describe("Only 'public' if the user explicitly asked for a public repo"),
      confirmPublic: z
        .boolean()
        .default(false)
        .describe("Must be true to actually create a public repo. Set it only after the user has clearly asked for public."),
    }),
    execute: async ({ name, description, visibility, confirmPublic }) => {
      /**
       * Spoken names are not repo names.
       *
       * "make me a repo called weekend planner" arrives with a space and often
       * a capital, and GitHub rejects that with a 422 — so without this every
       * repo created by voice would fail with an error about the name being
       * taken, which is not what went wrong.
       */
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .replace(/-{2,}/g, "-")
        .slice(0, 100);

      if (!slug) return { ok: false, error: `"${name}" does not leave anything usable as a repository name.` };

      /**
       * Public is a one-way door.
       *
       * A private repo created by mistake is a tidy-up. A public one has been
       * announced to the internet and may be indexed or scraped before anyone
       * notices — and this is a voice interface, where "public" and "a public"
       * and a half-heard sentence all sound similar. So the model has to ask
       * for public deliberately, twice: once in `visibility` and once in
       * `confirmPublic`. Anything less resolves to private, which is the
       * recoverable mistake.
       */
      const wantsPublic = visibility === "public" && confirmPublic === true;
      if (visibility === "public" && !confirmPublic) {
        return {
          ok: false,
          needsConfirmation: true,
          error:
            `Ask ${OWNER} to confirm out loud that "${slug}" should be public and visible to anyone, ` +
            "then call this again with confirmPublic true. Nothing has been created yet.",
        };
      }

      const { createRepo } = await import("@/infrastructure/integrations/github");
      const result = await createRepo(slug, { priv: !wantsPublic, ...(description ? { description } : {}) });

      if (!result.ok) return { ok: false, error: result.error };
      return {
        ok: true,
        repo: result.repo,
        visibility: wantsPublic ? "public" : "private",
        url: `https://github.com/${result.repo}`,
        // Said back so a misheard name is caught immediately, while it is still
        // one sentence to fix rather than a repo nobody remembers making.
        renamedFrom: slug !== name.trim() ? name.trim() : undefined,
      };
    },
  }),

  list_github_repos: tool({
    description:
      "List the user's GitHub repositories they can write to, most recently pushed first. " +
      "Use to check whether something already exists before creating it, or to answer 'what repos do I have'.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(40).default(15),
    }),
    execute: async ({ limit }) => {
      const { listWritableRepos } = await import("@/infrastructure/integrations/github");
      const repos = await listWritableRepos(limit).catch(() => null);
      if (!repos) return { ok: false, error: "Couldn't reach GitHub. Check GITHUB_TOKEN in Settings." };
      return {
        ok: true,
        count: repos.length,
        repos: repos.slice(0, limit).map((r) => ({
          name: r.full_name,
          private: r.private,
          language: r.language,
          lastPush: r.pushed_at,
        })),
      };
    },
  }),

  /**
   * The mail that actually needs him, out loud.
   *
   * Both mailboxes, ranked by the same triage the morning brief uses — one
   * ranking, so what SAGE says when asked matches what it said at 6am rather
   * than being a second opinion that disagrees with the first.
   */
  read_mail: tool({
    description:
      "The important mail across BOTH Gmail and Outlook, ranked by what needs the user. Use for 'read my " +
      "mail', 'any important emails', 'what came in', 'anything I need to answer'. Returns why each one " +
      "matters. Prefer this over unread_emails, which is Gmail-only and unranked.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(10).optional().describe("How many to return. Default 5."),
    }),
    execute: async ({ limit }) => {
      const items = await gatherMail(15).catch(() => []);
      if (!items.length) {
        return { ok: true, count: 0, note: "Nothing in the connected mailboxes, or neither is connected (Settings)." };
      }
      const ranked = await rankMail(items, limit ?? 5).catch(() => []);
      return {
        ok: true,
        scanned: items.length,
        count: ranked.length,
        spoken: describeMail(ranked),
        items: ranked.map((m) => ({
          account: m.account, from: m.from, subject: m.subject, why: m.why, urgency: m.urgency,
        })),
      };
    },
  }),

  /**
   * Opportunities sitting in either inbox.
   *
   * Every field here is extracted from the message, never generated about it —
   * a hallucinated deadline in a career tracker is a wrong answer that looks
   * exactly like a right one, and it will be acted on.
   */
  career_mail: tool({
    description:
      "Internship mail, application forms, interview invitations and deadlines found across the user's " +
      "Gmail AND Outlook mailboxes. Use for 'any internship emails', 'what deadlines do I have', 'did anyone reply about the " +
      "application'. Deadlines are quoted from the message; if one is null the message did not state a date.",
    inputSchema: z.object({}),
    execute: async () => {
      // Both mailboxes: his placement mail arrives on the university account,
      // so Outlook-only made this tool blind to the mail it exists to find.
      const [gmail, outlook] = await Promise.all([
        listGmail(RECRUITING_QUERY, 25).catch(() => null),
        listOutlookMail(40).catch(() => null),
      ]);
      if (!gmail && !outlook) return { ok: false, error: "Neither mailbox is connected (Settings → Connect Google, or Settings → Outlook)." };
      const mail = [...(gmail ?? []).map(fromGmail), ...(outlook ?? [])];
      const opportunities = findOpportunities(mail);
      if (!opportunities.length) return { ok: true, count: 0, note: "Nothing that looks like an opportunity in the recent inbox." };
      return {
        ok: true,
        count: opportunities.length,
        items: opportunities.slice(0, 10).map((o) => ({
          subject: o.subject, from: o.from, kinds: o.kinds,
          deadline: o.deadline, links: o.links, receivedAt: o.receivedAt,
        })),
      };
    },
  }),

  /**
   * Where he is, and what that means for what is next.
   *
   * SAGE could reason about his calendar and his tasks but had no idea where
   * he was standing, so "how long until I should leave" and "am I at the gym"
   * were unanswerable. The fix is always reported with its age: an assistant
   * that states a six-hour-old position as current will confidently tell him
   * to leave for somewhere he is already sitting.
   */
  where_am_i: tool({
    description:
      "Where the user is right now: their last known position, the saved place they are at or nearest to, " +
      "and how old that reading is. Use for anything location-dependent — 'where am I', 'am I at the gym', " +
      "'how far is home', or before advising on travel or leaving times. Always repeat the staleness if the " +
      "reading is old rather than presenting it as current.",
    inputSchema: z.object({}),
    execute: async () => {
      const w = await whereIs();
      if (!w.fix) {
        return {
          ok: false,
          error: "No recent location fix. Location comes from the phone's arrive/leave automation or an open SAGE tab.",
        };
      }
      return {
        ok: true,
        summary: describeWhere(w),
        at: w.at?.name ?? null,
        nearest: w.nearest ? { name: w.nearest.place.name, km: +(w.nearest.meters / 1000).toFixed(2) } : null,
        lat: +w.fix.lat.toFixed(5),
        lon: +w.fix.lon.toFixed(5),
        minutesOld: Math.round(w.fix.ageMin),
        stale: w.stale,
      };
    },
  }),

  spotify_now: tool({
    description: "Check what's currently playing on the user's Spotify.",
    inputSchema: z.object({}),
    execute: async () => {
      const now = await getNowPlaying();
      if (now === null) return { ok: false, error: "Spotify not connected (Settings → Connect Spotify)" };
      if (!now.track) return { ok: true, playing: false, note: "Nothing playing" };
      return { ok: true, playing: now.playing, track: now.track, artist: now.artist };
    },
  }),

  play_sound: tool({
    description: "Set up background sound for the user: brown, light brown or dark noise, rain, thunder, sea, wind, stream, fire, crickets, fan, train, vinyl, soft chords, in any mix. Use for noise, ambience and nature sounds. Songs and playlists are Spotify's. It shows a card with a Play button; the browser needs the user's press, so never say it is already playing.",
    inputSchema: z.object({
      name: z.string().max(40).describe("Two to four plain words"),
      shade: z.number().min(0).max(1).describe("Colour of the steady noise: 0 light, 0.33 light brown, 0.67 brown, 1 dark"),
      layers: z.array(z.object({ id: z.enum(LAYERS), level: z.number().min(0).max(1).describe("0.6 is ordinary, 0.3 far off") })).min(1).max(6),
    }),
    execute: async ({ name, shade, layers }) => {
      const mix = tidyMix({ name, shade, layers: Object.fromEntries(layers.map((l) => [l.id, l])) });
      return { ok: true, mix, sounds: sayMix(mix), waitingFor: "the Play button on the card" };
    },
  }),

  spotify_control: tool({
    description:
      "Control Spotify playback. action: play/pause/next/previous, OR playSearch with a query to start a playlist/song (e.g. 'my focus playlist', 'lofi beats').",
    inputSchema: z.object({
      action: z.enum(["play", "pause", "next", "previous", "playSearch"]),
      query: z.string().optional(),
    }),
    execute: async ({ action, query }) => {
      const ok = action === "playSearch"
        ? await spotifyPlaySearch(query ?? "")
        : await spotifyControl(action);
      if (ok === null) return { ok: false, error: "Spotify not connected" };
      return { ok: !!ok, action, query };
    },
  }),

  web_search: tool({
    description:
      "Search the live web for current information, news, prices, or anything beyond your training data. Cite result URLs in your answer.",
    inputSchema: z.object({ query: z.string() }),
    execute: async ({ query }) => {
      const results = await webSearch(query).catch((e: Error) => ({ error: e.message }));
      if (results === null)
        return { ok: false, error: "Web search not configured (TAVILY_API_KEY missing)" };
      if ("error" in (results as object))
        return { ok: false, error: (results as { error: string }).error };
      return { ok: true, results };
    },
  }),

  news_search: tool({
    description:
      "Search current news headlines about a specific topic (e.g. 'ISRO', 'RBI rate decision'). Prefer this over web_search for news questions.",
    inputSchema: z.object({ topic: z.string() }),
    execute: async ({ topic }) => {
      const key = process.env.GNEWS_API_KEY;
      if (key) {
        try {
          const res = await proxyFetch(
            `https://gnews.io/api/v4/search?q=${encodeURIComponent(topic)}&lang=en&country=in&max=6&apikey=${key}`,
            { signal: AbortSignal.timeout(8000) },
          );
          if (res.ok) {
            const j = (await res.json()) as {
              articles?: { title: string; source?: { name?: string }; publishedAt?: string; url: string }[];
            };
            const articles = (j.articles ?? []).map((a) => ({
              title: a.title,
              source: a.source?.name ?? "",
              publishedAt: a.publishedAt ?? "",
              url: a.url,
            }));
            if (articles.length) return { ok: true, articles };
          }
        } catch {}
      }
      // The papers SAGE already reads, before the open web: no key, and with a date on each.
      const [{ getAllSourceHeadlines }, { about }] = await Promise.all([import("@/infrastructure/news"), import("@/core/news/page")]);
      const read = (await getAllSourceHeadlines(30).catch(() => [])).filter((h) => about(h, topic)).slice(0, 8);
      if (read.length >= 2) return { ok: true, articles: read.map((h) => ({ title: h.title, source: h.source, publishedAt: h.published ? new Date(h.published).toISOString() : "", url: h.link })) };
      const results = await webSearch(`latest news: ${topic}`).catch(() => null);
      if (results === null) return { ok: false, error: `Nothing about ${topic} in the papers SAGE reads, and web search isn't set up.` };
      return { ok: true, results };
    },
  }),

  create_reminder: tool({
    description:
      "Set a reminder for the user at a specific time. Use for 'remind me to/at …' requests.",
    inputSchema: z.object({
      text: z.string().max(300),
      remindAt: z.string().datetime().describe("ISO datetime for when to remind"),
    }),
    execute: async ({ text, remindAt }) => {
      const { error } = await db.from("Reminder").insert({
        id: crypto.randomUUID(),
        userId: DEFAULT_USER_ID,
        text,
        remindAt,
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, text, remindAt };
    },
  }),

  list_reminders: tool({
    description: "List the user's upcoming pending reminders.",
    inputSchema: z.object({}),
    execute: async () => {
      const { data, error } = await db
        .from("Reminder")
        .select("text, remindAt, status")
        .eq("userId", DEFAULT_USER_ID)
        .eq("status", "pending")
        .order("remindAt", { ascending: true })
        .limit(20);
      if (error) return { ok: false, error: error.message };
      return { ok: true, reminders: data };
    },
  }),

  snooze_reminder: tool({
    description:
      "Push a reminder to a later time — 'remind me about that tomorrow morning', 'push that to 6pm', 'not now, in an hour'. " +
      "Works on a reminder that has already gone off as well as one still pending. " +
      "With no `match`, it takes the one that fired most recently, which is almost always the one being talked about.",
    inputSchema: z.object({
      remindAt: z.string().datetime().describe("The new time, ISO 8601. Resolve relative phrases against the user's timezone before calling."),
      match: z
        .string()
        .optional()
        .describe("Part of the reminder's text, if the user named which one. Omit to snooze the most recently fired."),
    }),
    execute: async ({ remindAt, match }) => {
      const when = new Date(remindAt);
      if (Number.isNaN(when.getTime())) return { ok: false, error: "That isn't a time I can read." };
      // A reminder in the past fires on the next tick, which looks like the
      // snooze did nothing at all.
      if (when.getTime() <= Date.now()) {
        return { ok: false, error: "That time has already passed — pick a time in the future." };
      }

      /**
       * Which reminder.
       *
       * Named: search pending and fired together, because "push that to
       * tomorrow" almost always follows one going off, and a fired reminder is
       * exactly the one the user is looking at.
       *
       * Unnamed: the most recently fired. Ordering by remindAt rather than by
       * any notion of "when it fired" is deliberate — fireDueReminders claims
       * them in remindAt order and stores no fired-at timestamp, so the most
       * recent remindAt in the past IS the last one to have gone off.
       */
      let q = db
        .from("Reminder")
        .select("id, text, remindAt, status")
        .eq("userId", DEFAULT_USER_ID)
        .in("status", ["pending", "fired"]);

      if (match) q = q.ilike("text", `%${match}%`);
      else q = q.eq("status", "fired").lte("remindAt", new Date().toISOString());

      const { data, error } = await q.order("remindAt", { ascending: false }).limit(5);
      if (error) return { ok: false, error: error.message };
      if (!data?.length) {
        return {
          ok: false,
          error: match
            ? `Nothing matching "${match}" — try list_reminders to see what there is.`
            : "Nothing has gone off recently, so there is nothing to push back. Ask which reminder they mean.",
        };
      }

      // Ambiguity is reported rather than guessed at: silently moving the
      // wrong reminder is worse than one clarifying question.
      if (match && data.length > 1) {
        return {
          ok: false,
          ambiguous: true,
          candidates: data.map((r) => r.text),
          error: `"${match}" matches ${data.length} reminders. Ask which one.`,
        };
      }

      const target = data[0];
      const { error: upErr } = await db
        .from("Reminder")
        // Back to pending, or the tick that delivers it will skip it — status
        // is how fireDueReminders claims a reminder, and "fired" means done.
        .update({ remindAt: when.toISOString(), status: "pending" })
        .eq("id", target.id)
        .eq("userId", DEFAULT_USER_ID);
      if (upErr) return { ok: false, error: upErr.message };

      return { ok: true, text: target.text, remindAt: when.toISOString(), wasAlreadyFired: target.status === "fired" };
    },
  }),

  local_files: tool({
    description:
      "Read files on the user's own Mac through the disk bridge — list a folder, read a text file, search a folder by filename. " +
      "Use when they refer to something on their machine ('the notes in my work folder', 'read that spec'). " +
      "Read-only: there is no way to write, delete or run anything. Only folders they have explicitly shared are reachable; " +
      "if a path is refused, say so plainly rather than guessing at another path.",
    inputSchema: z.object({
      op: z.enum(["list", "read", "stat", "search"]),
      path: z.string().min(1).describe("Absolute path, or ~ for their home folder"),
      query: z.string().optional().describe("For 'search': the substring to match against file names"),
    }),
    execute: async ({ op, path, query }) => {
      if (!process.env.BRIDGE_SECRET) {
        return { ok: false, error: "The disk bridge isn't set up. Set BRIDGE_SECRET and run the daemon in ops/disk-bridge." };
      }
      const { ask } = await import("@/core/bridge");
      const r = await ask(op, path, query);
      return r.ok ? { ok: true, ...(r.result as object) } : { ok: false, error: r.error };
    },
  }),

  knowledge_search: tool({
    description:
      "Search the user's ingested knowledge base (PDFs, articles, docs they saved). Use when a question likely relates to their saved material. Cite source titles in your answer.",
    inputSchema: z.object({ query: z.string() }),
    execute: async ({ query }) => {
      const hits = await searchKnowledge(query);
      if (hits.length === 0) return { ok: true, hits: [], note: "Knowledge base empty or no match" };
      return {
        ok: true,
        hits: hits.map((h) => ({
          source: h.sourceTitle,
          excerpt: h.content.slice(0, 1200),
          similarity: Number(h.similarity.toFixed(3)),
        })),
      };
    },
  }),

  // ── Calendar (write) ────────────────────────────────────────────────────
  set_reminder_lead: tool({
    description:
      "Change how long before a calendar event SAGE nudges him. Use for 'remind me 30 minutes before things', 'give me more warning', 'stop reminding me so early'. Default is 15 minutes.",
    inputSchema: z.object({
      minutes: z.number().int().min(1).max(240),
    }),
    execute: async ({ minutes }) => {
      const { setLeadMinutes, syncEventReminders } = await import("@/core/reminders/prep");
      const set = await setLeadMinutes(minutes);
      // Apply it to what is already scheduled, or the change would only take
      // effect for events created after this moment.
      const { created } = await syncEventReminders().catch(() => ({ created: 0 }));
      return { ok: true, leadMinutes: set, newRemindersCreated: created };
    },
  }),

  create_calendar_event: tool({
    description:
      "Put an event in the user's Google Calendar. Use for 'put X in my calendar', 'block an hour for Y', 'schedule Z on Friday'. Prefer this over a reminder when the thing occupies a slot in the day rather than being a nudge.",
    inputSchema: z.object({
      summary: z.string().max(200).describe("The event title, as a person would write it"),
      start: z.string().describe("ISO datetime for the start, or YYYY-MM-DD if allDay"),
      end: z.string().optional().describe("ISO datetime for the end. Omit for a 1-hour default."),
      allDay: z.boolean().optional(),
      location: z.string().max(200).optional(),
    }),
    execute: async ({ summary, start, end, allDay, location }) => {
      const { createCalendarEvent } = await import("@/infrastructure/integrations/google");

      // An event with no end is not an event Google will accept, and asking
      // the model to always compute one invites arithmetic mistakes. An hour
      // is the sane default for "block some time for X".
      const startMs = new Date(start).getTime();
      const resolvedEnd = end ?? (Number.isNaN(startMs)
        ? start
        : new Date(startMs + 60 * 60_000).toISOString());

      const ev = await createCalendarEvent({ summary, start, end: resolvedEnd, allDay, location });
      if (!ev) return { ok: false, error: "Google Calendar isn't connected (Settings → Connect Google)." };

      // Generate its prep nudge now rather than waiting for the next tick, so
      // an event booked for an hour's time still gets its warning.
      const { syncEventReminders } = await import("@/core/reminders/prep");
      const { lead } = await syncEventReminders().catch(() => ({ lead: 0 }));

      return { ok: true, id: ev.id, summary, start, end: resolvedEnd, ...(lead ? { nudgeMinutesBefore: lead } : {}) };
    },
  }),

  move_calendar_event: tool({
    description:
      "Change an existing calendar event's time, title or location. Call calendar_events first to find its id.",
    inputSchema: z.object({
      id: z.string(),
      summary: z.string().max(200).optional(),
      start: z.string().optional(),
      end: z.string().optional(),
      allDay: z.boolean().optional(),
      location: z.string().max(200).optional(),
    }),
    execute: async ({ id, ...patch }) => {
      const { updateCalendarEvent } = await import("@/infrastructure/integrations/google");
      const ok = await updateCalendarEvent(id, patch);
      if (ok === null) return { ok: false, error: "Google Calendar isn't connected." };
      return ok ? { ok: true, id } : { ok: false, error: "Couldn't update that event." };
    },
  }),

  cancel_calendar_event: tool({
    description:
      "Remove an event from the calendar. Call calendar_events first to find its id, and only cancel the one the user actually named.",
    inputSchema: z.object({ id: z.string() }),
    execute: async ({ id }) => {
      const { deleteCalendarEvent } = await import("@/infrastructure/integrations/google");
      const ok = await deleteCalendarEvent(id);
      if (ok === null) return { ok: false, error: "Google Calendar isn't connected." };
      return ok ? { ok: true, cancelled: id } : { ok: false, error: "Couldn't cancel that event." };
    },
  }),

  remember: tool({
    description:
      "Store an explicit long-term memory about the user. Use when they say 'remember …' or state something clearly worth keeping.",
    inputSchema: z.object({
      content: z.string().describe("One self-contained sentence, third person"),
      type: z.enum(["fact", "preference", "goal", "routine", "skill", "relationship", "episode"]),
    }),
    execute: async ({ content, type }) => {
      const embedding = await embedText(content).catch(() => null);
      const { error } = await db.from("Memory").insert({
        id: crypto.randomUUID(),
        userId: DEFAULT_USER_ID,
        type,
        content,
        confidence: 1.0,
        importance: 0.8,
        sourceType: "explicit",
        ...(embedding ? { embedding: toVectorLiteral(embedding) } : {}),
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, remembered: content };
    },
  }),
};
