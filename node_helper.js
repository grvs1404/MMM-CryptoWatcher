const NodeHelper = require("node_helper");
const crypto = require("crypto");
const fetch = global.fetch || require("node-fetch");

const XRPL_API = "https://api.xrpl.to/v1";
const searchCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;

function validNumber(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function validPrice(value) {\n  const number = validNumber(value);\n  return number !== undefined && number > 0 ? number : undefined;\n}\n\nfunction normalizeXrplCurrency(currency) {
  const value = String(currency || "").trim();
  if (/^[A-Fa-f0-9]{40}$/.test(value)) return value.toUpperCase();
  if (value.length <= 3) return value;
  return Buffer.from(value, "utf8").toString("hex").toUpperCase().padEnd(40, "0").slice(0, 40);
}

function decodeXrplCurrency(currency) {
  const value = String(currency || "");
  if (!/^[A-Fa-f0-9]{40}$/.test(value)) return value;
  const bytes = Buffer.from(value, "hex");
  return bytes.toString("utf8").replace(/\\0+$/g, "") || value;
}

function normalizePeriods(periods) {
  return (periods || ["24h"]).map((period) => String(period).toLowerCase());
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: "application/json",
      "user-agent": "MMM-CryptoWatcher/1.1 (MagicMirror cryptocurrency module)",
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
  candidates.sort((a, b) => (a.market_cap_rank || Number.MAX_SAFE_INTEGER) -
    (b.market_cap_rank || Number.MAX_SAFE_INTEGER));
  const value = candidates[0] || null;
  searchCache.set(key, { time: Date.now(), value });
  return value;
}

async function resolveXrplToken(query, debug, apiKey, apiXRPL) {
  const key = `xrpl:${String(query).toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL) return cached.value;

  const apiBase = (apiXRPL || XRPL_API).replace(/\/$/, "");
  const data = await requestJson(`${apiBase}/search`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(apiKey ? { "X-Api-Key": apiKey } : {}) },
    body: JSON.stringify({ search: query, limit: 30, offset: 0 })
  });
  const tokens = Array.isArray(data.tokens) ? data.tokens : [];
  const needle = String(query).trim().toLowerCase();
  const exact = tokens.filter((token) =>
    String(token.currency || "").toLowerCase() === needle ||
    String(token.name || "").toLowerCase() === needle ||
    String(token.symbol || "").toLowerCase() === needle ||
    String(token.slug || "").toLowerCase() === needle
  );
  const candidates = exact.length ? exact : tokens;
  const token = candidates[0] || null;
  searchCache.set(key, { time: Date.now(), value: token });
  if (debug) console.log("[MMM-CryptoWatcher] XRPL search matched", token?.name, token?.slug);
  return token;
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
    symbol: coin.symbol,
    price: validPrice(coin.current_price),
    changes
  };
}

async function getXrplPrice(token, periods, debug, apiKey, apiXRPL) {
  const currency = normalizeXrplCurrency(token.currency);
  const id = token.md5 || (token.issuer && currency
    ? crypto.createHash("md5").update(`${token.issuer}_${currency}`).digest("hex")
    : token.slug || null);
  if (!id) throw new Error("XRPL search result did not include a usable token ID.");

  const apiBase = (apiXRPL || XRPL_API).replace(/\/$/, "");
  const url = `${apiBase}/token/${encodeURIComponent(id)}`;
  if (debug) console.log("[MMM-CryptoWatcher] XRPL token", url);
  const payload = await requestJson(url, { headers: apiKey ? { "X-Api-Key": apiKey } : {} });
  const detail = payload.token || payload;
  const price = detail.price || detail;
  const changes = {};
  const keys = { "1h": "pro1h", "24h": "pro24h", "7d": "pro7d", "30d": "pro30d", "1y": "pro1y" };
  periods.forEach((period) => {
    changes[period] = validNumber(price[keys[period]]);
  });

  return {
    source: "xrpl",
    provider: "xrpl.to",
    id,
    name: detail.name || token.name || token.currency || token.symbol,
    symbol: decodeXrplCurrency(token.displayCurrency || token.currency || detail.currency || token.symbol),
    price: validPrice(price.usd ?? detail.usd),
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

    try {
      // Resolve free-form names/tickers once per day, then batch all CoinGecko prices.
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
        if (id && marketRows.has(id) && validNumber(marketRows.get(id).current_price) !== undefined) {
          rowsByIndex[i] = {
            ...mapCoinGecko(marketRows.get(id), periods),
            label: coin.label || coin.symbol || marketRows.get(id).symbol
          };
          continue;
        }

        if (source === "coingecko") {
          rowsByIndex[i] = { label: coin.label || query, symbol: coin.symbol || query, error: "Not found on CoinGecko." };
          continue;
        }

        if (source === "xpmarket" || source === "xrpl" || source === "auto") {
          try {
            let token = null;
            const validIssuer = typeof coin.issuer === "string" && /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(coin.issuer);
            if (validIssuer && coin.currency) {
              token = { issuer: coin.issuer, currency: normalizeXrplCurrency(coin.currency), displayCurrency: coin.currency };
            } else if (query || coin.currency) {
              token = await resolveXrplToken(query || coin.currency, config.debug, config.xrplApiKey, config.apiXRPL);
            }
            if (token) {
              const row = await getXrplPrice(token, periods, config.debug, config.xrplApiKey, config.apiXRPL);
              row.label = coin.label || row.name || row.symbol;
              row.symbol = decodeXrplCurrency(coin.currency || row.symbol);
              rowsByIndex[i] = row;
              continue;
            }
          } catch (error) {
            if (config.debug) console.error("[MMM-CryptoWatcher] XRPL lookup failed", query, error.message);
            rowsByIndex[i] = { label: coin.label || query, symbol: coin.symbol || query, error: error.message };
            continue;
          }
        }

        rowsByIndex[i] = {
          label: coin.label || query,
          symbol: coin.symbol || query,
          error: `No matching market data found for "${query}". Try the full coin name or add an issuer for an XRPL token.`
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
