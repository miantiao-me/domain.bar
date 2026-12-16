import { languageInput, type BarManifest } from "./src/shared/manifest.ts";

const manifest: BarManifest = {
  id: "domain",
  title: "Domain.Pizza",
  version: "0.3.1",
  minAppVersion: "0.4.7",
  category: "utilities",
  description: "Domain lookup, DNS, prices and watches",
  locales: { "zh-Hans": { description: "查询域名、DNS 和价格，查看关注列表" } },
  icon: "ri:link",
  refresh: "1h",
  material: "solid",
  openMode: "dialog",
  windowStyle: "standard",
  widget: true,
  homepage: "https://github.com/miantiao-me/domain.bar",
  license: "Apache-2.0",
  permissions: { network: ["https://domain.pizza"] },
  inputs: [
    languageInput,
    {
      name: "token",
      type: "secret",
      label: "API Key",
      required: true,
      help: "Create a read API key; lookups may cost credits",
      zh: {
        label: "API 密钥",
        help: "在 Domain.Pizza 创建 read 权限的 Key；部分查询消耗积分",
      },
    },
  ],
  selectionActions: [
    {
      id: "preview-domain",
      title: "Inspect domain",
      match: "url",
      present: "popover",
      locales: { "zh-Hans": "查看域名" },
    },
  ],
  shareActions: [
    {
      id: "preview-domain",
      title: "Inspect domain",
      types: "url",
      max: 1,
      locales: { "zh-Hans": "查看域名" },
    },
  ],
  apis: ["app", "crypto", "shell", "clipboard", "localStorage", "match-media"],
  docs: "Domain.Pizza\n\nUse a read API key. WHOIS, regional DNS and price queries run only on explicit action; reopening or switching tabs never repeats a paid lookup. Watches are read-only, sorted by expiry, refreshed hourly for free and available as a system widget. Zero prices remain unknown.",
  docsLocales: {
    "zh-Hans":
      "填入 read API Key 后，可查询域名 WHOIS、区域 DNS 与注册/续费/转移报价，按到期时间浏览关注列表，并可在系统小组件中查看即将到期的域名。\n付费查询仅在点击查询时执行；切页和打开面板不会自动扣费。重复查询可使用缓存，重新查询会按实时费率扣费。报价为零显示未知，关注列表只读。Key 只保存在宿主 secret。",
  },
};
export default manifest;
