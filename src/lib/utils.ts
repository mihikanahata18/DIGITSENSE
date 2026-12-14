import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { RetailerId } from "@/types/dealsense";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const RETAILER_META: Record<
  RetailerId,
  {
    id: RetailerId;
    label: string;
    shortLabel: string;
    domain: string;
    baseUrl: string;
    accentColor: string;
  }
> = {
  amazon: {
    id: "amazon",
    label: "Amazon India",
    shortLabel: "Amazon",
    domain: "amazon.in",
    baseUrl: "https://www.amazon.in",
    accentColor: "#FF9900",
  },
  flipkart: {
    id: "flipkart",
    label: "Flipkart",
    shortLabel: "Flipkart",
    domain: "flipkart.com",
    baseUrl: "https://www.flipkart.com",
    accentColor: "#2874F0",
  },
  croma: {
    id: "croma",
    label: "Croma",
    shortLabel: "Croma",
    domain: "croma.com",
    baseUrl: "https://www.croma.com",
    accentColor: "#00B5B5",
  },
  reliance_digital: {
    id: "reliance_digital",
    label: "Reliance Digital",
    shortLabel: "Reliance Digital",
    domain: "reliancedigital.in",
    baseUrl: "https://www.reliancedigital.in",
    accentColor: "#E42529",
  },
};

export const RETAILER_IDS: RetailerId[] = [
  "amazon",
  "flipkart",
  "croma",
  "reliance_digital",
];

/**
 * Formats an INR integer/float using Indian numbering system (e.g. ₹79,999).
 */
export function formatINR(
  value: number | null | undefined,
  fallback = "Not available"
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return fallback;
  }
  const hasDecimals = Math.abs(value % 1) > 0.009;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(value);
}

/**
 * Parses price strings like "₹79,999.00", "Rs. 1,24,900", "79999" into a clean number.
 */
export function parseINRPrice(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/₹|rs\.?|inr/gi, "")
    .replace(/,/g, "")
    .trim();
  const match = cleaned.match(/\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[0]);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Formats an ISO timestamp or Date in Indian Standard Time (IST).
 */
export function formatIST(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "Unknown time";
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(d);
  return `${formatted} IST`;
}

/**
 * Normalises a string for case-insensitive token comparison.
 */
export function normalizeText(text: string | null | undefined): string {
  return (text ?? "")
    .toLowerCase()
    .replace(/[^\w\s.+/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Checks if a URL is a valid http(s) URL.
 */
export function isValidHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function generateId(prefix = "ds"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
