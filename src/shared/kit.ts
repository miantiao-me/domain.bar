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
  const c = palette();
  return h(
    "ButtonBase",
    {
      focusRingColor: c.accent,
      width: 28,
      height: 28,
      center: true,
      label: tooltip,
      tooltip,
      onClick,
      tw: `rounded-lg shrink-0 cursor-pointer hover:bg-[${c.field}] active:bg-[${c.line}]`,
    },
    Icon(name, 14, c.muted),
  );
}

interface DarkQuery {
  matches: boolean;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
}

let darkQuery: DarkQuery | null | undefined;
const onThemeChange = () => $metrix.invalidate();

export function prefersDark(): boolean {
  if (darkQuery === undefined) {
    const media = (globalThis as { matchMedia?: (query: string) => DarkQuery }).matchMedia;
    darkQuery = media ? media("(prefers-color-scheme: dark)") : null;
    darkQuery?.addEventListener?.("change", onThemeChange);
  }
  return darkQuery?.matches ?? false;
}

export function stopThemeWatch(): void {
  darkQuery?.removeEventListener?.("change", onThemeChange);
  darkQuery = undefined;
}

const light = {
  paper: "#f9f6f2",
  surface: "#fdfcfb",
  ink: "#44362d",
  muted: "#58514c",
  field: "#e9e3da",
  line: "#ded8d1",
  accent: "#78553c",
  urgent: "#a3000e",
  ok: "#1e6b43",
};
const dark = {
  paper: "#110e0d",
  surface: "#221f1d",
  ink: "#e8e4df",
  muted: "#a9a49e",
  field: "#2d2926",
  line: "#37312d",
  accent: "#bf9572",
  urgent: "#ff847d",
  ok: "#6fd6a0",
};

export function palette() {
  return prefersDark() ? dark : light;
}

export function panel(
  width: number,
  height: number,
  children: Child[],
  inset = true,
  shortcuts?: Record<string, () => void>,
): VNode {
  const c = palette();
  return h(
    "Themed",
    {
      theme: prefersDark() ? "vantablack" : "white",
      preferredWidth: width,
      preferredHeight: height,
      ...(shortcuts ? { shortcuts } : {}),
      tw: `size-full min-w-0 min-h-0 bg-[${c.paper}] text-[${c.ink}]`,
    },
    h(
      "Column",
      {
        safeArea: true,
        tw: `size-full min-w-0 min-h-0 ${inset ? "p-4" : ""}`,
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
            focusRingColor: c.accent,
            tw: "rounded-md cursor-pointer hover:opacity-90 active:opacity-75",
          },
          T(title, { tw: "text-[16px] font-bold" }),
        )
      : T(title, { tw: "text-[16px] font-bold" }),
    T(status.text, {
      tw: `flex-1 min-w-0 text-right truncate tabular-nums text-[12px] text-[${status.tone === "warning" ? c.urgent : status.tone ? c.accent : c.muted}]`,
      ...(status.tone === "warning" && status.text.length > 24 ? { tooltip: status.text } : {}),
    }),
  );
}

export function actionButton(
  label: string,
  onClick: () => void,
  {
    key,
    icon,
    primary,
    disabled = false,
  }: {
    key?: string;
    icon: IconName;
    primary?: boolean;
    disabled?: boolean;
  },
): VNode {
  const c = palette();
  const ink = primary ? c.paper : c.ink;
  return h(
    "ButtonBase",
    {
      ...(key ? { key } : {}),
      label,
      disabled,
      focusRingColor: c.accent,
      background: primary ? c.ink : c.field,
      tw: `flex-row items-center justify-center h-9 gap-1.5 px-3 rounded-[8px] ${disabled ? "opacity-60" : "cursor-pointer hover:opacity-90 active:opacity-75"}`,
      ...(disabled ? {} : { onClick }),
    },
    Icon(icon, 15, ink),
    T(label, { textColor: ink, tw: "text-[14px] font-semibold truncate" }),
  );
}

export function segments(
  key: string,
  label: string,
  labels: string[],
  value: number,
  onChange: (i: number) => void,
): VNode {
  const c = palette();
  return h(
    "SegmentedBase",
    { key, label, value, onChange },
    h(
      "Part",
      {
        name: "track",
        tw: `flex-row h-9 p-[3px] gap-[3px] rounded-[9px] bg-[${c.field}] flex-1`,
      },
      labels.map((itemLabel, index) =>
        h(
          "Part",
          {
            name: "segment",
            index,
            label: itemLabel,
            focusRingColor: c.accent,
            focusRingOffset: 0,
            center: true,
            tw: `flex-1 h-full rounded-[8px] cursor-pointer active:opacity-75 ${index === value ? "bg-[" + c.paper + "] shadow-sm hover:opacity-90" : "hover:bg-[" + c.paper + "]/50"}`,
          },
          T(itemLabel, { tw: `text-[13px] font-semibold text-[${c.ink}]` }),
        ),
      ),
    ),
  );
}

export function section(title: string, trailing?: Child): VNode {
  return h(
    "Row",
    { tw: "items-center pt-3 pb-1 shrink-0" },
    T(title, { tw: `flex-1 text-[11px] font-medium text-[${palette().muted}]` }),
    trailing ?? null,
  );
}

export interface ToastMessage {
  title: string;
  type: "success" | "error";
}

export function toastView(
  toast: ToastMessage | null,
  closeLabel: string,
  onClose: () => void,
): VNode | null {
  if (!toast) return null;
  const c = palette();
  const bg = toast.type === "error" ? c.urgent : c.ink;
  const fg = c.paper;
  return h(
    "ToastBase",
    { key: "feedback", title: toast.title, type: toast.type, timeout: 2.2, onClose },
    h(
      "Part",
      {
        name: "root",
        background: bg,
        borderWidth: 1,
        borderColor: toast.type === "error" ? c.urgent : c.line,
        tw: "flex-row items-center self-center gap-2.5 pl-3 pr-1 py-1 mb-4 rounded-lg shadow-md",
      },
      Icon(toast.type === "error" ? "alert" : "check", 14, fg),
      T(toast.title, { textColor: fg, tw: "text-[12px] font-medium" }),
      h(
        "Part",
        {
          name: "closeButton",
          label: closeLabel,
          tooltip: closeLabel,
          focusRingColor: c.accent,
          center: true,
          tw: "size-7 rounded-md cursor-pointer hover:opacity-80 active:opacity-70",
        },
        Icon("close", 14, fg),
      ),
    ),
  );
}

export function setup(options: {
  icon: IconName;
  title: string;
  body: string;
  actions?: { label: string; icon: IconName; primary?: boolean; onClick: () => void }[];
}): VNode {
  const c = palette();
  return h(
    "Column",
    { tw: "flex-1 min-h-0 items-center justify-center gap-2 px-8 py-6" },
    Icon(options.icon, 24, c.accent),
    T(options.title, { tw: "text-[14px] font-semibold text-center" }),
    T(options.body, { tw: `text-[12px] text-[${c.muted}] text-center leading-snug` }),
    options.actions?.length
      ? h(
          "Row",
          { tw: "w-full flex-wrap pt-1 gap-2 items-center justify-center" },
          ...options.actions.map((action) =>
            actionButton(action.label, action.onClick, {
              icon: action.icon,
              primary: action.primary,
            }),
          ),
        )
      : null,
  );
}
