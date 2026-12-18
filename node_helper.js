const NodeHelper = require("node_helper");
const crypto = require("crypto");
const fetch = global.fetch || require("node-fetch");

const DEFAULT_XRPL_API = "https://api.xrpl.to/v1";
const searchCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;

function validNumber(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function validPrice(value) {
  const number = validNumber(value);
  return number !== undefined && number > 0 ? number : undefined;
}

function normalizeXrplCurrency(currency) {
  const value = String(currency || "").trim();
  if (/^[A-Fa-f0-9]{40}$/.test(value)) return value.toUpperCase();
  if (value.length <= 3) return value;
  return Buffer.from(value, "utf8").toString("hex").toUpperCase().padEnd(40, "0").slice(0, 40);
}

function decodeXrplCurrency(currency) {
  const value = String(currency || "");
  if (!/^[A-Fa-f0-9]{40}$/.test(value)) return value;
  const bytes = Buffer.from(value, "hex");
  return bytes.toString("utf8").replace(new RegExp("\\x00+$"), "") || value;
}

function normalizePeriods(periods) {
  return (periods || ["24h"]).map((period) => String(period).toLowerCase());
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: "application/json",
      "user-agent": "MMM-CryptoWatcher/1.2 (MagicMirror cryptocurrency module)",
      ...(options.headers || {})
    }
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`HTTP ${response.status}: ${body.slice(0, 180)}`);
  }
  return response.json();
}

async function resolveCoinGecko(query, apiBase, debug) {
  const key = `cg:${String(query).toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL) return cached.value;

  const url = new URL(`${apiBase}/search`);
  url.searchParams.set("query", query);
  if (debug) console.log("[MMM-CryptoWatcher] CoinGecko search", url.toString());
  const data = await requestJson(url.toString());
  const coins = Array.isArray(data.coins) ? data.coins : [];
  const needle = String(query).trim().toLowerCase();
  const exact = coins.filter((coin) =>
    String(coin.symbol || "").toLowerCase() === needle ||
    String(coin.name || "").toLowerCase() === needle ||
    String(coin.id || "").toLowerCase() === needle
  );
  const candidates = exact.length ? exact : coins;
  candidates.sort((a, b) =>
    (a.market_cap_rank || Number.MAX_SAFE_INTEGER) - (b.market_cap_rank || Number.MAX_SAFE_INTEGER)
  );
  const match = candidates[0] || null;
  searchCache.set(key, { time: Date.now(), value: match });
  return match;
}

async function resolveXrplToken(query, apiBase, debug, apiKey) {
  const key = `xrpl:${String(query).toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL) return cached.value;

  const data = await requestJson(`${apiBase}/search`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(apiKey ? { "X-Api-Key": apiKey } : {})
    },
    body: JSON.stringify({ search: query, limit: 30, offset: 0 })
  });
  const tokens = Array.isArray(data.tokens) ? data.tokens : [];
  const needle = String(query).trim().toLowerCase();
  const exact = tokens.filter((token) =>
    String(token.currency || "").toLowerCase() === needle ||
    String(decodeXrplCurrency(token.currency) || "").toLowerCase() === needle ||
    String(token.name || "").toLowerCase() === needle ||
    String(token.symbol || "").toLowerCase() === needle ||
    String(token.slug || "").toLowerCase() === needle
  );
  const candidates = exact.length ? exact : tokens;
  const match = candidates[0] || null;
  searchCache.set(key, { time: Date.now(), value: match });
  if (debug) console.log("[MMM-CryptoWatcher] XRPL search matched", match?.name, match?.md5);
  return match;
}

function mapCoinGecko(coin, periods) {
  const changes = {};
  periods.forEach((period) => {
    const value = coin[`price_change_percentage_${period}_in_currency`] ??
      coin[`price_change_percentage_${period}`];
    changes[period] = validNumber(value);
  });
  return {
    source: "coingecko",
    provider: "CoinGecko",
    id: coin.id,
    name: coin.name,
    symbol: String(coin.symbol || "").toUpperCase(),
    price: validPrice(coin.current_price),
    changes
  };
}

async function getXrplPrice(token, periods, apiBase, debug, apiKey) {
  const currency = normalizeXrplCurrency(token.currency);
  const id = token.md5 || (token.issuer && currency
    ? crypto.createHash("md5").update(`${token.issuer}_${currency}`).digest("hex")
    : token.slug || null);
  if (!id) throw new Error("XRPL search result did not include a usable token ID.");

  const url = `${apiBase}/token/${encodeURIComponent(id)}`;
  if (debug) console.log("[MMM-CryptoWatcher] XRPL token", url);
  const payload = await requestJson(url, {
    headers: apiKey ? { "X-Api-Key": apiKey } : {}
  });
  const detail = payload.token || null;
  if (!detail || !detail.issuer || !detail.currency) {
    throw new Error("XRPL.to did not return a matching token record.");
  }
  if (token.issuer && detail.issuer !== token.issuer) {
    throw new Error("XRPL.to returned a different issuer than the configured token.");
  }
  if (token.currency && normalizeXrplCurrency(detail.currency) !== normalizeXrplCurrency(token.currency)) {
    throw new Error("XRPL.to returned a different currency code than the configured token.");
  }
  const changes = {};
  const keys = { "1h": "pro1h", "24h": "pro24h", "7d": "pro7d", "30d": "pro30d", "1y": "pro1y" };
  periods.forEach((period) => {
    changes[period] = validNumber(detail[keys[period]]);
  });

  const displayCurrency = token.displayCurrency || decodeXrplCurrency(detail.currency || token.currency);
  return {
    source: "xrpl",
    provider: "xrpl.to",
    id,
    name: detail.name || token.name || displayCurrency,
    symbol: displayCurrency,
    price: validPrice(detail.usd ?? detail.price?.usd),
    changes,
    attributionUrl: "https://xrpl.to"
  };
}

module.exports = NodeHelper.create({
  async socketNotificationReceived(notification, config) {
    if (notification !== "CRYPTO_FETCH") return;

    const coins = Array.isArray(config.coins) ? config.coins.filter(Boolean) : [];
    const periods = normalizePeriods(config.changePeriods);
    const rowsByIndex = new Array(coins.length);
    const cgIds = new Set();
    const cgResolved = new Map();
    const cgBase = config.apiCoinGecko || "https://api.coingecko.com/api/v3";
    const xrplBase = (config.apiXRPL || DEFAULT_XRPL_API).replace(/\/$/, "");

    try {
      for (let i = 0; i < coins.length; i += 1) {
        const coin = coins[i];
        const source = String(coin.source || "auto").toLowerCase();
        const query = String(coin.query || coin.symbol || coin.label || coin.id || coin.currency || "").trim();

        if (source === "coingecko" && coin.id) {
          cgIds.add(coin.id);
          cgResolved.set(i, coin.id);
        } else if (source === "auto" || source === "coingecko") {
          if (!query) {
            rowsByIndex[i] = { label: coin.label || "Unknown", error: "Add a coin query or symbol." };
            continue;
          }
          try {
            const match = await resolveCoinGecko(query, cgBase, config.debug);
            if (match?.id) {
              cgIds.add(match.id);
              cgResolved.set(i, match.id);
            }
          } catch (error) {
            if (config.debug) console.error("[MMM-CryptoWatcher] CoinGecko lookup failed", query, error.message);
          }
        }
      }

      const marketRows = new Map();
      if (cgIds.size) {
        const url = new URL(`${cgBase}/coins/markets`);
        url.searchParams.set("vs_currency", config.vsCurrency || "usd");
        url.searchParams.set("ids", Array.from(cgIds).join(","));
        url.searchParams.set("per_page", "250");
        url.searchParams.set("page", "1");
        url.searchParams.set("sparkline", "false");
        url.searchParams.set("price_change_percentage", periods.join(","));
        if (config.debug) console.log("[MMM-CryptoWatcher] CoinGecko markets", url.toString());
        const data = await requestJson(url.toString());
        (Array.isArray(data) ? data : []).forEach((coin) => marketRows.set(coin.id, coin));
      }

      for (let i = 0; i < coins.length; i += 1) {
        if (rowsByIndex[i]) continue;
        const coin = coins[i];
        const source = String(coin.source || "auto").toLowerCase();
        const query = String(coin.query || coin.symbol || coin.label || coin.id || coin.currency || "").trim();
        const id = cgResolved.get(i);
        const market = id ? marketRows.get(id) : null;

        if (market && validPrice(market.current_price) !== undefined) {
          rowsByIndex[i] = {
            ...mapCoinGecko(market, periods),
            label: coin.label || market.symbol
          };
          continue;
        }

        if (source === "coingecko") {
          rowsByIndex[i] = {
            label: coin.label || query,
            symbol: coin.symbol || query,
            error: "No valid price returned by CoinGecko."
          };
          continue;
        }

        if (source === "xpmarket" || source === "xrpl" || source === "auto") {
          try {
            let token = null;
            const validIssuer = typeof coin.issuer === "string" &&
              /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(coin.issuer);

            if (validIssuer && coin.currency) {
              token = {
                issuer: coin.issuer,
                currency: normalizeXrplCurrency(coin.currency),
                displayCurrency: coin.currency
              };
            } else if (query || coin.currency) {
              token = await resolveXrplToken(query || coin.currency, xrplBase, config.debug, config.xrplApiKey);
            }

            if (token) {
              const row = await getXrplPrice(token, periods, xrplBase, config.debug, config.xrplApiKey);
              row.label = coin.label || row.name || row.symbol;
              row.symbol = coin.symbol || coin.ticker || row.symbol;
              rowsByIndex[i] = row;
              continue;
            }
          } catch (error) {
            // XRPL currency codes are case-sensitive. If a configured issuer/currency
            // pair fails, resolve the human-readable name and retry only if the issuer matches.
            if (validIssuer && (coin.label || coin.currency)) {
              try {
                const discovered = await resolveXrplToken(
                  coin.label || coin.currency,
                  xrplBase,
                  config.debug,
                  config.xrplApiKey
                );
                if (discovered && discovered.issuer === coin.issuer) {
                  const row = await getXrplPrice(
                    discovered,
                    periods,
                    xrplBase,
                    config.debug,
                    config.xrplApiKey
                  );
                  row.label = coin.label || row.name || row.symbol;
                  row.symbol = coin.symbol || coin.ticker || row.symbol || coin.currency;
                  rowsByIndex[i] = row;
                  continue;
                }
              } catch (fallbackError) {
                if (config.debug) console.error("[MMM-CryptoWatcher] XRPL name fallback failed", coin.label || coin.currency, fallbackError.message);
              }
            }
            if (config.debug) console.error("[MMM-CryptoWatcher] XRPL lookup failed", query, error.message);
            rowsByIndex[i] = {
              label: coin.label || query,
              symbol: coin.currency || coin.symbol || query,
              error: error.message
            };
            continue;
          }
        }

        rowsByIndex[i] = {
          label: coin.label || query,
          symbol: coin.currency || coin.symbol || query,
          error: `No matching market data found for "${query}". Try the full asset name or an explicit XRPL issuer/currency.`
        };
      }

      this.sendSocketNotification("CRYPTO_DATA", {
        rows: rowsByIndex,
        providers: rowsByIndex.filter(Boolean).map((row) => row.provider).filter(Boolean)
      });
    } catch (error) {
      this.sendSocketNotification("CRYPTO_ERROR", { error: error?.message || String(error) });
    }
  }
});
