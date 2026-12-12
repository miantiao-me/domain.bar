import type { Amount, Watch } from "./api.ts";
export function normalizeDomain(input: string, dns = false): string {
  const value = input.trim();
  const url = new URL(value.includes("://") ? value : `https://${value}`);
  const domain = url.hostname.toLowerCase().replace(/\.$/, "");
  const labelPattern = dns
    ? /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/
    : /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (
    !/^https?:$/.test(url.protocol) ||
    !domain.includes(".") ||
    domain.length > 253 ||
    /^[\d.]+$/.test(domain) ||
    domain.includes(":") ||
    domain.split(".").some((label) => !labelPattern.test(label))
  )
    throw new Error("Invalid domain");
  return domain;
}
export function priceText(amount: Pick<Amount, "usdCents"> | null | undefined): string {
  const cents = amount?.usdCents;
  if (cents == null || !Number.isSafeInteger(cents) || cents <= 0) return "—";
  const digits = String(cents).padStart(3, "0");
  return "$" + digits.slice(0, -2) + "." + digits.slice(-2);
}

// Soonest expiry first; unknown dates go last.
export function byExpiry(items: Watch[]): Watch[] {
  return items.toSorted((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
}
