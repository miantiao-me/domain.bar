import assert from "node:assert/strict";
import { beforeEach, afterEach, test, vi } from "vite-plus/test";
import { DomainModel } from "../src/state.ts";
import { host, requestURL, settled } from "./helpers.ts";

function deferredResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let model: DomainModel;
const domain = "private.example";
const credits = (availablePoints: number) => ({
  availablePoints,
  costs: { whois: 1, dns: 2, domainPrice: 5 },
});
const whois = { domain, registrar: "Example", queriedAt: "2026-12-12T06:30:00Z" };
const account = "first-fixture-account";
beforeEach(() => {
  host();
  model = new DomainModel();
  model.configure(account, "en");
  model.select(domain);
});
afterEach(() => vi.unstubAllGlobals());

test("changing accounts hides cached results, recent searches and the current selection", async () => {
  vi.stubGlobal("fetch", async () => Response.json(whois));
  await model.lookup("whois");
  assert.equal(model.whois?.domain, domain);
  model.configure("second-fixture-account", "en");
  assert.deepEqual(model.recent, []);
  assert.equal(model.domain, "");
  assert.equal(model.input, "");
  model.select(domain);
  assert.equal(model.whois, undefined);
});

test("an older credits request cannot undo a confirmed deduction", async () => {
  const pending = deferredResponse();
  vi.stubGlobal("fetch", (input: Parameters<typeof fetch>[0]) =>
    requestURL(input).endsWith("credits") ? pending.promise : Promise.resolve(Response.json(whois)),
  );
  model.credits = credits(20);
  const refresh = model.refreshCredits();
  await model.lookup("whois", true);
  pending.resolve(Response.json(credits(20)));
  await refresh;
  assert.equal(model.credits?.availablePoints, 19);
});

test("an old credits response stays obsolete after switching away and back", async () => {
  const pending = deferredResponse();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(Response.json(credits(30))),
  );
  const refresh = model.refreshCredits();
  model.configure("second-fixture-account", "en");
  model.configure(account, "en");
  await model.refreshCredits();
  pending.resolve(Response.json(credits(2)));
  await refresh;
  assert.equal(model.credits?.availablePoints, 30);
});

test("wrong DNS record types cannot overwrite a successful lookup", async () => {
  const answer = { hostname: domain, type: "A", probes: [] };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(answer))
      .mockResolvedValueOnce(Response.json({ ...answer, type: "AAAA" })),
  );
  await model.lookup("dns");
  await model.lookup("dns", true);
  assert.deepEqual(model.dns, answer);
  assert.ok(model.error);
});

test("invalid balances, changed prices and stale buttons cannot start a paid lookup", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(whois));
  vi.stubGlobal("fetch", fetch);
  model.credits = credits(15);
  const oldKey = model.queryKey;
  model.select("another.example");
  model.confirmQuery(oldKey, 1);
  model.confirmQuery(model.queryKey, 5);
  model.credits = credits(Number.NaN);
  model.confirmQuery(model.queryKey, 1);
  await settled();
  assert.equal(fetch.mock.calls.length, 0);
});

test("an earlier tab's rate limit still prevents another paid request", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response(null, { status: 429, headers: { "Retry-After": "30" } }),
  );
  vi.stubGlobal("fetch", fetch);
  const pending = model.lookup("whois");
  model.setTab("dns");
  await pending;
  await model.lookup("dns");
  assert.equal(fetch.mock.calls.length, 1);
  assert.match(model.error, /try later/i);
});

test("the first configured key inherits old history once, including after a restart", async () => {
  vi.stubGlobal("fetch", async (url: Parameters<typeof fetch>[0]) =>
    Response.json(
      requestURL(url).endsWith("credits") ? credits(20) : { items: [], nextCursor: null },
    ),
  );
  await model.refresh();
  localStorage.setItem("domain:recent:v1", JSON.stringify([domain]));
  localStorage.setItem("domain:last:v1", JSON.stringify(whois));
  const next = new DomainModel();
  next.configure(account, "en");
  next.configure("other-account", "en");
  await next.refresh();
  assert.deepEqual(next.recent, []);
  next.select(domain);
  assert.equal(next.whois, undefined);
  const restarted = new DomainModel();
  restarted.configure(account, "en");
  await restarted.refresh();
  assert.deepEqual(restarted.recent, [domain]);
  restarted.select(domain);
  assert.deepEqual(restarted.whois, whois);
  assert.equal(localStorage.getItem("domain:last:v1"), null);
});

test("malformed WHOIS lists never replace a usable result", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(whois))
      .mockResolvedValueOnce(Response.json({ ...whois, nameservers: "invalid" })),
  );
  await model.lookup("whois");
  await model.lookup("whois", true);
  assert.deepEqual(model.whois, whois);
  assert.ok(model.error);
});

test("malformed watches cannot break filtering or replace the last page", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [{ domain }], nextCursor: null }))
      .mockResolvedValueOnce(Response.json({ items: [{ domain: null }], nextCursor: null })),
  );
  await model.loadWatch();
  await model.loadWatch();
  assert.deepEqual(model.commands.options, [domain]);
  assert.ok(model.error);
});

test("recent lookups and the last WHOIS result return only for the matching key", async () => {
  const write = vi.spyOn(localStorage, "setItem");
  vi.stubGlobal("fetch", async (url: Parameters<typeof fetch>[0]) => {
    const path = requestURL(url);
    if (path.includes("/whois/")) return Response.json(whois);
    return Response.json(path.endsWith("credits") ? credits(20) : { items: [], nextCursor: null });
  });
  await model.lookup("whois");
  assert.ok(write.mock.calls.length);
  assert.ok(!JSON.stringify(write.mock.calls).includes(account));
  model.configure("other-key", "en");
  await model.refresh();
  assert.deepEqual(model.recent, []);
  model.configure(account, "en");
  await model.refresh();
  assert.deepEqual(model.recent, [domain]);
  model.select(domain);
  assert.deepEqual(model.whois, whois);
});
