import type { Attempt } from "@/core/coding/coach";

/** Fifteen ways of thinking, easiest first in each, in an order where each leans on the ones before. */
type P = readonly [slug: string, name: string, hard: "E" | "M" | "H"];
export const PATH: { id: string; name: string; say: string; all: readonly P[] }[] = [
  { id: "hash", name: "Arrays and hashing", say: "Remember what you have seen", all: [["contains-duplicate", "Contains Duplicate", "E"], ["valid-anagram", "Valid Anagram", "E"], ["two-sum", "Two Sum", "E"], ["group-anagrams", "Group Anagrams", "M"], ["top-k-frequent-elements", "Top K Frequent Elements", "M"], ["product-of-array-except-self", "Product of Array Except Self", "M"], ["longest-consecutive-sequence", "Longest Consecutive Sequence", "M"]] },
  { id: "pointers", name: "Two pointers", say: "Close in from both ends", all: [["valid-palindrome", "Valid Palindrome", "E"], ["two-sum-ii-input-array-is-sorted", "Two Sum II", "M"], ["3sum", "3Sum", "M"], ["container-with-most-water", "Container With Most Water", "M"], ["trapping-rain-water", "Trapping Rain Water", "H"]] },
  { id: "window", name: "Sliding window", say: "Grow it, then shrink it", all: [["best-time-to-buy-and-sell-stock", "Best Time to Buy and Sell Stock", "E"], ["longest-substring-without-repeating-characters", "Longest Substring Without Repeating Characters", "M"], ["longest-repeating-character-replacement", "Longest Repeating Character Replacement", "M"], ["permutation-in-string", "Permutation in String", "M"], ["minimum-window-substring", "Minimum Window Substring", "H"]] },
  { id: "stack", name: "Stack", say: "Last in, first answered", all: [["valid-parentheses", "Valid Parentheses", "E"], ["evaluate-reverse-polish-notation", "Evaluate Reverse Polish Notation", "M"], ["generate-parentheses", "Generate Parentheses", "M"], ["daily-temperatures", "Daily Temperatures", "M"], ["largest-rectangle-in-histogram", "Largest Rectangle in Histogram", "H"]] },
  { id: "binary", name: "Binary search", say: "Throw half away", all: [["binary-search", "Binary Search", "E"], ["search-a-2d-matrix", "Search a 2D Matrix", "M"], ["koko-eating-bananas", "Koko Eating Bananas", "M"], ["find-minimum-in-rotated-sorted-array", "Find Minimum in Rotated Sorted Array", "M"], ["search-in-rotated-sorted-array", "Search in Rotated Sorted Array", "M"]] },
  { id: "linked", name: "Linked lists", say: "Mind the arrows", all: [["reverse-linked-list", "Reverse Linked List", "E"], ["merge-two-sorted-lists", "Merge Two Sorted Lists", "E"], ["linked-list-cycle", "Linked List Cycle", "E"], ["reorder-list", "Reorder List", "M"], ["remove-nth-node-from-end-of-list", "Remove Nth Node From End of List", "M"], ["merge-k-sorted-lists", "Merge k Sorted Lists", "H"]] },
  { id: "trees", name: "Trees", say: "Trust the smaller answer", all: [["invert-binary-tree", "Invert Binary Tree", "E"], ["maximum-depth-of-binary-tree", "Maximum Depth of Binary Tree", "E"], ["same-tree", "Same Tree", "E"], ["subtree-of-another-tree", "Subtree of Another Tree", "E"], ["binary-tree-level-order-traversal", "Binary Tree Level Order Traversal", "M"], ["validate-binary-search-tree", "Validate Binary Search Tree", "M"], ["kth-smallest-element-in-a-bst", "Kth Smallest Element in a BST", "M"], ["binary-tree-maximum-path-sum", "Binary Tree Maximum Path Sum", "H"]] },
  { id: "tries", name: "Tries", say: "Words by their letters", all: [["implement-trie-prefix-tree", "Implement Trie", "M"], ["design-add-and-search-words-data-structure", "Add and Search Words", "M"], ["word-search-ii", "Word Search II", "H"]] },
  { id: "heap", name: "Heaps", say: "Keep the best on top", all: [["last-stone-weight", "Last Stone Weight", "E"], ["kth-largest-element-in-an-array", "Kth Largest Element in an Array", "M"], ["task-scheduler", "Task Scheduler", "M"], ["find-median-from-data-stream", "Find Median from Data Stream", "H"]] },
  { id: "back", name: "Backtracking", say: "Try, undo, try again", all: [["subsets", "Subsets", "M"], ["combination-sum", "Combination Sum", "M"], ["permutations", "Permutations", "M"], ["word-search", "Word Search", "M"], ["n-queens", "N-Queens", "H"]] },
  { id: "graphs", name: "Graphs", say: "Visit once, mark it", all: [["number-of-islands", "Number of Islands", "M"], ["clone-graph", "Clone Graph", "M"], ["pacific-atlantic-water-flow", "Pacific Atlantic Water Flow", "M"], ["course-schedule", "Course Schedule", "M"], ["rotting-oranges", "Rotting Oranges", "M"]] },
  { id: "dp", name: "One-line DP", say: "Today from yesterday", all: [["climbing-stairs", "Climbing Stairs", "E"], ["house-robber", "House Robber", "M"], ["house-robber-ii", "House Robber II", "M"], ["longest-palindromic-substring", "Longest Palindromic Substring", "M"], ["coin-change", "Coin Change", "M"], ["word-break", "Word Break", "M"], ["longest-increasing-subsequence", "Longest Increasing Subsequence", "M"]] },
  { id: "dp2", name: "Grid DP", say: "Fill the table", all: [["unique-paths", "Unique Paths", "M"], ["longest-common-subsequence", "Longest Common Subsequence", "M"], ["edit-distance", "Edit Distance", "M"]] },
  { id: "greedy", name: "Greedy and intervals", say: "Sort, then never look back", all: [["maximum-subarray", "Maximum Subarray", "M"], ["jump-game", "Jump Game", "M"], ["insert-interval", "Insert Interval", "M"], ["merge-intervals", "Merge Intervals", "M"], ["non-overlapping-intervals", "Non-overlapping Intervals", "M"]] },
  { id: "bits", name: "Bits and maths", say: "Numbers as switches", all: [["single-number", "Single Number", "E"], ["number-of-1-bits", "Number of 1 Bits", "E"], ["counting-bits", "Counting Bits", "E"], ["missing-number", "Missing Number", "E"], ["rotate-image", "Rotate Image", "M"], ["spiral-matrix", "Spiral Matrix", "M"]] },
];
export const PATH_SIZE = PATH.reduce((n, p) => n + p.all.length, 0);

/** One that counts: it got the examples right, or, for older ones, it ran. */
export const solvedIt = (a: Pick<Attempt, "ran" | "passed" | "helpUsed">) => a.passed ?? a.ran;
/** Days to leave it before doing it again from nothing. */
const GAPS = [3, 10, 30, 90];
export interface Solved { slug: string; title: string; times: number; last: string; again: string; /** It needed the whole answer. */ shown: boolean }
export function solvedOf(attempts: Omit<Attempt, "code">[]): Solved[] {
  const by = new Map<string, Solved & { days: Set<string> }>();
  for (const a of [...attempts].sort((x, y) => x.at.localeCompare(y.at))) {
    if (!solvedIt(a)) continue;
    const s = by.get(a.slug) ?? { slug: a.slug, title: a.title, times: 0, last: a.at, again: "", shown: false, days: new Set<string>() };
    s.days.add(a.at.slice(0, 10)); s.times = s.days.size; s.last = a.at; s.shown = a.helpUsed.includes("solution");
    // Shown the answer, it has not been solved yet: back to the shortest wait.
    s.again = new Date(Date.parse(a.at) + (s.shown ? 2 : GAPS[Math.min(GAPS.length, s.times) - 1]) * 86_400_000).toISOString();
    by.set(a.slug, s);
  }
  return [...by.values()].map(({ days: _, ...s }) => s).sort((a, b) => b.last.localeCompare(a.last));
}
/** The first unsolved one on the first line that still has any. */
export function nextOn(solved: Set<string>): { slug: string; name: string; from: string } | null {
  for (const p of PATH) for (const [slug, name] of p.all) if (!solved.has(slug)) return { slug, name, from: p.name };
  return null;
}
