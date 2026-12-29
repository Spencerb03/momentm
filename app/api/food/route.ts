import { extraFacts } from "@/lib/nutrition";

// Only the barcode goes to Open Food Facts. Decode images on the device.
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code") ?? "";
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) {
    return Response.json({ error: "Check the barcode digits." }, { status: 400 });
  }
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v3/product/${code}?fields=product_name,serving_size,nutriments`,
      {
        headers: { "User-Agent": "MOMENTM/1.0 (https://momentm-ten.vercel.app)" },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (response.status === 404) return Response.json(null, { status: 404 });
    if (!response.ok) throw new Error();
    const { product } = await response.json();
    if (!product) return Response.json(null, { status: 404 });
    const facts = product.nutriments ?? {};
    const keys = ["energy-kcal", "proteins", "carbohydrates", "fat"];
    const perServing = product.serving_size && keys.every(k => Number.isFinite(facts[k + "_serving"]));
    const amount = (k: string, scale = 1) => {
      const n = facts[k + (perServing ? "_serving" : "_100g")];
      return Number.isFinite(n) && n >= 0 ? Math.round(n * scale * 100) / 100 : null;
    };
    const [calories, protein, carbs, fat] = keys.map(k => amount(k));
    // Open Food Facts normalizes these nutrients to grams, including sodium.
    const extras = Object.fromEntries(extraFacts.map(({ key, source, unit }) =>
      [key, amount(source, unit === "mg" ? 1000 : 1)]
    ));
    return Response.json({
      name: product.product_name ?? "",
      serving: perServing ? product.serving_size : "100 g / 100 ml",
      calories, protein, carbs, fat, ...extras,
    }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch {
    return Response.json(null, { status: 502 });
  }
}
