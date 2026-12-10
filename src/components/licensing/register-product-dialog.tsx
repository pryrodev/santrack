"use client";

import { useEffect, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Dialog,
  DialogPopup,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useApplyProductRegistration,
  useAttachProductDocument,
  useSubmitProductRegistration,
} from "@/hooks/product-registration";
import { useMyLicenses } from "@/hooks/licensing";
import { useProducts } from "@/hooks/products";
import { getApiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Package,
  FileCheck,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Upload,
  LoaderCircle,
  FlaskConical,
  Plus,
  Trash2,
} from "lucide-react";

const ingredientSchema = z.object({
  name: z.string().trim().min(1, "Ingredient name is required"),
  percentage: z.number().min(0).max(100).optional(),
  purpose: z.string().optional(),
  allergens: z.string().optional(),
});

const storageTypes = ["AMBIENT", "REFRIGERATED", "FROZEN", "OTHER"] as const;
const storageTypeLabels: Record<(typeof storageTypes)[number], string> = {
  AMBIENT: "Ambient",
  REFRIGERATED: "Refrigerated",
  FROZEN: "Frozen",
  OTHER: "Other",
};

const productRegSchema = z.object({
  productId: z.number().positive("Choose a product from your catalogue"),
  productName: z.string().min(2, "Product name is required"),
  brandName: z.string().optional(),
  facilityId: z.number().positive("Choose an approved manufacturing premise"),
  intendedUse: z.string().min(3, "Intended use is required"),
  targetConsumer: z.string().optional(),
  ingredients: z.array(ingredientSchema).min(1, "Add at least one ingredient"),
  packageSizes: z
    .array(
      z.object({
        quantity: z.string().trim().refine(
          (value) => Number.isFinite(Number(value)) && Number(value) > 0,
          "Enter a quantity greater than zero",
        ),
        unit: z.enum(["g", "kg", "ml", "L", "unit"]),
      }),
    )
    .min(1, "Add at least one package size"),
  sampleExpiryDate: z.string().min(1, "Sample expiry date is required"),
  storageType: z
    .enum(["", "AMBIENT", "REFRIGERATED", "FROZEN", "OTHER"])
    .refine((value) => value !== "", "Choose a storage type"),
  storageMinTempC: z.number().optional(),
  storageMaxTempC: z.number().optional(),
  storageInstructions: z.string().trim().min(3, "Enter storage instructions"),
  rsbStandardNumber: z.string().optional(),
})
  .superRefine((value, context) => {
    if (value.storageType === "REFRIGERATED" || value.storageType === "FROZEN") {
      if (value.storageMinTempC === undefined) {
        context.addIssue({
          code: "custom",
          path: ["storageMinTempC"],
          message: "Minimum temperature is required",
        });
      }
      if (value.storageMaxTempC === undefined) {
        context.addIssue({
          code: "custom",
          path: ["storageMaxTempC"],
          message: "Maximum temperature is required",
        });
      }
    }
    if (
      value.storageMinTempC !== undefined &&
      value.storageMaxTempC !== undefined &&
      value.storageMinTempC > value.storageMaxTempC
    ) {
      context.addIssue({
        code: "custom",
        path: ["storageMaxTempC"],
        message: "Maximum must be at least the minimum",
      });
    }
  });

type ProductRegFormInput = z.input<typeof productRegSchema>;
type ProductRegFormValues = z.output<typeof productRegSchema>;

interface RegisterProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const REQUIRED_DOSSIER_DOCS = [
  { type: "CERTIFICATE_OF_ANALYSIS", label: "Laboratory Certificate of Analysis (CoA)" },
  { type: "LABEL_ARTWORK_MOCKUP", label: "Product label and packaging artwork" },
  { type: "MANUFACTURING_PROCESS_FLOWCHART", label: "Manufacturing process flowchart" },
  { type: "PRODUCT_SPECIFICATION_SHEET", label: "Product specification sheet" },
];

export function RegisterProductDialog({
  open,
  onOpenChange,
  onSuccess,
}: RegisterProductDialogProps) {
  const { data: licenses } = useMyLicenses();
  const { data: productsData, isLoading: productsLoading } = useProducts(0, 200);
  const catalogueProducts = productsData?.content ?? [];
  const applyMutation = useApplyProductRegistration();
  const submitMutation = useSubmitProductRegistration();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [createdRegId, setCreatedRegId] = useState<number | null>(null);
  const [selectedPremiseLabel, setSelectedPremiseLabel] = useState("");
  const [uploadingDocs, setUploadingDocs] = useState<Record<string, boolean>>({});
  const [uploadProgress, setUploadProgress] = useState<Record<string, boolean>>({});

  const attachMutation = useAttachProductDocument(createdRegId ?? 0);

  const form = useForm<ProductRegFormInput, undefined, ProductRegFormValues>({
    resolver: zodResolver(productRegSchema),
    defaultValues: {
      productName: "",
      productId: 0,
      brandName: "",
      intendedUse: "",
      targetConsumer: "",
      ingredients: [{ name: "", percentage: undefined, purpose: "", allergens: "" }],
      packageSizes: [{ quantity: "", unit: "ml" }],
      sampleExpiryDate: "",
      storageType: "",
      storageMinTempC: undefined,
      storageMaxTempC: undefined,
      storageInstructions: "",
      rsbStandardNumber: "",
    },
  });

  const ingredientFields = useFieldArray({
    control: form.control,
    name: "ingredients",
  });
  const packageFields = useFieldArray({
    control: form.control,
    name: "packageSizes",
  });
  const storageType = useWatch({ control: form.control, name: "storageType" });
  const selectedProductId = useWatch({ control: form.control, name: "productId" });
  const selectedProduct = catalogueProducts.find(
    (product) => product.id === selectedProductId,
  );

  useEffect(() => {
    if (storageType !== "REFRIGERATED" && storageType !== "FROZEN") {
      form.setValue("storageMinTempC", undefined);
      form.setValue("storageMaxTempC", undefined);
    }
  }, [storageType, form.setValue]);

  // Product registration requires an approved, active premise licence.
  const premiseLicenses =
    licenses?.filter(
      (license) => license.facilityId && license.status === "ACTIVE",
    ) ?? [];

  const handleCreateDraft = async (data: ProductRegFormValues) => {
    try {
      const ingredients = data.ingredients.map((ingredient) => ({
        name: ingredient.name.trim(),
        ...(ingredient.percentage !== undefined
          ? { percentage: ingredient.percentage }
          : {}),
        ...(ingredient.purpose?.trim()
          ? { purpose: ingredient.purpose.trim() }
          : {}),
        ...(ingredient.allergens?.trim()
          ? { allergens: ingredient.allergens.trim() }
          : {}),
      }));

      const netContents = data.packageSizes.map(
        ({ quantity, unit }) => `${quantity.trim()} ${unit}`,
      );
      const temperatureRange =
        data.storageMinTempC !== undefined && data.storageMaxTempC !== undefined
          ? ` (${data.storageMinTempC}–${data.storageMaxTempC} °C)`
          : "";
      const storageTypeLabel =
        storageTypeLabels[data.storageType as (typeof storageTypes)[number]];
      const storageConditions = `${storageTypeLabel}${temperatureRange}: ${data.storageInstructions.trim()}`;

      const reg = await applyMutation.mutateAsync({
        productId: data.productId,
        productName: data.productName,
        brandName: data.brandName || undefined,
        facilityId: data.facilityId,
        intendedUse: data.intendedUse,
        targetConsumer: data.targetConsumer || undefined,
        ingredients,
        netContents,
        sampleExpiryDate: data.sampleExpiryDate,
        storageType: data.storageType as (typeof storageTypes)[number],
        storageMinTempC: data.storageMinTempC,
        storageMaxTempC: data.storageMaxTempC,
        storageInstructions: data.storageInstructions.trim(),
        storageConditions,
        rsbStandardNumber: data.rsbStandardNumber?.trim() || undefined,
      });

      setCreatedRegId(reg.id);
      setStep(3);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to create product registration"));
    }
  };

  const handleFileUpload = async (docType: string, file: File) => {
    if (!createdRegId) return;
    setUploadingDocs((prev) => ({ ...prev, [docType]: true }));
    try {
      await attachMutation.mutateAsync({ documentType: docType, file });
      setUploadProgress((prev) => ({ ...prev, [docType]: true }));
      toast.success(`${docType.replace(/_/g, " ")} uploaded`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to upload ${docType}`));
    } finally {
      setUploadingDocs((prev) => ({ ...prev, [docType]: false }));
    }
  };

  const handleFinalSubmit = async () => {
    if (!createdRegId) return;
    try {
      await submitMutation.mutateAsync(createdRegId);
      toast.success("Product registration application submitted for regulator review.");
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to submit product registration"));
    }
  };

  const allDocsDone = REQUIRED_DOSSIER_DOCS.every((doc) => uploadProgress[doc.type]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogTitle className="flex items-center gap-2 text-lg font-bold">
          <Package className="size-5 text-primary" />
          Product Registration Application / Kwandikisha Igicuruzwa
        </DialogTitle>
        <DialogDescription>
          Submit product details and evidence for regulatory review. Market authorization is granted only after approval.
        </DialogDescription>

        {/* Step Indicator */}
        <div className="flex items-center justify-between border-b pb-3 pt-2 text-xs">
          <span
            className={cn(
              "flex items-center gap-1 font-medium",
              step === 1 ? "text-primary font-bold" : "text-muted-foreground",
            )}
          >
            <Package className="size-3.5" /> 1. Product Identity
          </span>
          <span
            className={cn(
              "flex items-center gap-1 font-medium",
              step === 2 ? "text-primary font-bold" : "text-muted-foreground",
            )}
          >
            <FlaskConical className="size-3.5" /> 2. Product Details
          </span>
          <span
            className={cn(
              "flex items-center gap-1 font-medium",
              step === 3 ? "text-primary font-bold" : "text-muted-foreground",
            )}
          >
            <FileCheck className="size-3.5" /> 3. Supporting Evidence
          </span>
        </div>

        <form onSubmit={form.handleSubmit(handleCreateDraft)} className="space-y-4 pt-2">
          {/* STEP 1: PRODUCT IDENTITY */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    Catalogue Product (Igicuruzwa kiri muri catalogue) <span className="font-bold text-red-500">*</span>
                  </Label>
                  <Select
                    value={selectedProductId > 0 ? String(selectedProductId) : ""}
                    onValueChange={(value) => {
                      const product = catalogueProducts.find((item) => String(item.id) === value);
                      if (!product) return;
                      form.setValue("productId", product.id, { shouldDirty: true, shouldValidate: true });
                      form.setValue("productName", product.name, { shouldDirty: true, shouldValidate: true });
                    }}
                    disabled={productsLoading || catalogueProducts.length === 0}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder={productsLoading ? "Loading products…" : "Select a catalogue product"}>
                        {selectedProduct ? `${selectedProduct.name} · ${selectedProduct.sku}` : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {catalogueProducts.map((product) => (
                        <SelectItem key={product.id} value={String(product.id)}>
                          {product.name} · {product.sku}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <input type="hidden" {...form.register("productName")} />
                  {form.formState.errors.productId && (
                    <p className="text-xs text-destructive">{form.formState.errors.productId.message}</p>
                  )}
                  {catalogueProducts.length === 0 && !productsLoading && (
                    <p className="text-xs text-muted-foreground">Add this product to your catalogue before applying for its registration.</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Brand Name (Izina ry'ikirango)</Label>
                  <Input {...form.register("brandName")} placeholder="e.g. Inyange / Mukamira" className="h-9 text-xs" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  Manufacturing Premise / Site (Aho gikorerwa) <span className="font-bold text-red-500">*</span>
                </Label>
                <Select
                  onValueChange={(val: string | null) => {
                    if (!val) return;
                    const facilityId = parseInt(val, 10);
                    form.setValue("facilityId", facilityId);
                    const selectedPremise = premiseLicenses.find(
                      (license) => license.facilityId === facilityId,
                    );
                    setSelectedPremiseLabel(
                      selectedPremise
                        ? `${selectedPremise.facilityName} (${selectedPremise.licenseNumber})`
                        : "",
                    );
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select licensed premise...">
                      {selectedPremiseLabel}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {premiseLicenses.length === 0 ? (
                      <SelectItem value="no-active-premise" disabled>
                        No approved active premises available
                      </SelectItem>
                    ) : (
                      premiseLicenses.map((lic) => (
                        <SelectItem key={lic.id} value={String(lic.facilityId)}>
                          {lic.facilityName} ({lic.licenseNumber})
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {form.formState.errors.facilityId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.facilityId.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    Intended Use <span className="font-bold text-red-500">*</span>
                  </Label>
                  <Input {...form.register("intendedUse")} placeholder="e.g. Direct human consumption" className="h-9 text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Target Consumer</Label>
                  <Input {...form.register("targetConsumer")} placeholder="e.g. General population" className="h-9 text-xs" />
                </div>
              </div>

              <div className="flex justify-end pt-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    const ok = await form.trigger([
                      "productId",
                      "productName",
                      "intendedUse",
                      "facilityId",
                    ]);
                    if (ok) setStep(2);
                  }}
                >
                  Next: Product Details <ArrowRight className="ml-1.5 size-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: PRODUCT DETAILS */}
          {step === 2 && (
            <div className="space-y-4">
              <section className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Label className="text-xs font-medium">
                      Ingredients & composition (Ibiyigize) <span className="font-bold text-danger">*</span>
                    </Label>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Add ingredients separately. Percentages are optional; if entered, they should describe the finished product.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 text-xs"
                    onClick={() => ingredientFields.append({ name: "", purpose: "", allergens: "" })}
                  >
                    <Plus className="mr-1 size-3.5" /> Add ingredient
                  </Button>
                </div>
                <div className="space-y-2">
                  {ingredientFields.fields.map((field, index) => (
                    <div key={field.id} className="grid grid-cols-1 gap-2 rounded-md bg-muted/30 p-2 sm:grid-cols-12">
                      <div className="space-y-1 sm:col-span-4">
                        <Label className="text-[11px]">Ingredient *</Label>
                        <Input
                          {...form.register(`ingredients.${index}.name`)}
                          placeholder="e.g. Whole milk"
                          className="h-8 text-xs"
                        />
                        {form.formState.errors.ingredients?.[index]?.name && (
                          <p className="text-[11px] text-destructive">{form.formState.errors.ingredients[index]?.name?.message}</p>
                        )}
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-[11px]">Formula (%)</Label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          {...form.register(`ingredients.${index}.percentage`, {
                            setValueAs: (value) => value === "" ? undefined : Number(value),
                          })}
                          placeholder="Optional"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <Label className="text-[11px]">Allergen(s), if present</Label>
                        <Input
                          {...form.register(`ingredients.${index}.allergens`)}
                          placeholder="e.g. milk"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-3">
                        <Label className="text-[11px]">Purpose, if applicable</Label>
                        <Input
                          {...form.register(`ingredients.${index}.purpose`)}
                          placeholder="e.g. starter culture"
                          className="h-8 text-xs"
                        />
                      </div>
                      {ingredientFields.fields.length > 1 && (
                        <div className="flex justify-end sm:col-span-12">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-muted-foreground"
                            onClick={() => ingredientFields.remove(index)}
                            aria-label={`Remove ingredient ${index + 1}`}
                          >
                            <Trash2 className="size-3.5" /> Remove
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <section className="space-y-2 rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <Label className="text-xs font-medium">Package sizes / net contents *</Label>
                      <p className="mt-1 text-[11px] text-muted-foreground">Add each size sold separately.</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 shrink-0 text-xs"
                      onClick={() => packageFields.append({ quantity: "", unit: "ml" })}
                      aria-label="Add package size"
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {packageFields.fields.map((field, index) => (
                      <div key={field.id} className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <Input
                            type="number"
                            min="0.01"
                            step="any"
                            {...form.register(`packageSizes.${index}.quantity`)}
                            placeholder="e.g. 500"
                            aria-label={`Package size ${index + 1}`}
                            className="h-8 text-xs"
                          />
                          {form.formState.errors.packageSizes?.[index]?.quantity && (
                            <p className="mt-1 text-[11px] text-destructive">{form.formState.errors.packageSizes[index]?.quantity?.message}</p>
                          )}
                        </div>
                        <select
                          {...form.register(`packageSizes.${index}.unit`)}
                          aria-label={`Unit for package size ${index + 1}`}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
                        >
                          <option value="ml">ml</option>
                          <option value="L">L</option>
                          <option value="g">g</option>
                          <option value="kg">kg</option>
                          <option value="unit">unit</option>
                        </select>
                        {packageFields.fields.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0 text-muted-foreground"
                            onClick={() => packageFields.remove(index)}
                            aria-label={`Remove package size ${index + 1}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <div className="space-y-1.5 rounded-lg border border-border p-3">
                  <Label htmlFor="product-sample-expiry" className="text-xs font-medium">
                    Expiry date shown on product sample *
                  </Label>
                  <Input
                    id="product-sample-expiry"
                    type="date"
                    {...form.register("sampleExpiryDate")}
                    className="h-9 text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Enter the date printed on the representative sample. Production batches record their own expiry dates.
                  </p>
                  {form.formState.errors.sampleExpiryDate && (
                    <p className="text-xs text-destructive">{form.formState.errors.sampleExpiryDate.message}</p>
                  )}
                </div>
              </div>

              <section className="space-y-2 rounded-lg border border-border p-3">
                <div>
                  <Label className="text-xs font-medium">Storage requirements *</Label>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Choose the storage type for this product. No storage condition is pre-filled.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    {...form.register("storageType")}
                    className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
                  >
                    <option value="" disabled>Select storage type</option>
                    {storageTypes.map((type) => (
                      <option key={type} value={type}>{storageTypeLabels[type]}</option>
                    ))}
                  </select>
                  {(storageType === "REFRIGERATED" || storageType === "FROZEN") && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Input
                          type="number"
                          step="0.1"
                          {...form.register("storageMinTempC", {
                            setValueAs: (value) => value === "" ? undefined : Number(value),
                          })}
                          placeholder="Minimum °C"
                          aria-label="Minimum storage temperature in Celsius"
                          className="h-9 text-xs"
                        />
                        {form.formState.errors.storageMinTempC && (
                          <p className="mt-1 text-[11px] text-destructive">{form.formState.errors.storageMinTempC.message}</p>
                        )}
                      </div>
                      <div>
                        <Input
                          type="number"
                          step="0.1"
                          {...form.register("storageMaxTempC", {
                            setValueAs: (value) => value === "" ? undefined : Number(value),
                          })}
                          placeholder="Maximum °C"
                          aria-label="Maximum storage temperature in Celsius"
                          className="h-9 text-xs"
                        />
                        {form.formState.errors.storageMaxTempC && (
                          <p className="mt-1 text-[11px] text-destructive">{form.formState.errors.storageMaxTempC.message}</p>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <Input
                      {...form.register("storageInstructions")}
                      placeholder="Handling instructions, e.g. keep refrigerated after opening"
                      className="h-9 text-xs"
                    />
                    {form.formState.errors.storageInstructions && (
                      <p className="mt-1 text-[11px] text-destructive">{form.formState.errors.storageInstructions.message}</p>
                    )}
                  </div>
                </div>
                {form.formState.errors.storageType && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.storageType.message}
                  </p>
                )}
              </section>

              <section className="space-y-2 rounded-lg border border-border p-3">
                <div>
                  <Label className="text-xs font-medium">Applicable standard reference(s)</Label>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Enter standard reference codes only. Do not upload standards; the regulator confirms applicability.
                  </p>
                </div>
                <Input
                  {...form.register("rsbStandardNumber")}
                  placeholder="Standard number(s), if known"
                  className="h-9 text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Find current references in the {" "}
                  <a href="https://portal.rsb.gov.rw/webstore.php" target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">RSB Standards Catalogue</a>
                  {" "}or the {" "}
                  <a href="https://www.eac.int/documents/type/catalogue" target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">East African Standards Catalogue</a>.
                </p>
              </section>

              <div className="flex justify-between pt-3">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  <ArrowLeft className="mr-1.5 size-4" /> Back
                </Button>
                <Button type="submit" disabled={applyMutation.isPending}>
                  {applyMutation.isPending ? (
                    <>
                      <LoaderCircle className="mr-1.5 size-4 animate-spin" /> Creating Draft...
                    </>
                  ) : (
                    <>
                      Create Product Application <ArrowRight className="ml-1.5 size-4" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: SUPPORTING EVIDENCE */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-foreground">
                <strong>Application draft created.</strong> Upload the required evidence files below. Standard references are entered in the previous step; do not upload copies of standards.
              </div>

              <div className="space-y-2.5">
                {REQUIRED_DOSSIER_DOCS.map((doc) => {
                  const isDone = uploadProgress[doc.type];
                  const isUploading = uploadingDocs[doc.type];
                  return (
                    <div
                      key={doc.type}
                      className="flex items-center justify-between rounded-lg border p-2.5 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-medium text-foreground truncate">{doc.label}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {isDone ? "✓ Uploaded" : "PDF, JPG, PNG, or WEBP"}
                        </p>
                      </div>

                      <div className="shrink-0">
                        {isUploading ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary" role="status" aria-live="polite">
                            <LoaderCircle className="size-3.5 animate-spin" /> Uploading…
                          </span>
                        ) : isDone ? (
                          <span className="flex items-center gap-1 text-emerald-600 font-medium">
                            <CheckCircle2 className="size-4" /> Attached
                          </span>
                        ) : (
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded bg-secondary text-secondary-foreground text-xs font-medium hover:bg-secondary/80">
                            <Upload className="size-3" /> Upload
                            <input
                              type="file"
                              className="hidden"
                              accept=".pdf,.png,.jpg,.jpeg,.webp"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleFileUpload(doc.type, file);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Save as Draft
                </Button>
                <Button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={!allDocsDone || submitMutation.isPending}
                >
                  {submitMutation.isPending ? (
                    <>
                      <LoaderCircle className="mr-1.5 size-4 animate-spin" /> Submitting...
                    </>
                  ) : (
                    <>
                      Submit application for regulator review
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </form>
      </DialogPopup>
    </Dialog>
  );
}
