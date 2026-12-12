import assert from "node:assert/strict";
import { test, beforeEach, afterEach } from "vite-plus/test";
import { DomainModel } from "../src/state.ts";
import { normalizeDomain, priceText } from "../src/domain.ts";
import { host, requestURL, text } from "./helpers.ts";

const originalFetch = globalThis.fetch;
beforeEach(() => host());
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const key = "fixture-domain-key";
const credits = {
  balancePoints: 20,
  availablePoints: 20,
  reservedPoints: 0,
  costs: { whois: 1, dns: 1, domainPrice: 5 },
};
const whois = (domain: string) => ({
  domain,
  registered: true,
  registrar: "Example registrar",
  statuses: ["ok"],
  nameservers: ["ns1.example.org"],
  source: "rdap",
  queriedAt: "2026-11-10T00:00:00Z",
});

test("normalizes URLs, case, and international names and rejects invalid domains", () => {
  assert.equal(normalizeDomain("https://EXAMPLE.COM/path"), "example.com");
  assert.equal(normalizeDomain("例子.中国"), "xn--fsqu00a.xn--fiqs8s");
  for (const value of ["127.0.0.1", "localhost", "-bad.com", "a b.com"])
    assert.throws(() => normalizeDomain(value));
  assert.equal(priceText({ usdCents: 0 }), "—");
});

test("charges only for requested lookups and reuses cached results", async () => {
  const model = new DomainModel();
  model.configure(key, "zh");
  const paths: string[] = [];
  globalThis.fetch = async (url, init) => {
    const path = new URL(requestURL(url)).pathname;
    paths.push(path);
    assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${key}`);
    return Response.json(path.endsWith("credits") ? credits : whois("example.com"));
  };
  await model.refreshCredits();
  model.setTab("dns");
  assert.deepEqual(paths, ["/api/v1/credits"]);
  model.input = "example.com";
  await model.lookup("whois");
  await model.lookup("whois");
  assert.equal(paths.filter((p) => p.includes("/whois/")).length, 1);
  assert.equal(model.whois?.domain, "example.com");
});

test("ignores a late response for the previous domain", async () => {
  const model = new DomainModel();
  model.configure(key, "zh");
  let release!: (r: Response) => void;
  globalThis.fetch = async (url) =>
    requestURL(url).endsWith("old.example")
      ? new Promise((resolve) => {
          release = resolve;
        })
      : Response.json(whois("new.example"));
  model.input = "old.example";
  const old = model.lookup("whois");
  model.input = "new.example";
  await model.lookup("whois");
  release(Response.json(whois("old.example")));
  await old;
  assert.equal(model.domain, "new.example");
  assert.equal(model.whois?.domain, "new.example");
});

test("paginates and searches watches and keeps the last successful results", async () => {
  const model = new DomainModel();
  model.configure(key, "zh");
  const queries: URL[] = [];
  globalThis.fetch = async (url) => {
    const u = new URL(requestURL(url));
    queries.push(u);
    return Response.json(
      u.searchParams.has("cursor")
        ? { items: [{ domain: "two.example" }], nextCursor: null }
        : { items: [{ domain: "one.example" }], nextCursor: "page-2" },
    );
  };
  await model.loadWatch();
  await model.loadWatch(true);
  assert.deepEqual(
    model.watch.map((x) => x.domain),
    ["one.example", "two.example"],
  );
  assert.equal(queries[1]!.searchParams.get("cursor"), "page-2");
  model.watchSearch = "other";
  await model.loadWatch();
  assert.equal(queries[2]!.searchParams.get("query"), "other");
  globalThis.fetch = async () => new Response("{}", { status: 402 });
  await model.loadWatch();
  assert.ok(model.error);
  assert.equal(model.watch.length, 1);
});

test("prevents Enter from repeating a paid lookup after switching tabs", async () => {
  const model = new DomainModel();
  model.configure(key, "zh");
  let count = 0;
  const releases: ((response: Response) => void)[] = [];
  globalThis.fetch = async () => {
    count++;
    return new Promise((resolve) => {
      releases.push(resolve);
    });
  };
  model.input = "same.example";
  const first = model.lookup("whois", true);
  model.setTab("dns");
  const second = model.lookup("whois", true);
  releases.forEach((release) => release(Response.json(whois("same.example"))));
  await Promise.all([first, second]);
  assert.equal(count, 1);
  assert.equal(model.whois?.domain, "same.example");
});

test("omits the query on empty search and restores all watches when cleared", async () => {
  const model = new DomainModel();
  model.configure(key, "zh");
  globalThis.fetch = async (url) => {
    const query = new URL(requestURL(url)).searchParams;
    if (query.has("query") && !query.get("query")) return new Response("{}", { status: 400 });
    return Response.json({
      items: [{ domain: query.get("query") || "all.example" }],
      nextCursor: null,
    });
  };
  await model.loadWatch();
  assert.equal(model.watch[0]?.domain, "all.example");
  model.watchSearch = "filtered.example";
  await model.loadWatch();
  model.watchSearch = "";
  await model.loadWatch();
  assert.equal(model.watch[0]?.domain, "all.example");
  assert.equal(model.error, "");
});

test("starts at the first page after changing the search query", async () => {
  const model = new DomainModel();
  model.configure(key, "zh");
  globalThis.fetch = async (url) => {
    const query = new URL(requestURL(url)).searchParams;
    if (query.get("query") === "B" && query.has("cursor"))
      return new Response("{}", { status: 400 });
    return Response.json({
      items: [{ domain: `${query.get("query")}.example` }],
      nextCursor: "cursor-A",
    });
  };
  model.watchSearch = "A";
  await model.loadWatch();
  model.watchSearch = "B";
  await model.loadWatch(true);
  assert.deepEqual(
    model.watch.map((row) => row.domain),
    ["B.example"],
  );
  assert.equal(model.error, "");
});

test("reads credits for the new account even while an old request is pending", async () => {
  const model = new DomainModel();
  model.configure("old-key", "zh");
  let release!: (response: Response) => void;
  globalThis.fetch = async (_url, init) =>
    new Headers(init?.headers).get("Authorization") === "Bearer old-key"
      ? new Promise<Response>((resolve) => {
          release = resolve;
        })
      : Response.json({ ...credits, availablePoints: 99 });
  const previous = model.refreshCredits();
  model.configure("new-key", "zh");
  const current = model.refreshCredits();
  release(Response.json({ ...credits, availablePoints: 1 }));
  await Promise.all([previous, current]);
  assert.equal(model.credits?.availablePoints, 99);
});

test("refreshes free data in the background and sorts widget watches by expiry", async () => {
  const dashboard = (await import("../src/index.ts")).createDashboard();

  Object.assign($metrix, { secret: () => key });
  const paths: string[] = [];
  const soon = Date.now() + 5 * 86_400_000;
  globalThis.fetch = async (url) => {
    const path = new URL(requestURL(url)).pathname;
    paths.push(path);
    return Response.json(
      path.endsWith("credits")
        ? credits
        : {
            items: [
              { domain: "later.example", expiresAt: soon + 90 * 86_400_000 },
              { domain: "unknown.example" },
              { domain: "soon.example", expiresAt: soon },
            ],
            nextCursor: null,
          },
    );
  };
  await dashboard.scheduled({ inputs: { lang: "zh" } });
  assert.deepEqual(paths.toSorted(), ["/api/v1/credits", "/api/v1/watch"]);
  const view = dashboard.render({ inputs: { lang: "zh" } });
  assert.match(text(view.panel), /soon\.example[\s\S]*later\.example[\s\S]*unknown\.example/);
  assert.match(text(view.widget?.small), /soon\.example/);
  assert.ok(text(view.widget?.medium).indexOf("soon") < text(view.widget?.medium).indexOf("later"));
});

test("keeps DNS answers isolated by record type and preserves them when a refresh fails", async () => {
  const m = new DomainModel();
  m.configure(key, "en");
  m.select("dns.example");
  m.setTab("dns");
  globalThis.fetch = async () => Response.json({ hostname: "dns.example", type: "A", probes: [] });
  await m.lookup("dns");
  m.dnsType = "AAAA";
  assert.equal(Boolean(m.dns), false);
  m.dnsType = "A";
  globalThis.fetch = async () => new Response("{}", { status: 503 });
  await m.lookup("dns", true);
  assert.equal(m.dns?.type, "A");
  assert.ok(m.error);
});
