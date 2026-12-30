import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { brandSearch } from "@/lib/productSearch";

let catalog: Promise<string[]> | undefined;
async function load() {
  const compressed = await readFile(join(process.cwd(), "data/brands-2026.tsv.gz"));
  return (await promisify(gunzip)(compressed)).toString("utf8").trimEnd().split("\n");
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  const offset = Number(params.get("offset") ?? 0);
  if (query.length < 2 || query.length > 100 || !/[a-z]/i.test(query) ||
      !Number.isSafeInteger(offset) || offset < 0) {
    return Response.json({ error: "Invalid food search" }, { status: 400 });
  }
  try {
    catalog ??= load();
    return Response.json(brandSearch(await catalog, query, offset, Math.min(192, Math.max(12, offset))),
      { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch {
    catalog = undefined;
    return Response.json({ error: "Branded foods unavailable" }, { status: 503 });
  }
}
