"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCreateBrand } from "@/hooks/products";
import type { Brand } from "@/services/product.service";

export function CreateBrandDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (brand: Brand) => void;
}) {
  const [name, setName] = useState("");
  const createBrand = useCreateBrand();

  useEffect(() => {
    if (open) setName("");
  }, [open]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) return;

    try {
      const brand = await createBrand.mutateAsync(trimmedName);
      onCreated(brand);
      onOpenChange(false);
    } catch {
      // The mutation hook displays the API error in a toast.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Tag className="size-4" />
          </div>
          <div>
            <DialogTitle>Add a brand</DialogTitle>
            <DialogDescription className="mt-1">
              Add the brand as it appears on the product packaging.
            </DialogDescription>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-product-brand" className="text-sm font-medium">
              Brand name
            </label>
            <Input
              id="new-product-brand"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Inyange"
              maxLength={100}
            />
          </div>
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createBrand.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={name.trim().length < 2 || createBrand.isPending}>
              {createBrand.isPending && (
                <LoaderCircle className="mr-2 size-4 animate-spin" />
              )}
              Add brand
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
