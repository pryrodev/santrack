"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const BASE_UNIT_OPTIONS = [
  "Each", "Piece", "Bottle", "Can", "Jar", "Bag", "Sachet", "Kilogram",
  "Gram", "Litre", "Millilitre", "Metre", "Pair", "Roll",
];

export const PACK_UNIT_OPTIONS = [
  "Pack", "Box", "Carton", "Case", "Crate", "Sack", "Tray", "Bundle", "Pallet",
];

export function mergeUnitOptions(
  defaults: string[],
  savedUnits: Array<string | null | undefined>,
): string[] {
  const options = new Map<string, string>();
  for (const unit of [...defaults, ...savedUnits]) {
    const value = unit?.trim();
    if (value && !options.has(value.toLocaleLowerCase())) {
      options.set(value.toLocaleLowerCase(), value);
    }
  }
  return [...options.values()];
}

export function UnitPicker({
  value,
  onChange,
  options,
  id,
  placeholder,
  dialogTitle,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
  options: string[];
  id?: string;
  placeholder: string;
  dialogTitle: string;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [newUnit, setNewUnit] = useState("");
  const addValue = "__add_new_unit__";

  const saveUnit = () => {
    const unit = newUnit.trim();
    if (!unit) return;
    const existing = options.find(
      (option) => option.toLocaleLowerCase() === unit.toLocaleLowerCase(),
    );
    onChange(existing ?? unit);
    setNewUnit("");
    setAddOpen(false);
  };

  return (
    <>
      <Select
        value={value || undefined}
        onValueChange={(nextValue) => {
          if (nextValue === addValue) {
            setAddOpen(true);
            return;
          }
          if (nextValue !== null) onChange(nextValue);
        }}
      >
        <SelectTrigger id={id} className="h-10 w-full">
          <SelectValue placeholder={placeholder}>{value || undefined}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((unit) => (
            <SelectItem key={unit} value={unit}>{unit}</SelectItem>
          ))}
          <SelectItem value={addValue}>
            <span className="inline-flex items-center gap-2 text-primary">
              <Plus className="size-3.5" /> Add a new unit…
            </span>
          </SelectItem>
        </SelectContent>
      </Select>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogPopup className="max-w-sm">
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription className="mt-1">
            Use the unit for this product. It will be available on this product after you save.
          </DialogDescription>
          <div className="mt-4 space-y-3">
            <Input
              autoFocus
              value={newUnit}
              onChange={(event) => setNewUnit(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  saveUnit();
                }
              }}
              placeholder="e.g. Bucket"
              maxLength={30}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={saveUnit} disabled={!newUnit.trim()}>
                Use this unit
              </Button>
            </div>
          </div>
        </DialogPopup>
      </Dialog>
    </>
  );
}
