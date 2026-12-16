export const ICON_NAMES = {
  down: "ri:arrow-down-s-line",
  check: "ri:check-line",
  close: "ri:close-line",
  alert: "ri:error-warning-line",
  settings: "ri:settings-3-line",
  external: "ri:external-link-line",
  globe: "ri:global-line",
  search: "ri:search-line",
  refresh: "ri:refresh-line",
  clock: "ri:time-line",
  back: "ri:arrow-left-line",
  link: "ri:link",
  copy: "ri:file-copy-line",
} as const;

export type IconName = keyof typeof ICON_NAMES;

// Icon paths from Remix Icon (Apache-2.0).
export const SVG_BODIES = {
  link: '<path fill="currentColor" d="M18.364 15.536L16.95 14.12l1.414-1.414a5 5 0 0 0-7.071-7.071L9.878 7.05L8.464 5.636l1.414-1.414a7 7 0 0 1 9.9 9.9zm-2.829 2.828l-1.414 1.414a7 7 0 0 1-9.9-9.9l1.415-1.414L7.05 9.88l-1.414 1.414a5 5 0 0 0 7.07 7.071l1.415-1.414zm-.707-10.607l1.415 1.415l-7.072 7.07l-1.414-1.414z"/>',
} as const;
