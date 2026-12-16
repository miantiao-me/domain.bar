import type { Tab, Watch } from "./api.ts";
import { normalizeDomain } from "./domain.ts";
import { dateLabel, daysLeft, when } from "./shared/format.ts";
import { h, T, palette, Icon, actionButton, panel, toastView, type VNode } from "./shared/kit.ts";
import type { DomainModel } from "./state.ts";

function expiryText(m: DomainModel, days: number): string {
  if (days < 0) return m.label("已到期", "Expired");
  if (!days) return m.label("不足 1 天", "< 1 day");
  return m.label(`${days} 天`, days === 1 ? "1 day" : `${days} days`);
}

function keycap(text: string): VNode {
  const c = palette();
  return T(text, {
    tw: `text-[11px] font-mono font-medium rounded-[5px] px-[6px] py-[2px] bg-[${c.ink}]/10 text-[${c.muted}]`,
  });
}

function command(m: DomainModel, item: Watch, selected: boolean, recent = false): VNode {
  const c = palette();
  const days = daysLeft(item);
  const urgent = days !== null && days <= 30;
  const date = item.expiresAt
    ? dateLabel(item.expiresAt, m.lang)
    : m.label("到期日未知", "Expiry unknown");
  return h(
    "ButtonBase",
    {
      focusRingColor: c.accent,
      focusRingOffset: -2,
      key: (recent ? "recent-" : "") + item.domain,
      label: item.domain,
      dragData: { text: item.domain },
      ...(!recent
        ? { tooltip: `${item.domain} · ${date}` }
        : item.domain.length > 28
          ? { tooltip: item.domain }
          : {}),
      ...(selected ? { current: "item" } : {}),
      ...(selected && m.highlighted ? { scrollIntoView: { block: "nearest" } } : {}),
      onClick: () => m.select(item.domain),
      tw: `flex-row items-center gap-[10px] px-[10px] h-10 shrink-0 rounded-[8px] cursor-pointer ${selected ? "bg-[" + c.field + "]" : ""} hover:bg-[${c.field}] focus-visible:bg-[${c.field}] active:bg-[${c.line}]`,
    },
    Icon(recent ? "clock" : "globe", 15, selected ? c.accent : c.muted),
    T(item.domain, { truncateMiddle: true, tw: "flex-1 min-w-0 truncate text-[13px] font-medium" }),
    !recent
      ? T(days === null ? m.label("未知", "Unknown") : expiryText(m, days), {
          tw: `shrink-0 text-right text-[11px] font-medium tabular-nums text-[${urgent ? c.urgent : c.muted}]`,
        })
      : null,
  );
}

function typedDomain(value: string): string {
  if (!value) return "";
  try {
    return normalizeDomain(value, true);
  } catch {
    return "";
  }
}

function preview(m: DomainModel, target: string, watch?: Watch): VNode {
  const c = palette();
  const action = (tab: Tab, label: string) =>
    h(
      "ButtonBase",
      {
        focusRingColor: c.accent,
        label,
        onClick: () => m.select(target, tab),
        tw: `h-7 px-1.5 rounded-md cursor-pointer items-center justify-center hover:bg-[${c.field}] active:bg-[${c.line}] focus-visible:bg-[${c.field}]`,
      },
      T(label, { tw: `text-[12px] font-medium text-[${c.accent}]` }),
    );
  return h(
    "Column",
    {
      tw: `h-[78px] px-[18px] justify-center gap-2 shrink-0 bg-[${c.surface}] border-t border-[${c.line}]`,
    },
    h(
      "Row",
      { tw: "items-center gap-3" },
      T(target || m.label("输入域名或网址", "Enter a domain or URL"), {
        truncateMiddle: true,
        ...(target
          ? { ...(target.length > 28 ? { tooltip: target } : {}), dragData: { text: target } }
          : {}),
        tw: "flex-1 min-w-0 truncate text-[13px] font-semibold",
      }),
      T(watch?.expiresAt ? dateLabel(watch.expiresAt, m.lang) : m.label("仅预览", "Preview only"), {
        tw: `shrink-0 text-[11px] tabular-nums text-[${c.muted}]`,
      }),
    ),
    h(
      "Row",
      { tw: "items-center h-7 gap-1" },
      T(m.label("查询前显示所需积分", "Review fees before querying"), {
        tw: `flex-1 min-w-0 truncate text-[12px] text-[${c.muted}]`,
      }),
      target && !target.includes("_") ? action("whois", "WHOIS") : null,
      target ? action("dns", "DNS") : null,
      target && !target.includes("_") ? action("prices", m.label("报价", "Prices")) : null,
    ),
  );
}

export function homeView(m: DomainModel): VNode {
  const c = palette();
  const { filter, watches, recent, options, selected } = m.commands;
  const submit = () => m.submit();
  const target = selected || typedDomain(m.input);
  const caption = (value: string, trailing = "") =>
    h(
      "Row",
      { tw: `px-[10px] h-[38px] items-center text-[12px] font-medium text-[${c.muted}]` },
      T(value, { tw: "flex-1" }),
      trailing ? T(trailing) : null,
    );
  return panel(
    400,
    466,
    [
      h(
        "Row",
        {
          tw: `h-[52px] items-center gap-3 px-[18px] bg-[${c.surface}] border-b border-[${c.line}] shrink-0`,
        },
        Icon("search", 19, c.accent),
        h("TextInputBase", {
          key: "filter",
          autoFocus: true,
          label: m.label("域名或网址", "Domain or URL"),
          value: m.input,
          placeholder: m.label("筛选或输入域名", "Filter or enter a domain"),
          placeholderColor: c.muted,
          height: 34,
          radius: 6,
          focusRingColor: c.accent,
          caretColor: c.accent,
          selectionColor: c.accent + "42",
          onChange: (value: string) => m.filter(value),
          shortcuts: { Down: () => m.move(1), Up: () => m.move(-1) },
          onSubmit: submit,
          tw: `flex-1 min-w-0 px-1 text-[15px] text-[${c.ink}]`,
        }),
        m.credits
          ? T(
              m.label(`${m.credits.availablePoints} 积分`, `${m.credits.availablePoints} credits`),
              {
                tooltip: String(m.credits.availablePoints),
                tw: `max-w-[130px] truncate text-[11px] text-[${c.muted}] tabular-nums`,
              },
            )
          : null,
      ),
      h(
        "Scroll",
        { tw: "flex-1 min-h-0" },
        h(
          "Column",
          { tw: "px-2 py-2" },
          watches.length || !recent.length
            ? caption(m.label("到期提醒", "Expirations"), m.label("剩余时间", "Time left"))
            : null,
          ...watches.map((w) => command(m, w, w.domain === selected)),
          !options.length
            ? T(
                filter
                  ? m.label("没有匹配的域名", "No matching domains")
                  : m.watchBusy
                    ? m.label("正在加载…", "Loading…")
                    : m.label("在 Domain.Pizza 添加关注", "Add watches on Domain.Pizza"),
                { tw: `text-[13px] px-3 py-2 text-[${c.muted}]` },
              )
            : null,
          m.nextCursor
            ? actionButton(m.label("加载更多", "Load more"), () => void m.loadWatch(true), {
                icon: "down",
                disabled: m.watchBusy,
              })
            : null,
          recent.length ? caption(m.label("最近查询", "Recent lookups")) : null,
          ...recent.map((domain) => command(m, { domain }, domain === selected, true)),
        ),
      ),
      preview(
        m,
        target,
        watches.find((item) => item.domain === target),
      ),
      h(
        "Row",
        { tw: `h-[42px] px-3 items-center gap-1 border-t border-[${c.line}] shrink-0` },
        h(
          "ButtonBase",
          {
            focusRingColor: c.accent,
            label: "Domain.Pizza",
            tooltip: "https://domain.pizza",
            onClick: () => $metrix.openURL("https://domain.pizza"),
            tw: `h-7 px-1 rounded-md cursor-pointer flex-row items-center gap-1.5 hover:bg-[${c.field}] active:bg-[${c.line}] focus-visible:bg-[${c.field}]`,
          },
          Icon("link", 14, c.accent),
          T("Domain.Pizza", { tw: `text-[11px] text-[${c.muted}]` }),
        ),
        h(
          "ButtonBase",
          {
            focusRingColor: c.accent,
            label: m.label("刷新关注和积分", "Refresh watches and credits"),
            tooltip: m.error || m.label("每小时免费刷新", "Refreshes hourly for free"),
            disabled: m.watchBusy,
            ...(m.watchBusy ? {} : { onClick: () => void m.refresh() }),
            tw: `flex-1 min-w-0 h-7 rounded-md px-1 gap-1.5 flex-row items-center justify-start ${m.watchBusy ? "opacity-60" : `cursor-pointer hover:bg-[${c.field}] active:bg-[${c.line}]`}`,
          },
          Icon("refresh", 13, c.muted),
          T(
            m.error || m.busy
              ? m.error || m.label("查询中…", "Looking up…")
              : m.watchBusy
                ? m.label("刷新中…", "Refreshing…")
                : m.watchUpdatedAt
                  ? when(m.watchUpdatedAt, m.lang)
                  : m.label("刷新", "Refresh"),
            {
              tw: `truncate text-[11px] font-normal tabular-nums text-[${m.error ? c.urgent : c.muted}]`,
            },
          ),
        ),
        options.length
          ? h(
              "Row",
              { tw: "gap-1 items-center" },
              keycap("↑ ↓"),
              T(m.label("选择", "Select"), { tw: `text-[11px] text-[${c.muted}]` }),
            )
          : null,
        selected || filter
          ? h(
              "ButtonBase",
              {
                focusRingColor: c.accent,
                label: m.label("查看查询选项", "View lookup options"),
                onClick: submit,
                tw: `h-7 px-1 rounded-md flex-row items-center gap-1.5 cursor-pointer hover:bg-[${c.field}] active:bg-[${c.line}] focus-visible:bg-[${c.field}]`,
              },
              T(m.label("预览", "Preview"), { tw: `text-[11px] text-[${c.muted}]` }),
              keycap("↵"),
            )
          : null,
      ),
      toastView(m.toast, m.label("关闭", "Dismiss"), () => m.dismissToast()),
    ],
    false,
  );
}
