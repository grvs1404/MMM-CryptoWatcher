# MMM-CryptoWatcher

A MagicMirror² cryptocurrency discovery and pricing module. Enter a coin name or ticker and the module resolves it automatically instead of requiring you to find and maintain provider-specific IDs.

## Supported data sources

- **CoinGecko** — searches listed coins by name or ticker, then batches current prices and supported percentage changes.
- **XRPL.to** — fallback discovery and pricing for XRP Ledger tokens, including tokens that are not listed on CoinGecko. XRPL.to data requires visible attribution in the module; the module adds this automatically when XRPL data is displayed.

No single provider lists every cryptocurrency. The module searches both sources, and reports when an asset cannot be found rather than displaying `NaN`.

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/grvs1404/MMM-CryptoWatcher.git
cd MMM-CryptoWatcher
```

## Configuration

Use `source: "auto"` and provide a `query`. The module searches CoinGecko first and then the XRPL token index.

```js
{
  module: "MMM-CryptoWatcher",
  position: "bottom_left",
  config: {
    header: "Crypto",
    vsCurrency: "usd",
    changePeriods: ["1h", "24h", "7d", "30d"],
    updateInterval: 300000,
    xrplApiKey: "", // optional free API key from xrpl.to for higher rate limits
    coins: [
      { source: "auto", query: "Bitcoin", label: "BTC" },
      { source: "auto", query: "Ethereum", label: "ETH" },
      { source: "auto", query: "Solana", label: "SOL" },
      { source: "auto", query: "Cardano", label: "ADA" },
      { source: "auto", query: "XRP", label: "XRP" },
      { source: "auto", query: "Stellar", label: "XLM" },
      { source: "auto", query: "Shiba Inu", label: "SHIB" },
      { source: "auto", query: "Plur", label: "PLR" },
      { source: "auto", query: "Ascension", label: "ASC" },
      { source: "auto", query: "Reaper", label: "RPR" },
      { source: "auto", query: "StaykX", label: "STX" },
      { source: "auto", query: "GRIM", label: "GRIM" }
    ]
  }
},
```

For ambiguous tickers, use the full asset name. Symbols are not globally unique, so a ticker-only search may match a different asset with the same symbol. If an XRPL token has multiple similarly named entries, specify its issuer and currency explicitly:

```js
{ source: "xrpl", issuer: "rISSUER_ADDRESS", currency: "TOKEN_CODE", label: "TOKEN" }
```

You can also pin a known CoinGecko ID:

```js
{ source: "coingecko", id: "bitcoin", label: "BTC" }
```

## Configuration options

| Option | Default | Description |
| --- | --- | --- |
| `header` | `Crypto` | Module header |
| `coins` | BTC, ETH, SOL, ADA | Assets to display |
| `vsCurrency` | `usd` | Quote currency |
| `changePeriods` | `["1h", "24h", "7d", "30d"]` | Percentage-change columns |
| `showHeaders` | `true` | Show table headings |
| `updateInterval` | `300000` | Refresh interval in milliseconds |
| `retryDelay` | `30000` | Retry delay after request errors |
| `debug` | `false` | Log lookup and market request details |

Search results are cached for 24 hours to reduce provider requests. Market prices are refreshed at the configured interval. A missing price/change is shown as an em dash, never as `NaN`. XRPL.to anonymous usage is limited; for a dashboard tracking many XRPL tokens with frequent refreshes, obtain a free API key from [xrpl.to](https://xrpl.to/docs) and set `xrplApiKey`. The module sends it as the documented `X-Api-Key` header.

## Troubleshooting

- Confirm the config uses `module: "MMM-CryptoWatcher"` exactly.
- If an asset is ambiguous, replace its ticker query with the full coin name or use an explicit provider ID/issuer.
- Enable `debug: true` and inspect `pm2 logs mm` for provider lookup failures and rate limits.
- Increase `updateInterval` if a provider rate-limits requests.

## License

MIT
