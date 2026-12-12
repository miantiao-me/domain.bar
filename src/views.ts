import {
  T,
  h,
  segments,
  palette,
  actionStyle,
  iconButton,
  panel,
  section,
  setup,
  topbar,
  type Child,
  type Status,
  type VNode,
} from "./shared/kit.ts";
import { ago } from "./shared/format.ts";
import { copyText } from "./shared/service.ts";
import { DNS_TYPES, type Tab } from "./api.ts";
import type { DomainModel } from "./state.ts";
import { priceText } from "./domain.ts";
import { homeView } from "./home.ts";

function status(m: DomainModel): Status {
  if (m.error) return { text: m.error, tone: "warning" };
  if (m.busy) return { text: m.label("查询中…", "Looking up…"), tone: "accent" };
  return m.credits
    ? {
        text: m.label(
          `剩余 ${m.credits.availablePoints} 积分`,
          `${m.credits.availablePoints} credits left`,
        ),
      }
    : { text: m.label("域名注册、DNS 与报价", "Registration, DNS and prices") };
}

function queryButton(m: DomainModel, kind: Tab, cached: boolean): VNode {
  const cost = m.cost;
  if (cost === undefined || !m.credits)
    return h("Button", {
      tw: actionStyle(false),
      text: m.label("刷新积分与费用", "Refresh credits and fees"),
      onClick: () => void m.refreshCredits(),
    });
  const low = m.credits.availablePoints < cost;
  const name = low
    ? m.label("积分不足", "Insufficient credits")
    : cached
      ? m.label("重新查询", "Query again")
      : m.label("查询", "Query");
  const key = m.queryKey;
  const balance = m.credits;
  return h("PrimaryButton", {
    key: `query-${kind}`,
    text: `${name} · ${cost} ${m.label("积分", cost === 1 ? "credit" : "credits")}`,
    tw: "w-full " + actionStyle(!low),
    disabled: m.busy || low,
    onClick: () => {
      if (m.credits === balance) m.confirmQuery(key, cost);
    },
  });
}

function fact(m: DomainModel, name: string, value: string | undefined, copy = false): VNode {
  return h(
    "Row",
    { tw: `h-10 gap-3 items-center min-w-0 border-b border-[${palette().line}]` },
    T(name, { tw: `w-[82px] shrink-0 text-[13px] text-[${palette().muted}]` }),
    T(value || "—", {
      ...(value ? { tooltip: value } : {}),
      tw: "flex-1 min-w-0 text-[14px] text-right truncate font-medium",
    }),
    copy && value
      ? iconButton("copy", () => void copyText(value, m.lang), { tooltip: m.label("复制", "Copy") })
      : null,
  );
}

function hint(text: string): VNode {
  return T(text, { tw: `py-3 text-[14px] text-[${palette().muted}]` });
}

function whois(m: DomainModel): Child[] {
  const w = m.whois;
  if (!w)
    return [
      hint(m.label("查看注册商、到期日与名称服务器", "See registrar, expiry and nameservers")),
    ];
  return [
    fact(m, m.label("注册商", "Registrar"), w.registrar),
    fact(m, m.label("到期", "Expires"), w.expiresAt?.slice(0, 10)),
    w.createdAt ? fact(m, m.label("创建", "Created"), w.createdAt.slice(0, 10)) : null,
    w.updatedAt ? fact(m, m.label("更新", "Updated"), w.updatedAt.slice(0, 10)) : null,
    w.statuses?.length ? fact(m, m.label("状态", "Status"), w.statuses.join(", ")) : null,
    w.nameservers?.length ? section(m.label("名称服务器", "Nameservers")) : null,
    ...(w.nameservers ?? []).map((name) => fact(m, "NS", name, true)),
  ];
}

function dns(m: DomainModel): Child[] {
  const result = m.dns;
  return [
    h(
      "Row",
      { tw: "py-2 items-center gap-2 justify-between" },
      T(m.label("记录类型", "Record type"), { tw: "text-[14px]" }),
      h("Select", {
        tw: actionStyle(false) + " px-3",
        value: m.dnsType,
        options: DNS_TYPES,
        onChange: (value: string) => m.setDnsType(value),
      }),
    ),
    ...(result
      ? result.probes.flatMap((probe) => [
          section(
            `${probe.regionHint.toUpperCase()} · ${[probe.city, probe.colo].filter(Boolean).join(" · ")}`,
            probe.status === "ok" ? null : T(probe.status, { tw: "text-[11px] text-warning" }),
          ),
          ...(probe.records.length
            ? probe.records.map((record) => fact(m, record.ttlLabel, record.value, true))
            : [
                hint(
                  probe.status === "empty"
                    ? m.label("无记录", "No records")
                    : m.label("未取得记录", "No records received"),
                ),
              ]),
        ])
      : [
          hint(m.label("在多个区域解析，比较各地结果", "Resolve from several regions and compare")),
        ]),
  ];
}

function prices(m: DomainModel): Child[] {
  const p = m.prices;
  if (!p)
    return [
      hint(
        m.label(
          "查看注册、续费与转移报价（美元）",
          "Compare registration, renewal and transfer prices in USD",
        ),
      ),
    ];
  return [
    fact(m, m.label("注册", "Register"), priceText(p.quote?.registration)),
    fact(m, m.label("续费", "Renew"), priceText(p.quote?.renewal)),
    fact(m, m.label("转移", "Transfer"), priceText(p.quote?.transfer)),
    T(
      [
        p.quote?.fetchedAt
          ? `${p.stale ? m.label("报价已过期 · ", "Stale · ") : ""}${p.quote.fetchedAt.slice(0, 10)}`
          : "",
        m.label(
          "USD / 年；未知显示 —，以注册商结算为准",
          "USD / year; unknown shows —; checkout is final",
        ),
      ]
        .filter(Boolean)
        .join(" · "),
      { tw: `pt-3 text-[12px] text-[${palette().muted}]` },
    ),
  ];
}

function domainView(m: DomainModel): Child[] {
  const tabs: Tab[] = m.domain.includes("_") ? ["dns"] : ["whois", "dns", "prices"];
  const names = tabs.length === 1 ? ["DNS"] : ["WHOIS", "DNS", m.label("报价", "Prices")];
  const registered = m.whois?.registered;
  const cached = m.result;
  const who = m.tab === "whois" ? m.whois : null;
  const queried = who?.queriedAt ? Date.parse(who.queriedAt) : m.queriedAt;
  const summary = [who?.source, queried ? ago(queried, m.lang) : ""].filter(Boolean).join(" · ");
  return [
    h(
      "Row",
      { tw: "items-center gap-2 pt-4" },
      iconButton("back", () => m.home(), { tooltip: m.label("返回关注列表", "Back to watches") }),
      h(
        "Column",
        { tw: "flex-1 min-w-0 gap-0.5" },
        T(m.whois?.unicodeDomain || m.domain, {
          tooltip: m.domain,
          tw: "text-[17px] font-semibold truncate",
        }),
        T(
          registered === true
            ? m.label("已注册", "Registered")
            : registered === false
              ? m.label("未注册", "Unregistered")
              : m.label("注册状态未确认", "Registration unconfirmed"),
          { tw: `text-[11px] ${registered === false ? "text-success" : "text-textMuted"}` },
        ),
      ),
      iconButton("copy", () => void copyText(m.domain, m.lang), {
        tooltip: m.label("复制域名", "Copy domain"),
      }),
    ),
    h(
      "Row",
      { tw: "items-center gap-2 pt-[15px] pb-1" },
      segments("lookup-kind", names, tabs.indexOf(m.tab), (value) => m.setTab(tabs[value]!)),
    ),
    h(
      "Scroll",
      { tw: "flex-1 min-h-0" },
      h("Column", {}, ...(m.tab === "whois" ? whois(m) : m.tab === "dns" ? dns(m) : prices(m))),
    ),
    cached
      ? h(
          "Row",
          { tw: "items-center pt-2 shrink-0" },
          T(summary, { tw: `flex-1 text-[12px] text-[${palette().muted}]` }),
          iconButton("copy", () => void copyText(JSON.stringify(cached, null, 2), m.lang), {
            tooltip: m.label("复制查询摘要", "Copy lookup summary"),
          }),
        )
      : null,
    h("Column", { tw: "pt-3 shrink-0" }, queryButton(m, m.tab, Boolean(cached))),
  ];
}

function detailHeight(m: DomainModel): number {
  if (!m.result) return m.tab === "dns" ? 306 : 276;
  if (m.tab === "prices") return 424;
  if (m.tab === "dns") {
    const content =
      m.dns?.probes.reduce((height, p) => height + 32 + 40 * Math.max(1, p.records.length), 0) ?? 0;
    return Math.min(560, 320 + content);
  }
  const w = m.whois;
  const rows = 2 + [w?.createdAt, w?.updatedAt, w?.statuses?.length].filter(Boolean).length;
  const servers = w?.nameservers?.length ?? 0;
  return Math.min(560, 260 + 40 * (rows + servers) + (servers ? 32 : 0));
}

export function view(m: DomainModel): VNode {
  if (!m.connected)
    return panel(440, 300, [
      topbar("Domain.Pizza", { text: "" }),
      setup({
        icon: "link",
        title: m.label("连接 Domain.Pizza", "Connect to Domain.Pizza"),
        body: m.label(
          "在看板设置中填入只读 API Key。关注列表免费，查询前会显示所需积分。",
          "Add a read API key in settings. Watches are free. Review the credit cost before each lookup.",
        ),
        action: {
          label: m.label("获取 API Key", "Get an API key"),
          onClick: () => $metrix.openURL("https://domain.pizza/docs/openapi"),
        },
      }),
    ]);
  if (!m.domain) return homeView(m);
  return panel(440, detailHeight(m), [
    topbar("Domain.Pizza", status(m), () => $metrix.openURL("https://domain.pizza")),
    m.busy ? h("Progress", { value: -1, height: 2 }) : null,
    ...domainView(m),
  ]);
}
