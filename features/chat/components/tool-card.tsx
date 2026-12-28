"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Loader2, Wrench, XCircle } from "lucide-react";

const LABELS: Record<string, string> = {
  create_task: "Creating task",
  list_tasks: "Checking your tasks",
  complete_task: "Completing task",
  remember: "Saving to memory",
  knowledge_search: "Searching your knowledge",
  web_search: "Searching the web",
  create_reminder: "Setting reminder",
  list_reminders: "Checking reminders",
  create_note: "Writing note",
  calendar_events: "Checking your calendar",
  unread_emails: "Checking your inbox",
  draft_email: "Drafting email",
  github_status: "Checking GitHub",
  linkedin_activity: "Checking LinkedIn",
  spotify_now: "Checking Spotify",
  spotify_control: "Controlling playback",
  stock_market: "Reading the market",
  company_file: "Reading five years of prices",
  watch_company: "Changing the watchlist",
  market_school: "Opening the market school",
  my_assets: "Opening the vault",
  add_asset: "Putting it on the books",
  my_products: "Checking your products",
  keeping_up: "Looking at who and what is due",
  product_update: "Writing it down",
};

export function ToolCard({
  name,
  state,
  output,
}: {
  name: string;
  state: string;
  output?: unknown;
}) {
  const done = state === "output-available";
  const failed =
    state === "output-error" || (done && !!output && (output as { ok?: boolean }).ok === false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="my-2 inline-flex items-center gap-2.5 rounded-lg border border-border-glass bg-glass px-3 py-2 text-[13px] text-muted"
    >
      {failed ? (
        <XCircle className="size-4 text-neutral-400" />
      ) : done ? (
        <CheckCircle2 className="size-4 text-accent" />
      ) : (
        <Loader2 className="size-4 animate-spin text-accent" />
      )}
      <Wrench className="size-3.5 opacity-50" />
      <span>{LABELS[name] ?? name}</span>
    </motion.div>
  );
}
