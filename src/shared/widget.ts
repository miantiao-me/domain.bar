import { h, type VNode } from "./kit.ts";

// System widgets accept only a display subset of the panel components and are
// never redrawn as time passes: times are absolute, nothing is interactive.

export type Family = "small" | "medium" | "large";
export function widgets(build: (family: Family) => VNode): Record<Family, VNode> {
  const windows = $metrix.platform === "windows";
  return {
    small: build(windows ? "medium" : "small"),
    medium: build(windows ? "small" : "medium"),
    large: build("large"),
  };
}

export function wText(text: string, props: Record<string, unknown> = {}): VNode {
  return h("Text", { text, maxLines: 1, ...props });
}

// Semantic colors rasterize gray in widget icons, so tinted icons need hex.
export function wIcon(svg: string, size = 14, color?: string): VNode {
  return h("Icon", { svg, size, ...(color ? { color } : {}) });
}

// `color` is the dashboard's brand hex, matching its app icon.
export function wHeader(
  svg: string,
  title: string,
  trailing?: VNode | null,
  color?: string,
): VNode {
  return h(
    "Row",
    { gap: 6, alignItems: "center" },
    wIcon(svg, 14, color),
    wText(title, { fontSize: 13, fontWeight: 600 }),
    h("Spacer"),
    trailing ?? null,
  );
}

// Loading, failure and setup share one quiet layout under the header.
export function wNote(header: VNode, message: string, detail?: string): VNode {
  return h(
    "Column",
    { gap: 6 },
    header,
    h("Spacer"),
    wText(message, { fontSize: 13, fontWeight: 600, maxLines: 2 }),
    detail ? wText(detail, { fontSize: 11, color: "secondary", maxLines: 3 }) : null,
    h("Spacer"),
  );
}
