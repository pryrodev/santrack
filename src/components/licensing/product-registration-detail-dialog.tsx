"use client";

import { useState } from "react";
import { Download, FileText, LoaderCircle, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProductRegistrationDetail, productStatusColor, productStatusLabel } from "@/hooks/product-registration";
import {
  getApiErrorMessage,
  type ProductRegistration,
  type ProductRegistrationDocument,
} from "@/lib/api";
import { productRegistrationService } from "@/services/product-registration.service";

export function ProductRegistrationDetailDialog({
  registration,
  open,
  onOpenChange,
}: {
  registration: ProductRegistration;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, isLoading, error } = useProductRegistrationDetail(registration.id);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const current = data?.registration ?? registration;

  const downloadDocument = async (document: ProductRegistrationDocument) => {
    setDownloadError(null);
    try {
      const blob = await productRegistrationService.downloadDocument(document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadFailure) {
      setDownloadError(
        getApiErrorMessage(downloadFailure, `Could not download ${document.filename}`),
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <DialogTitle className="truncate">{current.productName}</DialogTitle>
            <DialogDescription className="mt-1">
              {current.registrationNumber}
              {current.brandName ? ` · ${current.brandName}` : ""}
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close product registration details"
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4" />
          </Button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            <LoaderCircle className="mr-2 size-4 animate-spin" /> Loading application…
          </div>
        ) : error ? (
          <p role="alert" className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Could not load product registration: {getApiErrorMessage(error)}
          </p>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 p-3">
              <Badge variant="outline" className={productStatusColor(current.status)}>
                {productStatusLabel(current.status)}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Submitted {new Date(current.createdAt).toLocaleString()}
              </span>
            </div>

            {current.statusReason && (
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                <p className="text-xs font-semibold">Regulator notes</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                  {current.statusReason}
                </p>
              </div>
            )}

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Product and manufacturing details</h3>
              <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
                <DetailItem label="Manufacturing premise">{current.facility?.name}</DetailItem>
                <DetailItem label="Product category">{current.category?.name}</DetailItem>
                <DetailItem label="Intended use">{current.intendedUse}</DetailItem>
                <DetailItem label="Target consumers">{current.targetConsumer}</DetailItem>
                <DetailItem label="Package sizes / net contents">
                  {current.netContents?.join(", ")}
                </DetailItem>
                <DetailItem label="Shelf life">
                  {current.shelfLifeMonths ? `${current.shelfLifeMonths} months` : null}
                </DetailItem>
                <DetailItem label="Sample expiry date">
                  {current.sampleExpiryDate
                    ? new Date(current.sampleExpiryDate).toLocaleDateString()
                    : null}
                </DetailItem>
                <DetailItem label="Standard reference">{current.rsbStandardNumber}</DetailItem>
                <DetailItem label="Storage type">
                  {current.storageType?.toLowerCase().replaceAll("_", " ")}
                </DetailItem>
                <DetailItem label="Temperature range">
                  {current.storageMinTempC != null || current.storageMaxTempC != null
                    ? `${current.storageMinTempC ?? "—"}°C to ${current.storageMaxTempC ?? "—"}°C`
                    : null}
                </DetailItem>
                <DetailItem label="Storage conditions">{current.storageConditions}</DetailItem>
                <DetailItem label="Storage instructions">{current.storageInstructions}</DetailItem>
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Ingredients and composition</h3>
              {current.ingredients?.length ? (
                <div className="divide-y rounded-lg border">
                  {current.ingredients.map((ingredient, index) => (
                    <div
                      key={`${ingredient.name}-${index}`}
                      className="flex justify-between gap-4 p-3"
                    >
                      <div>
                        <p className="text-sm font-medium">{ingredient.name}</p>
                        {ingredient.purpose && (
                          <p className="text-xs text-muted-foreground">
                            Purpose: {ingredient.purpose}
                          </p>
                        )}
                        {ingredient.allergens && (
                          <p className="text-xs text-muted-foreground">
                            Allergens: {ingredient.allergens}
                          </p>
                        )}
                      </div>
                      {ingredient.percentage != null && (
                        <span className="text-sm tabular-nums">{ingredient.percentage}%</span>
                      )}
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
                <Badge variant="secondary">{data?.documents.length ?? 0}</Badge>
              </div>
              {downloadError && (
                <p role="alert" className="text-sm text-destructive">{downloadError}</p>
              )}
              {data?.documents.length ? (
                <div className="divide-y rounded-lg border">
                  {data.documents.map((document) => (
                    <div
                      key={document.id}
                      className="flex items-center justify-between gap-3 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="size-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{document.filename}</p>
                          <p className="text-xs capitalize text-muted-foreground">
                            {document.documentType.replaceAll("_", " ")} · {formatFileSize(document.sizeBytes)} · {new Date(document.uploadedAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => void downloadDocument(document)}
                      >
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
          </div>
        )}
      </DialogPopup>
    </Dialog>
  );
}

function DetailItem({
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
