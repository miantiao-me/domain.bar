import { DNS_TYPES, type Tab } from "./api.ts";
import { priceText } from "./domain.ts";
import { homeView } from "./home.ts";
import { ago } from "./shared/format.ts";
import {
  T,
  h,
  segments,
  palette,
  actionButton,
  iconButton,
  panel,
  section,
  setup,
  toastView,
  topbar,
  Icon,
  type Child,
  type Status,
  type VNode,
} from "./shared/kit.ts";
import type { DomainModel } from "./state.ts";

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
    return actionButton(
      m.label("刷新积分与费用", "Refresh credits and fees"),
      () => void m.refreshCredits(),
      {
        icon: "refresh",
        disabled: m.creditBusy || m.busy,
      },
    );
  const low = m.credits.availablePoints < cost;
  const name = low
    ? m.label("积分不足", "Insufficient credits")
    : cached
      ? m.label("重新查询", "Query again")
      : m.label("查询", "Query");
  const key = m.queryKey;
  const balance = m.credits;
  return actionButton(
    `${name} · ${cost} ${m.label("积分", cost === 1 ? "credit" : "credits")}`,
    () => {
      if (m.credits === balance) m.confirmQuery(key, cost);
    },
    {
      key: `query-${kind}`,
      icon: cached ? "refresh" : "search",
      primary: !low,
      disabled: m.busy || low,
    },
  );
}

function fact(m: DomainModel, name: string, value: string | undefined, copy = false): VNode {
  return h(
    "Row",
    { tw: `h-10 gap-3 items-center min-w-0 border-b border-[${palette().line}]` },
    T(name, { tw: `w-[82px] shrink-0 text-[13px] tabular-nums text-[${palette().muted}]` }),
    T(value || "—", {
      ...(value && value.length > 30 ? { tooltip: value } : {}),
      tw: "flex-1 min-w-0 text-[14px] text-right truncate font-medium tabular-nums",
    }),
    copy && value
      ? iconButton("copy", () => void m.copy(value), { tooltip: m.label("复制", "Copy") })
      : null,
  );
}

function probeStatusLabel(m: DomainModel, value: string): string {
  switch (value.toLowerCase()) {
    case "empty":
      return m.label("无记录", "Empty");
    case "timeout":
      return m.label("超时", "Timeout");
    case "error":
      return m.label("失败", "Error");
    case "nxdomain":
      return m.label("域名不存在", "NXDOMAIN");
    case "servfail":
      return m.label("解析失败", "SERVFAIL");
    case "refused":
      return m.label("被拒绝", "Refused");
    default:
      return value;
  }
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
  const c = palette();
  const label = m.label("记录类型", "Record type");
  return [
    h(
      "Row",
      { tw: "py-2 items-center gap-2 justify-between" },
      T(label, { tw: "text-[14px]" }),
      h(
        "SelectBase",
        {
          key: "dns-type",
          label,
          value: m.dnsType,
          onChange: (value: string) => m.setDnsType(value),
        },
        h(
          "Part",
          {
            name: "trigger",
            focusRingColor: c.accent,
            tw: `flex-row items-center justify-between w-[116px] h-8 px-3 rounded-lg bg-[${c.field}] cursor-pointer hover:bg-[${c.line}] active:opacity-80`,
          },
          T(m.dnsType, { tw: `text-[13px] font-semibold text-[${c.ink}]` }),
          Icon("down", 15, c.accent),
        ),
        h(
          "Part",
          {
            name: "popup",
            tw: `mt-1 w-[116px] p-1 rounded-[10px] bg-[${c.surface}] border border-[${c.line}] shadow-md`,
          },
          DNS_TYPES.map((value) =>
            h(
              "Part",
              {
                name: "item",
                value,
                label: value,
                tw: `flex-row items-center justify-between h-[26px] px-2 rounded-md cursor-pointer highlighted:bg-[${c.field}] active:bg-[${c.line}]`,
              },
              T(value, { tw: `text-[13px] text-[${c.ink}]` }),
              value === m.dnsType ? Icon("check", 14, c.accent) : null,
            ),
          ),
        ),
      ),
    ),
    ...(result
      ? result.probes.flatMap((probe) => [
          section(
            `${probe.regionHint.toUpperCase()} · ${[probe.city, probe.colo].filter(Boolean).join(" · ")}`,
            probe.status === "ok"
              ? null
              : T(probeStatusLabel(m, probe.status), {
                  tw: `text-[11px] text-[${probe.status === "empty" ? c.muted : c.urgent}]`,
                }),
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
      { tw: `pt-3 text-[12px] tabular-nums text-[${palette().muted}]` },
    ),
  ];
}

function domainView(m: DomainModel): Child[] {
  const c = palette();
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
          ...(m.domain.length > 32 ? { tooltip: m.domain } : {}),
          dragData: { text: m.domain },
          tw: "text-[17px] font-semibold truncate",
        }),
        T(
          registered === true
            ? m.label("已注册", "Registered")
            : registered === false
              ? m.label("未注册", "Unregistered")
              : m.label("注册状态未确认", "Registration unconfirmed"),
          { tw: `text-[11px] text-[${registered === false ? c.ok : c.muted}]` },
        ),
      ),
      iconButton("copy", () => void m.copy(m.domain), {
        tooltip: m.label("复制域名", "Copy domain"),
      }),
    ),
    h(
      "Row",
      { tw: "items-center gap-2 pt-[15px] pb-1" },
      segments(
        "lookup-kind",
        m.label("查询类型", "Lookup type"),
        names,
        tabs.indexOf(m.tab),
        (value) => m.setTab(tabs[value]!),
      ),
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
          T(summary, { tw: `flex-1 text-[12px] tabular-nums text-[${c.muted}]` }),
          iconButton("copy", () => void m.copy(JSON.stringify(cached, null, 2)), {
            tooltip: m.label("复制查询摘要", "Copy lookup summary"),
          }),
        )
      : null,
    h("Column", { tw: "pt-3 shrink-0" }, queryButton(m, m.tab, Boolean(cached))),
  ];
}

export function view(m: DomainModel): VNode {
  if (!m.connected) {
    const hasSettings = Boolean($metrix.settings);
    const actions = [
      ...(hasSettings
        ? [
            {
              label: m.label("打开设置", "Open settings"),
              icon: "settings" as const,
              primary: true,
              onClick: () => void $metrix.settings?.open({ section: "inputs" }),
            },
          ]
        : []),
      {
        label: m.label("获取 API Key", "Get an API key"),
        icon: "external" as const,
        primary: !hasSettings,
        onClick: () => $metrix.openURL("https://domain.pizza/docs/openapi"),
      },
    ];
    return panel(400, 300, [
      topbar("Domain.Pizza", { text: "" }),
      setup({
        icon: "link",
        title: m.label("连接 Domain.Pizza", "Connect to Domain.Pizza"),
        body: m.label(
          "在看板设置中填入只读 API Key。关注列表免费，查询前会显示所需积分。",
          "Add a read API key in settings. Watches are free. Review the credit cost before each lookup.",
        ),
        actions,
      }),
    ]);
  }
  if (!m.domain) return homeView(m);
  return panel(
    400,
    466,
    [
      topbar("Domain.Pizza", status(m), () => $metrix.openURL("https://domain.pizza")),
      m.busy
        ? h("Progress", {
            value: -1,
            height: 2,
            radius: 0,
            fillWidth: true,
            shrink: 0,
            background: palette().line,
            textColor: palette().accent,
            label: m.label("查询中", "Looking up"),
          })
        : h("Box", { height: 2 }),
      ...domainView(m),
      toastView(m.toast, m.label("关闭", "Dismiss"), () => m.dismissToast()),
    ],
    true,
    { Escape: () => m.home() },
  );
}
