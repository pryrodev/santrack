"use client";

import { useState } from "react";
import { type ColumnDef } from "@tanstack/react-table";
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  Package,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type TableFeatures } from "@/components/ui/data-table";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  productStatusColor,
  productStatusLabel,
  useDecideProductRegistration,
  useProductRegistrationDetail,
  useProductRegistrationQueue,
  useStartProductReview,
} from "@/hooks/product-registration";
import {
  getApiErrorMessage,
  type ProductRegistration,
  type ProductRegistrationDocument,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { productRegistrationService } from "@/services/product-registration.service";

type DecisionType = "APPROVE" | "REQUEST_CHANGES" | "REJECT";

export function ProductRegistrationQueue({ showHeader = true }: { showHeader?: boolean }) {
  const { data: queue = [], isLoading } = useProductRegistrationQueue();
  const [selected, setSelected] = useState<ProductRegistration | null>(null);

  const columns: ColumnDef<TableFeatures, ProductRegistration>[] = [
    {
      accessorKey: "productName",
      header: "Product",
      cell: ({ row }) => (
        <div>
          <p className="text-sm font-medium">{row.original.productName}</p>
          {row.original.brandName && (
            <p className="text-xs text-muted-foreground">{row.original.brandName}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "registrationNumber",
      header: "Reg. no.",
      cell: ({ row }) => (
        <span className="font-mono text-sm">{row.getValue("registrationNumber")}</span>
      ),
    },
    {
      id: "applicant",
      header: "Applicant",
      cell: ({ row }) => (
        <span className="text-sm">
          {row.original.organizationName ?? row.original.organization?.name ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant="outline" className={productStatusColor(row.original.status)}>
          {productStatusLabel(row.original.status)}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => setSelected(row.original)}
        >
          <Eye className="size-3" />
          <span className="ml-1">Review</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {showHeader ? (
        <div className="flex items-center gap-2">
          <Package className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Product registrations</h2>
          <Badge variant="outline" className="ml-auto">
            {queue.length} pending
          </Badge>
        </div>
      ) : null}
      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <LoaderCircle className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : queue.length > 0 ? (
            <DataTable
              columns={columns}
              data={queue}
              filterPlaceholder="Search by product…"
              filterColumn="productName"
              pageSize={10}
              noBorder
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
                <Package className="size-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">Queue empty</p>
              <p className="mt-1 text-xs text-muted-foreground">
                No product registrations are currently awaiting review.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {selected && (
        <ProductReviewDialog registration={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

function ProductReviewDialog({
  registration,
  onClose,
}: {
  registration: ProductRegistration;
  onClose: () => void;
}) {
  const {
    data: detail,
    isLoading: detailLoading,
    error: detailError,
  } = useProductRegistrationDetail(registration.id);
  const startReview = useStartProductReview();
  const decide = useDecideProductRegistration();
  const [decision, setDecision] = useState<DecisionType | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const current = detail?.registration ?? registration;
  const status = startReview.isSuccess ? "UNDER_REVIEW" : current.status;
  const isUnderReview = status === "UNDER_REVIEW";
  const reasonRequired = decision === "REJECT" || decision === "REQUEST_CHANGES";

  const handleStart = async () => {
    setError(null);
    try {
      await startReview.mutateAsync(registration.id);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDownload = async (document: ProductRegistrationDocument) => {
    try {
      const blob = await productRegistrationService.downloadDocument(document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(getApiErrorMessage(err, `Could not download ${document.filename}`));
    }
  };

  const handleDecide = async () => {
    if (!decision) return;
    if (reasonRequired && !reason.trim()) return;
    setError(null);
    try {
      await decide.mutateAsync({
        id: registration.id,
        decision: { decision, reason: reason.trim() || undefined },
      });
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">{current.productName}</h2>
            <p className="text-sm text-muted-foreground">
              {registration.registrationNumber}
              {(registration.organizationName ?? registration.organization?.name)
                ? ` · ${registration.organizationName ?? registration.organization?.name}`
                : ""}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="outline" className={productStatusColor(status)}>
              {productStatusLabel(status)}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Submitted {new Date(current.createdAt).toLocaleString()}
            </span>
          </div>
          {current.statusReason && (
            <div className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
              <span className="font-medium">Notes:</span> {current.statusReason}
            </div>
          )}

          {detailLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <LoaderCircle className="mr-2 size-4 animate-spin" /> Loading application details…
            </div>
          ) : detailError ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              Could not load full application details: {getApiErrorMessage(detailError)}
            </div>
          ) : (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Product and applicant details</h3>
                <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
                  <ProductDetailField label="Applicant">
                    {current.organizationName ?? current.organization?.name}
                  </ProductDetailField>
                  <ProductDetailField label="Manufacturing premise">
                    {current.facility?.name}
                  </ProductDetailField>
                  <ProductDetailField label="Product category">
                    {current.category?.name}
                  </ProductDetailField>
                  <ProductDetailField label="Brand">{current.brandName}</ProductDetailField>
                  <ProductDetailField label="Intended use">{current.intendedUse}</ProductDetailField>
                  <ProductDetailField label="Target consumers">
                    {current.targetConsumer}
                  </ProductDetailField>
                  <ProductDetailField label="Package sizes / net contents">
                    {current.netContents?.join(", ")}
                  </ProductDetailField>
                  <ProductDetailField label="Shelf life">
                    {current.shelfLifeMonths ? `${current.shelfLifeMonths} months` : null}
                  </ProductDetailField>
                  <ProductDetailField label="Sample expiry date">
                    {current.sampleExpiryDate
                      ? new Date(current.sampleExpiryDate).toLocaleDateString()
                      : null}
                  </ProductDetailField>
                  <ProductDetailField label="Standard reference">
                    {current.rsbStandardNumber}
                  </ProductDetailField>
                  <ProductDetailField label="Storage type">
                    {current.storageType?.toLowerCase().replaceAll("_", " ")}
                  </ProductDetailField>
                  <ProductDetailField label="Temperature range">
                    {current.storageMinTempC != null || current.storageMaxTempC != null
                      ? `${current.storageMinTempC ?? "—"}°C to ${current.storageMaxTempC ?? "—"}°C`
                      : null}
                  </ProductDetailField>
                  <ProductDetailField label="Storage conditions">
                    {current.storageConditions}
                  </ProductDetailField>
                  <ProductDetailField label="Storage instructions">
                    {current.storageInstructions}
                  </ProductDetailField>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Ingredients and composition</h3>
                {current.ingredients?.length ? (
                  <div className="divide-y rounded-lg border">
                    {current.ingredients.map((ingredient, index) => (
                      <div key={`${ingredient.name}-${index}`} className="flex justify-between gap-3 p-3">
                        <div>
                          <p className="text-sm font-medium">{ingredient.name}</p>
                          {ingredient.purpose && <p className="text-xs text-muted-foreground">Purpose: {ingredient.purpose}</p>}
                          {ingredient.allergens && <p className="text-xs text-muted-foreground">Allergens: {ingredient.allergens}</p>}
                        </div>
                        {ingredient.percentage != null && <span className="text-sm">{ingredient.percentage}%</span>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border p-3 text-sm text-muted-foreground">
                    No ingredient composition was provided.
                  </p>
                )}
              </section>

              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Uploaded supporting documents</h3>
                  <Badge variant="secondary">{detail?.documents.length ?? 0}</Badge>
                </div>
                {detail?.documents.length ? (
                  <div className="divide-y rounded-lg border">
                    {detail.documents.map((document) => (
                      <div key={document.id} className="flex items-center justify-between gap-3 p-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="size-4 shrink-0 text-primary" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{document.filename}</p>
                            <p className="text-xs text-muted-foreground">
                              {document.documentType.replaceAll("_", " ")} · {formatFileSize(document.sizeBytes)} · {new Date(document.uploadedAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => void handleDownload(document)}>
                          <Download className="mr-1.5 size-4" /> Download
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                    No supporting documents are attached to this application.
                  </p>
                )}
              </section>
            </>
          )}

          {!isUnderReview ? (
            <Button onClick={handleStart} disabled={startReview.isPending} className="w-full">
              {startReview.isPending ? (
                <LoaderCircle className="mr-2 size-4 animate-spin" />
              ) : null}
              Start review
            </Button>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Button
                  variant={decision === "APPROVE" ? "default" : "outline"}
                  onClick={() => setDecision("APPROVE")}
                  className={cn("flex-1", decision === "APPROVE" && "bg-success hover:bg-success/90")}
                >
                  <CheckCircle2 className="mr-1.5 size-4" />
                  Approve
                </Button>
                <Button
                  variant={decision === "REQUEST_CHANGES" ? "default" : "outline"}
                  onClick={() => setDecision("REQUEST_CHANGES")}
                  className={cn(
                    "flex-1",
                    decision === "REQUEST_CHANGES" &&
                      "border-transparent bg-warning text-white hover:bg-warning/90",
                  )}
                >
                  Changes
                </Button>
                <Button
                  variant={decision === "REJECT" ? "destructive" : "outline"}
                  onClick={() => setDecision("REJECT")}
                  className="flex-1"
                >
                  <X className="mr-1.5 size-4" />
                  Reject
                </Button>
              </div>

              {reasonRequired && (
                <div className="space-y-1.5">
                  <Label htmlFor="product-decision-reason" className="text-xs">
                    {decision === "REQUEST_CHANGES"
                      ? "What should the applicant change? *"
                      : "Rejection reason *"}
                  </Label>
                  <Textarea
                    id="product-decision-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="What needs to be corrected..."
                    className="min-h-[80px] text-sm"
                  />
                </div>
              )}

              {decision && (
                <Button
                  onClick={handleDecide}
                  disabled={decide.isPending || (reasonRequired && !reason.trim())}
                  variant={decision === "REJECT" ? "destructive" : "default"}
                  className={cn(
                    "w-full",
                    decision === "REQUEST_CHANGES" && "bg-warning text-white hover:bg-warning/90",
                  )}
                >
                  {decide.isPending ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : null}
                  {decision === "APPROVE"
                    ? "Approve product"
                    : decision === "REQUEST_CHANGES"
                      ? "Send changes request"
                      : "Reject application"}
                </Button>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-danger">{error}</div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProductDetailField({
  label,
  children,
}: {
  label: string;
  children: string | number | null | undefined;
}) {
  if (children == null || children === "") return null;
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap break-words text-sm font-medium">{children}</p>
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
