"use server";

import { revalidatePath } from "next/cache";
import { eq, or, and, isNull } from "drizzle-orm";

import { db } from "@/db";
import { categories } from "@/db/schema/inventory/categories";
import { units } from "@/db/schema/settings/units";
import { requireAuthorizedUser } from "@/lib/auth/authorize";
import { productService } from "../services/products.service";
import { ensureFinanceDefaults } from "@/features/finance/services/finance.service";
import { priceListRepository } from "@/repositories/inventory/price-lists.repository";
import { productPriceService } from "../services/product-prices.service";

export type CreateFromScanInput = {
  barcode: string;
  name: string;
  brand?: string | null;
  costPrice?: number | null;
  sellingPrice?: number | null;
  categoryId?: string | null;
};

/**
 * Minimal product create from POS when a scan finds no catalogue match.
 * Creates a General category if the shop has none yet.
 */
export async function createProductFromScanAction(input: CreateFromScanInput) {
  const user = await requireAuthorizedUser("products.create");
  const barcode = input.barcode.trim();
  const name = input.name.trim();
  if (!barcode) {
    return { success: false as const, message: "Barcode is required.", productId: null };
  }
  if (!name || name.length < 2) {
    return { success: false as const, message: "Enter a product name.", productId: null };
  }

  try {
    let categoryId = input.categoryId?.trim() || null;
    if (!categoryId) {
      const existing = await db.query.categories.findFirst({
        where: eq(categories.businessId, user.businessId),
        columns: { id: true },
      });
      if (existing) categoryId = existing.id;
      else {
        const [created] = await db
          .insert(categories)
          .values({
            businessId: user.businessId,
            name: "General",
            active: true,
          })
          .returning({ id: categories.id });
        categoryId = created.id;
      }
    }

    let stockUnitId: string | null = null;
    const unitRow = await db.query.units.findFirst({
      where: or(
        and(eq(units.businessId, user.businessId), eq(units.active, true)),
        and(isNull(units.businessId), eq(units.active, true)),
      ),
      columns: { id: true },
    });
    if (unitRow) stockUnitId = unitRow.id;

    const product = await productService.createProduct({
      businessId: user.businessId,
      productType: "physical",
      categoryId,
      supplierId: null,
      manufacturerId: null,
      drugCategoryId: null,
      dosageFormId: null,
      drugStrengthId: null,
      prescriptionTypeId: null,
      purchaseUnitId: stockUnitId,
      salesUnitId: stockUnitId,
      stockUnitId,
      incomeAccountId: null,
      expenseAccountId: null,
      inventoryAccountId: null,
      taxRateId: null,
      name,
      genericName: null,
      productBrand: input.brand?.trim() || null,
      description: null,
      sku: null,
      barcode,
      packSize: null,
      costPrice: input.costPrice ?? null,
      trackInventory: true,
      trackBatch: false,
      trackExpiry: false,
      serialized: false,
      isControlled: false,
      supplyChannel: "private",
      allowNegativeStock: false,
      minimumStock: 0,
      reorderLevel: 0,
      active: true,
    });

    const sellingPrice = input.sellingPrice;
    if (
      sellingPrice != null &&
      !Number.isNaN(sellingPrice) &&
      sellingPrice > 0
    ) {
      await ensureFinanceDefaults(user.businessId);
      const defaultList = await priceListRepository.findDefault(user.businessId);
      if (defaultList) {
        await productPriceService
          .createProductPrice({
            businessId: user.businessId,
            productId: product.id,
            priceListId: defaultList.id,
            price: sellingPrice.toFixed(2),
            minimumQuantity: "1",
            active: true,
          })
          .catch(() => null);
      }
    }

    revalidatePath("/sales/pos");
    revalidatePath("/inventory/products");

    return {
      success: true as const,
      message:
        "Product saved to your catalogue. Receive stock later when quantity is on the shelf — then scan again to sell.",
      productId: product.id,
      name: product.name,
      barcode: product.barcode as string | null,
      unitPrice: sellingPrice && sellingPrice > 0 ? sellingPrice : Number(product.costPrice ?? 0),
      costPrice: Number(product.costPrice ?? 0),
      categoryId,
      categoryName: "General",
      trackInventory: true,
      trackBatch: false,
      trackExpiry: false,
      serialized: false,
      productType: "physical" as const,
      sku: null as string | null,
      active: true,
    };
  } catch (e) {
    return {
      success: false as const,
      message: e instanceof Error ? e.message : "Could not save product.",
      productId: null,
    };
  }
}
