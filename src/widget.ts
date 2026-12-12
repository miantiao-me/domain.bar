import { h, palette, iconSvg, type VNode } from "./shared/kit.ts";
import { dateLabel, daysLeft } from "./shared/format.ts";
import { wHeader, wNote, wText, widgets, type Family } from "./shared/widget.ts";
import type { Watch } from "./api.ts";
import type { DomainModel } from "./state.ts";
import { byExpiry } from "./domain.ts";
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
  if (!watches.length)
    return wNote(header, m.label("暂无即将到期的域名", "No upcoming expirations"));
  if (family === "small") {
    const next = watches[0]!;
    const days = daysLeft(next)!;
    return h(
      "Column",
      { gap: 4 },
      header,
      h("Spacer"),
      wText(m.label("最近到期", "Expires next"), { fontSize: 11, color: "secondary" }),
      wText(next.domain, { fontSize: 15, fontWeight: 700, maxLines: 2 }),
      h(
        "Row",
        { gap: 3, alignItems: "end" },
        wText(days === 0 ? "< 1" : String(days), {
          fontSize: 24,
          fontWeight: 700,
          color: days <= 30 ? c.accent : "primary",
        }),
        wText(m.label("天", days === 1 ? "day" : "days"), {
          fontSize: 11,
          color: "secondary",
        }),
      ),
    );
  }
  const count = family === "large" ? 9 : 4;
  return h(
    "Column",
    { gap: family === "large" ? 15 : 7 },
    wHeader(
      MARK,
      "Domain.Pizza",
      wText(m.label("即将到期", "Expiring soon"), { fontSize: 11, color: "secondary" }),
      c.accent,
    ),
    family === "medium" ? h("Spacer") : null,
    ...watches.slice(0, count).map((item) => {
      const days = daysLeft(item)!;
      return h(
        "Row",
        { gap: 8, alignItems: "center" },
        wText(item.domain, {
          fontSize: family === "large" ? 14 : 12,
          fontWeight: 500,
          maxLines: 1,
        }),
        h("Spacer"),
        wText(dateLabel(item.expiresAt!, m.lang), {
          fontSize: 11,
          color: "secondary",
        }),
        wText(days === 0 ? m.label("不足 1 天", "< 1d") : m.label(`${days} 天`, `${days}d`), {
          fontSize: 12,
          fontWeight: 600,
          color: days <= 30 ? c.accent : "primary",
        }),
      );
    }),
    m.nextCursor
      ? wText(
          m.label(
            `仅含已加载的前 ${m.watch.length} 个关注`,
            `First ${m.watch.length} watches only`,
          ),
          { fontSize: 10, color: "secondary" },
        )
      : null,
    h("Spacer"),
  );
}

export function widgetView(m: DomainModel): Record<Family, VNode> {
  const now = Date.now();
  const watches = byExpiry(m.watch.filter((item) => item.expiresAt && item.expiresAt >= now));
  return widgets((family) => widget(m, family, watches));
}
