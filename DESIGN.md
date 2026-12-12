# Domain.Pizza Design

The native panel follows [Tasteboard #35, Raycast Command](https://artifact.cafe/a/raycast-command-tasteboard-6fn5yn). Use a 440 px command palette, a focused search field, 40 px rows with an 8 px selection radius, and a fixed footer for keyboard hints. Use system sans for the list and monospace for keycaps. The dark palette pairs #141416 with coral #ff6363. Use #b92737 for the light theme.

Filter loaded watches and recent lookups locally. Sort watches by expiry, place unknown dates last, and highlight overdue domains and those due within 30 days. Keep dates aligned as selection changes. Arrow keys move through both groups. Enter opens the selection or previews a typed domain or URL. The widget shows upcoming expirations.

Background refresh only reads credits and watches. Show the credit cost before running WHOIS, regional DNS, or price queries. Only an explicit query may spend credits. Keep the last successful result across tab changes and failed attempts. Treat zero quotes as unknown. Keep the last query time, copy action, and fee outside scrolling results.
