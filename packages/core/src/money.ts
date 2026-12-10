/** Amounts are integer cents. Never use floating point for money. */
export type Cents = number;

export function toCents(value: number | string): Cents {
  const s = typeof value === "number" ? value.toFixed(6) : value.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error(`Not a number: "${value}"`);
  const negative = s.startsWith("-");
  const [whole = "0", frac = ""] = s.replace("-", "").split(".");
  const padded = (frac + "000").slice(0, 3);
  let cents = Number(whole) * 100 + Number(padded.slice(0, 2));
  if (Number(padded[2]) >= 5) cents += 1; // round half up (commercial rounding)
  return negative ? -cents : cents;
}

export function formatCents(c: Cents): string {
  const sign = c < 0 ? "-" : "";
  const abs = Math.abs(c);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** VAT for a base amount at a percentage rate, rounded half up to the cent. */
export function vatOf(base: Cents, ratePercent: number): Cents {
  const raw = (base * ratePercent) / 100;
  return Math.sign(raw) * Math.round(Math.abs(raw) + Number.EPSILON);
}
