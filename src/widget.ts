import type { Watch } from "./api.ts";
import { byExpiry } from "./domain.ts";
import { dateLabel, daysLeft } from "./shared/format.ts";
import { h, palette, iconSvg, type VNode } from "./shared/kit.ts";
import { wHeader, wNote, wText, widgets, type Family } from "./shared/widget.ts";
import type { DomainModel } from "./state.ts";
const MARK = iconSvg("link");

function widget(m: DomainModel, family: Family, watches: Watch[]): VNode {
  const c = palette();
  const header = wHeader(MARK, "Domain.Pizza", null, c.accent);
  if (!m.connected)
    return wNote(
      header,
      m.label("尚未连接", "Not connected"),
      m.label("在看板设置中填入 API Key", "Add an API key in settings"),
    );
  if (!m.watchUpdatedAt)
    return wNote(
      header,
      m.error
        ? m.label("无法读取关注", "Cannot load watches")
        : m.label("正在读取关注…", "Loading watches…"),
    );
  if (!watches.length) return wNote(header, m.label("暂无到期记录", "No expiration dates"));
  const square = family === "small";
  const large = family === "large";
  const next = watches[0]!;
  const days = daysLeft(next)!;
  const overdue = days < 0;
  const name = (domain: string) =>
    domain.length > 22 ? domain.slice(0, 10) + "…" + domain.slice(-11) : domain;
  const remaining = (n: number) =>
    n < 0
      ? m.label("已到期", "Expired")
      : n === 0
        ? m.label("不足 1 天", "< 1 day")
        : m.label(`${n} 天`, n === 1 ? "1 day" : `${n} days`);
  const watchCount = wText(
    m.label(
      `${m.watch.length}${m.nextCursor ? "+" : ""} 个关注`,
      `${m.watch.length}${m.nextCursor ? "+" : ""} watched`,
    ),
    { fontSize: 11, color: "secondary" },
  );
  const number = wText(remaining(days), {
    fontSize: overdue ? 22 : days > 999 ? 19 : 25,
    fontWeight: 600,
    color: days <= 30 ? c.urgent : c.accent,
  });
  const dueDate = dateLabel(next.expiresAt!, m.lang);
  const label = wText(
    square
      ? m.label(`到期 ${dueDate}`, `Due ${dueDate}`)
      : overdue
        ? m.label("已过期", "Overdue")
        : m.label("最近到期", "Expires next"),
    { fontSize: 11, color: overdue && !square ? c.urgent : "secondary" },
  );
  const domain = wText(name(next.domain), {
    fontSize: square ? 12 : 13,
    fontWeight: 600,
    maxLines: square ? 2 : 1,
  });
  if (square) return h("Column", { gap: 5 }, header, h("Spacer"), label, number, domain);
  return h(
    "Column",
    { gap: large ? 8 : 4 },
    wHeader(MARK, "Domain.Pizza", watchCount, c.accent),
    watches.length === 1 ? h("Spacer") : null,
    h(
      "Row",
      { gap: 8, alignItems: "center" },
      h("Column", { gap: 2, width: 124 }, label, number),
      h("Column", { gap: 3 }, domain, wText(dueDate, { fontSize: 11, color: "secondary" })),
    ),
    large && watches.length > 1 ? h("Divider") : null,
    ...watches.slice(1, large ? 9 : 4).map((item) => {
      const itemDays = daysLeft(item)!;
      return h(
        "Row",
        { gap: 6, alignItems: "center" },
        wText(name(item.domain), { fontSize: 12, fontWeight: 500 }),
        h("Spacer"),
        wText(dateLabel(item.expiresAt!, m.lang), { fontSize: 11, color: "secondary" }),
        h(
          "Column",
          { width: 68 },
          wText(remaining(itemDays), {
            fontSize: 11,
            textAlign: "end",
            color: itemDays <= 30 ? c.urgent : "primary",
          }),
        ),
      );
    }),
    h("Spacer"),
  );
}

export function widgetView(m: DomainModel): Record<Family, VNode> {
  const watches = byExpiry(
    m.watch.filter((item) => typeof item.expiresAt === "number" && Number.isFinite(item.expiresAt)),
  );
  return widgets((family) => widget(m, family, watches));
}
