import type { Watch } from "../api.ts";
import { t, type Lang } from "./lang.ts";

const DAY = 86_400_000;

export function daysLeft(item: Watch): number | null {
  return typeof item.expiresAt === "number" && Number.isFinite(item.expiresAt)
    ? Math.floor((item.expiresAt - Date.now()) / DAY)
    : null;
}

export function ago(ts: number, lang: Lang): string {
  if (!Number.isFinite(ts) || !ts) return t(lang, "从未", "never");
  const seconds = Math.round((ts - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const later = seconds > 0;
  if (abs < 45) return t(lang, "刚刚", "just now");
  const [value, zh, en] =
    abs < 3600
      ? [Math.round(abs / 60), "分钟", "min"]
      : abs < 86_400
        ? [Math.round(abs / 3600), "小时", "hr"]
        : [Math.round(abs / 86_400), "天", "days"];
  return lang === "zh"
    ? `${value} ${zh}${later ? "后" : "前"}`
    : `${value} ${en} ${later ? "from now" : "ago"}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Absolute time for views that are not redrawn as time passes: "14:32" today,
// otherwise with the date.
export function when(ts: number, lang: Lang): string {
  if (!Number.isFinite(ts)) return "—";
  const date = new Date(ts);
  const hm = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  if (date.toDateString() === new Date().toDateString()) return hm;
  return t(
    lang,
    `${date.getMonth() + 1}月${date.getDate()}日 ${hm}`,
    `${MONTHS[date.getMonth()]} ${date.getDate()}, ${hm}`,
  );
}

export function dateLabel(timestamp: number, lang: Lang): string {
  if (!Number.isFinite(timestamp)) return "—";
  const date = new Date(timestamp);
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  const showYear = Math.abs(timestamp - Date.now()) > 365 * DAY;
  return t(
    lang,
    `${showYear ? year + " 年 " : ""}${month + 1} 月 ${day} 日`,
    `${MONTHS[month]} ${day}${showYear ? ", " + year : ""}`,
  );
}
