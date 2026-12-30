import type { LibraryFood } from "./foodLibrary";

type MenuRow = [string, [number, number, number, number, number | null, number | null], boolean];
type BrandRow = [number, string, string, [number, number, number, number, ...Array<number | null>]];
export type Product = { food: LibraryFood; verified?: boolean; fdcId?: number };

function normalized(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function termsOf(query: string) {
  return normalized(query).split(" ").filter(Boolean)
    .map(term => term.replace(/([^s])s$/, "$1"));
}

export function menuSearch(rows: MenuRow[], query: string): Product[] {
  const terms = termsOf(query);
  if (!terms.length) return [];
  return rows.filter(([name]) => {
    const text = " " + normalized(name);
    return terms.every(term => text.includes(" " + term));
  }).sort(([a], [b]) => a.length - b.length || a.localeCompare(b))
    .map(([name, [calories, protein, carbs, fat, sodium_mg, fiber], verified]) => ({
      food: { name, barcode: null, serving: "1 serving", calories, protein, carbs, fat, sodium_mg, fiber },
      verified,
    }));
}

// Search only the normalized name column. Decode nutrition records for the requested page.
export function brandSearch(lines: string[], query: string, offset: number, limit: number) {
  const terms = termsOf(query);
  if (!terms.length) return { items: [], more: false };
  const phrase = terms.join(" ");
  const matches: { line: string; rank: number }[] = [];
  for (const line of lines) {
    const end = line.indexOf("\t");
    if (end < 0) continue;
    const text = line.slice(0, end);
    if (!terms.every(term => text.startsWith(term) || text.includes(" " + term) ||
      (term === "costco" && text.includes("kirkland")))) continue;
    const rank = text.length - (text.startsWith(phrase) ? 100 : text.includes(phrase) ? 40 : 0);
    matches.push({ line, rank });
  }
  matches.sort((a,b) => a.rank - b.rank);
  const items: Product[] = matches.slice(offset, offset + limit).map(({line}) => {
    const [fdcId, name, serving, [calories, protein, carbs, fat, sodium_mg, sugars, fiber, saturated_fat, added_sugars]]: BrandRow =
      JSON.parse(line.slice(line.indexOf("\t") + 1));
    return { fdcId, food: { name, serving, barcode: null, calories, protein, carbs, fat,
      sodium_mg, sugars, fiber, saturated_fat, added_sugars } };
  });
  return { items, more: matches.length > offset + limit };
}
