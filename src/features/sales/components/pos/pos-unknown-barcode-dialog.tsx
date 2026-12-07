"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { lookupBarcodeOnlineAction } from "@/features/inventory/actions/lookup-barcode-online";
import { createProductFromScanAction } from "@/features/inventory/actions/create-product-from-scan";

export type UnknownBarcodeResult = {
  productId: string;
  name: string;
  barcode: string | null;
  unitPrice: number;
  costPrice: number;
  categoryId: string;
  categoryName: string;
  trackInventory: boolean;
  trackBatch: boolean;
  trackExpiry: boolean;
  serialized: boolean;
  productType: string;
  sku: string | null;
  active: boolean;
};

type Props = {
  open: boolean;
  code: string;
  categories: { id: string; name: string }[];
  onOpenChange: (open: boolean) => void;
  /** After save — parent can inject into POS catalog + cart */
  onCreated: (product: UnknownBarcodeResult) => void;
};

export function PosUnknownBarcodeDialog({
  open,
  code,
  categories,
  onOpenChange,
  onCreated,
}: Props) {
  const [pending, start] = useTransition();
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [sellPrice, setSellPrice] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");

  useEffect(() => {
    if (!open || !code.trim()) return;
    setName("");
    setBrand("");
    setSellPrice("");
    setCostPrice("");
    setCategoryId(categories[0]?.id ?? "");
    setLookupMsg("Searching online…");
    setLookingUp(true);
    let cancelled = false;
    void lookupBarcodeOnlineAction(code).then((r) => {
      if (cancelled) return;
      setLookingUp(false);
      setLookupMsg(r.message);
      if (r.name) setName(r.name);
      if (r.brand) setBrand(r.brand);
    });
    return () => {
      cancelled = true;
    };
  }, [open, code, categories]);

  function save() {
    start(async () => {
      const result = await createProductFromScanAction({
        barcode: code,
        name,
        brand: brand || null,
        costPrice: costPrice.trim() ? Number(costPrice) : null,
        sellingPrice: sellPrice.trim() ? Number(sellPrice) : null,
        categoryId: categoryId || null,
      });
      if (!result.success || !result.productId) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      onCreated({
        productId: result.productId,
        name: result.name!,
        barcode: result.barcode ?? code,
        unitPrice: result.unitPrice ?? 0,
        costPrice: result.costPrice ?? 0,
        categoryId: result.categoryId!,
        categoryName: result.categoryName ?? "General",
        trackInventory: true,
        trackBatch: false,
        trackExpiry: false,
        serialized: false,
        productType: "physical",
        sku: null,
        active: true,
      });
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-4 py-3 text-left">
          <DialogTitle>Product not in catalogue</DialogTitle>
          <DialogDescription>
            Code{" "}
            <span className="font-mono font-medium text-foreground">{code}</span>
            {" — "}
            search online, then add it so the next scan finds it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 p-4">
          <p className="text-xs text-muted-foreground">
            {lookingUp ? "Searching online…" : lookupMsg}
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="unk-name">Product name</Label>
            <Input
              id="unk-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Coca-Cola 500ml"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="unk-brand">Brand (optional)</Label>
            <Input
              id="unk-brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="unk-sell">Sell price</Label>
              <Input
                id="unk-sell"
                type="number"
                inputMode="decimal"
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="unk-cost">Cost (optional)</Label>
              <Input
                id="unk-cost"
                type="number"
                inputMode="decimal"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0"
              />
            </div>
          </div>
          {categories.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="unk-cat">Category</Label>
              <select
                id="unk-cat"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No category yet — we will create <strong>General</strong> for you.
            </p>
          )}

          <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            Stock stays at zero until you{" "}
            <Link
              href="/inventory/stock/receive"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              receive opening stock
            </Link>
            . You can still save the product now and scan later.
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/inventory/products?barcode=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}`}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-background px-2.5 text-sm font-medium hover:bg-muted"
            >
              Full product form
            </Link>
            <Button
              type="button"
              disabled={pending || lookingUp || name.trim().length < 2}
              onClick={save}
            >
              {pending ? "Saving…" : "Save product"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
