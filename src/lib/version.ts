/** Dates on the site are written like its version number: "2026-12-26" is
 *  "26.12.26" and a month such as "2026-10" is "26.10". No leading zeros, so the
 *  same text is a valid package.json version. Anything else is returned as is. */
export function calver(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^\d{2}(\d{2})-(\d{2})(?:-(\d{2}))?/.exec(iso);
  return m ? [m[1], m[2], m[3]].filter(Boolean).map(Number).join(".") : iso;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MONTH = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const short = (year: string, month: string, day?: string) =>
  [Number(year) % 100, MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1, day && Number(day)].filter(Boolean).join(".");

/** Rewrite the dates inside a sentence (catalog notes) in the same style. */
export function calverText(text: string): string {
  return text
    .replace(/(?<![\w/.-])20\d{2}-[01]\d(?:-[0-3]\d)?(?![\w/-])/g, (d) => calver(d))
    .replace(new RegExp(`\\b${MONTH} (\\d{1,2}),? (20\\d{2})\\b`, "g"), (_, m, d, y) => short(y, m, d))
    .replace(new RegExp(`\\b(\\d{1,2}) ${MONTH} (20\\d{2})\\b`, "g"), (_, d, m, y) => short(y, m, d))
    .replace(new RegExp(`\\b${MONTH} (20\\d{2})\\b`, "g"), (_, m, y) => short(y, m));
}
