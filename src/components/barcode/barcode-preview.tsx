"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { barcodeService, type Symbology } from "@/services/barcode.service";
import { PUBLIC_APP_URL } from "@/lib/runtime-env";

interface BarcodePreviewProps {
  symbology: Symbology;
  /** The value to encode. Falls back to the example from the catalogue. */
  value?: string;
  /** Module scale — 2 for screen, 3+ for print. */
  scale?: number;
  /** Show the human-readable text line beneath the bars. */
  showText?: boolean;
  className?: string;
}

/**
 * Live barcode preview.
 *
 * Renders the actual symbol the printer will produce, using the same BWIPP
 * encoder on the server. An operator sees exactly what will come out of the
 * printer — no guessing whether a Data Matrix fits on the label or whether
 * the ITF-14 bars are readable.
 *
 * Falls back to the spec's example value when nothing has been typed yet, so
 * the picker shows a preview of each type before the operator selects one.
 */
function getDefaultExample(symbology: string): string {
  const baseUrl = PUBLIC_APP_URL;

  const examples: Record<string, string> = {
    QR: `${baseUrl}/verify/demo`,
    GS1_QR: `https://id.gs1.org/01/06161106380602/21/SAMPLE123`,
    DATA_MATRIX: "SANTRACK-ITEM-001",
    GS1_DATA_MATRIX: "010616110638060221SAMPLE123",
    PDF417: "SANTRACK-PDF417-DEMO",
    AZTEC: "SANTRACK-AZTEC",
    EAN_13: "6161106380602",
    EAN_8: "12345670",
    UPC_A: "012345678905",
    UPC_E: "0123456",
    ISBN: "9780306406157",
    ITF_14: "10616110638069",
    GS1_128: "(01)06161106380602(10)LOT123",
    SSCC_18: "000616110638060212",
    CODE_128: "SANTRACK-128",
    CODE_39: "SANTRACK-39",
    CODE_93: "SANTRACK-93",
    CODABAR: "A12345678B",
  };

  return examples[symbology] || "SANTRACK-DEMO";
}

export function BarcodePreview({
  symbology,
  value,
  scale = 2,
  showText = true,
  className,
}: BarcodePreviewProps) {
  // loading/error are derived from whether the current request key has
  // resolved, so the effect below only ever writes state asynchronously — no
  // synchronous setState inside it.
  const requestKey = `${symbology}|${value ?? ""}|${scale}|${showText}`;
  const [url, setUrl] = useState<string | null>(null);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  const loading = readyKey !== requestKey && errorKey !== requestKey;
  const error = errorKey === requestKey;

  useEffect(() => {
    let cancelled = false;

    const fallback = getDefaultExample(symbology);
    const displayValue = value?.trim() || fallback;

    barcodeService
      .render({
        symbology,
        value: displayValue,
        scale,
        showText,
        format: "svg",
      })
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = blobUrl;
        setUrl(blobUrl);
        setReadyKey(requestKey);
      })
      .catch(() => {
        if (!cancelled) setErrorKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, symbology, value, scale, showText]);

  // Revoke the last blob URL when the preview unmounts.
  useEffect(
    () => () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    },
    [],
  );

  if (loading) {
    return (
      <div
        className={`flex items-center justify-center bg-muted/30 ${className ?? "h-16"}`}
      >
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`flex items-center justify-center bg-muted/30 text-xs text-muted-foreground ${className ?? "h-16"}`}
      >
        Preview unavailable
      </div>
    );
  }

  return url ? (
    <img
      src={url}
      alt={`${symbology} barcode preview`}
      className={`block ${className ?? "max-h-32 w-auto"}`}
    />
  ) : null;
}
