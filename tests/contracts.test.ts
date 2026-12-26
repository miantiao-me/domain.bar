import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vite-plus/test";
import manifest from "../manifest.ts";
import { QueryCache } from "../src/cache.ts";
import { createDashboard } from "../src/index.ts";
import { daysLeft } from "../src/shared/format.ts";
import { stopThemeWatch, type VNode } from "../src/shared/kit.ts";
import { renderBar } from "../src/shared/manifest.ts";
import { click, find, host, nodes, requestURL, settled, text } from "./helpers.ts";

const NATIVE_CONTROLS = new Set(["Button", "TextInput", "Select", "Segmented", "Dialog", "Toast"]);
const LABELED_CONTROLS = new Set([
  "ButtonBase",
  "SegmentedBase",
  "SelectBase",
  "TextInputBase",
  "Progress",
  "Chart",
]);
const FOCUSABLE_PARTS = new Set(["segment", "trigger", "closeButton"]);

function visibleTextOf(node: VNode): string {
  return nodes(node)
    .map((child) =>
      child.type === "Text" && typeof child.props?.text === "string" ? child.props.text : "",
    )
    .filter(Boolean)
    .join(" ")
    .trim();
}

function assertUiContracts(tree: VNode, context: string) {
  const all = nodes(tree);
  assert.equal(tree.type, "Themed", `${context}: root should be Themed`);
  const rootTw = typeof tree.props?.tw === "string" ? tree.props.tw : "";
  assert.match(rootTw, /bg-\[#[0-9a-f]{6}\]/i, `${context}: root needs bg`);
  const inner = (tree.children ?? []).find(
    (child): child is VNode =>
      typeof child === "object" && child !== null && child.type === "Column",
  );
  assert.equal(inner?.props?.safeArea, true, `${context}: inner Column must own safeArea`);

  for (const node of all) {
    assert.ok(!NATIVE_CONTROLS.has(node.type), `${context}: native control ${node.type}`);
    const props = node.props ?? {};
    const tw = typeof props.tw === "string" ? props.tw : "";

    assert.ok(
      !/\btext-(?:textMuted|warning|success)\b/.test(tw),
      `${context}: unstyled semantic token in ${node.type}: ${tw}`,
    );

    if (LABELED_CONTROLS.has(node.type)) {
      assert.equal(
        typeof props.label === "string" && props.label.trim().length > 0,
        true,
        `${context}: ${node.type} missing label`,
      );
    }

    const isFocusable =
      node.type === "ButtonBase" ||
      node.type === "TextInputBase" ||
      (node.type === "Part" && typeof props.name === "string" && FOCUSABLE_PARTS.has(props.name));
    if (isFocusable) {
      const id =
        typeof props.name === "string"
          ? props.name
          : typeof props.label === "string"
            ? props.label
            : "";
      assert.equal(
        typeof props.focusRingColor === "string" && props.focusRingColor.length > 0,
        true,
        `${context}: ${node.type}(${id}) missing focusRingColor`,
      );
    }

    if (props.disabled === true) {
      assert.ok(
        !/\b(?:hover|active):/.test(tw),
        `${context}: disabled node has hover/active: ${tw}`,
      );
      assert.equal(props.hover, undefined, `${context}: disabled node has hover prop`);
      assert.equal(props.pressed, undefined, `${context}: disabled node has pressed prop`);
      assert.equal(props.onClick, undefined, `${context}: disabled node keeps onClick`);
    }

    if (typeof props.tooltip === "string") {
      if (
        node.type === "Text" &&
        typeof props.text === "string" &&
        node.props?.text === props.tooltip
      ) {
        assert.ok(
          props.text.length > 24,
          `${context}: short Text repeats exact text as tooltip: ${props.text}`,
        );
      }
      if (node.type === "ButtonBase") {
        const innerText = visibleTextOf(node);
        if (innerText && innerText === props.tooltip) {
          assert.ok(
            innerText.length > 28,
            `${context}: short ButtonBase repeats visible text as tooltip: ${innerText}`,
          );
        }
      }
    }
  }
}

function assertWidgetStatic(widgetTree: VNode, context: string) {
  for (const node of nodes(widgetTree)) {
    for (const [key, value] of Object.entries(node.props ?? {})) {
      assert.notEqual(
        typeof value,
        "function",
        `${context}: widget node ${node.type} must not carry callback ${key}`,
      );
    }
  }
}

function createDarkMedia(initial: boolean) {
  let listener: (() => void) | null = null;
  let removed = 0;
  const query = {
    matches: initial,
    addEventListener(_type: "change", fn: () => void) {
      listener = fn;
    },
    removeEventListener(_type: "change", fn: () => void) {
      if (listener === fn) {
        listener = null;
        removed++;
      }
    },
  };
  return {
    matchMedia: () => query,
    setDark(next: boolean) {
      query.matches = next;
      listener?.();
    },
    get removed() {
      return removed;
    },
  };
}

const originalFetch = globalThis.fetch;
const originalMatchMedia = (globalThis as { matchMedia?: unknown }).matchMedia;

beforeEach(() => {
  stopThemeWatch();
  host();
});

afterEach(() => {
  stopThemeWatch();
  globalThis.fetch = originalFetch;
  if (originalMatchMedia === undefined) {
    delete (globalThis as { matchMedia?: unknown }).matchMedia;
  } else {
    (globalThis as { matchMedia?: unknown }).matchMedia = originalMatchMedia;
  }
  vi.unstubAllGlobals();
});

test("setup actions can wrap and remain usable across languages and themes", () => {
  const media = createDarkMedia(false);
  Object.assign(globalThis, { matchMedia: media.matchMedia });
  const open = vi.fn<(options: { section: string }) => void>();
  const openURL = vi.fn<(url: string) => void>();
  Object.assign($metrix, { settings: { open }, openURL });
  const dashboard = createDashboard();
  for (const dark of [false, true]) {
    media.setDark(dark);
    for (const [lang, settings, key] of [
      ["en", "Open settings", "Get an API key"],
      ["zh", "打开设置", "获取 API Key"],
    ] as const) {
      const { panel } = dashboard.render({ inputs: { lang } });
      assert.equal(panel.props?.theme, dark ? "vantablack" : "white");
      const primary = find(panel, settings);
      const secondary = find(panel, key);
      const row = nodes(panel).find(
        (node) => node.children?.includes(primary) && node.children.includes(secondary),
      );
      assert.ok(row);
      assert.match(String(row.props?.tw), /\bw-full\b/);
      assert.match(String(row.props?.tw), /\bflex-wrap\b/);
      click(primary);
      click(secondary);
      assert.deepEqual(open.mock.calls, [[{ section: "inputs" }]]);
      assert.deepEqual(openURL.mock.calls, [["https://domain.pizza/docs/openapi"]]);
      open.mockClear();
      openURL.mockClear();
    }
  }
});

test("enforces UI contracts across setup, home, detail tabs, toast, themes and languages", async () => {
  const settingsCalls: unknown[] = [];
  const toastSpy = vi.fn<() => void>();
  Object.assign($metrix, {
    secret: () => "",
    toast: toastSpy,
    settings: {
      open: (options?: { section?: string }) => {
        settingsCalls.push(options);
      },
    },
  });
  vi.stubGlobal("navigator", {
    clipboard: { writeText: async () => {} },
    languages: ["en-US"],
  });

  const dashboard = createDashboard();
  for (const lang of ["en", "zh"] as const) {
    const setupRender = dashboard.render({ inputs: { lang } });
    assertUiContracts(setupRender.panel, `setup-${lang}`);
    assertWidgetStatic(setupRender.widget.small, `setup-widget-small-${lang}`);
    assertWidgetStatic(setupRender.widget.medium, `setup-widget-medium-${lang}`);
    assertWidgetStatic(setupRender.widget.large, `setup-widget-large-${lang}`);
  }
  click(find(dashboard.render({ inputs: { lang: "en" } }).panel, "Open settings"));
  assert.deepEqual(settingsCalls, [{ section: "inputs" }]);

  Object.assign($metrix, { secret: () => "contract-key" });
  const now = Date.now();
  globalThis.fetch = async (url) => {
    const target = requestURL(url);
    if (target.endsWith("/credits")) {
      return Response.json({ availablePoints: 10, costs: { whois: 1, dns: 1, domainPrice: 5 } });
    }
    if (target.includes("/watch?")) {
      return Response.json({
        items: [
          { domain: "overdue.example", expiresAt: now - 3 * 86_400_000 },
          { domain: "soon.example", expiresAt: now + 10 * 86_400_000 },
        ],
        nextCursor: null,
      });
    }
    if (target.includes("/whois/")) {
      return Response.json({
        domain: "overdue.example",
        registered: false,
        registrar: "Example",
        expiresAt: "2026-12-01T00:00:00Z",
        nameservers: ["ns1.example.org"],
        statuses: ["ok"],
        source: "rdap",
        queriedAt: new Date(now).toISOString(),
      });
    }
    if (target.includes("/dns/")) {
      return Response.json({
        hostname: "overdue.example",
        type: "A",
        elapsedMs: 12,
        probes: [
          { regionHint: "us", city: "SJC", colo: "SJC", status: "timeout", records: [] },
          { regionHint: "eu", city: "FRA", colo: "FRA", status: "empty", records: [] },
        ],
      });
    }
    return Response.json({
      quote: {
        domain: "overdue.example",
        registration: { usdCents: 1099 },
        renewal: { usdCents: 1299 },
        transfer: null,
        fetchedAt: "2026-12-10T00:00:00Z",
      },
      stale: false,
    });
  };

  await dashboard.scheduled({ inputs: { lang: "zh" } });
  assertUiContracts(dashboard.render({ inputs: { lang: "zh" } }).panel, "home-zh");
  assertUiContracts(dashboard.render({ inputs: { lang: "en" } }).panel, "home-en");

  // Open detail view and inspect WHOIS, DNS (localized probe statuses), Prices, and self-drawn Toast
  click(find(dashboard.render({ inputs: { lang: "zh" } }).panel, "overdue.example"));
  click(find(dashboard.render({ inputs: { lang: "zh" } }).panel, "查询 · 1 积分"));
  await settled();
  click(find(dashboard.render({ inputs: { lang: "zh" } }).panel, "复制域名"));
  await settled();

  const whoisPanel = dashboard.render({ inputs: { lang: "zh" } }).panel;
  assertUiContracts(whoisPanel, "whois-zh-with-toast");
  assert.equal(toastSpy.mock.calls.length, 0);
  const toastNode = nodes(whoisPanel).find((node) => node.type === "ToastBase");
  assert.ok(toastNode, "copy should render custom ToastBase");
  assert.equal(toastNode.props?.title, "已复制");
  const onClose = toastNode.props?.onClose;
  assert.equal(typeof onClose, "function");
  (onClose as () => void)();
  assert.equal(
    nodes(dashboard.render({ inputs: { lang: "zh" } }).panel).some((n) => n.type === "ToastBase"),
    false,
  );

  const tabs = nodes(whoisPanel).find((n) => n.props?.key === "lookup-kind")!.props!.onChange as (
    i: number,
  ) => void;
  tabs(1);
  click(find(dashboard.render({ inputs: { lang: "zh" } }).panel, "查询 · 1 积分"));
  await settled();
  const dnsPanelZh = dashboard.render({ inputs: { lang: "zh" } }).panel;
  assertUiContracts(dnsPanelZh, "dns-zh");
  assert.match(text(dnsPanelZh), /超时/);
  assert.match(text(dnsPanelZh), /无记录/);

  tabs(2);
  click(find(dashboard.render({ inputs: { lang: "zh" } }).panel, "查询 · 5 积分"));
  await settled();
  assertUiContracts(dashboard.render({ inputs: { lang: "zh" } }).panel, "prices-zh");

  // Escape shortcut returns to home watch list
  const escape = (
    dashboard.render({ inputs: { lang: "zh" } }).panel.props?.shortcuts as Record<
      string,
      () => void
    >
  )?.Escape;
  assert.equal(typeof escape, "function");
  escape();
  assert.ok(
    nodes(dashboard.render({ inputs: { lang: "zh" } }).panel).some(
      (n) => n.props?.key === "filter",
    ),
  );
});

test("supports light -> dark -> light roundtrip in the same worker and cleans up matchMedia on stop", async () => {
  const media = createDarkMedia(false);
  let invalidations = 0;
  Object.assign(globalThis, { matchMedia: media.matchMedia });
  Object.assign($metrix, {
    secret: () => "theme-key",
    invalidate: () => {
      invalidations++;
    },
  });

  const dashboard = createDashboard();
  const light1 = dashboard.render({ inputs: { lang: "en" } }).panel;
  assert.equal(light1.props?.theme, "white");
  assert.match(String(light1.props?.tw), /bg-\[#f9f6f2\]/);

  media.setDark(true);
  assert.equal(invalidations, 1);
  const dark = dashboard.render({ inputs: { lang: "en" } }).panel;
  assert.equal(dark.props?.theme, "vantablack");
  assert.match(String(dark.props?.tw), /bg-\[#110e0d\]/);
  assertUiContracts(dark, "dark-home");

  media.setDark(false);
  assert.equal(invalidations, 2);
  const light2 = dashboard.render({ inputs: { lang: "en" } }).panel;
  assert.equal(light2.props?.theme, "white");
  assert.deepEqual(light2.props?.tw, light1.props?.tw);

  await dashboard.event("lifecycle", { type: "stop" });
  assert.equal(media.removed, 1);
  media.setDark(true);
  assert.equal(invalidations, 2);
});

test("hashes cache storage keys without global Buffer", async () => {
  vi.stubGlobal("Buffer", undefined);
  assert.equal(typeof globalThis.Buffer, "undefined");

  const cache = new QueryCache("sandbox-account-token");
  await cache.ready;
  cache.save("whois:sandbox.example", "sandbox.example", {
    kind: "whois",
    data: {
      domain: "sandbox.example",
      nameservers: [],
      statuses: [],
      source: "rdap",
      queriedAt: "2026-12-15T00:00:00Z",
    },
  });

  const restored = new QueryCache("sandbox-account-token");
  await restored.ready;
  assert.deepEqual(restored.recent, ["sandbox.example"]);
  const entry = restored.get("whois:sandbox.example");
  assert.equal(entry?.kind, "whois");
  if (entry?.kind === "whois") assert.equal(entry.data.domain, "sandbox.example");
});

test("keeps expired domains in widgets with due date on small card and handles Windows layout", async () => {
  Object.assign($metrix, { secret: () => "widget-key", platform: "darwin" });
  const now = Date.now();
  const expiredAt = now - 2 * 86_400_000;
  const upcomingAt = now + 40 * 86_400_000;
  globalThis.fetch = async (url) =>
    Response.json(
      requestURL(url).endsWith("/credits")
        ? { availablePoints: 5, costs: { whois: 1, dns: 1, domainPrice: 5 } }
        : {
            items: [
              { domain: "upcoming.example", expiresAt: upcomingAt },
              { domain: "expired.example", expiresAt: expiredAt },
              { domain: "invalid.example", expiresAt: Number.NaN },
            ],
            nextCursor: null,
          },
    );

  assert.equal(daysLeft({ domain: "bad.example", expiresAt: Number.NaN }), null);
  assert.equal(daysLeft({ domain: "inf.example", expiresAt: Number.POSITIVE_INFINITY }), null);

  const dashboard = createDashboard();
  await dashboard.scheduled({ inputs: { lang: "en" } });

  const mac = dashboard.render({ inputs: { lang: "en" } }).widget;
  assertWidgetStatic(mac.small, "mac-small");
  assertWidgetStatic(mac.medium, "mac-medium");
  assertWidgetStatic(mac.large, "mac-large");
  assert.match(text(mac.small), /Due /);
  assert.match(text(mac.small), /Expired/);
  assert.match(text(mac.small), /expired\.example/);
  assert.ok(!text(mac.small).includes("watched"));
  assert.match(text(mac.medium), /expired\.example[\s\S]*upcoming\.example/);
  assert.ok(text(mac.medium).includes("3 watched"));

  Object.assign($metrix, { platform: "windows" });
  const win = dashboard.render({ inputs: { lang: "en" } }).widget;
  assertWidgetStatic(win.small, "win-small");
  assertWidgetStatic(win.medium, "win-medium");
  // Windows swaps wide small card and square medium card
  assert.ok(text(win.small).includes("3 watched"));
  assert.match(text(win.small), /expired\.example[\s\S]*upcoming\.example/);
  assert.ok(!text(win.medium).includes("watched"));
  assert.match(text(win.medium), /Due /);
});

test("pre-warms language from navigator, invalidates on locale change, and tolerates locale failure", async () => {
  vi.resetModules();
  vi.stubGlobal("navigator", {
    languages: ["zh_CN", "en-US"],
    clipboard: { writeText: async () => {} },
  });
  let invalidations = 0;
  Object.assign($metrix, {
    invalidate: () => {
      invalidations++;
    },
    caniuse: async () => true,
    system: async () => "en_US",
  });

  const langMod = await import("../src/shared/lang.ts");
  assert.equal(langMod.langOf({ inputs: {} }), "zh");
  await langMod.initLanguage();
  assert.equal(langMod.langOf({ inputs: {} }), "en");
  assert.equal(invalidations, 1);

  Object.assign($metrix, {
    caniuse: async () => {
      throw new Error("host unavailable");
    },
  });
  await langMod.initLanguage();
  assert.equal(langMod.langOf({ inputs: {} }), "en");
});

test("opens Domain.Pizza from the same tray action in both languages", () => {
  const openURL = vi.fn<(url: string) => void>();
  Object.assign($metrix, { openURL });
  const dashboard = createDashboard();
  for (const lang of ["en", "zh"]) {
    const { menu } = dashboard.render({ inputs: { lang } }).tray;
    assert.equal(menu.length, 1);
    assert.equal(menu[0]!.id, "open-domain-pizza");
    assert.match(menu[0]!.icon, /^ri:/);
    menu[0]!.onClick();
    assert.deepEqual(openURL.mock.calls, [["https://domain.pizza"]]);
    openURL.mockClear();
  }
});

test("keeps temporary input errors out of tray.error and guards share-action panel.open", async () => {
  Object.assign($metrix, {
    secret: () => "tray-key",
    panel: { open: async () => Promise.reject(new Error("panel busy")) },
  });
  const dashboard = createDashboard();
  await dashboard.event("selection-action", {
    id: "preview-domain",
    inputs: { lang: "en" },
    text: "https://localhost/invalid",
  });
  const viewAfterBadInput = dashboard.render({ inputs: { lang: "en" } });
  assert.equal(viewAfterBadInput.tray.error, undefined);

  await dashboard.event("share-action", {
    id: "preview-domain",
    inputs: { lang: "en" },
    items: [{ url: "https://example.org" }],
  });
  assert.ok(find(dashboard.render({ inputs: { lang: "en" } }).panel, "example.org"));
});

test("renders manifest with min-app-version 0.6.0, no unused intl api, zh token label and actions", () => {
  const xml = renderBar(manifest, "export default {};");
  assert.match(xml, /min-app-version="0\.6\.0"/);
  assert.match(xml, /version="0\.3\.3"/);
  assert.ok(!xml.includes("intl"));
  assert.match(xml, /<locale lang="zh-Hans" label="API 密钥"/);
  assert.match(xml, /<selection-actions>/);
  assert.match(xml, /<share-actions>/);
});
