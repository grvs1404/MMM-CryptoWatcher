# MMM-CryptoWatcher

A MagicMirror² cryptocurrency discovery and pricing module. Enter a coin name or ticker and the module resolves it automatically instead of requiring a provider-specific ID.

## Data sources

- **CoinGecko** searches listed cryptocurrencies by name or ticker, then batches current prices and supported percentage changes.
- **XRPL.to** searches and prices XRP Ledger tokens, including tokens that are not listed on CoinGecko. Existing `source: "xpmarket"` entries remain accepted for compatibility, but XRPL token lookup is served by the documented XRPL.to API.
- **Automatic lookup** (`source: "auto"`) tries CoinGecko first and then XRPL.to. Use a full coin name for ambiguous tickers.

No single provider lists every cryptocurrency or every exchange-traded asset. The module reports unavailable data instead of displaying `NaN`.

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/grvs1404/MMM-CryptoWatcher.git
cd MMM-CryptoWatcher
```

## Configuration

This is the updated equivalent of the supplied configuration. It preserves the user's tracked assets and labels, changes ordinary coins to automatic discovery, and keeps the known XRPL issuer/currency pairs.

```js
{
  module: "MMM-CryptoWatcher",
  position: "top_left",
  config: {
    debug: true,
    apiXRPL: "https://api.xrpl.to/v1",
    xrplApiKey: "", // optional; most read endpoints work without a key
    vsCurrency: "usd",
    updateInterval: 5 * 60 * 1000,
    fiatRound: 4,
    changePeriods: ["1h", "24h", "7d", "30d"],
    coins: [
      { source: "auto", query: "Bitcoin", label: "BTC" },
      { source: "auto", query: "Ethereum", label: "ETH" },
      { source: "auto", query: "Solana", label: "SOL" },
      { source: "auto", query: "Cardano", label: "ADA" },
      { source: "auto", query: "XRP", label: "XRP" },
      { source: "auto", query: "Pillar", label: "PLR" },
      { source: "auto", query: "Stellar", label: "XLM" },
      { source: "auto", query: "Shiba Inu", label: "SHIB" },
      { source: "auto", query: "Hedera", label: "HBAR" },
      { source: "xpmarket", issuer: "rf5Jzzy6oAFBJjLhokha1v8pXVgYYjee3b", currency: "ARK", label: "ARK" },
      { source: "xpmarket", issuer: "r3qWgpz2ry3BhcRJ8JE6rxM8esrfhuKp4R", currency: "ASC", label: "Ascension" },
      { source: "xpmarket", issuer: "rSTAYKxF2K77ZLZ8GoAwTqPGaphAqMyXV", currency: "STX", label: "StaykX" },
      { source: "xpmarket", issuer: "r4M4TzSypz2gRdS86hTM7oFcSs6yRmEPKZ", currency: "SHROOMIES", label: "Shroomies" },
      { source: "xpmarket", issuer: "rPxw83ZP6thv7KmG5DpAW4cDW55DZRZ9wu", currency: "SCHMECKLES", label: "Schmeckles" },
      { source: "xpmarket", issuer: "r3qWgpz2ry3BhcRJ8JE6rxM8esrfhuKp4R", currency: "RPR", label: "Reaper" },
      { source: "xpmarket", issuer: "rHLRdLwXiBZSD53ZQz8ogGJz25LzNCCjSz", currency: "GRIM", label: "GRIM" }
    ]
  }
},
```

### Configuration notes

- `source: "auto"` resolves names/tickers against CoinGecko and then XRPL.to. Prefer full names where symbols are ambiguous.
- `source: "coingecko"` with an `id` pins a specific CoinGecko asset.
- `source: "xpmarket"` with `issuer` and `currency` preserves existing XRPL token configuration. It now uses XRPL.to's documented `/v1/token/{id}` API, with the issuer/currency identifier.
- The former `apiXPMarket` setting is no longer used by the new resolver. Configure `apiXRPL` instead.
- `xpHistoryEnabled` and `xpHistoryRetentionDays` are not implemented in this version; the 1h/24h/7d/30d values shown are provider-reported percentage changes, not locally stored history.
- Search matches are cached for 24 hours; market prices refresh at `updateInterval`.
- XRPL.to requires a visible clickable attribution link whenever its data is displayed. The module adds this automatically.
- Most XRPL.to read endpoints work without a key. An optional free API key raises rate limits; set `xrplApiKey` if you obtain one.

## Troubleshooting

- Confirm the config uses `module: "MMM-CryptoWatcher"` exactly.
- Enable `debug: true` inside the module's `config` object and inspect `pm2 logs mm`.
- If a ticker resolves to the wrong asset, use the full asset name or pin its provider ID/issuer.
- Missing provider data is displayed as an em dash, not `NaN`.

## License

MIT
