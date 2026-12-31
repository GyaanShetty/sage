/**
 * What is in the food, and how much of it to eat.
 *
 * Figures are for one ordinary serving, rounded from published food tables. A
 * katori in one kitchen is a bowl in another, so they are close and not exact.
 */
export type Eats = "veg" | "egg" | "all";
type Sort = "veg" | "egg" | "meat";
export interface Sums { kcal: number; protein: number; carbs: number; fat: number; fibre: number }
export interface Food extends Sums { name: string; words: string; unit: string; grams: number; sort: Sort }
const x = (name: string, words: string, unit: string, grams: number, kcal: number, protein: number, carbs: number, fat: number, fibre: number, sort: Sort = "veg"): Food => ({ name, words, unit, grams, kcal, protein, carbs, fat, fibre, sort });

export const FOODS: Food[] = [
  x("Roti", "roti|chapati|chapathi|phulka", "piece", 35, 104, 3.2, 20, 1.2, 3), x("Millet roti", "bajra roti|jowar roti|ragi roti|millet roti|bhakri", "piece", 45, 125, 3.5, 24, 1.6, 3.5),
  x("Paratha", "paratha|parantha", "piece", 60, 195, 4.5, 28, 7.5, 3.5), x("Aloo paratha", "aloo paratha|stuffed paratha", "piece", 120, 290, 6.5, 44, 10, 5), x("Naan", "naan|kulcha", "piece", 90, 260, 8.5, 45, 5, 2), x("Puri", "puri|poori", "piece", 25, 100, 1.8, 12, 5, 1),
  x("Rice", "white rice|rice|chawal", "katori", 150, 190, 4, 42.5, 0.5, 0.6), x("Brown rice", "brown rice", "katori", 150, 165, 3.5, 34.5, 1.5, 2.7),
  x("Dosa", "plain dosa|dosa", "piece", 80, 164, 3.5, 28, 4.2, 1), x("Masala dosa", "masala dosa", "piece", 180, 332, 6.5, 52, 11, 4), x("Idli", "idli|idly", "piece", 40, 58, 2, 12, 0.2, 0.6), x("Medu vada", "medu vada|vada", "piece", 50, 135, 5, 14, 6.5, 2.5),
  x("Sambar", "sambar|sambhar", "bowl", 200, 121, 5.5, 18, 3, 4.5), x("Upma", "upma", "bowl", 200, 248, 6, 38, 8, 3), x("Poha", "poha", "plate", 200, 270, 5, 47, 7, 3), x("Dhokla", "dhokla", "piece", 40, 65, 2.7, 10, 1.6, 0.8),
  x("Dal", "dal|daal|dal tadka|lentils", "katori", 200, 182, 10.5, 26, 4, 7), x("Rajma", "rajma|kidney beans", "katori", 200, 220, 12, 32, 5, 9), x("Chole", "chole|chana masala|chickpeas|chickpea curry", "katori", 200, 270, 12, 38, 8, 10), x("Khichdi", "khichdi", "bowl", 250, 290, 10, 48, 6.5, 5),
  x("Paneer", "paneer|cottage cheese", "100 g", 100, 298, 19, 4, 23, 0), x("Palak paneer", "palak paneer|paneer curry|paneer sabzi|matar paneer", "bowl", 200, 272, 13, 10, 20, 4), x("Tofu", "tofu", "100 g", 100, 122, 13, 3, 6.5, 1), x("Soya chunks", "soya chunks|soy chunks|soya|nutri ?nuggets", "50 g dry", 50, 172, 26, 16.5, 0.3, 6.5),
  x("Curd", "curd|dahi|yog(?:h)?urt", "katori", 150, 93, 5.2, 7, 4.9, 0), x("Hung curd", "hung curd|greek yog(?:h)?urt|skyr", "katori", 150, 111, 15, 6, 3, 0), x("Milk", "milk|toned milk", "glass", 250, 148, 8, 12, 7.5, 0), x("Skimmed milk", "skimmed milk|skim milk", "glass", 250, 88, 8.5, 12.5, 0.4, 0),
  x("Buttermilk", "buttermilk|chaas|chhaas", "glass", 250, 44, 2.5, 4, 2, 0), x("Sweet lassi", "lassi|sweet lassi", "glass", 250, 201, 6, 33, 5, 0), x("Whey protein", "whey protein|whey|protein shake|protein powder", "scoop", 30, 121, 24, 3, 1.5, 0),
  x("Boiled egg", "boiled eggs?|eggs?", "egg", 50, 77, 6.3, 0.6, 5.3, 0, "egg"), x("Egg white", "egg whites?", "white", 33, 16, 3.6, 0.2, 0.1, 0, "egg"), x("Two-egg omelette", "omelette|omelet|scrambled eggs?|egg bhurji", "omelette", 120, 189, 13, 1.5, 14.5, 0, "egg"),
  x("Chicken breast", "chicken breast|grilled chicken|chicken", "100 g", 100, 157, 31, 0, 3.6, 0, "meat"), x("Chicken thigh", "chicken thigh|chicken leg|drumstick", "100 g", 100, 204, 26, 0, 10.9, 0, "meat"), x("Tandoori chicken", "tandoori chicken|chicken tikka", "plate", 150, 238, 34, 5, 9, 0, "meat"), x("Chicken curry", "chicken curry|butter chicken|chicken masala", "bowl", 200, 289, 27, 8, 16.5, 1.5, "meat"),
  x("Chicken biryani", "chicken biryani|biryani|biriyani", "plate", 350, 558, 28, 68, 19, 3, "meat"), x("Veg pulao", "veg biryani|pulao|pulav|fried rice", "plate", 300, 418, 9, 66, 13, 5), x("Mutton curry", "mutton curry|mutton|lamb", "bowl", 200, 340, 26, 7, 23, 1, "meat"),
  x("Fish", "fish|rohu|surmai|pomfret", "100 g", 100, 126, 20, 0, 5, 0, "meat"), x("Fish curry", "fish curry", "bowl", 200, 239, 22, 6, 14, 1, "meat"), x("Salmon", "salmon", "100 g", 100, 200, 22, 0, 12, 0, "meat"), x("Tuna", "tuna", "tin", 100, 115, 26, 0, 1, 0, "meat"), x("Prawns", "prawns?|shrimps?", "100 g", 100, 99, 24, 0.2, 0.3, 0, "meat"),
  x("Oats", "oats|oatmeal|porridge", "40 g dry", 40, 152, 5.3, 27, 2.6, 4), x("White bread", "white bread|bread|toast", "slice", 28, 75, 2.5, 14, 1, 0.8), x("Brown bread", "brown bread|whole ?wheat bread|multigrain bread", "slice", 30, 75, 3.5, 13, 1, 2), x("Pasta", "pasta|spaghetti|macaroni", "bowl", 200, 312, 11.5, 62, 1.8, 3.6), x("Instant noodles", "instant noodles|maggi|noodles|ramen", "pack", 70, 308, 6, 45, 11.5, 2),
  x("Peanut butter", "peanut butter", "spoon", 16, 99, 4, 3.2, 8, 1), x("Peanuts", "peanuts?|groundnuts?", "handful", 30, 176, 7.5, 5, 14.8, 2.5), x("Almonds", "almonds?|badam", "10 almonds", 12, 72, 2.5, 2.6, 6, 1.5), x("Walnuts", "walnuts?|akhrot", "handful", 30, 200, 4.6, 4.1, 19.6, 2), x("Cashews", "cashews?|kaju", "10 cashews", 15, 88, 2.7, 4.5, 6.6, 0.5),
  x("Roasted chana", "roasted chana|chana|bhuna chana", "handful", 30, 108, 6, 17, 1.8, 5), x("Sprouts", "sprouts|moong sprouts", "katori", 100, 38, 3, 6, 0.2, 1.8), x("Sattu", "sattu", "30 g", 30, 118, 6.5, 18.5, 2, 5), x("Protein bar", "protein bar", "bar", 60, 215, 20, 21, 6.5, 5),
  x("Banana", "bananas?", "banana", 118, 105, 1.3, 27, 0.4, 3), x("Apple", "apples?", "apple", 180, 95, 0.5, 25, 0.3, 4.4), x("Orange", "oranges?|mosambi", "orange", 130, 62, 1.2, 15, 0.2, 3), x("Mango", "mangoe?s?", "mango", 200, 120, 1.6, 30, 0.8, 3.2), x("Papaya", "papaya", "bowl", 150, 65, 0.7, 16, 0.4, 2.6), x("Guava", "guavas?", "guava", 100, 68, 2.6, 14, 1, 5.4), x("Watermelon", "watermelon", "bowl", 200, 60, 1.2, 15, 0.3, 0.8),
  x("Potatoes", "potato(?:es)?|aloo", "150 g boiled", 150, 131, 2.8, 30, 0.2, 2.7), x("Sweet potato", "sweet potato(?:es)?|shakarkandi", "150 g", 150, 135, 2.4, 31, 0.2, 5), x("Vegetable sabzi", "sabzi|sabji|bhaji|vegetables|veggies|veg curry", "katori", 150, 113, 3, 12, 6, 4), x("Salad", "salad|cucumber|kachumber", "bowl", 100, 25, 1, 5, 0.2, 2),
  x("Ghee", "ghee", "teaspoon", 5, 45, 0, 0, 5, 0), x("Oil", "oil|olive oil", "tablespoon", 14, 125, 0, 0, 14, 0), x("Butter", "butter", "teaspoon", 5, 36, 0, 0, 4, 0), x("Sugar", "sugar", "teaspoon", 4, 16, 0, 4, 0, 0), x("Honey", "honey", "tablespoon", 21, 66, 0, 17, 0, 0),
  x("Chai", "chai|masala chai|tea", "cup", 150, 70, 2, 10, 2.5, 0), x("Milk coffee", "coffee|latte|cappuccino|cold coffee", "cup", 150, 64, 2.2, 8, 2.5, 0), x("Black coffee", "black coffee|espresso|americano|green tea|black tea", "cup", 240, 2, 0.3, 0, 0, 0), x("Cola", "cola|coke|pepsi|soft drink|soda", "can", 330, 139, 0, 35, 0, 0),
  x("Samosa", "samosas?", "samosa", 100, 291, 5, 32, 16, 3), x("Vada pav", "vada pav", "piece", 150, 300, 8, 42, 11, 4), x("Pav bhaji", "pav bhaji", "plate", 300, 420, 11, 58, 16, 8), x("Pizza", "pizza", "slice", 107, 286, 12, 36, 10.5, 2.5), x("Veg burger", "veg burger|burger", "burger", 170, 389, 11, 50, 16, 4), x("Chicken burger", "chicken burger", "burger", 180, 431, 20, 43, 20, 2.5, "meat"), x("Fries", "fries|french fries|chips", "medium", 110, 347, 3.8, 45, 17, 4),
  x("Biscuits", "biscuits?|cookies?|marie", "2 biscuits", 12, 53, 0.9, 9, 1.5, 0.3), x("Dark chocolate", "dark chocolate|chocolate", "20 g", 20, 119, 1.6, 9, 8.5, 2), x("Gulab jamun", "gulab jamuns?", "piece", 50, 152, 2, 25, 5, 0.3), x("Ice cream", "ice ?cream", "scoop", 66, 138, 2.3, 16, 7.3, 0.4),
];
export const foodNamed = (name: string): Food | undefined => FOODS.find((f) => f.name.toLowerCase() === name.toLowerCase());
export const allowed = (f: { sort: Sort }, eats: Eats): boolean => eats === "all" || f.sort === "veg" || (eats === "egg" && f.sort === "egg");

/** One thing eaten: what it came to, whatever it was read from. `guess` is one the model worked out. */
export interface Ate extends Sums { id: string; name: string; amount: string; at: string; guess?: boolean }
/** "2 roti", "3 boiled eggs", "1 katori dal": the amount and the name, without saying either twice. */
export function sayFood(f: { name: string; amount: string }): string {
  const name = f.name.toLowerCase(), m = f.amount.match(/^([\d.]+|half) (.+?)(s)?$/);
  if (!m) return `${f.amount} ${name}`.trim();
  if (m[2] === "piece") return `${m[1]} ${name}`;
  if (name === m[2] || name === `${m[2]}${m[3] ?? ""}`) return `${m[1]} ${m[2]}${m[3] ?? ""}`;
  return name.endsWith(` ${m[2]}`) || name.startsWith(`${m[2]} `) ? `${m[1]} ${name}${m[3] ?? ""}` : `${f.amount} ${name}`;
}
export type Read = Omit<Ate, "id" | "at">;

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25, couple: 2 };
const MATCH = FOODS.flatMap((f) => f.words.split(/\|(?![^(]*\))/).map((w) => ({ f, w, re: new RegExp(`\\b(?:${w})(?:e?s)?\\b`, "i") }))).sort((a, b) => b.w.length - a.w.length);
export const findFood = (said: string): Food | undefined => MATCH.find((m) => m.re.test(said))?.f;
const r1 = (n: number) => Math.round(n * 10) / 10;
export const times = (f: Sums, by: number): Sums => ({ kcal: Math.round(f.kcal * by), protein: r1(f.protein * by), carbs: r1(f.carbs * by), fat: r1(f.fat * by), fibre: r1(f.fibre * by) });
/** Units that already say how many stay as they are. */
export const many = (unit: string) => (unit === "glass" ? "glasses" : /s$/.test(unit) ? unit : `${unit}s`);
const nice = (n: number) => (n === 0.5 ? "half" : String(r1(n)));

/** "2 roti, dal and 150g paneer". What isn't in the table comes back by name, to be worked out some other way. */
export function readFood(text: string): { got: Read[]; unknown: string[] } {
  const got: Read[] = [], unknown: string[] = [];
  const bits = text.toLowerCase().replace(/^(?:i\s+)?(?:just\s+)?(?:ate|had|eaten|eat|food)[:\s]+/, "").replace(/\bfor (?:breakfast|lunch|dinner|snacks?|brunch)\b/g, "").replace(/(\d),(\d{3})\b/g, "$1$2")
    .split(/\s*(?:[,;+&\n]|\band\b|\bwith\b|\bplus\b)\s*/).map((s) => s.trim().replace(/[.!]+$/, "")).filter(Boolean);
  for (const bit of bits) {
    const f = findFood(bit);
    if (!f) { unknown.push(bit); continue; }
    const g = bit.match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?|ml|l)\b/), half = /\bhalf\b/.test(bit);
    if (g) {
      const grams = Number(g[1]) * (g[2] === "kg" || g[2] === "l" ? 1000 : 1);
      // Dry weight is what a packet says and what the table holds for these.
      if (grams > 0 && grams <= 3000) { got.push({ name: f.name, amount: `${r1(grams)} ${/l$/.test(g[2]) ? "ml" : "g"}`, ...times(f, grams / f.grams) }); continue; }
    }
    const n = bit.match(/(\d+(?:\.\d+)?)(?:\s*\/\s*(\d))?/), word = bit.match(/^(?:a\s+)?(an?|one|two|three|four|five|six|seven|eight|nine|ten|half|quarter|couple)\b/);
    let by = n ? Number(n[1]) / (n[2] ? Number(n[2]) : 1) : word ? COUNT[word[1]] : 1;
    if (!n && half) by = 0.5;
    // Ten almonds is one lot of ten, not ten of them.
    const lot = f.unit.match(/^(\d+) (almonds|cashews|biscuits)$/);
    if (lot && n && !/handful/.test(bit)) by /= Number(lot[1]);
    if (!(by > 0) || by > 40) { unknown.push(bit); continue; }
    got.push({ name: f.name, amount: lot ? `${r1(by * Number(lot[1]))} ${lot[2]}` : /^\d/.test(f.unit) ? (by === 1 ? f.unit : `${r1(by * f.grams)} g`) : `${nice(by)} ${by > 1 ? many(f.unit) : f.unit}`, ...times(f, by) });
  }
  return { got, unknown };
}
/** Nothing but food and how much of it. "2 idli" is; "buy milk" has a food in it and isn't. */
const ROUND = /\b(?:\d+(?:\.\d+)?\s*(?:kg|gms?|grams?|g|ml|l)?|kg|g|gms?|grams?|ml|l|an?|one|two|three|four|five|six|seven|eight|nine|ten|half|quarter|couple|some|more|of|the|small|medium|big|large|plain|boiled|fried|fresh|dry|cooked|home ?made|bowls?|plates?|cups?|glass(?:es)?|katoris?|slices?|pieces?|scoops?|handfuls?|spoons?|tea ?spoons?|table ?spoons?|cans?|packs?|and|with)\b|[/,&+.\s]/gi;
export function onlyFood(text: string): boolean {
  const { got, unknown } = readFood(text);
  if (!got.length || unknown.length) return false;
  let left = text;
  for (const g of got) { const m = MATCH.find((x) => x.f.name === g.name && x.re.test(left)); if (m) left = left.replace(m.re, " "); }
  return !left.replace(ROUND, "");
}
export const total = (list: Sums[]): Sums => list.reduce<Sums>((a, b) => ({ kcal: a.kcal + b.kcal, protein: r1(a.protein + b.protein), carbs: r1(a.carbs + b.carbs), fat: r1(a.fat + b.fat), fibre: r1(a.fibre + b.fibre) }), { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });

export type Goal = "gain" | "keep" | "lose";
export interface Facts { sex: "male" | "female" | ""; born: number | null; heightCm: number | null; weightKg: number | null; active: 0 | 1 | 2 | 3; goal: Goal }
export const ACTIVE: [string, number][] = [["Mostly sitting", 1.2], ["On my feet a bit, or training 1 to 3 days", 1.375], ["Training 3 to 5 days", 1.55], ["Training hard 6 or 7 days", 1.725]];
export interface Target extends Sums { keep: number; bmi: number; note: string }

/** What a body uses lying still for a day, by Mifflin and St Jeor's equation. */
export function restingOf(f: Facts, year: number): number | null {
  if (!f.heightCm || !f.weightKg || !f.born) return null;
  return 10 * f.weightKg + 6.25 * f.heightCm - 5 * (year - f.born) + (f.sex === "male" ? 5 : f.sex === "female" ? -161 : -78);
}

/**
 * How much, from height, weight, age and how much you move.
 *
 * Resting need is Mifflin and St Jeor's equation. It is right to within a
 * tenth or so for most people, which is why the page says to watch the scale
 * for a fortnight and move the figure, not to trust it.
 */
export function targetOf(f: Facts, year: number): Target | null {
  if (!f.heightCm || !f.weightKg || !f.born) return null;
  const age = year - f.born, m = f.heightCm / 100, bmi = f.weightKg / (m * m);
  if (age < 13 || age > 100 || m < 1.2 || m > 2.3 || f.weightKg < 30 || f.weightKg > 300) return null;
  const rest = restingOf(f, year)!;
  const keep = rest * ACTIVE[f.active][1];
  let goal = f.goal, note = "";
  if (goal === "lose" && age < 18) { goal = "keep"; note = "You are still growing, so this is what holds you steady. Losing weight before 18 is one to do with a doctor."; }
  else if (goal === "lose" && bmi < 20) { goal = "keep"; note = "You are already light for your height, so this holds you steady and doesn't cut."; }
  const floor = Math.max(rest, f.sex === "male" ? 1500 : 1300);
  const kcal = Math.round((goal === "lose" ? Math.max(keep - Math.min(500, keep * 0.18), floor) : goal === "gain" ? keep + Math.min(350, keep * 0.1) : keep) / 10) * 10;
  // Protein goes with the lean part of you, so past a point it stops following the scale.
  const w = Math.min(f.weightKg, 27 * m * m), protein = Math.round(w * (goal === "lose" ? 2 : 1.6)), fat = Math.round((kcal * 0.27) / 9);
  return { kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)), fibre: Math.round((kcal / 1000) * 14), keep: Math.round(keep / 10) * 10, bmi: r1(bmi), note };
}

/** What would close the gap in protein without going over on the rest. Most protein for the calories first. */
export function closers(left: { kcal: number; protein: number }, eats: Eats, n = 4): { food: Food; by: number; sums: Sums }[] {
  if (left.protein < 8) return [];
  const room = Math.max(left.kcal, 150);
  return FOODS.filter((f) => allowed(f, eats) && f.protein >= 5 && f.protein * 4 >= f.kcal * 0.2).map((food) => {
    const by = Math.max(0.5, Math.min(/scoop|dry/.test(food.unit) ? 1 : 2, Math.round((left.protein / food.protein) * 2) / 2)), sums = times(food, by);
    return { food, by, sums };
  }).filter((c) => c.sums.kcal <= room).sort((a, b) => b.sums.protein / b.sums.kcal * Math.min(1, b.sums.protein / left.protein) - a.sums.protein / a.sums.kcal * Math.min(1, a.sums.protein / left.protein)).slice(0, n);
}

/** A day of ordinary food for each way of eating. Lines are read by the same reader as what you type. */
export const DAYS: Record<Eats, { meal: string; lines: string }[]> = {
  veg: [
    { meal: "Breakfast", lines: "40g oats, 1 glass milk, 1 banana, 1 scoop whey" }, { meal: "Lunch", lines: "3 roti, 1 katori dal, 1 katori sabzi, 1 katori curd, 1 bowl salad" },
    { meal: "Snack", lines: "1 handful roasted chana, 1 apple, 1 chai" }, { meal: "Dinner", lines: "100g paneer, 1 katori rice, 1 katori sabzi, 1 katori hung curd" },
  ],
  egg: [
    { meal: "Breakfast", lines: "1 omelette, 2 egg whites, 2 brown bread, 1 banana" }, { meal: "Lunch", lines: "3 roti, 1 katori rajma, 1 katori sabzi, 1 katori curd" },
    { meal: "Snack", lines: "1 scoop whey, 1 glass milk, 10 almonds" }, { meal: "Dinner", lines: "40g soya chunks, 1 katori rice, 1 katori sabzi, 1 bowl salad" },
  ],
  all: [
    { meal: "Breakfast", lines: "3 boiled eggs, 2 brown bread, 1 glass milk, 1 banana" }, { meal: "Lunch", lines: "2 roti, 150g chicken breast, 1 katori dal, 1 bowl salad" },
    { meal: "Snack", lines: "1 katori hung curd, 1 apple, 10 almonds" }, { meal: "Dinner", lines: "150g fish, 1 katori rice, 1 katori sabzi" },
  ],
};

export interface Diet { name: string; is: string; good: string; hard: string; plate: string; not?: string }
export const DIETS: Diet[] = [
  { name: "A balanced plate", is: "Half vegetables and fruit, a quarter protein, a quarter grain, a little fat. Nothing banned.", good: "Everybody, and for years. The one to start with.", hard: "Nobody sells it, so it feels like doing nothing.", plate: "Dal, sabzi, curd, salad and two rotis" },
  { name: "High-protein vegetarian", is: "The same plate with protein put first at each meal: paneer, curd, soya, dal, whey.", good: "Building muscle without meat.", hard: "Dal alone won't do it. Each katori has about 10 g, so it takes three or four sources a day.", plate: "Soya chunks, curd, dal and rice" },
  { name: "Mediterranean", is: "Vegetables, beans, whole grains, nuts, olive oil and fish. Little red meat or sugar.", good: "Your heart. In the big comparison of trials it was the one whose benefits were still there after a year.", hard: "Fish and olive oil cost more here. Groundnut or mustard oil and dal do much the same job.", plate: "Chole salad, curd, fruit, a handful of nuts" },
  { name: "DASH", is: "Fruit, vegetables, low-fat dairy and whole grains, with salt kept low.", good: "Blood pressure.", hard: "Pickle, papad, namkeen and restaurant food are where the salt is.", plate: "Khichdi, sabzi, plain curd and fruit" },
  { name: "Low carb", is: "Under about 130 g of carbohydrate a day. More protein, eggs, paneer and vegetables.", good: "Losing weight if rice and sweets are where you overeat.", hard: "Hard training feels flat, and eating with family gets awkward. After a year it does no better than the rest.", plate: "Omelette, paneer, salad and nuts", not: "If you take insulin or tablets for diabetes, talk to your doctor before you start." },
  { name: "Keto", is: "Under about 50 g of carbohydrate a day, most energy from fat.", good: "Fast early loss, much of it water.", hard: "The hardest to keep, short on fibre, and it can push LDL cholesterol up.", plate: "Eggs, paneer, avocado, leafy vegetables", not: "Not if you are pregnant, or have kidney, liver or gall bladder trouble, or type 1 diabetes." },
  { name: "Fasting, 16:8", is: "All your food inside eight hours, such as noon to eight.", good: "People who don't miss breakfast. It works by making you eat less, and matches ordinary dieting when the calories match.", hard: "Fitting enough protein into two meals, and training on an empty stomach.", plate: "Two full meals and one shake", not: "Not if you are under 18, pregnant, on diabetes medicine, or have ever had trouble with eating." },
  { name: "Vegan", is: "Nothing from animals.", good: "Fibre, the heart, the planet.", hard: "You must take vitamin B12. Watch iron, calcium, omega 3 and protein too.", plate: "Tofu, chole, millet roti, peanuts and fruit" },
];
