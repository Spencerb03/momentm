import type { LibraryFood } from "./foodLibrary";

type Portion = [label: string, grams: number];
type Per100g = [number, number, number, number, number | null, number | null, number | null, number | null];
export type CatalogFood = [id: number, name: string, nutrients: Per100g, portions: Portion[]];

function words(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
    .map(word => word.replace(/oes$/, "o").replace(/ies$/, "y").replace(/([^s])s$/, "$1"));
}

export function indexCatalog(rows: CatalogFood[]) {
  return rows.map(row => ({ row, tokens: words(row[1]) }));
}

// A few ubiquitous foods have unusually verbose USDA descriptions. Promote
// these records for generic searches only, after matching every search term.
const common: Record<string, number[]> = {
  "whipped cream":[170860], egg: [171287], "chicken breast": [171477], salmon: [175168],
  rice: [168878, 169704], "white rice": [168878], "brown rice": [169704],
  milk: [171265, 171267], avocado: [171705], potato: [170026, 170093],
  pasta: [169737], bread: [174924],
};

export function searchCatalog(index: ReturnType<typeof indexCatalog>, query: string) {
  const terms = words(query);
  if (!terms.length) return [];
  const preferred = Object.hasOwn(common, terms.join(" ")) ? common[terms.join(" ")] : [];
  const matches: { row: CatalogFood; rank: number }[] = [];
  for (const { row, tokens } of index) {
    if (!terms.every(term => tokens.some(word => word.startsWith(term)))) continue;
    // Favor simple ingredients over prepared foods containing the same words.
    let rank = tokens.length;
    if (tokens[0] === terms[0]) rank -= 12;
    if (terms.every(term => tokens.includes(term))) rank -= 8;
    if (tokens.includes("raw")) rank -= 4;
    if (tokens.join(" ") === terms.join(" ")) rank -= 20;
    const priority = preferred.indexOf(row[0]);
    if (priority >= 0) rank = -100 + priority;
    matches.push({ row, rank });
  }
  return matches.sort((a,b) => a.rank - b.rank || a.row[1].localeCompare(b.row[1])).map(m => m.row);
}

export function catalogFacts([,name,values,portions]: CatalogFood, index = 0): LibraryFood {
  const [description, grams] = portions[index] ?? ["", 100];
  const scaled = (value: number) => Math.round(value * grams * 100) / 10000;
  const optional = (value: number | null) => value == null ? null : scaled(value);
  const [calories, protein, carbs, fat, sodium, sugars, fiber, saturated] = values;
  return {
    barcode: null, name, serving: description ? `${description} (${grams} g)` : "100 g",
    calories: scaled(calories), protein: scaled(protein), carbs: scaled(carbs), fat: scaled(fat),
    sodium_mg: optional(sodium), sugars: optional(sugars), fiber: optional(fiber),
    saturated_fat: optional(saturated), added_sugars: null,
  };
}
