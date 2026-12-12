import { jsonRequest } from "./shared/service.ts";
import { t, type Lang } from "./shared/lang.ts";
export type Answer =
  | { kind: "whois"; data: Whois }
  | { kind: "dns"; data: Dns }
  | { kind: "prices"; data: Prices };
export type Tab = Answer["kind"];

export interface Whois {
  domain: string;
  unicodeDomain?: string;
  registered?: boolean;
  registrar?: string;
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
  nameservers: string[];
  statuses: string[];
  source: string;
  queriedAt: string;
}
export interface Credits {
  availablePoints: number;
  costs: { whois: number; dns: number; domainPrice: number };
}
export interface Dns {
  hostname: string;
  type: string;
  elapsedMs: number;
  probes: {
    regionHint: string;
    colo: string | null;
    city: string | null;
    status: string;
    records: { name: string; value: string; ttlLabel: string }[];
  }[];
}
export interface Amount {
  usdCents: number;
  rawAmount?: string;
  rawCurrency?: string;
}
export interface Prices {
  quote: {
    domain: string;
    registration: Amount | null;
    renewal: Amount | null;
    transfer: Amount | null;
    fetchedAt: string;
  } | null;
  stale: boolean;
}
export interface Watch {
  domain: string;
  expiresAt?: number | null;
  frequency?: string;
  watchState?: { registered: boolean | null; status: string } | null;
}
export interface WatchPage {
  items: Watch[];
  nextCursor: string | null;
}
export const DNS_TYPES = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA", "SRV"];

export function api<T>(token: string, path: string, lang: Lang, signal?: AbortSignal): Promise<T> {
  return jsonRequest<T>(
    `https://domain.pizza/api/v1${path}`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
    lang,
  );
}

export async function fetchAnswer(
  token: string,
  kind: Tab,
  domain: string,
  dnsType: string,
  lang: Lang,
  signal: AbortSignal,
): Promise<Answer> {
  const path = `/${kind}/${encodeURIComponent(domain)}`;
  const invalid = () => new Error(t(lang, "查询结果与请求不符", "Unexpected lookup result"));
  const matches = (value?: string) => typeof value === "string" && value.toLowerCase() === domain;
  switch (kind) {
    case "whois": {
      const data = await api<Whois>(token, path, lang, signal);
      if (
        !matches(data?.domain) ||
        [data.nameservers, data.statuses].some(
          (list) =>
            list != null && (!Array.isArray(list) || list.some((item) => typeof item !== "string")),
        )
      )
        throw invalid();
      return { kind, data };
    }
    case "dns": {
      const data = await api<Dns>(
        token,
        path + "?type=" + encodeURIComponent(dnsType),
        lang,
        signal,
      );
      if (
        !matches(data?.hostname) ||
        data.type !== dnsType ||
        !Array.isArray(data.probes) ||
        data.probes.some(
          (probe) =>
            !Array.isArray(probe?.records) ||
            typeof probe.regionHint !== "string" ||
            probe.records.some((record) => typeof record?.value !== "string"),
        )
      )
        throw invalid();
      return { kind, data };
    }
    case "prices": {
      const data = await api<Prices>(token, path, lang, signal);
      if (data?.quote !== null && !matches(data?.quote?.domain)) throw invalid();
      return { kind, data };
    }
  }
}
