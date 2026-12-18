/* global Module */

Module.register("MMM-CryptoWatcher", {
  defaults: {
    header: "Crypto",
    coins: [
      { source: "coingecko", id: "bitcoin", label: "BTC" },
      { source: "coingecko", id: "ethereum", label: "ETH" },
      { source: "coingecko", id: "solana", label: "SOL" },
      { source: "coingecko", id: "cardano", label: "ADA" }
    ],
    vsCurrency: "usd",
    changePeriods: ["1h", "24h", "7d", "30d"],
    showHeaders: true,
    updateInterval: 5 * 60 * 1000,
    retryDelay: 30 * 1000,
    apiCoinGecko: "https://api.coingecko.com/api/v3",
    apiXPMarket: "https://api.xpmarket.com/api/v1",
    locale: "en-US",
    fiatRound: 2,
    nonFiatRound: 6,
    debug: false
  },

  start() {
    this.loaded = false;
    this.error = null;
    this.rows = [];
    this.providers = [];
    this.updateTimer = null;
    this.config.vsCurrency = String(this.config.vsCurrency || "usd").toLowerCase();
    this.config.changePeriods = (this.config.changePeriods || ["24h"])
      .map((period) => String(period).toLowerCase());
    this.scheduleUpdate(0);
  },

  stop() {
    if (this.updateTimer) {
      clearTimeout(this.updateTimer);
      this.updateTimer = null;
    }
  },

  getStyles() {
    return ["styles.css"];
  },

  getHeader() {
    return this.config.header;
  },

  scheduleUpdate(delay) {
    if (this.updateTimer) clearTimeout(this.updateTimer);
    const wait = Number.isFinite(Number(delay)) ? Math.max(0, Number(delay)) : 30000;
    this.updateTimer = setTimeout(() => {
      this.updateTimer = null;
      this.sendSocketNotification("CRYPTO_FETCH", this.config);
    }, wait);
  },

  socketNotificationReceived(notification, payload) {
    if (notification === "CRYPTO_DATA") {
      this.loaded = true;
      this.error = null;
      this.rows = Array.isArray(payload?.rows) ? payload.rows : [];
      this.providers = Array.isArray(payload?.providers) ? payload.providers : [];
      this.updateDom();
      this.scheduleUpdate(this.config.updateInterval);
      return;
    }

    if (notification === "CRYPTO_ERROR") {
      this.loaded = true;
      this.error = payload?.error || "Unable to retrieve cryptocurrency data.";
      this.updateDom();
      this.scheduleUpdate(this.config.retryDelay);
      return;
    }

    if (notification === "CRYPTO_DEBUG" && this.config.debug) {
      console.log("[MMM-CryptoWatcher]", payload);
    }
  },

  isFiat(code) {
    return new Set(["usd", "eur", "gbp", "cad", "aud", "jpy", "chf", "sek", "nok", "dkk"])
      .has(String(code).toLowerCase());
  },

  formatNumber(value, vsCurrency) {
    if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) {
      return "—";
    }
    const decimals = this.isFiat(vsCurrency) ? this.config.fiatRound : this.config.nonFiatRound;
    return new Intl.NumberFormat(this.config.locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    }).format(Number(value));
  },

  getDom() {
    const wrapper = document.createElement("div");
    wrapper.className = "cryptomulti-wrapper";

    if (!this.loaded) {
      wrapper.classList.add("dimmed", "light", "small");
      wrapper.textContent = "Loading cryptocurrency data…";
      return wrapper;
    }

    if (this.error) {
      wrapper.classList.add("small", "bright");
      wrapper.textContent = `Error: ${this.error}`;
      return wrapper;
    }

    if (!this.rows.length) {
      wrapper.classList.add("dimmed", "small");
      wrapper.textContent = "No data available.";
      return wrapper;
    }

    const table = document.createElement("table");
    table.className = "small cryptomulti-table";
    const periods = this.config.changePeriods || [];
    const currency = String(this.config.vsCurrency || "usd").toUpperCase();

    if (this.config.showHeaders) {
      const header = document.createElement("tr");
      header.className = "cryptomulti-header-row";
      const headings = ["Coin", `Price (${currency})`, ...periods.map((p) => p.toUpperCase())];
      headings.forEach((label, index) => {
        const th = document.createElement("th");
        th.className = index === 0 ? "left" : "right";
        th.textContent = label;
        header.appendChild(th);
      });
      table.appendChild(header);
    }

    this.rows.forEach((row) => {
      const tr = document.createElement("tr");
      const nameCell = document.createElement("td");
      nameCell.className = "left";
      nameCell.appendChild(document.createTextNode(row.label || row.name || row.id || "Unknown"));
      const symbol = document.createElement("span");
      symbol.className = "dimmed";
      symbol.textContent = ` (${String(row.symbol || row.currency || "").toUpperCase()})`;
      nameCell.appendChild(symbol);
      tr.appendChild(nameCell);

      const priceCell = document.createElement("td");
      priceCell.className = "right";
      priceCell.textContent = row.error ? "—" : this.formatNumber(row.price, this.config.vsCurrency);
      tr.appendChild(priceCell);

      periods.forEach((period) => {
        const cell = document.createElement("td");
        cell.className = "right";
        const change = Number(row.changes?.[period]);
        const value = document.createElement("span");
        if (!row.error && row.changes?.[period] !== null &&
            row.changes?.[period] !== undefined && Number.isFinite(change)) {
          value.className = change > 0 ? "pos" : change < 0 ? "neg" : "flat";
          value.textContent = `${change.toFixed(2)}%`;
        } else {
          value.className = "dimmed";
          value.textContent = "—";
        }
        cell.appendChild(value);
        tr.appendChild(cell);
      });
      table.appendChild(tr);
    });

    wrapper.appendChild(table);

    if (this.providers.includes("xrpl.to")) {
      const credit = document.createElement("div");
      credit.className = "dimmed xrp-crypto-attribution";
      credit.style.fontSize = "0.65em";
      credit.style.marginTop = "4px";
      const link = document.createElement("a");
      link.href = "https://xrpl.to";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "XRPL token data by xrpl.to";
      credit.appendChild(link);
      wrapper.appendChild(credit);
    }
    return wrapper;
  }
});
