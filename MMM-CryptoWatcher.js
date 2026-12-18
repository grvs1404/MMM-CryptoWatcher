/* global Module */

Module.register("MMM-CryptoWatcher", {
  defaults: {
    header: "Crypto",
    coins: [
      { source: "auto", query: "Bitcoin", label: "BTC" },
      { source: "auto", query: "Ethereum", label: "ETH" },
      { source: "auto", query: "Solana", label: "SOL" },
      { source: "auto", query: "Cardano", label: "ADA" }
    ],
    vsCurrency: "usd",
    changePeriods: ["1h", "24h", "7d", "30d"],
    showHeaders: true,
    updateInterval: 5 * 60 * 1000,
    retryDelay: 30 * 1000,
    apiCoinGecko: "https://api.coingecko.com/api/v3",
    apiXRPL: "https://api.xrpl.to/v1",
    xrplApiKey: "",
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
    const number = Number(value);
    if (number <= 0) return "—";
    const decimals = this.isFiat(vsCurrency) ? this.config.fiatRound : this.config.nonFiatRound;
    return new Intl.NumberFormat(this.config.locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    }).format(number);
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
      const symbolText = String(row.symbol || "").toUpperCase();
      const labelText = String(row.label || "").trim();
      const nameText = String(row.name || "").trim();
      const primaryText = labelText && labelText.toUpperCase() !== symbolText
        ? labelText
        : (nameText || labelText || symbolText || "Unknown");

      const nameCell = document.createElement("td");
      nameCell.className = "cryptowatcher-coin";
      nameCell.title = row.error || primaryText;
      const primary = document.createElement("span");
      primary.className = "cryptowatcher-coin-name";
      primary.textContent = primaryText;
      nameCell.appendChild(primary);

      if (symbolText && symbolText !== primaryText.toUpperCase()) {
        const symbol = document.createElement("span");
        symbol.className = "cryptowatcher-symbol";
        symbol.textContent = symbolText;
        nameCell.appendChild(symbol);
      }

      const validPrice = !row.error && Number.isFinite(Number(row.price)) && Number(row.price) > 0;
      if (!validPrice) {
        tr.classList.add("cryptowatcher-unavailable");
        const status = document.createElement("span");
        status.className = "cryptowatcher-status";
        status.textContent = "Market data unavailable";
        nameCell.appendChild(status);
      }
      tr.appendChild(nameCell);

      const priceCell = document.createElement("td");
      priceCell.className = "right";
      priceCell.textContent = validPrice
        ? this.formatNumber(row.price, this.config.vsCurrency)
        : "—";
      tr.appendChild(priceCell);

      periods.forEach((period) => {
        const cell = document.createElement("td");
        cell.className = "right";
        const rawChange = row.changes?.[period];
        const change = Number(rawChange);
        const value = document.createElement("span");
        if (!row.error && rawChange !== null && rawChange !== undefined && rawChange !== "" &&
            Number.isFinite(change)) {
          value.className = change > 0 ? "pos" : change < 0 ? "neg" : "flat";
          value.textContent = `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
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
