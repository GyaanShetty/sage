import {
  Activity, AudioLines, Dumbbell, Boxes, BookMarked, BookOpen, BookOpenText, Bot, Brain, Briefcase, CalendarDays, CandlestickChart, Code2, FileText,
  FolderKanban, GitBranch, GraduationCap, HeartPulse, House, LayoutDashboard, Mail, Map as MapIcon,
  BrainCircuit, MessageSquare, Mic, Newspaper, PiggyBank, Radio, Repeat, Rotate3d, Scale, ScanSearch, ScanText, Settings, Sparkles, Speech, SquareTerminal, Sunrise, Table2, Captions,
  Timer, UsersRound, Vault, Wallet, Waypoints, Zap, type LucideIcon, Lightbulb,
} from "lucide-react";

/**
 * The one list of pages.
 *
 * The Core, the bar and the rail all read it, so a page added here is
 * reachable everywhere at once. When each kept its own copy they drifted, and
 * /read ended up reachable from none of them.
 */
export interface Item { href: string; label: string; icon: LucideIcon; hint?: string; group: string }

export const PAGES: Item[] = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard, hint: "your year · today", group: "NOW" },
  { href: "/console", label: "Console", icon: SquareTerminal, hint: "every feed at once", group: "NOW" },
  { href: "/morning", label: "Morning", icon: Sunrise, hint: "the block", group: "NOW" },
  { href: "/news", label: "News", icon: Newspaper, hint: "every paper, with pictures", group: "NOW" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, hint: "week · month", group: "NOW" },
  { href: "/chat", label: "Chat", icon: MessageSquare, hint: "ask anything", group: "NOW" },
  { href: "/capture", label: "Capture", icon: Mic, hint: "talk · screenshot", group: "NOW" },
  { href: "/sitrep", label: "Sitrep", icon: Radio, hint: "live status", group: "NOW" },
  { href: "/agents", label: "Agent", icon: Bot, hint: "runs", group: "NOW" },

  { href: "/workspace", label: "Workspace", icon: FolderKanban, hint: "tasks", group: "WORK" },
  { href: "/career", label: "Career", icon: Briefcase, hint: "applications", group: "WORK" },
  { href: "/mail", label: "Mail", icon: Mail, hint: "both inboxes", group: "WORK" },
  { href: "/code", label: "Code", icon: Code2, hint: "lab", group: "WORK" },
  { href: "/scan", label: "Scanner", icon: ScanText, hint: "paper to notes · pdf", group: "WORK" },
  { href: "/data", label: "Data", icon: Table2, hint: "ask a spreadsheet · python", group: "WORK" },
  { href: "/push", label: "Push", icon: GitBranch, hint: "to github", group: "WORK" },
  { href: "/products", label: "Products", icon: Boxes, hint: "what you run and sell", group: "WORK" },
  { href: "/automations", label: "Automations", icon: Zap, hint: "when this, do that · apps", group: "WORK" },

  { href: "/markets", label: "Markets", icon: CandlestickChart, hint: "indices · crypto", group: "MONEY" },
  { href: "/crowler", label: "Stocks", icon: ScanSearch, hint: "crowler · the whole NSE", group: "MONEY" },
  { href: "/portfolio", label: "Portfolio", icon: Wallet, hint: "holdings", group: "MONEY" },
  { href: "/assets", label: "Assets", icon: Vault, hint: "net worth · renewals", group: "MONEY" },
  { href: "/learn", label: "Market school", icon: Waypoints, hint: "lessons · practice money", group: "MONEY" },
  { href: "/budget", label: "Budget", icon: PiggyBank, hint: "the month's money", group: "MONEY" },

  { href: "/knowledge", label: "Knowledge", icon: BookOpen, hint: "sources · papers", group: "MIND" },
  { href: "/reader", label: "Reader", icon: BookOpenText, hint: "pdfs · highlights", group: "MIND" },
  { href: "/read", label: "Read", icon: FileText, hint: "research", group: "MIND" },
  { href: "/study", label: "Study", icon: GraduationCap, hint: "subjects · units · hours", group: "MIND" },
  { href: "/lecture", label: "Lectures", icon: Captions, hint: "record · notes · cards", group: "MIND" },
  { href: "/ideas", label: "Learning", icon: Lightbulb, hint: "mental models · concepts", group: "MIND" },
  { href: "/education", label: "Skills", icon: Sparkles, hint: "the 0-5 ledger", group: "MIND" },
  { href: "/exam", label: "Exams", icon: Timer, hint: "countdown · practice", group: "MIND" },
  { href: "/explain", label: "Explain", icon: Speech, hint: "say it back, get marked", group: "MIND" },
  { href: "/memory", label: "Memory", icon: Brain, hint: "what it knows of you", group: "MIND" },
  { href: "/board", label: "Brain", icon: BrainCircuit, hint: "notes · links · boards", group: "MIND" },

  { href: "/habits", label: "Habits", icon: Repeat, hint: "streaks", group: "SELF" },
  { href: "/fitness", label: "Fitness", icon: Dumbbell, hint: "steps · gym · form check · food", group: "SELF" },
  { href: "/health", label: "Health", icon: Activity, hint: "sleep · steps · heart", group: "SELF" },
  { href: "/sound", label: "Sound", icon: AudioLines, hint: "noise · rain · music", group: "SELF" },
  { href: "/people", label: "People", icon: UsersRound, hint: "who to keep up with", group: "SELF" },
  { href: "/house", label: "House", icon: House, hint: "jobs that come round", group: "SELF" },
  { href: "/decisions", label: "Decisions", icon: Scale, hint: "calibration", group: "SELF" },
  { href: "/review", label: "Review", icon: BookMarked, hint: "flashcards due", group: "SELF" },

  { href: "/space", label: "Space", icon: Rotate3d, hint: "panels in the air · hands · AR", group: "WORLD" },
  { href: "/atlas", label: "Maps", icon: MapIcon, hint: "the whole planet, live", group: "WORLD" },

  { href: "/pulse", label: "Pulse", icon: HeartPulse, hint: "what's running", group: "SYSTEM" },
  { href: "/settings", label: "Settings", icon: Settings, hint: "keys · accounts", group: "SYSTEM" },
];

/** The order the groups stand in. Pages above are listed in the same order, so
 *  a group is one unbroken run. */
export const GROUP_ORDER = ["NOW", "WORK", "MONEY", "MIND", "SELF", "WORLD", "SYSTEM"] as const;

/** The page an address belongs to, `/board/abc` included. */
export const pageAt = (path: string): Item | undefined =>
  PAGES.find((p) => path === p.href || path.startsWith(`${p.href}/`));

/** Words people use that are not the page's name. */
export const ALIASES: Record<string, string> = {
  habit: "/habits", streak: "/habits",
  task: "/workspace", todo: "/workspace", work: "/workspace",
  money: "/portfolio", crowler: "/crowler", crawler: "/crowler", nse: "/crowler", share: "/crowler", ticker: "/crowler", mover: "/crowler", crypto: "/markets", invest: "/portfolio",
  asset: "/assets", vault: "/assets", "net worth": "/assets", networth: "/assets", owned: "/assets", deposit: "/assets", fd: "/assets", loan: "/assets", emi: "/assets", insurance: "/assets", warranty: "/assets", policy: "/assets", subscription: "/assets", gold: "/assets", "mutual fund": "/assets", renewal: "/assets",
  school: "/learn", lesson: "/learn", course: "/learn", glossary: "/learn", sip: "/learn", "paper trade": "/learn", "practice account": "/learn", learn: "/learn", candle: "/learn", option: "/learn",
  product: "/products", stock: "/crowler", inventory: "/products", uptime: "/products", release: "/products", roadmap: "/products", customer: "/products",
  expense: "/budget", spend: "/budget", spending: "/budget",
  job: "/career", intern: "/career", application: "/career",
  brain: "/board", "second brain": "/board", note: "/board", notes: "/board", journal: "/board", zettel: "/board", graph: "/board", whiteboard: "/board", board: "/board", canvas: "/board", draw: "/board", agent: "/agents", ask: "/chat", talk: "/chat",
  map: "/atlas", planet: "/atlas", globe: "/atlas", world: "/atlas", satellite: "/atlas", "god's eye": "/atlas", "gods eye": "/atlas", earthquake: "/atlas", place: "/atlas",
  key: "/settings", preferences: "/settings", account: "/settings", profile: "/settings",
  doc: "/knowledge", source: "/knowledge", skill: "/education",
  sleep: "/health", squat: "/fitness", pushup: "/fitness", barcode: "/fitness", packet: "/fitness", steps: "/fitness", workout: "/fitness", gym: "/fitness", muscle: "/fitness", lift: "/fitness", exercise: "/fitness", training: "/fitness", anatomy: "/fitness", joint: "/fitness", tendon: "/fitness", ankle: "/fitness", achilles: "/fitness", knee: "/fitness", wrist: "/fitness", elbow: "/fitness", mobility: "/fitness", stretch: "/fitness", stretching: "/fitness", food: "/fitness", diet: "/fitness", protein: "/fitness", calorie: "/fitness", meal: "/fitness", nutrition: "/fitness", body: "/fitness", heart: "/health", weight: "/health", water: "/fitness", step: "/fitness", routine: "/fitness", widget: "/fitness",
  headline: "/news", paper: "/news", story: "/news", wire: "/news", article: "/news",
  home: "/dashboard", main: "/dashboard", life: "/dashboard", year: "/dashboard", wall: "/console", terminal: "/console",
  ar: "/space", vr: "/space", xr: "/space", "augmented reality": "/space", "virtual reality": "/space", "hand tracking": "/space", "hand tracker": "/space", hologram: "/space",
  music: "/sound", song: "/sound", playlist: "/sound", radio: "/sound", noise: "/sound", "brown noise": "/sound", "white noise": "/sound", ambient: "/sound", ambience: "/sound", rain: "/sound", spotify: "/sound", player: "/sound", equaliser: "/sound", equalizer: "/sound",
  idea: "/ideas", "mental model": "/ideas", model: "/ideas", concept: "/ideas", psychology: "/ideas", bias: "/ideas", principle: "/ideas", learning: "/ideas",
  pdf: "/reader", book: "/reader", textbook: "/reader", ebook: "/reader", highlight: "/reader", library: "/reader",
  scan: "/scan", ocr: "/scan", handout: "/scan", "document scanner": "/scan", camera: "/scan",
  person: "/people", friend: "/people", family: "/people", contact: "/people", birthday: "/people", chore: "/house", housework: "/house", cleaning: "/house", status: "/sitrep", situation: "/sitrep",
  decision: "/decisions", call: "/decisions", bet: "/decisions", calibration: "/decisions",
  git: "/push", github: "/push", commit: "/push", dsa: "/push", solution: "/push",
  schedule: "/calendar", month: "/calendar", diary: "/calendar", timetable: "/calendar",
  inbox: "/mail", email: "/mail", research: "/read", brief: "/read",
  dictate: "/capture", voice: "/capture", screenshot: "/capture",
  ramble: "/capture", jot: "/capture",
  backup: "/pulse", heartbeat: "/pulse", clock: "/pulse", jobs: "/pulse", diagnostics: "/pulse", broken: "/pulse",
  spreadsheet: "/data", csv: "/data", excel: "/data", python: "/data", "bank statement": "/data", table: "/data", lecture: "/lecture", transcribe: "/lecture", transcript: "/lecture", recording: "/lecture",
  feynman: "/explain", understand: "/explain", flashcard: "/review",
  test: "/exam", revision: "/exam", syllabus: "/exam", countdown: "/exam",
};
