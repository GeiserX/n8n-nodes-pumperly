<p align="center">
  <img src="docs/images/banner.svg" alt="n8n-nodes-pumperly banner" width="900"/>
</p>

<p align="center">
  <a href="https://codecov.io/gh/GeiserX/n8n-nodes-pumperly"><img src="https://codecov.io/gh/GeiserX/n8n-nodes-pumperly/graph/badge.svg" alt="codecov"></a>
</p>

# n8n-nodes-pumperly

n8n community node for [Pumperly](https://pumperly.com) — real-time fuel and EV charging price data, station search, and route planning.

Works with the public instance at `https://pumperly.com` or any self-hosted Pumperly deployment.

## Operations

### Station
- **Get by Area** — Query stations within a geographic bounding box
- **Get Nearest** — Find the closest stations to a given coordinate

### Route
- **Calculate** — Compute a driving route between origin and destination (with optional waypoints)
- **Get Stations Along Route** — Find fuel/EV stations within a corridor along a route geometry

### Stats
- **Get** — Retrieve station and price statistics per country

### Config
- **Get** — Retrieve instance configuration (enabled countries, default fuel type, map center)

### Exchange Rate
- **Get** — Retrieve current EUR-based exchange rates (ECB data)

### Geocode
- **Search** — Search for a location by name (with optional coordinate bias)

### Trigger
- **Price Data Updated** — Polls for updated price data and triggers when a country's data has been refreshed. Supports optional country code filtering.

## Usage examples

### Cheapest diesel near a point

1. Add **Pumperly** and pick **Station → Get Nearest**.
2. Set **Latitude** `40.4168`, **Longitude** `-3.7038`, **Radius (Km)** `5`, **Fuel Type** `B7 (Diesel)`.
3. The output is a GeoJSON FeatureCollection. Each `features[].properties` holds the station name, `price`, `currency` and `distanceKm`.

### Stations along a drive

1. **Route → Calculate** with **Origin** `-3.7038,40.4168` and **Destination** `2.1734,41.3851` (`lon,lat`).
2. Add a second Pumperly node with **Route → Get Stations Along Route**.
3. Set **Route Geometry** to the expression `{{ $json.routes[0].geometry }}` and pick a fuel type.
4. Stations come back ordered along the route (`properties.routeFraction` from 0 at the start to 1 at the end).

### Alert when prices refresh

1. Add **Pumperly Trigger** and set **Country Filter** to `ES,PT`.
2. Connect a Slack, email or Telegram node. The trigger fires once per country each time its price data gets newer.
3. **Fetch Test Event** returns the latest update so you can map fields before you activate the workflow.

### Use it as an AI Agent tool

The Pumperly node can be attached as a tool to the n8n **AI Agent** node, so the agent can look up stations and prices on its own.

## Result limits

- **Get by Area** returns at most 20,000 stations. **Get Stations Along Route** returns at most 5,000, keeping the first ones along the route.
- When more stations matched than the server returned, the output has `truncated: true`. Use a smaller bounding box or a narrower corridor, or branch on the flag with an **If** node.
- Pumperly servers older than 1.24.0 never report the flag, so there `truncated: false` only means it was not reported. A full 20,000 or 5,000 result from such a server may be incomplete.

## Credentials

This node connects to the Pumperly public API which requires no authentication. The credential only stores the instance URL:

| Field | Default | Description |
|-------|---------|-------------|
| URL | `https://pumperly.com` | Base URL of the Pumperly instance |

## Fuel Types

| Value | Description |
|-------|-------------|
| `E5` | Gasoline 95 |
| `E5_PREMIUM` | Premium Gasoline 95 |
| `E10` | Gasoline 95 E10 |
| `E5_98` | Gasoline 98 |
| `E98_E10` | Gasoline 98 E10 |
| `B7` | Diesel |
| `B7_PREMIUM` | Premium Diesel |
| `B10` | Diesel B10 |
| `B_AGRICULTURAL` | Agricultural Diesel |
| `HVO` | Renewable Diesel (HVO) |
| `LPG` | Autogas (LPG) |
| `CNG` | Compressed Natural Gas |
| `LNG` | Liquefied Natural Gas |
| `H2` | Hydrogen |
| `ADBLUE` | AdBlue |
| `EV` | Electric Vehicle Charging |

## Other n8n Community Nodes by GeiserX

- [n8n-nodes-cashpilot](https://github.com/GeiserX/n8n-nodes-cashpilot) — Passive income monitoring
- [n8n-nodes-genieacs](https://github.com/GeiserX/n8n-nodes-genieacs) — TR-069 device management
- [n8n-nodes-lynxprompt](https://github.com/GeiserX/n8n-nodes-lynxprompt) — AI configuration blueprints
- [n8n-nodes-telegram-archive](https://github.com/GeiserX/n8n-nodes-telegram-archive) — Telegram message archive
- [n8n-nodes-way-cms](https://github.com/GeiserX/n8n-nodes-way-cms) — Web archive content management


## Related Projects

| Project | Description |
|---------|-------------|
| [Pumperly](https://github.com/GeiserX/Pumperly) | Open-source fuel and EV route planner with real-time prices |
| [Pumperly-android](https://github.com/GeiserX/Pumperly-android) | Official Android app for Pumperly fuel and EV route planner |
| [pumperly-ha](https://github.com/GeiserX/pumperly-ha) | Home Assistant custom integration for Pumperly fuel and EV charging prices |
| [pumperly-mcp](https://github.com/GeiserX/pumperly-mcp) | MCP Server for Pumperly real-time fuel and EV charging prices |

## Useful tools & discounts

If you are self-hosting n8n or Pumperly, these tools and discounts pair well with n8n-nodes-pumperly:

- **[Hostinger VPS](https://www.hostinger.com/vps-hosting?REFERRALCODE=ZETQINFOOMAB)** — a Docker-ready Linux VPS to run n8n and Pumperly side by side; **up to 20% off** your first 12+ month plan (code `ZETQINFOOMAB`).
- **[Railway](https://railway.com?referralCode=QfZlHJ)** — run n8n or a self-hosted Pumperly instance as a managed container service; **$20 credit** when you upgrade to a paid plan.
- **[CashPilot](https://github.com/GeiserX/CashPilot)** — another project by the same author: a self-hosted dashboard that puts idle homelab hardware to work.
- More tools and discounts across GeiserX projects: **[geiserx.github.io/referrals](https://geiserx.github.io/referrals/)**.

<sub>Some links above may be affiliate links — if you use them, the author may earn a small commission at no extra cost to you, which helps keep this project maintained. Direct support: [GitHub Sponsors](https://github.com/sponsors/geiserx) · [Buy Me a Coffee](https://www.buymeacoffee.com/geiser).</sub>

## License

[MIT](LICENSE)
