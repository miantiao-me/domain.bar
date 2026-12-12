import { api, fetchAnswer, type Tab, type Credits, type Watch, type WatchPage } from "./api.ts";
import { QueryCache, queryKey } from "./cache.ts";
import { byExpiry, normalizeDomain } from "./domain.ts";
import { t, type Lang } from "./shared/lang.ts";
import { ServiceError } from "./shared/service.ts";

export class DomainModel {
  lang: Lang = "en";
  label = (zh: string, en: string) => t(this.lang, zh, en);
  private token = "";
  input = "";
  highlighted = "";
  domain = "";
  tab: Tab = "whois";
  dnsType = "A";
  credits: Credits | null = null;
  error = "";

  watch: Watch[] = [];
  watchSearch = "";
  nextCursor: string | null = null;
  watchUpdatedAt = 0;
  private cache = new QueryCache();
  private pending?: { key: string; controller: AbortController };
  private watchRequest?: AbortController;
  private creditRequest?: { controller: AbortController; job: Promise<void> };
  private blockedUntil = 0;
  private watchQuery = "";

  configure(token: string, lang: Lang) {
    this.lang = lang;
    if (token === this.token) return;
    this.stop();
    this.token = token;
    const cache = new QueryCache(token, this.cache.ready);
    this.cache = cache;
    void cache.ready.then(() => {
      if (cache === this.cache && cache.recent.length) $metrix.invalidate();
    });
    this.credits = null;
    this.watch = [];
    this.nextCursor = null;
    this.watchUpdatedAt = 0;
    this.watchQuery = this.watchSearch = "";
    this.dnsType = "A";
    this.tab = "whois";
    this.blockedUntil = 0;
    this.resetNavigation();
  }

  get connected() {
    return !!this.token;
  }
  get busy() {
    return !!this.pending;
  }
  get creditBusy() {
    return !!this.creditRequest;
  }
  get watchBusy() {
    return !!this.watchRequest;
  }
  get recent() {
    return this.cache.recent;
  }
  get queryKey() {
    return queryKey(this.tab, this.domain, this.dnsType);
  }
  get queriedAt() {
    return this.cache.get(this.queryKey)?.at;
  }
  get result() {
    return this.cache.get(this.queryKey)?.data;
  }
  get whois() {
    const entry = this.cache.get(queryKey("whois", this.domain, this.dnsType));
    return entry?.kind === "whois" ? entry.data : undefined;
  }
  get dns() {
    const entry = this.cache.get(queryKey("dns", this.domain, this.dnsType));
    return entry?.kind === "dns" ? entry.data : undefined;
  }
  get prices() {
    const entry = this.cache.get(queryKey("prices", this.domain, this.dnsType));
    return entry?.kind === "prices" ? entry.data : undefined;
  }
  get cost() {
    const credits = this.credits;
    if (!credits || !Number.isFinite(credits.availablePoints)) return;
    const cost = credits.costs?.[this.tab === "prices" ? "domainPrice" : this.tab];
    return Number.isSafeInteger(cost) && cost >= 0 ? cost : undefined;
  }

  async refresh() {
    await Promise.all([this.cache.ready, this.refreshCredits(), this.loadWatch()]);
  }

  get commands() {
    const filter = this.input.trim().toLowerCase();
    const matches = (domain: string) => domain.toLowerCase().includes(filter);
    const watches = byExpiry(this.watch.filter((item) => matches(item.domain)));
    const recent = this.recent.filter(
      (domain) => matches(domain) && !watches.some((item) => item.domain === domain),
    );
    const options = [...watches.map((w) => w.domain), ...recent];
    const selected = options.includes(this.highlighted)
      ? this.highlighted
      : filter.includes(".") || filter.includes("://")
        ? ""
        : (options[0] ?? "");
    return { filter, watches, recent, options, selected };
  }

  filter(value: string) {
    this.input = value;
    this.highlighted = this.error = "";
    $metrix.invalidate();
  }

  move(step: 1 | -1) {
    const { options, selected } = this.commands;
    if (!options.length) return;
    const index = options.indexOf(selected);
    const start = index < 0 && step === -1 ? 0 : index;
    this.highlighted = options[(start + step + options.length) % options.length]!;
    $metrix.invalidate();
  }

  submit() {
    const { selected } = this.commands;
    if (selected) this.select(selected);
    else this.preview();
  }

  setDnsType(value: string) {
    this.dnsType = value;
    this.error = "";
    $metrix.invalidate();
  }
  preview(input = this.input): void {
    try {
      this.select(normalizeDomain(input, true));
    } catch {
      this.error = this.label("请输入有效域名或网址", "Enter a valid domain or URL");
      $metrix.invalidate();
    }
  }
  setTab(tab: Tab): void {
    this.tab = tab;
    this.error = "";
    $metrix.invalidate();
  }
  select(domain: string, tab: Tab = "whois"): void {
    this.highlighted = "";
    this.input = domain;
    this.domain = domain;
    this.tab = domain.includes("_") ? "dns" : tab;
    this.error = "";
    $metrix.invalidate();
  }
  // Back to the watch list; cached lookups stay for when the domain is reopened.
  home(): void {
    this.resetNavigation();
    $metrix.invalidate();
  }
  private resetNavigation() {
    this.domain = "";
    this.highlighted = "";
    this.input = "";
    this.error = "";
  }
  stop() {
    this.pending?.controller.abort();
    this.pending = undefined;
    this.watchRequest?.abort();
    this.watchRequest = undefined;
    this.cancelCredits();
  }

  private cancelCredits() {
    this.creditRequest?.controller.abort();
    this.creditRequest = undefined;
  }

  private failure(error: unknown, visible = true) {
    if (error instanceof ServiceError && error.status === 429)
      this.blockedUntil = Math.max(this.blockedUntil, error.retryAt || Date.now() + 60_000);
    if (visible)
      this.error =
        error instanceof Error ? error.message : this.label("请求失败", "Request failed");
  }

  refreshCredits(): Promise<void> {
    if (!this.token || this.busy || Date.now() < this.blockedUntil) return Promise.resolve();
    if (this.creditRequest) return this.creditRequest.job;
    this.error = "";
    const controller = new AbortController();
    const job = api<Credits>(this.token, "/credits", this.lang, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!Number.isFinite(data?.availablePoints) || !data.costs) {
          this.credits = null;
          throw new Error(this.label("暂时无法获取积分与费用", "Credits and fees unavailable"));
        }
        this.credits = data;
      })
      .catch((error) => {
        if (!controller.signal.aborted) this.failure(error);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        this.creditRequest = undefined;
        $metrix.invalidate();
      });
    this.creditRequest = { controller, job };
    $metrix.invalidate();
    return job;
  }
  confirmQuery(key: string, cost: number) {
    if (
      this.busy ||
      this.queryKey !== key ||
      this.input !== this.domain ||
      this.cost !== cost ||
      !this.credits ||
      this.credits.availablePoints < cost
    )
      return;
    void this.lookup(this.tab, true);
  }

  async lookup(kind: Tab, force = false) {
    if (!this.token) return;
    if (Date.now() < this.blockedUntil) {
      this.error = this.label("请求频繁，请稍后重试", "Rate limited; try later");
      $metrix.invalidate();
      return;
    }
    let target: string;
    try {
      target = normalizeDomain(this.input, kind === "dns");
    } catch {
      this.error = this.label("请输入有效域名或网址", "Enter a valid domain or URL");
      $metrix.invalidate();
      return;
    }
    const key = queryKey(kind, target, this.dnsType);
    this.domain = this.input = target;
    this.tab = kind;
    this.error = "";
    if (this.pending?.key === key) {
      $metrix.invalidate();
      return;
    }
    this.pending?.controller.abort();
    this.pending = undefined;
    if (!force && this.cache.get(key)) {
      $metrix.invalidate();
      return;
    }

    // An older balance response must never overwrite the debit from this lookup.
    this.cancelCredits();
    const cost = this.cost;
    const controller = new AbortController();
    const { signal } = controller;
    this.pending = { key, controller };
    $metrix.invalidate();
    try {
      const [answer] = await Promise.all([
        fetchAnswer(this.token, kind, target, this.dnsType, this.lang, signal),
        this.cache.ready,
      ]);
      if (signal.aborted) return;
      this.cache.save(key, target, answer);
      if (this.credits && cost !== undefined)
        this.credits = { ...this.credits, availablePoints: this.credits.availablePoints - cost };
    } catch (error) {
      if (!signal.aborted) this.failure(error, this.queryKey === key);
    } finally {
      if (!signal.aborted) {
        this.pending = undefined;
        $metrix.invalidate();
      }
    }
  }
  async loadWatch(more = false): Promise<void> {
    const query = this.watchSearch.trim();
    const append = more && query === this.watchQuery;
    if (
      !this.token ||
      this.watchBusy ||
      (append && !this.nextCursor) ||
      Date.now() < this.blockedUntil
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    const search = new URLSearchParams({ limit: "20" });
    if (query) search.set("query", query);
    if (append && this.nextCursor) search.set("cursor", this.nextCursor);
    this.watchRequest = controller;
    this.error = "";
    $metrix.invalidate();
    try {
      const data = await api<WatchPage>(
        this.token,
        `/watch?${search.toString()}`,
        this.lang,
        signal,
      );
      if (signal.aborted || query !== this.watchSearch.trim()) return;
      if (
        !Array.isArray(data?.items) ||
        data.items.some((item) => typeof item?.domain !== "string")
      )
        throw new Error(this.label("关注列表格式无效", "Invalid watch list"));
      this.watch = append ? [...this.watch, ...data.items] : data.items;
      this.watchUpdatedAt = Date.now();
      this.nextCursor = data.nextCursor;
      this.watchQuery = query;
    } catch (error) {
      if (!signal.aborted) this.failure(error, query === this.watchSearch.trim());
    } finally {
      if (!signal.aborted) {
        this.watchRequest = undefined;
        $metrix.invalidate();
      }
    }
  }
}
