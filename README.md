English | [简体中文](README.zh-CN.md)

# Domain.Pizza for Metrix.Bar

See which domains need renewing from your menu bar or desktop. Paste a domain or URL to check its registrar, compare DNS answers across regions, or look up registration, renewal and transfer prices.

[Download domain.bar](dist/domain.bar?raw=1) · [Get Metrix.Bar](https://metrix.bar/)

| Watched domains                                                                                                                                                                                                           | Large widget                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/en-panel-dark.webp"><img src="docs/en-panel-light.webp" alt="Watch list sorted by expiry with three domains due within 30 days" width="400"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/en-widget-dark.webp"><img src="docs/en-widget-light.webp" alt="Upcoming expiration dates and days remaining" width="360"></picture> |

## Connect your account

1. Import the downloaded `domain.bar` file into Metrix.Bar.
2. Sign in to [Domain.Pizza](https://domain.pizza/app/account) and verify your email. Under **API keys**, create a key with the **read** preset. Copy the full key right away. It is shown only once. [Key setup guide](https://domain.pizza/docs/openapi)
3. Paste the key into **API Key** in the dashboard settings. **Language** follows Metrix.Bar by default. You can also choose English or Simplified Chinese. If you change the app language, restart Metrix.Bar to update the dashboard.

Your watch list and credit balance refresh hourly for free. Add or remove watches on [Domain.Pizza](https://domain.pizza/). The dashboard highlights overdue domains and those due within 30 days. The widget shows upcoming expirations from the loaded list. Choose **Load more** to include the next page.

## Look up a domain

The dashboard opens as a dialog. Select a URL or share one with **Inspect domain** to preview its hostname where supported. Drag a domain from the list or preview to another app. On GNOME Wayland, choose the flyout if dialogs are unavailable.

Type to filter loaded watches and recent lookups. Use ↑ and ↓ to select a match, then press **Enter**. You can also paste a URL such as `https://example.com/pricing` and press **Enter** to preview `example.com`.

**Check the credit cost on the button.** Only **Query** and **Query again** can spend credits. Opening a domain, switching tabs or changing DNS record types shows any saved result for that selection.

- **WHOIS** shows registration status, registrar, dates and nameservers when available.
- **DNS** compares regional answers for A, AAAA, CNAME, MX, TXT, NS, SOA, CAA and SRV records. To check a domain’s email policy, enter `_dmarc.example.com` and choose **TXT**.
- **Prices** shows annual quotes in USD. A dash means the price is unknown. Check the final price with the registrar.

Use the copy icon beside a value or the result summary to copy it. A failed refresh keeps the last successful result available.

## Privacy and permissions

Metrix.Bar stores your key as a secret. The dashboard contacts `domain.pizza` to read your balance and watches and to run requested lookups. For a pasted URL, only the hostname goes into the lookup. The dashboard cannot buy, renew or transfer domains.

This device keeps up to 10 recent domains and the last WHOIS result per key. The first key used after upgrading inherits any older history that was saved without a key. Clipboard writes and opening links in your browser happen only when you choose those actions.

## License

[Apache-2.0](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt)
