/** Rupees the way they are written in India: ₹1,23,456, with the sign in front. */
export const rupees = (n: number | null | undefined, digits = 0): string =>
  n == null || !Number.isFinite(n)
    ? "—"
    : `${Math.round(n * 10 ** digits) < 0 ? "-" : ""}₹${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

const MARK: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£", JPY: "¥" };

/** A price in whatever it is quoted in, so a share in New York never reads as rupees. */
export const priced = (n: number | null | undefined, currency: string): string => {
  if (n == null || !Number.isFinite(n)) return "—";
  const small = Math.abs(n) < 1 && n !== 0;
  const t = Math.abs(n).toLocaleString(currency === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: small ? 6 : 2 });
  return `${n < 0 ? "-" : ""}${MARK[currency] ?? `${currency} `}${t}`;
};
