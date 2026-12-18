# Contributing

Thanks for helping improve MMM-CryptoWatcher.

## Before opening a pull request

- Keep the MagicMirror module name and repository name aligned: MMM-CryptoWatcher.
- Preserve documented configuration options unless a breaking change is intentional and documented.
- Never commit API keys, wallet credentials, seed phrases, private keys, or personal portfolio data.
- Handle unavailable provider fields without producing NaN or crashing the helper.
- Respect provider rate limits, attribution requirements, and terms of use.
- Include reproduction steps and provider response examples with secrets removed.

## Local checks

From the module directory:

```bash
npm install
node --check MMM-CryptoWatcher.js
node --check node_helper.js
```

Then test in a real MagicMirror installation. Verify initial loading, successful refresh, provider timeout/rate-limit behavior, unknown assets, missing historical periods, and clean restart/stop behavior.

## Pull requests

Describe the problem, change, providers/endpoints affected, and tests actually performed. Do not describe an untested provider response or feature as verified.
