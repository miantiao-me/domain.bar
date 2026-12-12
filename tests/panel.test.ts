import assert from "node:assert/strict";
import { test, beforeEach, afterEach } from "vite-plus/test";
import { createDashboard } from "../src/index.ts";
import { click, find, host, nodes, requestURL, settled } from "./helpers.ts";

let domain: ReturnType<typeof createDashboard>;
const originalFetch = globalThis.fetch;
beforeEach(() => {
  host();
  domain = createDashboard();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const copied: string[] = [];
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    clipboard: {
      writeText: async (value: string) => {
        copied.push(value);
      },
    },
  },
});

test("copies the service fields from a domain summary", async () => {
  Object.assign($metrix, { secret: () => "fixture-key" });
  const paths: string[] = [];
  globalThis.fetch = async (url) => {
    paths.push(requestURL(url));
    return Response.json(
      requestURL(url).endsWith("credits")
        ? { availablePoints: 20, costs: { whois: 1, dns: 1, domainPrice: 5 } }
        : requestURL(url).includes("/watch?")
          ? { items: [], nextCursor: null }
          : {
              domain: "example.com",
              registrar: "Example Registrar",
              registered: true,
              nameservers: ["ns1.example.org"],
              statuses: ["ok"],
              source: "rdap",
              queriedAt: new Date().toISOString(),
            },
    );
  };
  await domain.scheduled({ inputs: { lang: "zh" } });
  const input = nodes(domain.render({ inputs: { lang: "zh" } }).panel).find(
    (node) => node.props?.key === "filter",
  )!;
  (input.props!.onChange as (value: string) => void)("example.com");
  (input.props!.onSubmit as () => void)();
  await settled();
  const panel = () => domain.render({ inputs: { lang: "zh" } }).panel;
  assert.equal(paths.length, 2);
  const query = find(panel(), "查询 · 1 积分");
  click(query);
  click(query);
  await settled();
  click(query);
  const change = nodes(panel()).find((n) => n.props?.key === "lookup-kind")!.props!.onChange as (
    i: number,
  ) => void;
  change(1);
  change(0);
  assert.equal(paths.length, 3);
  click(find(panel(), "复制查询摘要"));
  await settled();
  const value = JSON.parse(copied.at(-1)!) as {
    domain: string;
    registrar: string;
    nameservers: string[];
  };
  assert.equal(value.domain, "example.com");
  assert.equal(value.registrar, "Example Registrar");
  assert.deepEqual(value.nameservers, ["ns1.example.org"]);
});

test("opens watched domains without spending credits and blocks unaffordable lookups", async () => {
  const env = { inputs: { lang: "en" } };
  const panel = () => domain.render(env).panel;
  Object.assign($metrix, { secret: () => "limited" });
  const paths: string[] = [];
  globalThis.fetch = async (url) => {
    const path = requestURL(url);
    paths.push(path);
    return Response.json(
      path.endsWith("credits")
        ? { availablePoints: 0, costs: { whois: 1, dns: 2, domainPrice: 5 } }
        : { items: [{ domain: "limited.example" }], nextCursor: null },
    );
  };
  await domain.scheduled(env);

  click(find(panel(), "limited.example"));
  const button = find(panel(), "Insufficient credits · 1 credit");
  assert.equal(button.props?.disabled, true);
  click(button);
  assert.equal(paths.length, 2);
});

test("filters loaded domains and opens the keyboard selection without a lookup", async () => {
  const env = { inputs: { lang: "en" } };
  const panel = () => domain.render(env).panel;
  const field = () => nodes(panel()).find((n) => n.props?.key === "filter")!.props!;
  const type = (value: string) => (field().onChange as (value: string) => void)(value);
  const move = (key: "Down" | "Up") =>
    (field().shortcuts as Record<"Down" | "Up", () => void>)[key]();
  const enter = () => (field().onSubmit as () => void)();
  Object.assign($metrix, { secret: () => "search-fixture" });
  const paths: string[] = [];
  globalThis.fetch = async (url) => {
    const path = requestURL(url);
    paths.push(path);
    return Response.json(
      path.endsWith("credits")
        ? { availablePoints: 10, costs: { whois: 1, dns: 1, domainPrice: 5 } }
        : {
            items: ["alpha.example", "other.example", "alpine.example"].map((domain) => ({
              domain,
            })),
            nextCursor: null,
          },
    );
  };
  await domain.scheduled(env);

  const height = panel()!.props!.preferredHeight;
  type("x".repeat(256));
  assert.equal(panel()!.props!.preferredHeight, height);
  type("ALP");
  assert.ok(!nodes(panel()).some((n) => n.props?.label === "other.example"));
  move("Down");
  enter();
  assert.ok(find(panel(), "alpine.example"));
  click(find(panel(), "Back to watches"));
  type("alp");
  move("Up");
  type("alpha");
  enter();
  assert.ok(find(panel(), "alpha.example"));
  click(find(panel(), "Back to watches"));
  type("https://new.example/page");
  enter();
  assert.ok(find(panel(), "new.example"));
  assert.equal(paths.length, 2);
});

test("a missing host secret shows setup without making requests", async () => {
  Object.assign($metrix, {
    secret() {
      throw new Error("secret is not available");
    },
  });
  globalThis.fetch = async () => assert.fail("unexpected request");
  const env = { inputs: { lang: "en" } };
  await domain.scheduled(env);
  assert.ok(find(domain.render(env).panel, "Connect to Domain.Pizza"));
});

test("previews the hostname from selection and system share without spending credits", async () => {
  let opened = 0;
  Object.assign($metrix, {
    secret: () => "fixture-key",
    panel: {
      open: async () => {
        opened++;
      },
    },
  });
  const requests: string[] = [];
  globalThis.fetch = async (url) => {
    requests.push(requestURL(url));
    return Response.json({});
  };
  const env = { inputs: { lang: "en" } };
  const action = { ...env, id: "preview-domain" };
  await domain.event("selection-action", { ...action, text: "https://one.example/path?private=1" });
  assert.ok(find(domain.render(env).panel, "one.example"));
  assert.equal(opened, 0);
  await domain.event("selection-action", { ...action, text: "https://localhost/path?private=1" });
  assert.ok(!JSON.stringify(domain.render(env).panel).includes("private=1"));
  await domain.event("share-action", { ...action, items: [{ url: "https://two.example/" }] });
  assert.ok(find(domain.render(env).panel, "two.example"));
  assert.equal(opened, 1);
  assert.deepEqual(requests, []);
});

test("preview shortcuts open the selected fee without sending lookups", async () => {
  const env = { inputs: { lang: "en" } };
  const panel = () => domain.render(env).panel;
  Object.assign($metrix, { secret: () => "preview-fixture" });
  const requests: string[] = [];
  globalThis.fetch = async (url) => {
    const path = requestURL(url);
    requests.push(path);
    return Response.json(
      path.endsWith("/dns/_dmarc.example.com?type=TXT")
        ? { hostname: "_dmarc.example.com", type: "TXT", probes: [] }
        : path.endsWith("credits")
          ? { availablePoints: 123456789012345, costs: { whois: 1, dns: 2, domainPrice: 5 } }
          : {
              items: [
                { domain: "tomorrow.example", expiresAt: Date.now() + 145_000_000 },
                { domain: "expired.example", expiresAt: Date.now() - 30_000 },
                { domain: "unknown.example" },
              ],
              nextCursor: null,
            },
    );
  };
  await domain.scheduled(env);
  const size = panel().props?.preferredHeight;
  const field = () => nodes(panel()).find((n) => n.props?.key === "filter")!.props!;
  const active = () => nodes(panel()).find((n) => n.props?.current === "item")?.props?.label;
  assert.equal(active(), "expired.example");
  assert.ok(find(panel(), "Expired"));
  assert.ok(find(panel(), "Unknown"));
  (field().shortcuts as Record<string, () => void>).Down!();
  assert.equal(active(), "tomorrow.example");
  click(find(panel(), "Prices"));
  assert.equal(panel().props?.preferredHeight, size);
  assert.ok(find(panel(), "tomorrow.example"));
  assert.ok(find(panel(), "Query · 5 credits"));
  click(find(panel(), "Back to watches"));
  (field().onChange as (value: string) => void)("https://_dmarc.example.com/secret?q=1");
  assert.ok(find(panel(), "_dmarc.example.com"));
  assert.ok(
    !nodes(panel()).some((node) => node.props?.label === "WHOIS" || node.props?.label === "Prices"),
  );
  click(find(panel(), "DNS"));
  const stale = find(panel(), "Query · 2 credits");
  const menu = () => nodes(panel()).find((n) => n.props?.key === "dns-type")!.props!;
  assert.equal(menu().value, "A");
  (menu().onChange as (value: string) => void)("TXT");
  assert.equal(menu().value, "TXT");
  click(stale);
  assert.equal(requests.length, 2);
  assert.ok(!JSON.stringify(panel()).includes("secret?q=1"));
  const confirm = find(panel(), "Query · 2 credits");
  click(confirm);
  assert.equal(find(panel(), "Query · 2 credits").props?.disabled, true);
  click(confirm);
  await settled();
  assert.equal(requests.length, 3);
  assert.match(requests[2]!, /\/dns\/_dmarc\.example\.com\?type=TXT$/);
  assert.ok(find(panel(), "123456789012343 credits left"));
});
