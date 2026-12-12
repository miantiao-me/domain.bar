import { h, T, palette, Icon, actionStyle, panel, type VNode } from "./shared/kit.ts";
import { dateLabel, daysLeft, when } from "./shared/format.ts";
import type { Watch } from "./api.ts";
import type { DomainModel } from "./state.ts";

function expiryText(m: DomainModel, days: number): string {
  if (days < 0) return m.label("已到期", "Expired");
  if (!days) return m.label("不足 1 天", "< 1 day");
  return m.label(`剩 ${days} 天`, days === 1 ? "1 day left" : `${days} days left`);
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
      key: (recent ? "recent-" : "") + item.domain,
      label: item.domain,
      tooltip: recent ? item.domain : item.domain + " · " + date,
      ...(selected && m.highlighted ? { scrollIntoView: { block: "nearest" } } : {}),
      onClick: () => m.select(item.domain),
      tw: `flex-row items-center gap-[10px] px-3 h-10 rounded-[8px] cursor-pointer ${selected ? "bg-[" + c.field + "]" : ""} hover:bg-[${c.field}] focus-visible:bg-[${c.field}] active:bg-[${c.line}]`,
    },
    Icon(recent ? "clock" : "globe", 16, urgent ? c.accent : c.muted),
    T(item.domain, { truncateMiddle: true, tw: "flex-1 min-w-0 truncate text-[13px] font-medium" }),
    !recent ? T(date, { tw: `text-[11px] font-normal tabular-nums text-[${c.muted}]` }) : null,
    days !== null
      ? T(expiryText(m, days), {
          tw: `min-w-[82px] text-right text-[12px] font-medium tabular-nums text-[${urgent ? c.accent : c.muted}]`,
        })
      : null,
  );
}

export function homeView(m: DomainModel): VNode {
  const c = palette();
  const { filter, watches, recent, options, selected } = m.commands;
  const submit = () => m.submit();
  const caption = (value: string) =>
    T(value, { tw: `px-3 h-7 pt-1.5 text-[11px] font-medium text-[${c.muted}]` });
  const height =
    56 + 28 + options.length * 40 + (recent.length ? 28 : 0) + (m.nextCursor ? 42 : 0) + 54;
  return panel(
    440,
    Math.min(540, Math.max(224, height)),
    [
      h(
        "Row",
        { tw: `h-14 items-center gap-[10px] px-[18px] border-b border-[${c.line}] shrink-0` },
        Icon("search", 19, c.accent),
        h("TextInput", {
          key: "filter",
          autoFocus: true,
          value: m.input,
          placeholder: m.label("筛选关注或输入域名…", "Filter watches or enter a domain…"),
          placeholderColor: c.muted,
          onChange: (value: string) => m.filter(value),
          shortcuts: { Down: () => m.move(1), Up: () => m.move(-1) },
          onSubmit: submit,
          tw: `flex-1 min-w-0 px-0 text-[15px] border-0 bg-transparent text-[${c.ink}]`,
        }),
        m.credits
          ? T(
              m.label(`${m.credits.availablePoints} 积分`, `${m.credits.availablePoints} credits`),
              {
                tw: `text-[11px] text-[${c.muted}] tabular-nums`,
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
          caption(m.label(`关注的域名 · ${watches.length}`, `Watched domains · ${watches.length}`)),
          ...watches.map((w) => command(m, w, w.domain === selected)),
          !options.length
            ? T(
                filter
                  ? m.label("回车查看域名查询选项", "Press Enter to preview lookup options")
                  : m.watchBusy
                    ? m.label("正在加载…", "Loading…")
                    : m.label("在 Domain.Pizza 添加关注", "Add watches on Domain.Pizza"),
                { tw: `text-[13px] px-3 py-2 text-[${c.muted}]` },
              )
            : null,
          m.nextCursor
            ? h("Button", {
                text: m.label("加载更多", "Load more"),
                disabled: m.watchBusy,
                onClick: () => void m.loadWatch(true),
                tw: actionStyle(false),
              })
            : null,
          recent.length ? caption(m.label("最近查询", "Recent lookups")) : null,
          ...recent.map((domain) => command(m, { domain }, domain === selected, true)),
        ),
      ),
      h(
        "Row",
        { tw: `h-10 px-4 items-center gap-2 border-t border-[${c.line}] shrink-0` },
        h(
          "ButtonBase",
          {
            label: "Domain.Pizza",
            tooltip: "https://domain.pizza",
            onClick: () => $metrix.openURL("https://domain.pizza"),
            tw: "cursor-pointer flex-row items-center gap-1.5",
          },
          Icon("link", 14, c.accent),
          T("Domain.Pizza", { tw: "text-[12px] font-semibold" }),
        ),
        h(
          "ButtonBase",
          {
            label: m.label("刷新关注和积分", "Refresh watches and credits"),
            tooltip: m.error || m.label("每小时免费刷新", "Refreshes hourly for free"),
            disabled: m.watchBusy,
            onClick: () => void m.refresh(),
            tw: "flex-1 min-w-0 cursor-pointer flex-row justify-start",
          },
          T(
            m.error || m.busy
              ? m.error || m.label("查询中…", "Looking up…")
              : m.watchBusy
                ? m.label("刷新中…", "Refreshing…")
                : m.watchUpdatedAt
                  ? when(m.watchUpdatedAt, m.lang)
                  : m.label("刷新", "Refresh"),
            { tw: `truncate text-[11px] font-normal text-[${m.error ? c.accent : c.muted}]` },
          ),
        ),
        options.length ? h("Row", { tw: "gap-1 items-center" }, keycap("↑"), keycap("↓")) : null,
        selected || filter
          ? h(
              "ButtonBase",
              {
                label: m.label("查看查询选项", "View lookup options"),
                onClick: submit,
                tw: "flex-row items-center gap-1.5 cursor-pointer",
              },
              T(m.label("打开", "Open"), { tw: "text-[12px] font-medium" }),
              keycap("↵"),
            )
          : null,
      ),
    ],
    false,
  );
}
