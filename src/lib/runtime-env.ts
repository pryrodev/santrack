const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "");
if (!apiBaseUrl) throw new Error("NEXT_PUBLIC_API_URL must be configured.");

const publicAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
if (!publicAppUrl) throw new Error("NEXT_PUBLIC_APP_URL must be configured.");

export const API_BASE_URL = apiBaseUrl;
export const PUBLIC_APP_URL = publicAppUrl;