"use server";

/**
 * External barcode / GTIN lookup for unknown POS scans.
 * Uses Open Food Facts (free, no API key). Best for packaged retail food/FMCG;
 * medicines and hardware often return empty — user can still type a name.
 */
export type OnlineBarcodeLookup = {
  found: boolean;
  name: string | null;
  brand: string | null;
  quantity: string | null;
  imageUrl: string | null;
  source: "openfoodfacts" | null;
  message: string;
};

export async function lookupBarcodeOnlineAction(
  code: string,
): Promise<OnlineBarcodeLookup> {
  const trimmed = code.trim().replace(/\s+/g, "");
  if (!trimmed || trimmed.length < 6) {
    return {
      found: false,
      name: null,
      brand: null,
      quantity: null,
      imageUrl: null,
      source: null,
      message: "Code is too short to look up online.",
    };
  }

  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(trimmed)}.json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "GetAxePOS/1.0 (kenya; barcode-assist)" },
      next: { revalidate: 86400 },
    });
    if (!res.ok) {
      return {
        found: false,
        name: null,
        brand: null,
        quantity: null,
        imageUrl: null,
        source: null,
        message: "Online catalogue did not return a match.",
      };
    }
    const data = (await res.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        product_name_en?: string;
        generic_name?: string;
        brands?: string;
        quantity?: string;
        image_front_small_url?: string;
        image_url?: string;
      };
    };
    if (data.status !== 1 || !data.product) {
      return {
        found: false,
        name: null,
        brand: null,
        quantity: null,
        imageUrl: null,
        source: null,
        message:
          "No match in the public product database. Type the name and save — common for local brands, medicines and hardware.",
      };
    }
    const p = data.product;
    const name =
      p.product_name?.trim() ||
      p.product_name_en?.trim() ||
      p.generic_name?.trim() ||
      null;
    return {
      found: Boolean(name),
      name,
      brand: p.brands?.trim() || null,
      quantity: p.quantity?.trim() || null,
      imageUrl: p.image_front_small_url || p.image_url || null,
      source: "openfoodfacts",
      message: name
        ? "Found online — confirm name and price, then save to your catalogue."
        : "Online record had no name. Enter the product name yourself.",
    };
  } catch {
    return {
      found: false,
      name: null,
      brand: null,
      quantity: null,
      imageUrl: null,
      source: null,
      message: "Could not reach the online catalogue. You can still add the product manually.",
    };
  }
}
