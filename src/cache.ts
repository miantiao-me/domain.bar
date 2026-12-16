import type { Answer, Tab, Whois } from "./api.ts";
import { readJSON, writeJSON } from "./shared/storage.ts";

type Saved = { recent: string[]; last?: Whois };
const RECENT = "domain:recent:v1";
const LAST = "domain:last:v1";

export function queryKey(kind: Tab, domain: string, dnsType: string) {
  return kind + ":" + domain + (kind === "dns" ? ":" + dnsType : "");
}

export class QueryCache {
  private readonly results = new Map<string, Answer & { at: number }>();
  private storageKey = "";
  private last?: Whois;
  recent: string[] = [];
  readonly ready: Promise<void>;

  constructor(token = "", previous = Promise.resolve()) {
    // Finish migrating unscoped history before another account can read it.
    this.ready = token ? previous.then(() => this.restore(token)) : previous;
  }

  private async restore(token: string) {
    try {
      const fingerprint = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const hex = Array.from(new Uint8Array(fingerprint), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      this.storageKey = "domain:history:v2:" + hex;
      let saved = readJSON<Saved | null>(this.storageKey, null);
      if (!saved) {
        // v1 had a single unscoped history. Migrate it once before removing either key.
        saved = {
          recent: readJSON<string[]>(RECENT, []),
          last: readJSON<Whois | undefined>(LAST, undefined),
        };
        if (saved.recent.length || saved.last) {
          if (!writeJSON(this.storageKey, saved)) return;
          localStorage.removeItem(RECENT);
          localStorage.removeItem(LAST);
        }
      }
      this.recent = saved.recent.filter((domain) => typeof domain === "string").slice(0, 10);
      this.last = saved.last;
      if (this.last?.domain)
        this.results.set("whois:" + this.last.domain, {
          kind: "whois",
          data: this.last,
          at: Date.parse(this.last.queriedAt),
        });
    } catch {
      // Without account-scoped storage keep results in memory only.
      this.storageKey = "";
    }
  }

  get(key: string) {
    return this.results.get(key);
  }

  save(key: string, domain: string, answer: Answer) {
    this.results.set(key, { ...answer, at: Date.now() });
    this.recent = [domain, ...this.recent.filter((item) => item !== domain)].slice(0, 10);
    if (answer.kind === "whois") this.last = answer.data;
    if (this.storageKey) writeJSON(this.storageKey, { recent: this.recent, last: this.last });
  }
}
