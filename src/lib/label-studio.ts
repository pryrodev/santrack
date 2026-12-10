/**
 * Label Studio — parse pool export CSV into print rows.
 * Codes are always bound to identities minted in the pool, never free text.
 */

import type { Template } from "@pdfme/common";

export type LabelTemplateId =
  | "unit"
  | "carton"
  | "shelf"
  | "bottle_wrap"
  | "security_seal";

/** @deprecated Label Studio is design-only; kept for import compat. */
export type LabelStudioMode = "design";

export interface LabelRow {
  serial: string;
  qrPayload: string;
  status: string;
  productName: string;
  sku: string;
  batchCode: string;
  createdAt: string;
}

export const LABEL_TEMPLATES: Array<{
  id: LabelTemplateId;
  name: string;
  description: string;
  /** Approximate label size for layout hints (mm). */
  widthMm: number;
  heightMm: number;
}> = [
  {
    id: "unit",
    name: "Unit Sticker",
    description: "50×30 mm standard thermal sticker with QR & Serial",
    widthMm: 50,
    heightMm: 30,
  },
  {
    id: "bottle_wrap",
    name: "Bottle Wrap / Sleeve",
    description: "200×65 mm full cylindrical packaging wrapper (e.g. Inyange Water)",
    widthMm: 200,
    heightMm: 65,
  },
  {
    id: "security_seal",
    name: "Cap / Security Stamp",
    description: "30×30 mm compact tamper-evident QR stamp for bottle caps & seals",
    widthMm: 30,
    heightMm: 30,
  },
  {
    id: "carton",
    name: "Carton / Case Box",
    description: "70×50 mm shipping box label with unit serial + batch barcodes",
    widthMm: 70,
    heightMm: 50,
  },
  {
    id: "shelf",
    name: "Shelf Display Tag",
    description: "90×50 mm high-visibility consumer verify flyer",
    widthMm: 90,
    heightMm: 50,
  },
];

/** CSV header from GET /api/identity-pools/:id/export */
export function parsePoolLabelCsv(csvText: string): LabelRow[] {
  const lines = csvText.split("\n").filter(Boolean);
  const dataLines = lines.slice(1);

  return dataLines
    .map((line) => {
      const cols = line
        .split(",")
        .map((c) => c.replace(/^"|"$/g, "").replace(/""/g, '"'));
      return {
        serial: cols[0] ?? "",
        qrPayload: cols[1] ?? "",
        status: cols[2] ?? "",
        productName: cols[3] ?? "",
        sku: cols[4] ?? "",
        batchCode: cols[5] ?? "",
        createdAt: cols[6] ?? "",
      };
    })
    .filter((r) => r.serial && r.qrPayload);
}

export function verifyUrlForPayload(qrPayload: string, origin: string): string {
  const base = origin.replace(/\/$/, "");
  let payload = qrPayload.trim();

  // Pool exports may already contain a verification URL. Unwrap it before
  // building the label URL, otherwise labels end up pointing to
  // /verify/https://.../verify/<token>.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (/^https?%3a/i.test(payload) || /%2fverify%2f/i.test(payload)) {
      try {
        payload = decodeURIComponent(payload);
        continue;
      } catch {
        // Keep the original value if it is not valid URL encoding.
      }
    }

    const verifyMarker = payload.lastIndexOf("/verify/");
    if (verifyMarker >= 0) {
      payload = payload.slice(verifyMarker + "/verify/".length).split(/[?#]/, 1)[0];
      continue;
    }
    break;
  }

  return `${base}/verify/${encodeURIComponent(payload)}`;
}

export const DEFAULT_PRINT_LIMIT = 100;
export const MAX_PRINT_LIMIT = 500;

/** Bind data fields when designing templates — keep these schema names. */
export const LABEL_BIND_FIELDS: Array<{
  name: string;
  label: string;
  sample: string;
}> = [
  { name: "qr", label: "Verification link (QR)", sample: "84dd98c5-2cc0-47a6-9efc-01b33434cde0" },
  { name: "productName", label: "Product name", sample: "Inyange Mineral Water 500ml" },
  { name: "serial", label: "Unique serial (ST-…)", sample: "ST-INY-000001" },
  { name: "batchLine", label: "Batch · SKU", sample: "Batch LOT-42 · SKU-500ML" },
  { name: "hint", label: "Scan prompt text", sample: "Scan with camera to verify authenticity" },
  { name: "barcode", label: "Barcode — unit serial", sample: "ST-INY-000001" },
  { name: "batchBarcode", label: "Barcode — batch code", sample: "LOT-42" },
  { name: "expiryDate", label: "Expiry / best before", sample: "EXP: 12/2027" },
  { name: "mfgDate", label: "Manufacture date", sample: "MFG: 09/2026" },
];

/** Which bind fields make sense for each canvas element kind. */
export function bindFieldsForKind(kind: string): typeof LABEL_BIND_FIELDS {
  if (kind === "qrcode") return LABEL_BIND_FIELDS.filter((f) => f.name === "qr");
  if (kind === "barcode") {
    return LABEL_BIND_FIELDS.filter((f) => f.name === "barcode" || f.name === "batchBarcode");
  }
  return LABEL_BIND_FIELDS.filter(
    (f) => !["qr", "barcode", "batchBarcode"].includes(f.name),
  );
}

function templateStorageKey(poolId: number, preset: LabelTemplateId): string {
  // Unit sticker geometry is versioned so the QR print-size migration is applied.
  const templateVersion = preset === "unit" ? ":v3" : "";
  return `santrack-label-template:${poolId}:${preset}${templateVersion}`;
}

function enlargeUnitLabelQr(template: Template): Template {
  type MutableSchema = {
    name?: string;
    type?: string;
    width?: number;
    height?: number;
    position?: { x: number; y: number };
  };
  const schemas = (template.schemas ?? []) as unknown as MutableSchema[][];
  const allSchemas = schemas.flat();
  const qr = allSchemas.find((schema) => schema.name === "qr" && schema.type === "qrcode");
  if (!qr || ((qr.width ?? 0) >= 21.5 && (qr.height ?? 0) >= 21.5)) return template;

  qr.position = { x: 26.5, y: 1.5 };
  qr.width = 21.5;
  qr.height = 21.5;
  for (const schema of allSchemas) {
    if (["productName", "serial", "batchLine", "hint"].includes(schema.name ?? "")) {
      schema.width = 23;
    } else if (schema.name === "accentRule") {
      schema.width = 23;
    } else if (schema.name === "flagStripeBlue") {
      schema.position = { x: 2.5, y: 20.2 };
      schema.width = 6.5;
    } else if (schema.name === "flagStripeYellow") {
      schema.position = { x: 9.5, y: 20.2 };
      schema.width = 6.5;
    } else if (schema.name === "flagStripeGreen") {
      schema.position = { x: 16.5, y: 20.2 };
      schema.width = 6.5;
    } else if (schema.name === "trustMark") {
      schema.position = { x: 26.5, y: 25 };
      schema.width = 21.5;
      schema.height = 3;
    }
  }
  return template;
}

export function loadSavedTemplate(
  poolId: number,
  preset: LabelTemplateId,
): Template | null {
  if (typeof window === "undefined") return null;
  try {
    const currentKey = templateStorageKey(poolId, preset);
    const current = localStorage.getItem(currentKey);
    if (current) return JSON.parse(current) as Template;

    const legacyKey = `santrack-label-template:${poolId}:${preset}:v2`;
    const raw = preset === "unit" ? localStorage.getItem(legacyKey) : null;
    if (!raw) return null;
    const migrated = enlargeUnitLabelQr(JSON.parse(raw) as Template);
    localStorage.setItem(currentKey, JSON.stringify(migrated));
    return migrated;
  } catch {
    return null;
  }
}

export function saveTemplateToStorage(
  poolId: number,
  preset: LabelTemplateId,
  template: Template,
): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    templateStorageKey(poolId, preset),
    JSON.stringify(template),
  );
}

export function clearSavedTemplate(
  poolId: number,
  preset: LabelTemplateId,
): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(templateStorageKey(poolId, preset));
}
