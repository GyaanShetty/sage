/** What the evidence says works, in the order that it matters, and where each comes from. */
export interface Source { id: string; who: string; what: string; doi: string }
export const SOURCES: Source[] = [
  { id: "who", who: "World Health Organization, 2020", what: "Guidelines on physical activity and sedentary behaviour", doi: "10.1136/bjsports-2020-102955" },
  { id: "sets", who: "Schoenfeld and others, 2017", what: "Weekly sets and muscle growth, 15 studies", doi: "10.1080/02640414.2016.1210197" },
  { id: "load", who: "Schoenfeld and others, 2017", what: "Light against heavy weights, 21 studies", doi: "10.1519/JSC.0000000000002200" },
  { id: "often", who: "Schoenfeld and others, 2019", what: "How many times a week, 25 studies", doi: "10.1080/02640414.2018.1555906" },
  { id: "fail", who: "Robinson and others, 2024", what: "How close to failure", doi: "10.1007/s40279-024-02069-2" },
  { id: "protein", who: "Morton and others, 2018", what: "Protein and lifting, 49 trials", doi: "10.1136/bjsports-2017-097608" },
  { id: "creatine", who: "International Society of Sports Nutrition, 2017", what: "Creatine, safety and effect", doi: "10.1186/s12970-017-0173-z" },
  { id: "diets", who: "Ge and others, 2020", what: "Fourteen named diets compared, 121 trials", doi: "10.1136/bmj.m696" },
];
export interface Rule { title: string; text: string; from?: string[] }
export const RULES: Rule[] = [
  { title: "Turn up", text: "The guideline for health is strength work on at least two days a week. Two or three for a year beats six for a month. Pick the number you would still do in exam week.", from: ["who"] },
  { title: "Do enough hard sets", text: "Muscle grows more with more weekly sets, and ten or more for a muscle did best in the studies. Start at the low end and add when you stop improving.", from: ["sets"] },
  { title: "Work close to your limit", text: "Finish most sets with one to three reps left in you. For strength it matters less how close you get than how heavy it is.", from: ["fail"] },
  { title: "Any rep range builds muscle", text: "Light and heavy sets grew muscle about equally when both were hard. For strength, heavy wins. Five to thirty reps is all fair.", from: ["load"] },
  { title: "Add a little each time", text: "One more rep than last time, or the smallest plate. Write it down, or you will do the same workout for a year." },
  { title: "Split the week how you like", text: "Once a week or three times makes little difference if the sets add up to the same. Twice is easier to fit in and leaves you less sore.", from: ["often"] },
  { title: "Eat enough protein", text: "About 1.6 g for each kilo you weigh. Past that, the trials saw no extra muscle. Spread it over three or four meals because it is easier to eat that way.", from: ["protein"] },
  { title: "Sleep seven to nine hours", text: "Bad sleep costs you strength, appetite control and patience the next day. No supplement makes up for it." },
  { title: "Get your heart going too", text: "150 to 300 minutes a week of brisk walking or cycling, or half that if it leaves you breathless. It won't take your muscle.", from: ["who"] },
  { title: "Warm up with the lift itself", text: "Five easy minutes, then two or three lighter sets of the first exercise. Save long held stretches for afterwards." },
  { title: "Back off now and then", text: "Every six to ten weeks, or when everything feels heavy, take a week at half the sets. You come back stronger." },
  { title: "Pick a diet you can keep", text: "Across 121 trials most diets took off a few kilos in six months, and most of it was fading at twelve. The one you don't mind is the one that works.", from: ["diets"] },
];
export interface Extra { from?: string; name: string; verdict: "Worth it" | "Sometimes" | "Skip"; text: string }
export const EXTRAS: Extra[] = [
  { name: "Creatine", from: "creatine", verdict: "Worth it", text: "3 to 5 g a day of plain monohydrate, any time. A bit more strength and size. Ask a doctor first if you have kidney disease." },
  { name: "Whey or plant protein", verdict: "Worth it", text: "Only food in powder form. Handy when you are short." },
  { name: "Coffee before training", verdict: "Worth it", text: "A cup or two about 45 minutes before helps. Not after mid-afternoon if sleep matters." },
  { name: "Vitamin D", verdict: "Sometimes", text: "Many people in Indian cities are low. Get a blood test and take what it calls for." },
  { name: "Vitamin B12", verdict: "Sometimes", text: "Needed if you are vegan, and worth testing if you are vegetarian." },
  { name: "Omega 3", verdict: "Sometimes", text: "If you never eat fish." },
  { name: "BCAAs", verdict: "Skip", text: "You already get them from any protein." },
  { name: "Fat burners", verdict: "Skip", text: "Mostly caffeine and hope, and some are not safe." },
  { name: "Testosterone boosters", verdict: "Skip", text: "They don't." },
];
export const MYTHS: [string, string][] = [
  ["Crunches burn belly fat", "You can't choose where fat comes off. Crunches build the muscle under it."], ["Lifting makes women bulky", "It takes years of trying, on purpose, with a lot of food."], ["No pain, no gain", "Sore is optional. Sharp pain is a stop sign."],
  ["You must eat within 30 minutes", "The day's total is what counts."], ["Rice at night makes you fat", "Rice at noon has the same calories."], ["Sweat means fat loss", "Sweat means it is hot."],
];
export const STOP = ["Pain or pressure in your chest, or pain spreading to an arm or your jaw", "Fainting, or feeling that you are about to", "Breathlessness that doesn't settle with rest", "Numbness, tingling or sudden weakness in an arm or a leg", "A joint that swells, locks or gives way"];
