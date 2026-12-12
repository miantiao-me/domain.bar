import { ICON_NAMES, SVG_BODIES, type IconName } from "./icons.ts";

export type Child = VNode | string | number | boolean | null | undefined;

export interface VNode {
  type: string;
  props?: Record<string, unknown>;
  key?: string;
  children?: Child[];
}

export function h(
  type: string,
  props?: Record<string, unknown> | null,
  ...children: (Child | Child[])[]
): VNode {
  return {
    type,
    props: props ?? {},
    children: children
      .flat()
      .filter((child): child is Child => child !== null && child !== undefined && child !== false),
  };
}

export function T(text: string, props: Record<string, unknown> = {}): VNode {
  return h("Text", { text, ...props });
}

const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">';

export function iconSvg(name: keyof typeof SVG_BODIES): string {
  return SVG_OPEN + SVG_BODIES[name] + "</svg>";
}

export function Icon(name: IconName, size = 14, color?: string): VNode {
  return h("Icon", {
    name: ICON_NAMES[name],
    width: size,
    height: size,
    ...(color ? { textColor: color } : {}),
  });
}

export function iconButton(
  name: IconName,
  onClick: () => void,
  { tooltip }: { tooltip: string },
): VNode {
  return h(
    "ButtonBase",
    {
      width: 28,
      height: 28,
      center: true,
      label: tooltip,
      tooltip,
      onClick,
      tw: "rounded-lg shrink-0 focus-visible:bg-surfacePressed cursor-pointer hover:bg-surfaceHover active:bg-surfacePressed",
    },
    Icon(name, 14, "textMuted"),
  );
}

interface DarkQuery {
  matches: boolean;
  addEventListener?: (type: "change", listener: () => void) => void;
}

let darkQuery: DarkQuery | null | undefined;

export function prefersDark(): boolean {
  if (darkQuery === undefined) {
    const media = (globalThis as { matchMedia?: (query: string) => DarkQuery }).matchMedia;
    darkQuery = media ? media("(prefers-color-scheme: dark)") : null;
    darkQuery?.addEventListener?.("change", () => $metrix.invalidate());
  }
  return darkQuery?.matches ?? false;
}

const light = {
  paper: "#f6f6f8",
  ink: "#19191c",
  muted: "#60606b",
  field: "#e6e6eb",
  line: "#d9d9de",
  accent: "#b92737",
  onAccent: "#f6f6f8",
};
const dark = {
  paper: "#141416",
  ink: "#f5f5f7",
  muted: "#a1a1aa",
  field: "#29292e",
  line: "#303034",
  accent: "#ff6363",
  onAccent: "#141416",
};

export function palette() {
  return prefersDark() ? dark : light;
}

export function panel(width: number, height: number, children: Child[], inset = true): VNode {
  const c = palette();
  return h(
    "Column",
    {
      preferredWidth: width,
      preferredHeight: height,
      safeArea: true,
      material: { type: "glass", style: "clear", tint: "surface", interactive: false },
      tw: "size-full",
    },
    h(
      "Themed",
      {
        theme: prefersDark() ? "dark" : "light",
        tw: `size-full bg-[${c.paper}] text-[${c.ink}] rounded-[12px] border border-[${c.line}] ${inset ? "p-4" : ""}`,
      },
      ...children,
    ),
  );
}

export interface Status {
  text: string;
  tone?: "warning" | "accent";
}

export function topbar(title: string, status: Status, open?: () => void): VNode {
  const c = palette();
  return h(
    "Row",
    { tw: "items-center gap-3 h-[25px] shrink-0" },
    open
      ? h(
          "ButtonBase",
          {
            label: title,
            tooltip: "https://domain.pizza",
            onClick: open,
            tw: "cursor-pointer hover:opacity-80 focus-visible:bg-surfaceHover",
          },
          T(title, { tw: "text-[16px] font-bold" }),
        )
      : T(title, { tw: "text-[16px] font-bold" }),
    T(status.text, {
      tw: `flex-1 min-w-0 text-right truncate text-[12px] text-[${status.tone ? c.accent : c.muted}]`,
      ...(status.tone === "warning" ? { tooltip: status.text } : {}),
    }),
  );
}

export function actionStyle(primary: boolean): string {
  const c = palette();
  return `h-9 rounded-[8px] border-0 font-semibold text-[14px] bg-[${primary ? c.accent : c.field}] text-[${primary ? c.onAccent : c.ink}] hover:opacity-90 active:opacity-80 focus-visible:border-focus focus-visible:border`;
}

export function segments(
  key: string,
  labels: string[],
  value: number,
  onChange: (i: number) => void,
): VNode {
  const c = palette();
  return h(
    "SegmentedBase",
    { key, value, onChange },
    h(
      "Part",
      {
        name: "track",

        tw: `flex-row h-9 p-[3px] gap-[3px] rounded-[9px] bg-[${c.field}] flex-1`,
      },
      labels.map((label, index) =>
        h(
          "Part",
          {
            name: "segment",
            index,
            center: true,
            tw: `flex-1 h-full rounded-[8px] cursor-pointer focus-visible:border focus-visible:border-focus ${index === value ? "bg-[" + c.paper + "] shadow-sm" : "hover:bg-[" + c.paper + "]/50"}`,
          },
          T(label, { tw: `text-[13px] font-semibold text-[${c.ink}]` }),
        ),
      ),
    ),
  );
}

export function section(title: string, trailing?: Child): VNode {
  return h(
    "Row",
    { tw: "items-center pt-3 pb-1 shrink-0" },
    T(title, { tw: "flex-1 text-[11px] font-medium text-textMuted" }),
    trailing ?? null,
  );
}

export function setup(options: {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
}): VNode {
  return h(
    "Column",
    { tw: "flex-1 min-h-0 items-center justify-center gap-2 px-8 py-6" },
    Icon(options.icon, 24, "textMuted"),
    T(options.title, { tw: "text-[14px] font-semibold text-center" }),
    T(options.body, { tw: "text-[12px] text-textMuted text-center leading-snug" }),
    options.action
      ? h("Button", {
          text: options.action.label,
          onClick: options.action.onClick,
          tw: "mt-2 px-3 " + actionStyle(true),
        })
      : null,
  );
}
