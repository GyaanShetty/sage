/**
 * The market course.
 *
 * Eight units, and every lesson is something to read in two minutes, something
 * to turn with your hands where turning it teaches more than reading, and
 * three questions. Written for Indian markets: NSE hours, Indian charges,
 * Indian tax. Rates were checked against published tables in December 2026 and
 * live in ./sums, so a lesson and the bench beside it can't disagree.
 *
 * It explains how things work. It never says what to buy.
 */

export type Bench =
  | "book" | "charges" | "candle" | "averages" | "pe" | "dcf" | "bond" | "size" | "recovery" | "spread"
  | "fees" | "sip" | "option" | "decay" | "tax" | "inflation";

export interface Ask { q: string; a: string[]; ok: number; why: string }
export interface Lesson {
  id: string; unit: string; title: string;
  say: string[];
  bench?: Bench;
  /** What to do on the bench. */
  turn?: string;
  /** Lessons this one leans on. Drawn as lines on the map. */
  after: string[];
  ask: Ask[];
}

export const UNITS: { id: string; title: string; about: string }[] = [
  { id: "ground", title: "Ground", about: "what you are buying and what it costs" },
  { id: "chart", title: "Charts", about: "what a price history says, and doesn't" },
  { id: "company", title: "Companies", about: "reading the accounts" },
  { id: "worth", title: "Worth", about: "price against value" },
  { id: "risk", title: "Risk", about: "staying in the game" },
  { id: "funds", title: "Funds and debt", about: "the boring part that works" },
  { id: "derivatives", title: "Derivatives", about: "futures, options, and who loses" },
  { id: "keep", title: "Keeping it", about: "tax, inflation, and yourself" },
];

export const LESSONS: Lesson[] = [
  /* ── Ground ─────────────────────────────────────────────────────────── */
  {
    id: "share", unit: "ground", title: "What a share is", after: [],
    say: [
      "A share is a slice of a company. If a company has 100 crore shares and you own one, you own one part in 100 crore of its factories, its brand, its debts and every rupee it earns from here on.",
      "You get paid in two ways. The company can hand out part of its profit as a dividend, or the slice can become worth more because the business grew. Nothing obliges it to do either.",
      "Shareholders stand last in line. If the company fails, lenders and staff are paid first and owners get what is left, which is usually nothing. The other side of that: you can never lose more than you put in.",
      "The number of shares means little by itself. A ₹50 share is not cheaper than a ₹5,000 one until you know how many of each there are. Price times number of shares is the market capitalisation, and that is what the whole company costs.",
    ],
    ask: [
      { q: "Company A trades at ₹50 with 200 crore shares. Company B trades at ₹2,000 with 2 crore shares. Which costs more to buy whole?", a: ["Company A", "Company B", "They cost the same"], ok: 0, why: "A is ₹10,000 crore and B is ₹4,000 crore. The price of one share says nothing without the count." },
      { q: "A company goes bust. Who is paid last?", a: ["Banks that lent to it", "Its employees", "Its shareholders"], ok: 2, why: "Owners get what is left after everybody owed money has been paid." },
      { q: "The most you can lose on a share you bought outright is", a: ["What you paid for it", "What you paid plus the company's debts", "There is no limit"], ok: 0, why: "Limited liability. It can go to zero and no lower." },
    ],
  },
  {
    id: "price", unit: "ground", title: "Why the price moves", after: ["share"],
    say: [
      "A price is the last deal between two people who disagreed. The buyer thought it was worth at least that, the seller thought it wasn't worth keeping. Nobody sets it.",
      "So a price moves on surprise, not on news. A company that grows profit by 20% can fall the same evening, because the price already had 25% in it. Good news that everybody expected is already paid for.",
      "Over a week, prices are mostly mood, money moving in and out, and things nobody can name afterwards. Over ten years, they follow what the business earned. Both of those are true at once, which is why the same company can look like a casino and a savings account depending on how long you watch.",
    ],
    ask: [
      { q: "Profit is up 20% and the share falls 6%. The likeliest reason?", a: ["Somebody made a mistake", "The price had already assumed more than 20%", "Shares always fall after results"], ok: 1, why: "What counts is the gap between what happened and what was expected." },
      { q: "Over ten years, a share price tends to follow", a: ["The news", "What the company earns", "The number of people talking about it"], ok: 1, why: "Mood washes out over long stretches. Earnings don't." },
      { q: "When a trade happens at ₹100, it means", a: ["The company says it is worth ₹100", "One person would sell and one would buy at ₹100", "The exchange set the price"], ok: 1, why: "It is a deal between two people and nothing more." },
    ],
  },
  {
    id: "order", unit: "ground", title: "Orders and the queue", after: ["price"], bench: "book",
    turn: "Raise the quantity until your order eats through the first price. Watch the average you'd pay.",
    say: [
      "The exchange keeps two queues for every share: people who want to buy, and the most they'd pay, and people who want to sell, and the least they'd take. The gap between the best of each is the spread, and it is a cost you pay without being billed for it.",
      "A market order says fill me now at whatever is there. In a heavily traded share that is fine. In a thin one you can walk up the queue, buying each seller out in turn, and end up paying a price nobody was quoting. That is slippage.",
      "A limit order says fill me at this price or better, or not at all. You choose the price and give up the certainty. NSE trades from 9:15 to 15:30 on working days, and shares reach your demat account the next working day.",
    ],
    ask: [
      { q: "You place a market order for a big quantity in a thinly traded share. The danger is", a: ["It may not fill", "It fills at worse and worse prices", "It costs more brokerage"], ok: 1, why: "It takes every offer in the queue, one price after another, until it is full." },
      { q: "Best buyer ₹99.50, best seller ₹100.50. You buy at market and sell at once. Before any charges you have", a: ["Lost nothing", "Lost ₹1 a share", "Made ₹1 a share"], ok: 1, why: "You bought at 100.50 and sold at 99.50. The spread is a real cost." },
      { q: "You will pay ₹250 and no more. You use", a: ["A market order", "A limit order at ₹250"], ok: 1, why: "It fills at ₹250 or better, or it doesn't fill." },
    ],
  },
  {
    id: "index", unit: "ground", title: "What the Nifty is", after: ["price"],
    say: [
      "The Nifty 50 is fifty large companies on the NSE rolled into one number. The Sensex is thirty from the BSE. They move almost together because they hold mostly the same names.",
      "They are weighted by size, counting only shares that are free to trade. The biggest few companies carry a large part of the index, so the Nifty can rise on a day most shares fell. To see that, compare it with how many rose and how many fell, which is what the Stocks page counts.",
      "It matters for one reason: it is what you'd have got for doing nothing. If your picks made 11% in a year when the index made 14%, you worked for a year to lose 3%. That comparison is the only honest score.",
    ],
    ask: [
      { q: "The Nifty is up 0.4% but 1,700 shares fell and 900 rose. How?", a: ["The data is wrong", "A few very large companies went up", "The Nifty counts all NSE shares"], ok: 1, why: "It is weighted by size. The biggest names can carry it by themselves." },
      { q: "Your picks made 11%. The index made 14%. You", a: ["Did well, 11% is a good year", "Trailed what you'd have got for no effort"], ok: 1, why: "A cheap index fund was the alternative, so that is the bar." },
      { q: "Weight in the Nifty depends on", a: ["Share price", "Market value of the shares free to trade", "Profit"], ok: 1, why: "Free-float market capitalisation. A ₹10,000 share price has nothing to do with it." },
    ],
  },
  {
    id: "costs", unit: "ground", title: "What a trade costs", after: ["order"], bench: "charges",
    turn: "Set a small trade and look at the share the fixed charge takes. Then count what fifty trades a year would cost.",
    say: [
      "Free delivery brokerage isn't free trading. The government takes securities transaction tax of 0.1% when you buy and 0.1% when you sell. The state takes 0.015% stamp duty on the way in. The exchange and SEBI take a sliver, and GST goes on top of theirs.",
      "Selling from your demat account also costs a flat fee per company per day, around ₹15 to ₹22 with GST. On a ₹2 lakh sale you won't notice. On a ₹2,000 sale it is close to 1% by itself.",
      "In and out costs roughly a quarter of a percent before tax. Do that weekly and you need to beat the market by over 10% a year just to stand still. Most of what looks like skill in frequent trading has to be spent paying for it.",
    ],
    ask: [
      { q: "Which of these is a flat amount whatever the size of the sale?", a: ["Securities transaction tax", "The demat charge on selling", "Stamp duty"], ok: 1, why: "It is charged per company per day, so small sales feel it most." },
      { q: "Securities transaction tax on delivery trades is charged", a: ["Only when you sell", "Only when you make a profit", "On both buying and selling"], ok: 2, why: "0.1% each way, whether you made money or not." },
      { q: "Buying and selling the same money every week costs roughly how much of it a year?", a: ["About 1%", "About 3%", "Over 10%"], ok: 2, why: "A bit under a quarter of a percent, fifty-two times." },
    ],
  },

  /* ── Charts ─────────────────────────────────────────────────────────── */
  {
    id: "candle", unit: "chart", title: "Reading a candle", after: ["price"], bench: "candle",
    turn: "Drag the four prices. Make one that opened low, was pushed down, and closed at its high.",
    say: [
      "A candle packs a day's trading into one mark. The thick part, the body, runs from the opening price to the close. The thin lines, the wicks, reach to the highest and lowest prices of the day.",
      "Green closed above where it opened, red below. A long body means one side won the day. A long wick means a price was tried and refused: somebody took it there and it didn't hold.",
      "The names people give to shapes, hammers and dojis and the rest, describe what happened. As predictions they do about as well as a coin once costs are paid. Learn to read them as a record.",
    ],
    ask: [
      { q: "A candle has a tiny body near the top and a long lower wick. During the day the price", a: ["Fell a lot, then came back", "Rose all day", "Never moved much"], ok: 0, why: "The wick shows how low it went. The body shows it closed back near where it started." },
      { q: "A red candle means the price", a: ["Is lower than yesterday's close", "Closed below today's open"], ok: 1, why: "Colour compares open and close. A share can jump at the open, drift down all day, and close red while up on yesterday." },
      { q: "The body runs between", a: ["High and low", "Open and close"], ok: 1, why: "High and low are the ends of the wicks." },
    ],
  },
  {
    id: "averages", unit: "chart", title: "Trends and averages", after: ["candle"], bench: "averages",
    turn: "Slide the window from 5 days to 200. Notice how late the long one turns.",
    say: [
      "A moving average is the average close over the last so many days, drawn again each day. It rubs out the noise so the direction is easier to see. 20, 50 and 200 days are the usual choices, and there is nothing magic about them.",
      "It is late by design. A 200-day average can still be rising while the price has fallen 15%, because it is mostly remembering last year. A short average turns sooner and is fooled more often. You can have fast or steady, never both.",
      "Price above a rising 200-day average is a fair description of an uptrend. It is a description. It tells you where things have been.",
    ],
    ask: [
      { q: "Compared with a 20-day average, a 200-day average", a: ["Reacts later and gives fewer false turns", "Reacts sooner", "Is more accurate"], ok: 0, why: "More days in the average means one new day changes it less." },
      { q: "The price is 15% off its peak and the 200-day average is still rising. Why?", a: ["The average is wrong", "It is still mostly made of older, higher closes", "The fall isn't real"], ok: 1, why: "It takes months of lower prices to turn a long average down." },
      { q: "A moving average tells you", a: ["Where the price will go", "Where the price has been, smoothed"], ok: 1, why: "It is made entirely of past prices." },
    ],
  },
  {
    id: "volume", unit: "chart", title: "Volume", after: ["candle"],
    say: [
      "Volume is how many shares changed hands. It tells you how many people were behind a move. A 5% rise on ten times the usual volume had a crowd in it. The same rise on a quiet day may be one impatient buyer.",
      "It also tells you whether you could get out. If a share trades ₹20 lakh a day and you hold ₹10 lakh of it, your own selling will push the price down. Small companies look wonderful on a chart and terrible at the exit.",
      "Exchanges limit how far most shares can move in a day, at 2, 5, 10 or 20%. When one hits its lower limit there are only sellers, and you can't sell at any price until a buyer turns up. That can last for days.",
    ],
    ask: [
      { q: "A share jumps 8% on a tenth of its normal volume. This suggests", a: ["Strong agreement about the price", "Very few people were involved"], ok: 1, why: "It took little money to move it, so it could take little to move it back." },
      { q: "A share is locked at its lower limit. You want out. You", a: ["Sell at the limit price straight away", "May not be able to sell at all today"], ok: 1, why: "Everybody is in the queue to sell and nobody is buying." },
      { q: "Why does low volume matter to an owner?", a: ["The company earns less", "Selling moves the price against you"], ok: 1, why: "It is about getting out, not about the business." },
    ],
  },
  {
    id: "levels", unit: "chart", title: "Support, resistance, gaps", after: ["averages", "volume"],
    say: [
      "People remember prices. If a share stalled at ₹500 three times, those who missed selling there will be waiting the fourth time, so ₹500 can act as a lid. A price where buyers turned up before can act as a floor.",
      "These are habits of a crowd. They hold until they don't, and when a well-known floor breaks, the orders parked just under it all fire at once.",
      "A gap is a jump between one day's close and the next day's open, because the news came overnight. Nothing traded in between, which matters if you were counting on getting out somewhere in the middle.",
    ],
    ask: [
      { q: "Support is", a: ["A price the company defends", "A price where buyers have turned up before", "A guaranteed floor"], ok: 1, why: "It is a memory in the crowd. Nothing enforces it." },
      { q: "A share closes at ₹200 and opens at ₹170. An order to sell at ₹190 fills near", a: ["₹190", "₹170"], ok: 1, why: "It never traded at 190. The first price available was 170." },
      { q: "When a widely watched floor breaks, the fall often speeds up because", a: ["Everyone's sell orders sat just below it", "The exchange steps in"], ok: 0, why: "They all trigger together." },
    ],
  },
  {
    id: "chart-limits", unit: "chart", title: "What charts can't do", after: ["levels"],
    say: [
      "Any pattern in a past chart is easy to see, because you know how it ended. The right-hand edge is where it gets hard. The blind charts on this page cover the name and the ending so you can find out how good your eye is.",
      "Most people score near fifty percent, and feel much more certain than that. That gap between how sure you are and how often you are right is worth more to know than any pattern.",
      "There is a second trap. Look at enough shares and some will have obeyed any rule you like by luck. A rule found by searching the past has to be tried on data it has never seen before it means anything.",
    ],
    ask: [
      { q: "You test 200 chart rules on past data and one beats the market handsomely. It is probably", a: ["A discovery", "Luck, until it works on data it hasn't seen"], ok: 1, why: "With 200 tries, a few will look brilliant by chance alone." },
      { q: "Over many blind charts you are 80% sure each time and right 52% of the time. You are", a: ["Skilled", "Overconfident"], ok: 1, why: "Being right 52% of the time is close to a coin. Betting as if it were 80% is how money goes." },
      { q: "Why do patterns look so clear in old charts?", a: ["You already know what came next", "Old markets were simpler"], ok: 0, why: "The eye picks out the ones that led somewhere." },
    ],
  },

  /* ── Companies ──────────────────────────────────────────────────────── */
  {
    id: "statements", unit: "company", title: "Three statements", after: ["share"],
    say: [
      "Every listed company publishes three pages worth reading. The profit and loss account is a film of the year: what came in, what went out, what was left. The balance sheet is a photograph of one evening: what it owns, what it owes. The cash flow statement follows the actual money.",
      "They check each other. Profit is an opinion built from rules about when to count a sale. Cash is a fact. When profit rises year after year and cash doesn't follow, something is being counted early.",
      "Read them over five years and side by side with a rival. A number alone tells you nothing. A 12% margin is poor for software and superb for a supermarket.",
    ],
    ask: [
      { q: "What a company owed on 31 March is on", a: ["The profit and loss account", "The balance sheet", "The cash flow statement"], ok: 1, why: "It is a snapshot of one day." },
      { q: "Profit has doubled in three years. Cash from the business hasn't moved. You should", a: ["Relax, profit is what counts", "Find out why customers aren't paying"], ok: 1, why: "Sales may be booked and not collected." },
      { q: "Is a 12% margin good?", a: ["Yes", "No", "Depends on the business and its rivals"], ok: 2, why: "Compare like with like, over several years." },
    ],
  },
  {
    id: "results", unit: "company", title: "Reading quarterly results", after: ["statements"],
    say: [
      "Companies report every three months, within 45 days of the quarter ending and 60 for the full year. Start with revenue against the same quarter last year, not the quarter before. Ice cream always beats its winter in summer.",
      "Then the profit, and what is inside it. A company that sold a building this quarter will show a lovely profit it can't repeat. Look for other income and exceptional items and take them out.",
      "Read the notes on what they are building and what they expect to spend. Skip the press release: it leads with whichever number went up.",
    ],
    ask: [
      { q: "An air conditioner maker's sales are up 60% on last quarter. Compare it with", a: ["The quarter before that", "The same quarter a year ago"], ok: 1, why: "It sells more every summer. Only the year-on-year figure takes the season out." },
      { q: "Profit tripled because it sold land. Next quarter, expect", a: ["Another triple", "Profit back to normal"], ok: 1, why: "You can sell a plot once." },
      { q: "Where are you least likely to find bad news?", a: ["The notes to accounts", "The press release headline"], ok: 1, why: "It is written to be quoted." },
    ],
  },
  {
    id: "margins", unit: "company", title: "Margins and returns", after: ["statements"],
    say: [
      "Operating margin is what is left of each rupee of sales after running the business. If it holds steady while costs rise, customers are putting up with higher prices, which is about the best sign there is.",
      "Return on capital employed, ROCE, asks the owner's question: for every ₹100 put into this business, by owners and lenders, how much does it earn a year? 20% is strong. Below what a bank deposit pays, the business is burning money slowly.",
      "Return on equity counts only the owners' money, so debt flatters it. A company with ROE of 25% and ROCE of 9% is using borrowed money to look good.",
    ],
    ask: [
      { q: "ROE is 28%, ROCE is 8%. The likely explanation is", a: ["Excellent management", "A lot of debt"], ok: 1, why: "Little owners' money and much borrowed money makes ROE large by arithmetic." },
      { q: "Raw material costs jumped and the margin didn't move. This suggests", a: ["The company could raise its prices", "It is hiding losses"], ok: 0, why: "Customers paid more and stayed. That is pricing power." },
      { q: "A business earning 5% on capital when deposits pay 7% is", a: ["Growing slowly", "Destroying value"], ok: 1, why: "The owners would have more by putting it in a bank." },
    ],
  },
  {
    id: "debt", unit: "company", title: "Debt", after: ["margins"],
    say: [
      "Debt makes good years better and bad years fatal. Interest has to be paid whether or not anybody bought anything.",
      "Two checks do most of the work. Debt to equity compares what it borrowed with what the owners have in it: over 1 deserves a question, though banks and lenders run far higher because borrowing is their trade. Interest cover divides operating profit by the interest bill: under 3 is thin, and under 1 means it can't pay out of what it earns.",
      "Look at promoter pledging too. If the founders have borrowed against their own shares, a fall in the price can force the lender to sell those shares, which causes a bigger fall.",
    ],
    ask: [
      { q: "Operating profit ₹90 crore, interest ₹60 crore. The cover is", a: ["1.5, which is thin", "1.5, which is comfortable", "30"], ok: 0, why: "A one-third fall in profit and it can't pay its lenders." },
      { q: "High debt to equity is normal for", a: ["A software firm", "A bank"], ok: 1, why: "Borrowing from depositors and lending on is the whole business." },
      { q: "Promoters have pledged most of their shares. A fall in price could", a: ["Not affect anything", "Force a sale that pushes it down further"], ok: 1, why: "The lender sells to protect the loan." },
    ],
  },
  {
    id: "cash", unit: "company", title: "Follow the cash", after: ["results", "debt"],
    say: [
      "Cash from operations is money the business actually collected by doing its work. Take off what it spent on plant and equipment and you have free cash flow: what could be handed to the owners without hurting the place.",
      "Add up five years of cash from operations and five years of net profit. A sound company collects most of what it books. If cash is far short of profit, ask where it is sitting: unsold goods, or bills nobody has paid.",
      "Free cash flow can be negative for a good reason, when a company is building something. The question is whether what it built is earning yet.",
    ],
    ask: [
      { q: "Free cash flow is", a: ["Profit after tax", "Cash from operations less spending on plant", "Cash in the bank"], ok: 1, why: "What is left after keeping the business running and growing." },
      { q: "Five years of profit add up to ₹500 crore, five years of operating cash to ₹120 crore. That is", a: ["Normal", "Worth asking about"], ok: 1, why: "Three quarters of the reported profit never turned up." },
      { q: "Negative free cash flow is", a: ["Always bad", "Fine if it is building something that will earn"], ok: 1, why: "New factories cost money before they make any." },
    ],
  },

  /* ── Worth ──────────────────────────────────────────────────────────── */
  {
    id: "pe", unit: "worth", title: "The P/E ratio", after: ["statements", "price"], bench: "pe",
    turn: "Give a company at 60 times earnings 25% growth, then let the P/E settle at 25. See what is left for you.",
    say: [
      "Price divided by earnings per share. A P/E of 25 means you are paying ₹25 for every rupee the company earned last year, or that at this rate it would take 25 years to earn back its own price.",
      "A high P/E is a promise. The buyer is paying for profit that hasn't happened. If it arrives, fine. If growth merely slows from great to good, the profit still rises and the price can still fall, because people stop paying 60 times for it.",
      "A low one isn't a bargain by itself. Cyclical companies, steel for instance, look cheapest at the top, when profit is at its peak and about to fall. Compare a P/E with the company's own past and with its rivals, never with a number somebody told you was cheap.",
    ],
    ask: [
      { q: "Price ₹1,500, earnings per share ₹50. The P/E is", a: ["30", "3.3", "75"], ok: 0, why: "1,500 divided by 50." },
      { q: "Profit grows 15% a year for five years while the P/E falls from 60 to 25. The share price", a: ["Roughly doubles", "Falls by about a sixth"], ok: 1, why: "Earnings double, and 25/60 of double is about 0.84 of where it started." },
      { q: "A steel company has never looked cheaper on P/E. It may be", a: ["At the top of its cycle", "Certain to rise"], ok: 0, why: "The E is at its peak, which makes the ratio small just before the fall." },
    ],
  },
  {
    id: "pb", unit: "worth", title: "Book value and banks", after: ["pe", "margins"],
    say: [
      "Book value is what the accounts say belongs to the owners: everything owned less everything owed. Price to book compares what the market pays with that.",
      "It works for banks and lenders, whose assets are money and so are written down close to what they are worth. It fails for software or brands, whose real assets aren't on the balance sheet at all.",
      "Read it next to return on equity. A bank earning 17% on its book deserves to trade above it. One earning 6% deserves to trade below, and a price of half of book may be exactly right.",
    ],
    ask: [
      { q: "Price to book tells you most about", a: ["A software company", "A bank"], ok: 1, why: "A bank's assets are loans and cash, recorded near their value." },
      { q: "Bank X: 0.6 times book, earning 5% on equity. It is", a: ["Obviously cheap", "Possibly priced about right"], ok: 1, why: "It earns less on the owners' money than a deposit would." },
      { q: "Why does book value miss most of a consumer brand's worth?", a: ["Brands built in-house aren't on the balance sheet", "Accountants are careless"], ok: 0, why: "Decades of advertising were counted as an expense and gone." },
    ],
  },
  {
    id: "dcf", unit: "worth", title: "What it is worth", after: ["pe", "cash"], bench: "dcf",
    turn: "Move long-run growth from 4% to 6%. One small guess, and look what it does to the answer.",
    say: [
      "A business is worth all the cash it will ever give its owners, counted in today's money. A rupee in ten years is worth less than one now, so you shrink each future year by a rate that reflects how sure you are of it. That is a discounted cash flow.",
      "The method is right and the answer is a guess. Most of the value usually sits in the years beyond the forecast, resting on one number for growth forever. Move that by a single point and the value can change by a fifth.",
      "Use it backwards. Put in today's price and ask what growth would have to happen to deserve it. If the answer is 30% a year for a decade, you have learned something about the price.",
    ],
    ask: [
      { q: "Raising the discount rate makes the value", a: ["Higher", "Lower"], ok: 1, why: "You are demanding more for waiting, so future money counts for less." },
      { q: "In most of these sums, the largest part of the value comes from", a: ["The next three years", "The years after the forecast ends"], ok: 1, why: "Which is why the long-run growth guess matters so much." },
      { q: "The most useful thing to ask of a DCF is often", a: ["What is the exact price target?", "What growth does today's price assume?"], ok: 1, why: "It turns a false answer into a good question." },
    ],
  },
  {
    id: "dividend", unit: "worth", title: "Dividends and buybacks", after: ["share", "cash"],
    say: [
      "A dividend is profit paid out in cash. Yield is the yearly dividend over the price, so a yield can be high because the payout is generous or because the price has just collapsed. Check which.",
      "On the ex-date the share opens lower by about the dividend. Buying the day before to collect it gets you ₹10 of cash and a share worth ₹10 less, plus a tax bill, because dividends are taxed at your income slab.",
      "Paying nothing out isn't mean. A company that can earn 25% on money it keeps does you a favour by keeping it.",
    ],
    ask: [
      { q: "A share yields 11%. First check whether", a: ["You can buy more", "The price has just crashed"], ok: 1, why: "Yield goes up when price goes down, and the next dividend may be cut." },
      { q: "You buy the day before a ₹10 dividend. On the ex-date the share is likely to open", a: ["About ₹10 lower", "About ₹10 higher", "Unchanged"], ok: 0, why: "The cash has left the company." },
      { q: "Dividends are taxed", a: ["Not at all", "At your income slab"], ok: 1, why: "They are added to your income." },
    ],
  },
  {
    id: "moat", unit: "worth", title: "Will it last", after: ["margins", "dcf"],
    say: [
      "High returns attract company. If something earns 40% on capital, others will copy it until it doesn't, unless something keeps them out. That something is what people call a moat.",
      "There are only a few kinds. Cost: it makes the thing cheaper than anybody can. Switching: leaving is a pain, like changing your bank or your accounting software. Network: it is useful because everyone else uses it. Licence or brand: others aren't allowed, or aren't believed.",
      "The evidence is in the numbers. Returns above 20% for ten years, through a bad patch, mean something was keeping rivals out. A single good year means demand was high.",
    ],
    ask: [
      { q: "The best evidence of a moat is", a: ["A famous founder", "High returns on capital for many years"], ok: 1, why: "If rivals could get in, those returns would have been competed away." },
      { q: "You'd have to move ten years of records to leave a supplier. That is", a: ["A switching cost", "A network effect"], ok: 0, why: "The product need not be the best, only a nuisance to leave." },
      { q: "High returns with nothing keeping rivals out will probably", a: ["Continue", "Fall"], ok: 1, why: "Somebody will copy it." },
    ],
  },

  /* ── Risk ───────────────────────────────────────────────────────────── */
  {
    id: "size", unit: "risk", title: "How much to put in", after: ["costs"], bench: "size",
    turn: "Keep the loss at 1% and move the exit closer. The number of shares goes up and the loss stays the same.",
    say: [
      "Most people decide how much to buy from how confident they feel. Decide from how much you can lose instead.",
      "Pick the price where you'd admit you were wrong. The distance from there to your entry is the risk on one share. Divide what you are willing to lose, 1% of your money is a common figure, by that distance, and you have the number of shares.",
      "Ten bad calls in a row at 1% each leaves you with 90% of your money and time to learn. Ten in a row at 10% leaves 35%.",
    ],
    ask: [
      { q: "₹2,00,000 in the account, 1% risk, buy at ₹400, out at ₹380. How many shares?", a: ["100", "500", "5"], ok: 0, why: "₹2,000 at risk divided by ₹20 a share." },
      { q: "The exit is twice as far away. For the same loss you buy", a: ["Twice as many", "Half as many"], ok: 1, why: "Each share now risks twice as much." },
      { q: "Position size should come from", a: ["How sure you are", "How much you'd lose if you're wrong"], ok: 1, why: "Everyone is sure before a loss." },
    ],
  },
  {
    id: "drawdown", unit: "risk", title: "Falls, and climbing back", after: ["size"], bench: "recovery",
    turn: "Slide the loss to 50%. Then to 80%.",
    say: [
      "Losses and gains aren't symmetrical. Lose 10% and you need 11% to get back. Lose 50% and you need 100%. Lose 80% and you need 400%, which mostly doesn't happen.",
      "Falls are ordinary. The Nifty fell about 60% in 2008 and nearly 40% in a few weeks of 2020, and came back both times. Single companies fall that far and stay there.",
      "So the question to ask before buying is how far it has fallen before, and whether you'd have held on. A plan you'd abandon at the bottom is worse than a dull one you'd keep.",
    ],
    ask: [
      { q: "You're down 50%. To be back where you started you need", a: ["50%", "100%", "75%"], ok: 1, why: "Half of ₹100 is ₹50, and ₹50 has to double." },
      { q: "An index recovered from a 40% fall. A single company", a: ["Will do the same", "May never"], ok: 1, why: "An index drops its failures and replaces them. A company is on its own." },
      { q: "The most useful thing about a share's worst past fall is", a: ["It tells you whether you'd have held on", "It shows the lowest it can go"], ok: 0, why: "It can always go lower. What it tests is you." },
    ],
  },
  {
    id: "spread", unit: "risk", title: "Spreading it", after: ["drawdown"], bench: "spread",
    turn: "Add companies with the link at 0.2, then again at 0.8. See where adding more stops helping.",
    say: [
      "Hold several things that don't fall together and the bumps partly cancel. It is the one free thing in investing.",
      "The word that matters is together. Ten private banks is one bet written ten times. What counts is how closely they move, which is called correlation: 1 means in step, 0 means unrelated.",
      "The benefit fades fast. Going from one share to ten removes most of what can be removed. Going from thirty to a hundred removes almost nothing, and what is left, the whole market falling, can't be spread away by owning more of it.",
    ],
    ask: [
      { q: "Which is better spread?", a: ["Ten private banks", "Five companies in five unrelated industries"], ok: 1, why: "The ten banks will all fall for the same reason on the same day." },
      { q: "Going from 30 shares to 100 removes", a: ["Most of the remaining risk", "Very little"], ok: 1, why: "What is left is the market itself." },
      { q: "In a crash, correlations between shares usually", a: ["Rise", "Fall"], ok: 0, why: "Everybody sells everything. Spreading helps least on the day you want it most, which is what debt and cash are for." },
    ],
  },
  {
    id: "beta", unit: "risk", title: "Volatility and beta", after: ["spread", "index"],
    say: [
      "Volatility is how widely a price swings, given as a yearly percentage. A large bank might be 22, a small company 50. In an ordinary year, expect to be anywhere within that much of where you started.",
      "Beta says how much of the swing is the market's. At 1.3, a share has tended to move 1.3% for each 1% on the Nifty, both ways. At 0.6 it is sleepier than the market.",
      "Neither measures whether a company is any good. A fraud can be wonderfully calm until the morning it isn't. They tell you what holding it will feel like.",
    ],
    ask: [
      { q: "Beta 1.5, and the Nifty falls 4%. The share has tended to fall about", a: ["4%", "6%", "2.5%"], ok: 1, why: "1.5 times 4." },
      { q: "Low volatility means the company is safe", a: ["True", "False"], ok: 1, why: "It means the price has been calm. The business can still be rotten." },
      { q: "Annual volatility of 40% means that in a normal year you should expect", a: ["A 40% loss", "To end up anywhere from about 40% down to 40% up"], ok: 1, why: "It is a width around the middle, and about one year in three falls outside it." },
    ],
  },
  {
    id: "stops", unit: "risk", title: "Knowing when to leave", after: ["size", "levels"],
    say: [
      "A stop-loss sells once a price is touched. It turns a decision you'd argue with into one you already made. It doesn't promise the price: if the share opens below your stop, you get the open.",
      "Put it where your reason would be wrong. A stop 2% under a share that moves 3% on a normal day is a way of paying charges.",
      "For a long holding the exit is a fact about the business. Write down when you buy what would make you sell: margins under 10% two years running, debt over a line, a founder leaving. Then the price can bounce around without you.",
    ],
    ask: [
      { q: "Your stop is ₹480. Overnight news, it opens at ₹430. You sell near", a: ["₹480", "₹430"], ok: 1, why: "The stop becomes an order when the price is touched, and ₹430 is the first price there is." },
      { q: "A share moves 3% most days. A stop 2% away will", a: ["Protect you", "Be hit by ordinary noise"], ok: 1, why: "You'd be out most days for no reason." },
      { q: "For something you mean to hold ten years, the best exit rule is", a: ["Down 10% from your price", "A change in the business you wrote down beforehand"], ok: 1, why: "The price you paid means nothing to the company." },
    ],
  },

  /* ── Funds and debt ─────────────────────────────────────────────────── */
  {
    id: "fund", unit: "funds", title: "Mutual funds", after: ["spread"],
    say: [
      "A fund pools money and buys a basket. The price of a unit, the NAV, is worked out once a day after the market shuts: everything it holds, less costs, over the number of units. You buy at that day's figure without knowing it in advance.",
      "A NAV of ₹12 isn't cheaper than one of ₹900. It only says how long the fund has been running. A new fund at ₹10 is the same trick.",
      "Every fund comes in two versions. Regular pays the person who sold it to you, every year, out of your money. Direct doesn't. Same manager, same shares, different number at the end.",
    ],
    ask: [
      { q: "Fund A has a NAV of ₹15, fund B ₹600. Both hold the same shares. Which grows faster from here?", a: ["A, it's cheaper", "Neither"], ok: 1, why: "₹10,000 buys more units of A, each growing by the same percentage." },
      { q: "Direct and regular plans of one fund differ in", a: ["What they hold", "Who gets paid out of your money"], ok: 1, why: "The regular plan carries a commission every year." },
      { q: "NAV is worked out", a: ["Every second", "Once a day"], ok: 1, why: "After the close. Exchange-traded funds are the ones that trade all day." },
    ],
  },
  {
    id: "fees", unit: "funds", title: "What 1% does", after: ["fund", "index"], bench: "fees",
    turn: "Compare 0.2% with 1.5% over 25 years on ₹10,000 a month.",
    say: [
      "A fund that charges 1.5% a year sounds like it costs 1.5%. Over 25 years of saving monthly it costs nearly a quarter of what you'd have had, because the fee takes the growth on the fee as well.",
      "Index funds buy the whole index and charge almost nothing. Picking funds is meant to do better than that. In India, as elsewhere, most large-company funds have trailed their index over ten years once fees are off, and the ones that beat it in one decade are not reliably the ones that do in the next.",
      "Cost is the only thing about a fund's future you can know today.",
    ],
    ask: [
      { q: "₹1 lakh left alone for 25 years. An extra 1% a year in fees takes roughly", a: ["1% of the final amount", "A fifth of the final amount"], ok: 1, why: "It compounds against you the same way returns compound for you." },
      { q: "A fund beat the index for the last five years. That tells you", a: ["It will again", "Not much about the next five"], ok: 1, why: "Winners don't repeat much more often than luck would have it." },
      { q: "What can you know for certain about a fund's future?", a: ["Its return", "Its fee"], ok: 1, why: "And it is the best single predictor there is." },
    ],
  },
  {
    id: "sip", unit: "funds", title: "Money every month", after: ["fund"], bench: "sip",
    turn: "Start five years later with double the money, and compare.",
    say: [
      "A SIP buys the same rupee amount every month. You get more units when prices are low and fewer when they are high, without having to know which is which.",
      "What does the work is time. At 12%, ₹5,000 a month is about ₹11.5 lakh after ten years, half of it money you put in. After thirty, about ₹1.75 crore, of which you put in ₹18 lakh. Most of it arrives in the last third.",
      "12% is a guess about the future, and it won't come in a straight line. Try it at 8% too. If the plan only works at 15%, it isn't a plan.",
    ],
    ask: [
      { q: "A SIP buys more units when prices are", a: ["High", "Low"], ok: 1, why: "The same rupees go further." },
      { q: "Over thirty years, most of the final amount comes from", a: ["What you put in", "Growth, mostly in the later years"], ok: 1, why: "Which is why the first years matter: they have the longest to grow." },
      { q: "Stopping a SIP after a big fall means", a: ["Avoiding losses", "Missing the cheap units"], ok: 1, why: "The fall is the part it was built for." },
    ],
  },
  {
    id: "bond", unit: "funds", title: "Bonds and rates", after: ["fund"], bench: "bond",
    turn: "Move the market rate up by one point for a 2-year bond, then for a 20-year one.",
    say: [
      "A bond is a loan with a fixed interest payment. If you hold an 8% bond and new ones pay 9%, nobody will give you full price for yours, so its price falls until it is as good a deal. Rates up, prices down.",
      "The longer it runs, the more it moves. A one-point rise costs a two-year bond under 2% and a twenty-year bond about 9%.",
      "Then there is whether you'll be paid. A company paying 13% when the government pays 7% is telling you something. The extra is what others want for taking the chance that it doesn't pay.",
    ],
    ask: [
      { q: "Interest rates rise. The price of bonds you already hold", a: ["Falls", "Rises"], ok: 0, why: "New ones pay more, so yours is worth less." },
      { q: "Which falls more when rates rise a point?", a: ["A 2-year bond", "A 20-year bond"], ok: 1, why: "It is stuck with the old rate for longer." },
      { q: "A little-known company offers 14% on a deposit. The extra is", a: ["Generosity", "The price of a real chance you aren't repaid"], ok: 1, why: "If it could borrow at 9% it would." },
    ],
  },
  {
    id: "mix", unit: "funds", title: "The mix", after: ["bond", "sip", "spread"],
    say: [
      "How much is in shares, debt, gold and cash decides most of what happens to you. Which shares decides much less.",
      "Set it by when you need the money. Needed within three years: not in shares, because a bad patch can outlast you. Needed in fifteen: mostly shares, because inflation is the bigger danger.",
      "Then keep it. If you wanted 60% in shares and a good year took it to 75%, you are now taking a risk you didn't choose. Moving some back means selling what went up and buying what didn't. It feels wrong each time, and that is the point of having a rule.",
    ],
    ask: [
      { q: "You need the money for fees in 18 months. It belongs in", a: ["Shares, they return more", "A deposit or a short debt fund"], ok: 1, why: "Shares can be down 30% on the day the bill comes." },
      { q: "Shares had a great year and went from 60% to 75% of your money. You are now", a: ["Taking more risk than you chose", "Better spread"], ok: 0, why: "The mix drifted without you deciding anything." },
      { q: "What decides most of your long-run result?", a: ["Which shares you pick", "How the money is split between kinds of thing"], ok: 1, why: "The split sets how much of each year's weather reaches you." },
    ],
  },

  /* ── Derivatives ────────────────────────────────────────────────────── */
  {
    id: "futures", unit: "derivatives", title: "Futures", after: ["size", "beta"],
    say: [
      "A future is an agreement to buy or sell later at a price fixed now. You don't pay the full amount. You put down a deposit, the margin, maybe a sixth of it, and every evening the day's gain or loss is moved in or out of your account.",
      "That is leverage. With a sixth down, a 5% move in the share is 30% on your deposit. A 17% move the wrong way takes all of it and then asks for more.",
      "Losses aren't limited to what you put in. Farmers and airlines use futures to remove a risk they already have. Someone with no crop and no jet fuel is adding one.",
    ],
    ask: [
      { q: "You put down ₹1 lakh margin on ₹6 lakh of futures. The share falls 10%. You lose", a: ["₹10,000", "₹60,000", "₹1,00,000"], ok: 1, why: "10% of the full ₹6 lakh." },
      { q: "Can you lose more than your margin?", a: ["No", "Yes"], ok: 1, why: "It is a deposit, not a ceiling." },
      { q: "A wheat farmer sells wheat futures. This", a: ["Adds risk", "Takes risk away"], ok: 1, why: "It fixes a price for a crop the farmer already has." },
    ],
  },
  {
    id: "option", unit: "derivatives", title: "Options", after: ["futures"], bench: "option",
    turn: "Buy a call, then switch to selling the same one. Look at which side of the picture has no floor.",
    say: [
      "A call is the right to buy at a set price, the strike, until a set date. A put is the right to sell. You pay a premium for it. If it isn't worth using, you let it go and lose the premium.",
      "So a buyer's loss is capped and the gain isn't. The seller has it the other way round: collects a small premium most of the time, and once in a while pays for a disaster.",
      "To make money buying a call, being right isn't enough. The share has to rise past the strike by more than the premium, before the date. Three things have to go your way and you control none of them.",
    ],
    ask: [
      { q: "You pay ₹40 for a call with a strike of ₹1,000. You start making money at expiry above", a: ["₹1,000", "₹1,040", "₹960"], ok: 1, why: "It has to cover the premium first." },
      { q: "The most you can lose buying an option is", a: ["The premium", "The full value of the shares", "No limit"], ok: 0, why: "You can walk away. Whoever sold it can't." },
      { q: "Someone who sells calls without owning the shares", a: ["Has limited risk", "Can lose without limit"], ok: 1, why: "The price can keep rising and they have to deliver." },
    ],
  },
  {
    id: "decay", unit: "derivatives", title: "Time runs out", after: ["option"], bench: "decay",
    turn: "Hold the share price still and slide the days down to zero.",
    say: [
      "Part of an option's price is the chance that something happens before the date. Every day that passes takes some of that away, slowly at first and very fast in the last fortnight.",
      "So a buyer pays rent. If the share does nothing, the option is worth less tomorrow. A quiet month can take a premium to zero with the price exactly where it started.",
      "The other part is how jumpy people expect the share to be. Before results, options get dear, and the morning after they get cheap again whatever the news was. You can be right about the direction and lose.",
    ],
    ask: [
      { q: "The share hasn't moved in two weeks. Your call is worth", a: ["The same", "Less"], ok: 1, why: "There is less time left for anything to happen." },
      { q: "Time value disappears fastest", a: ["Just after you buy", "Near the end"], ok: 1, why: "The curve falls off a cliff in the last days." },
      { q: "You bought a call before results. The share rose 2% and the call fell. Why?", a: ["The uncertainty was priced in, and it's gone", "The exchange made an error"], ok: 0, why: "You paid for a big surprise and got a small one." },
    ],
  },
  {
    id: "who-loses", unit: "derivatives", title: "Who loses", after: ["decay", "costs"],
    say: [
      "SEBI counted. Over the three years to March 2024, 93% of individuals trading equity futures and options in India lost money, about ₹2 lakh each on average with costs in. In the year after that it was 91%.",
      "Somebody was on the other side: mostly firms and foreign funds trading by algorithm, who do it all day and pay a fraction of the costs.",
      "This isn't a warning about being clever. Costs, leverage and time are all against the buyer, and the seller needs a great deal of money to survive the bad day. The base rate is that you lose. Any plan should start by explaining why it is the exception.",
    ],
    ask: [
      { q: "According to SEBI, the share of individual F&O traders who lost money over three years was about", a: ["Half", "Two thirds", "Nine in ten"], ok: 2, why: "93%, over the three years to March 2024." },
      { q: "Who took the other side of most of it?", a: ["Other individuals", "Firms trading by algorithm"], ok: 1, why: "They pay less, react faster and do it full time." },
      { q: "A sensible first question about an options plan is", a: ["How much could it make?", "Why would this beat a 93% failure rate?"], ok: 1, why: "Start from the base rate, then argue." },
    ],
  },

  /* ── Keeping it ─────────────────────────────────────────────────────── */
  {
    id: "tax", unit: "keep", title: "Tax on gains", after: ["costs"], bench: "tax",
    turn: "Take a ₹2 lakh gain at eleven months, then at thirteen.",
    say: [
      "Sell a listed share within twelve months and the gain is short term, taxed at 20%. Hold longer and it is long term: the first ₹1.25 lakh of gains in the year is free and the rest is taxed at 12.5%. A 4% cess goes on top of the tax.",
      "Intraday profit is different. It counts as business income and is taxed at your slab, and so is anything from futures and options.",
      "Losses are worth something. A short-term loss can be set against either kind of gain, a long-term loss only against long-term gains, and what is left carries forward eight years if you file your return on time.",
      "The Portfolio page works this out from your real trades. Rates here are for shares sold in the year 2026-27. Budgets change them, so check before you act.",
    ],
    ask: [
      { q: "You sell after 13 months with a ₹1 lakh gain, your only one this year. The tax is", a: ["₹20,000", "₹12,500", "Nothing"], ok: 2, why: "Long-term gains up to ₹1.25 lakh a year are free." },
      { q: "A long-term loss can be set against", a: ["Any gain", "Long-term gains only"], ok: 1, why: "Short-term losses are the flexible kind." },
      { q: "Intraday profits are taxed", a: ["At 20%", "At your income slab"], ok: 1, why: "It is treated as a business." },
    ],
  },
  {
    id: "inflation", unit: "keep", title: "The quiet loss", after: ["sip"], bench: "inflation",
    turn: "Put ₹10 lakh in a 6.5% deposit at 30% tax with 6% inflation.",
    say: [
      "At 6% inflation, prices double in twelve years. ₹10 lakh under the mattress still says ₹10 lakh and buys half of what it did.",
      "What matters is the return after tax and after inflation. A 6.5% deposit in the 30% slab leaves about 4.5% after tax. With prices rising at 6% you are 1.5% poorer every year, safely.",
      "That is the case for owning some shares despite all of the above. For long stretches of time, the risk of not growing is bigger than the risk of a bad year.",
    ],
    ask: [
      { q: "At 6% inflation, prices double in about", a: ["6 years", "12 years", "25 years"], ok: 1, why: "72 divided by the rate is a good rule of thumb." },
      { q: "A 7% deposit, 30% tax, 5% inflation. After both, you make about", a: ["7%", "2%", "0%"], ok: 2, why: "4.9% after tax, less 5%." },
      { q: "For money you need in twenty years, the bigger danger is usually", a: ["A bad year in shares", "Falling behind prices"], ok: 1, why: "There is time to recover from the first and none from the second." },
    ],
  },
  {
    id: "actions", unit: "keep", title: "Splits, bonuses, rights", after: ["dividend"],
    say: [
      "A split cuts each share into smaller ones. A bonus gives you extra shares for free. Neither changes what you own: a pizza cut into twelve is the same pizza. The price drops to match on the ex-date, so a 1:1 bonus halves it overnight.",
      "This catches people twice. They see a 50% fall and panic, or they work out tax on the old price. Bonus shares count as having cost nothing, bought on the day they were given.",
      "A rights issue is different. The company wants more money and offers you new shares below the market price. If you ignore it, your slice gets smaller, though you can usually sell the right itself.",
    ],
    ask: [
      { q: "A 1:1 bonus. You had 100 shares at ₹800. Now you have", a: ["200 worth about ₹400 each", "200 worth ₹800 each"], ok: 0, why: "Same company, twice as many pieces." },
      { q: "A split makes the company", a: ["Cheaper", "No different"], ok: 1, why: "Only the size of the slice changed." },
      { q: "You ignore a rights issue. Your share of the company", a: ["Stays the same", "Shrinks"], ok: 1, why: "Others put money in and got new shares." },
    ],
  },
  {
    id: "ipo", unit: "keep", title: "New listings", after: ["moat", "actions"],
    say: [
      "In an IPO the sellers choose the day. They know the business better than anyone and pick the moment that suits them. Start there.",
      "Look at where the money goes. A fresh issue puts cash into the company. An offer for sale puts it into the pockets of people getting out. Most listings have some of both, and the split is on the first pages of the prospectus.",
      "If it is popular, small applicants go into a lottery, so you mostly get shares in the ones nobody wanted. The grey market premium people quote is a rumour with a number on it.",
    ],
    ask: [
      { q: "An IPO is entirely an offer for sale. The money goes to", a: ["The company, to grow", "The existing owners"], ok: 1, why: "The company gets nothing. Ask why they are leaving." },
      { q: "You applied to ten IPOs and got two. Those two are more likely to be", a: ["The best ones", "The ones with the least demand"], ok: 1, why: "The popular ones are shared by lottery." },
      { q: "Who picks the timing of an IPO?", a: ["The buyers", "The sellers"], ok: 1, why: "And they know more than you do." },
    ],
  },
  {
    id: "yourself", unit: "keep", title: "Your own head", after: ["chart-limits", "stops"],
    say: [
      "A loss hurts about twice as much as the same gain pleases. So people sell winners early to feel good and hold losers to avoid admitting it, which is the exact opposite of what you'd want.",
      "The price you paid is the most powerful number in your account and it means nothing. The share doesn't know you. The question is always: if I had this money in cash today, would I buy this?",
      "Write your reason down when you buy. Memory will quietly rewrite it to match whatever happened. The practice account on this page asks for a reason on every trade, for exactly this.",
    ],
    ask: [
      { q: "A share is down 30%. The question worth asking is", a: ["How do I get back to my price?", "Would I buy this today with fresh money?"], ok: 1, why: "What you paid has no bearing on what happens next." },
      { q: "Most people sell too early", a: ["Their winners", "Their losers"], ok: 0, why: "Taking a gain feels good and taking a loss feels like failing." },
      { q: "Why write the reason down at the time?", a: ["For the taxman", "Because you'll remember it differently later"], ok: 1, why: "Without a record you can't learn whether you were right or lucky." },
    ],
  },
  {
    id: "fraud", unit: "keep", title: "Tips and frauds", after: ["volume", "yourself"],
    say: [
      "Anyone who really knew what a share would do tomorrow wouldn't be telling a group of eleven thousand strangers. When a tip reaches you, you are the exit.",
      "It goes like this. Somebody buys a tiny company with little volume, praises it everywhere, and sells to the people who arrive. It then locks at the lower limit for days and nobody can get out. Guaranteed returns, an app you have to install from a link, profits you can see and not withdraw: those are the newer versions.",
      "Two checks. Advisers and analysts in India must be registered with SEBI, and the number can be looked up on its site. And nobody registered may promise a return.",
    ],
    ask: [
      { q: "A channel promises 3% a week, guaranteed. You know", a: ["It's a good channel", "It's a fraud or a lie"], ok: 1, why: "Nobody registered may guarantee a return, and nobody who could would need you." },
      { q: "Tips cluster on tiny, thinly traded companies because", a: ["That's where the bargains are", "It takes little money to move them"], ok: 1, why: "And few people are watching." },
      { q: "The app shows a ₹4 lakh profit. The test that counts is", a: ["Whether the chart looks real", "Whether you can withdraw it"], ok: 1, why: "A number on a screen costs them nothing." },
    ],
  },
];

export const lessonAt = (id: string): Lesson | undefined => LESSONS.find((l) => l.id === id);
/** About two minutes of reading and one of answering. */
export const minutesOf = (l: Lesson): number => Math.max(2, Math.round(l.say.join(" ").split(/\s+/).length / 190) + 1 + (l.bench ? 1 : 0));

/**
 * The options in an order that changes with the visit.
 *
 * Written down, the right answer is the second one three times in four, which
 * is a thing a tired reader learns instead of the lesson.
 */
export function dealt(q: Ask, seed: number): { text: string; ok: boolean }[] {
  let h = seed >>> 0;
  for (const c of q.q) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const out = q.a.map((text, i) => ({ text, ok: i === q.ok }));
  for (let i = out.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1540483477) >>> 0; const j = (h >>> 8) % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
