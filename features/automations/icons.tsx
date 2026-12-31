import { Bell, Blocks, CircleDot, Clock, CloudFog, Coins, FileText, Footprints, Hash, Lightbulb, ListChecks, Mail, MailOpen, MessagesSquare, PenLine, Repeat, Send, Sparkles, SquareCheck, TimerOff, TrendingUp, Wallet, Webhook, Zap, type LucideIcon } from "lucide-react";
import type { Doing, TriggerKey } from "@/core/automation/recipe";
import type { Link } from "@/core/connect/apps";

export const APP_ICON: Record<Link["app"], LucideIcon> = { email: Mail, telegram: Send, discord: MessagesSquare, slack: Hash, notion: FileText, todoist: ListChecks, github: CircleDot, zapier: Zap, make: Blocks, ifttt: Lightbulb, webhook: Webhook };
export const WHEN_ICON: Record<TriggerKey, LucideIcon> = { daily: Clock, task_done: SquareCheck, spent: Wallet, income: Coins, habit: Repeat, reminder: Bell, task_overdue: TimerOff, unread_email: MailOpen, low_steps: Footprints, aqi_above: CloudFog, crypto_move: TrendingUp, hook: Webhook };
export const STEP_ICON: Record<Doing, LucideIcon> = { do: Sparkles, write: PenLine, send: Send, tell: Bell, task: SquareCheck, note: FileText };
