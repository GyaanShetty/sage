/**
 * Two keys to any page: g, then a letter.
 *
 * A letter is the page's own initial where it can be. No letter is reused, and
 * a test holds every address to a page that exists: a key that goes nowhere is
 * worse than no key.
 */
export const JUMPS: { key: string; href: string; label: string }[] = [
  { key: "h", href: "/dashboard", label: "Home" },
  { key: "t", href: "/workspace", label: "Tasks" },
  { key: "c", href: "/calendar", label: "Calendar" },
  { key: "r", href: "/habits", label: "Habits" },
  { key: "m", href: "/mail", label: "Mail" },
  { key: "a", href: "/chat", label: "Ask SAGE" },
  { key: "k", href: "/markets", label: "Markets" },
  { key: "n", href: "/crowler", label: "Stocks" },
  { key: "b", href: "/budget", label: "Budget" },
  { key: "p", href: "/portfolio", label: "Portfolio" },
  { key: "v", href: "/assets", label: "Assets" },
  { key: "q", href: "/learn", label: "Market school" },
  { key: "i", href: "/products", label: "Products" },
  { key: "s", href: "/study", label: "Study" },
  { key: "x", href: "/exam", label: "Exams" },
  { key: "l", href: "/code", label: "Code" },
  { key: "o", href: "/memory", label: "Memory" },
  { key: "d", href: "/board", label: "Boards" },
  { key: "f", href: "/health", label: "Health" },
  { key: "w", href: "/atlas", label: "Maps" },
  { key: "u", href: "/pulse", label: "Pulse" },
  { key: "e", href: "/settings", label: "Settings" },
];

export const HOME_KEYS: { key: string; label: string }[] = [
  { key: "1 to 4", label: "Switch the big picture" },
  { key: "n", label: "New task" },
  { key: "/", label: "Find something" },
  { key: "e", label: "Rearrange the board" },
];
