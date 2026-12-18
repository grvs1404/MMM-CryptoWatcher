# MMM-CryptoWatcher

A MagicMirror² module that displays multiple cryptocurrencies in one table, with support for CoinGecko and XPMarket data sources.

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/grvs1404/MMM-CryptoWatcher.git
cd MMM-CryptoWatcher
```

Add the module to `config/config.js`. The module name is **MMM-CryptoWatcher** (it must match the name used by `Module.register`):

```js
{
  module: "MMM-CryptoWatcher",
  position: "bottom_left",
  config: {
    header: "Crypto",
    vsCurrency: "usd",
    changePeriods: ["24h", "7d"],
    updateInterval: 300000,
    coins: [
      { source: "coingecko", id: "bitcoin", label: "BTC" },
      { source: "coingecko", id: "ethereum", label: "ETH" },
      { source: "coingecko", id: "solana", label: "SOL" }
    ]
  }
},
```

Restart MagicMirror after changing the configuration.

## Data sources

- **CoinGecko**: use CoinGecko coin IDs such as `bitcoin`, `ethereum`, or `ripple`. Requests are batched into one market-data request.
- **XPMarket**: configure an XRPL token with `{ source: "xpmarket", issuer: "ISSUER_ADDRESS", currency: "TOKEN_CODE", label: "TOKEN" }`. Use the exact issuer and currency code for the asset. The XPMarket API response and endpoint availability can change; enable `debug: true` to log request URLs and inspect `pm2 logs mm`.

## Configuration

| Option | Default | Description |
| --- | --- | --- |
| `header` | `Crypto` | Module header |
| `coins` | BTC, ETH, SOL, ADA | Assets to display |
| `vsCurrency` | `usd` | Quote currency |
| `changePeriods` | `["24h", "7d"]` | Percentage-change columns |
| `showHeaders` | `true` | Show table headings |
| `updateInterval` | `300000` | Refresh interval in milliseconds |
| `retryDelay` | `30000` | Retry delay after a request error |
| `debug` | `false` | Log data-request URLs |

## Troubleshooting

- If the module does not appear, verify the config uses `module: "MMM-CryptoWatcher"` exactly and check `pm2 logs mm`.
- If prices do not load, enable `debug: true` and check the MagicMirror logs for API errors or rate limits.
- CoinGecko may rate-limit repeated requests. Increase `updateInterval` if needed.

## License

MIT
