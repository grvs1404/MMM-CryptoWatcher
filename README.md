# MMM-CryptoWatcher

A cryptocurrency price table for MagicMirror². Search supported assets by name or ticker, display current prices in your chosen quote currency, and show provider-reported percentage changes.

> **Project status:** Active development. Provider coverage and API response handling still need validation on live MagicMirror installations. Please report issues with provider, asset name, and sanitized logs.

## Features

- Automatic asset lookup: CoinGecko first, then XRPL.to.
- Explicit CoinGecko IDs and XRPL issuer/currency pairs for unambiguous selection.
- Current prices and available 1h, 24h, 7d, and 30d percentage changes.
- Configurable quote currency, refresh interval, precision, and table headings.
- Search-result caching to reduce repeated discovery requests.
- Persistent local price history with rolling 30-day retention.
- Locally calculated 1h, 24h, 7d, and 30d changes once enough snapshots have accumulated.
- Missing values display as an em dash rather than NaN.
- No wallet connection, seed phrase, private key, or exchange account is needed.

## Providers and coverage

| Provider | Used for | Notes |
| --- | --- | --- |
| [CoinGecko API](https://www.coingecko.com/en/api) | Listed cryptocurrencies and market prices | Search and market-data availability depend on CoinGecko's catalogue, API plan, and rate limits. |
| [XRPL.to API](https://xrpl.to/docs) | XRP Ledger issued tokens | Coverage depends on XRPL.to indexing and market data. Attribution is displayed when its data is used. |

No public provider indexes every cryptocurrency. Automatic lookup cannot guarantee a match for every ticker, chain, exchange, or newly launched token. Tickers are not globally unique; use full names or explicit provider identifiers when a symbol is ambiguous. Prices from different markets/providers may differ.

## Installation

From your MagicMirror installation:

```bash
cd ~/MagicMirror/modules
git clone https://github.com/grvs1404/MMM-CryptoWatcher.git
cd MMM-CryptoWatcher
npm install
```

Add the module configuration to ~/MagicMirror/config/config.js, then restart MagicMirror.

## Quick configuration

```js
{
  module: "MMM-CryptoWatcher",
  position: "top_left",
  config: {
    coins: [
      { source: "auto", query: "Bitcoin", label: "BTC" },
      { source: "auto", query: "Ethereum", label: "ETH" },
      { source: "auto", query: "Solana", label: "SOL" },
      { source: "auto", query: "XRP", label: "XRP" }
    ]
  }
},
```

## Configuration options

| Option | Default | Description |
| --- | --- | --- |
| header | Crypto | Optional module header. |
| coins | BTC, ETH, SOL, ADA | Ordered list of assets. |
| vsCurrency | usd | Quote currency supported by the selected provider. |
| changePeriods | 1h, 24h, 7d, 30d | Requested percentage-change columns; providers may not supply every period. |
| showHeaders | true | Show table headings. |
| updateInterval | 300000 | Successful refresh interval in milliseconds. |
| retryDelay | 30000 | Retry delay after a request error, in milliseconds. |
| apiCoinGecko | CoinGecko public API | CoinGecko API base URL. |
| apiXRPL | https://api.xrpl.to/v1 | XRPL.to API base URL. |
| xrplApiKey | empty | Optional XRPL.to API key, if required by your usage. |
| locale | en-US | Number-formatting locale. |
| fiatRound | 2 | Maximum decimal places for recognized fiat currencies. |
| nonFiatRound | 6 | Maximum decimal places for other quote currencies. |
| debug | false | Diagnostic logging. Sanitize logs before sharing. |

## Asset configuration

### Automatic lookup

Automatic lookup searches CoinGecko first and falls back to XRPL.to when no CoinGecko match is found.

```js
{ source: "auto", query: "Bitcoin", label: "BTC" },
{ source: "auto", query: "Shiba Inu", label: "SHIB" },
{ source: "auto", query: "GRIM", label: "GRIM" }
```

Use full asset names where possible. A ticker may refer to multiple unrelated assets.

### Pin a CoinGecko asset

Use the exact CoinGecko coin ID:

```js
{ source: "coingecko", id: "bitcoin", label: "BTC" }
```

### Configure an XRPL-issued token

Use the token's exact XRPL issuer and currency code:

```js
{
  source: "xrpl",
  issuer: "rISSUER_ADDRESS",
  currency: "TOKEN_CODE",
  label: "TOKEN"
}
```

For tokens whose ledger currency differs from their market ticker, set `symbol` separately. For example, Schmeckles uses the ledger currency `Schmeckles` and the display ticker `SHM`:

```js
{
  source: "xrpl",
  issuer: "rPxw83ZP6thv7KmG5DpAW4cDW55DZRZ9wu",
  currency: "Schmeckles",
  label: "Schmeckles",
  symbol: "SHM"
}
```

For backward compatibility, current development code also accepts source "xpmarket" with issuer and currency. XRPL token data is retrieved through XRPL.to; the old apiXPMarket setting is not used. Configure apiXRPL instead.

## Percentage changes and historical data

The module records each successful refresh to `price-history.json` in the module directory. Each snapshot contains a timestamp and the valid USD prices available for the configured assets. The file is loaded on startup, updated after successful fetches, and pruned to a rolling 30-day window.

The module calculates 1h, 24h, 7d, and 30d percentage changes from its own snapshots when a price observation exists within 10 minutes of the target time. Until enough local history has accumulated, the module keeps the provider-reported value when one is available; otherwise the cell displays an em dash. Local history is per MagicMirror installation and begins accumulating after this feature is installed. It does not backfill historical prices.

## Troubleshooting

1. Confirm the module name is exactly MMM-CryptoWatcher.
2. Run npm install in the module directory after installation or dependency changes.
3. Enable debug: true inside the module config.
4. Inspect MagicMirror logs (for example, pm2 logs mm when using PM2).
5. If an asset resolves incorrectly, use its full name or pin its provider ID / XRPL issuer and currency.
6. If requests fail or return no price, check provider availability, rate limits, and asset indexing.
7. Never post API keys, wallet secrets, seed phrases, or private keys in issue reports.

## Reporting issues

Open an issue at [GitHub Issues](https://github.com/grvs1404/MMM-CryptoWatcher/issues). Include your MagicMirror and Node.js versions, module commit, provider and asset query, sanitized error logs, and steps to reproduce.

## Contributing

Bug reports, provider compatibility fixes, documentation improvements, and tested pull requests are welcome. See CONTRIBUTING.md.

## License

MIT. See LICENSE.
