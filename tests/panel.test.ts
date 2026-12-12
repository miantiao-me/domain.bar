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
    (node) => node.type === "TextInput",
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
  const field = () => nodes(panel()).find((n) => n.type === "TextInput")!.props!;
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
