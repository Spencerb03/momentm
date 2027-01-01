"use client";

import { useEffect, useMemo, useState } from "react";
import { catalogFacts, indexCatalog, searchCatalog, type CatalogFood } from "@/lib/foodCatalog";
import { menuSearch, type Product } from "@/lib/productSearch";
import styles from "./nutrition.module.css";

const usda = "https://fdc.nal.usda.gov/download-datasets/";
const snackly = "https://caloaiapp.com/coach-score-index";
type Option = Product & { catalog?: CatalogFood };
type Menu = Parameters<typeof menuSearch>[0];
type Page = { items: Product[]; more: boolean };

async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error();
  return response.json();
}

let catalog: Promise<ReturnType<typeof indexCatalog>> | undefined;
let menus: Promise<Menu> | undefined;

function Group({ title, items, choose, more, expand, loading }: {
  title: string; items: Option[]; choose: (option: Option) => void;
  more: boolean; expand: () => void; loading?: boolean;
}) {
  if (!items.length) return null;
  const restaurant = title === "Restaurants";
  return <section className="stack-tight" aria-label={title}>
    <div className={styles.catalogHeader}>
      <strong>{title}</strong>
      <a className="link-button small" href={restaurant ? snackly : usda} target="_blank" rel="noreferrer">
        {restaurant ? "Snackly 2026" : title === "Branded foods" ? "USDA 2026" : "USDA 2018"}
      </a>
    </div>
    {restaurant && <small className="muted">Adapted under <a className="link-button" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>}
    <div className={styles.results}>
      {items.map(item => {
        const { food } = item;
        return <button key={item.fdcId ?? item.catalog?.[0] ?? food.name} onClick={() => choose(item)}>
          <span><strong>{food.name}</strong><small>{food.serving}
            {restaurant && (item.verified ? " · Menu guide" : " · Estimate")}</small></span>
          <span>{Math.round(food.calories)} cal</span>
        </button>;
      })}
    </div>
    {more && <button key={items.length} type="button" disabled={loading} className="btn" onClick={expand}>
      {loading ? "Loading…" : "Add more options"}
    </button>}
  </section>;
}

export default function CatalogResults({ query, choose, cache, remember }: {
  cache?:import("./mealDraft").Matches;
  remember?:(value:import("./mealDraft").Matches)=>void;
  query: string;
  choose: (option: Option) => void;
}) {
  const [index, setIndex] = useState<ReturnType<typeof indexCatalog>>();
  const [menu, setMenu] = useState<Menu>();
  const [prior]=useState(()=>cache?.query===query?cache:undefined);
  const [brands, setBrands] = useState<Page|undefined>(prior);
  const [offset, setOffset] = useState(0);
  const [failures, setFailures] = useState<string[]>([]);
  const [limit, setLimit] = useState(prior?.limit??12);
  const [menuLimit, setMenuLimit] = useState(prior?.menuLimit??12);
  useEffect(()=>{
    if(brands) remember?.({query,items:brands.items,more:brands.more,limit,menuLimit});
  },[query,brands,limit,menuLimit,remember]);
  useEffect(() => {
    let active = true;
    catalog ??= get<CatalogFood[]>("/usda-sr-2018.json").then(indexCatalog);
    menus ??= get<Menu>("/menus-2026.json");
    catalog.then(data => { if (active) setIndex(data); }).catch(() => {
      catalog = undefined;
      if (active) setFailures(old => [...old, "Common foods"]);
    });
    menus.then(data => { if (active) setMenu(data); }).catch(() => {
      menus = undefined;
      if (active) setFailures(old => [...old, "Restaurants"]);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if(prior && !offset) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const page = await get<Page>(`/api/brands?q=${encodeURIComponent(query)}&offset=${offset}`, controller.signal);
        if (!controller.signal.aborted) setBrands(old => ({
          items: [...(old?.items ?? []), ...page.items], more: page.more,
        }));
      } catch {
        if (!controller.signal.aborted) setFailures(old => [...old, "Branded foods"]);
      }
    }, offset ? 0 : 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, offset,prior]);

  const results = useMemo(() => index ? searchCatalog(index, query) : [], [index, query]);
  const restaurants = useMemo(() => menu ? menuSearch(menu, query) : [], [menu, query]);
  const restaurantFirst = restaurants.length > 0 && (!results.length ||
    /^(mcdonald|taco bell|burger king|wendy|subway|kfc|popeyes|pizza hut|domino|kentucky fried chicken)/i.test(results[0][1]));
  const restaurantGroup = <Group title="Restaurants" items={restaurants.slice(0, menuLimit)}
    choose={choose} more={restaurants.length > menuLimit} expand={() => setMenuLimit(n => n * 2)} />;
  const pending = (!index && !failures.includes("Common foods")) || (!menu && !failures.includes("Restaurants"))
    || (!brands && !failures.includes("Branded foods"));

  return <div className={styles.catalogGroups}>
    {restaurantFirst && restaurantGroup}
    <Group title={restaurantFirst ? "Older USDA matches" : "Common foods"} items={results.slice(0, limit).map(catalog => ({catalog, food: catalogFacts(catalog)}))}
      choose={choose} more={results.length > limit} expand={() => setLimit(n => n * 2)} />
    {!restaurantFirst && restaurantGroup}
    {brands && <Group title="Branded foods" items={brands.items} choose={choose}
      more={brands.more && !failures.includes("Branded foods")} expand={() => setOffset(brands.items.length)}
      loading={offset === brands.items.length} />}
    {pending && <p className="small muted" role="status">Searching foods…</p>}
    {!pending && !results.length && !restaurants.length && !brands?.items.length && !failures.length &&
      <p className="small muted">No database matches. Try a shorter name.</p>}
    {failures.map(name => <p className="small muted" role="status" key={name}>{name} unavailable. Try again later.</p>)}
  </div>;
}
