/**
 * Countries crew travel to. Branches, visa types and projects store the country's name; the short
 * code is what the status board shows in day counters (KSA-1, KSA-2…). Matching goes through
 * `countryKey()` so older free-text values ("Saudi", "KSA", "Saudi Arabia") still line up.
 */
export type Country = { key: string; name: string; short: string; aliases?: string[] };

export const COUNTRIES: Country[] = [
  { key: "AE", name: "United Arab Emirates", short: "UAE", aliases: ["uae", "emirates", "dubai", "abu dhabi"] },
  { key: "SA", name: "Saudi Arabia", short: "KSA", aliases: ["ksa", "saudi", "kingdom of saudi arabia"] },
  { key: "QA", name: "Qatar", short: "QAT", aliases: ["qatar", "doha"] },
  { key: "OM", name: "Oman", short: "OMN", aliases: ["oman", "sultanate of oman", "muscat"] },
  { key: "BH", name: "Bahrain", short: "BHR", aliases: ["bahrain", "manama"] },
  { key: "KW", name: "Kuwait", short: "KWT", aliases: ["kuwait"] },
  { key: "EG", name: "Egypt", short: "EGY", aliases: ["egypt"] },
  { key: "JO", name: "Jordan", short: "JOR", aliases: ["jordan"] },
  { key: "LB", name: "Lebanon", short: "LBN", aliases: ["lebanon"] },
  { key: "IQ", name: "Iraq", short: "IRQ", aliases: ["iraq"] },
  { key: "TR", name: "Turkey", short: "TUR", aliases: ["turkey", "türkiye", "turkiye"] },
  { key: "IN", name: "India", short: "IND", aliases: ["india"] },
  { key: "PK", name: "Pakistan", short: "PAK", aliases: ["pakistan"] },
  { key: "GB", name: "United Kingdom", short: "UK", aliases: ["uk", "united kingdom", "great britain", "england"] },
  { key: "US", name: "United States", short: "USA", aliases: ["usa", "us", "united states", "united states of america"] },
];

const BY_KEY = new Map(COUNTRIES.map((country) => [country.key, country]));
const LOOKUP = new Map<string, Country>();
for (const country of COUNTRIES) {
  for (const alias of [country.name, country.short, country.key, ...(country.aliases ?? [])]) {
    LOOKUP.set(alias.trim().toLowerCase(), country);
  }
}

/** A stable key for comparing countries, or null when the value is empty. Unknown names match themselves. */
export function countryKey(value: string | null | undefined): string | null {
  const normalized = (value ?? "").trim().toLowerCase();
  if (!normalized) return null;
  return LOOKUP.get(normalized)?.key ?? normalized;
}

export function sameCountry(a: string | null | undefined, b: string | null | undefined) {
  const left = countryKey(a);
  return left !== null && left === countryKey(b);
}

/** The short label used on the board, e.g. "KSA". Unknown countries use their first four letters. */
export function countryShort(value: string | null | undefined): string {
  const key = countryKey(value);
  if (!key) return "";
  return BY_KEY.get(key)?.short ?? (value ?? "").trim().slice(0, 4).toUpperCase();
}

/** The list's own spelling of a country, so stored values stay consistent. */
export function countryName(value: string | null | undefined): string | null {
  const key = countryKey(value);
  if (!key) return null;
  return BY_KEY.get(key)?.name ?? (value ?? "").trim();
}
