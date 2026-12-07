# Publish to openWeb3 from GitHub or a terminal

openWeb3 (https://openweb3.dev) publishes a static website into a smart contract you own, on Arbitrum One, Base,
Polygon or OP Mainnet. This tool sends your built site to openWeb3 and prints a one-time link. Open the link on a
device with MetaMask to see the price and confirm. Nothing is paid until you confirm in your wallet.

## 1. Make a deploy token

On https://openweb3.dev/publish, open "Publish from GitHub or a terminal" and make a deploy token. Keep it secret.

## 2a. From a terminal

Node.js 20 or newer, no other packages:

```sh
OPENWEB3_TOKEN=<your token> npx github:h1t3k/openweb3-deploy deploy ./dist
```

## 2b. From GitHub Actions

Add the token as the repository secret `OPENWEB3_TOKEN`, then:

```yaml
- uses: h1t3k/openweb3-deploy@v1
  with:
    build-dir: dist            # the folder that holds your built site
    build-command: npm run build
    token: ${{ secrets.OPENWEB3_TOKEN }}
```

The job summary shows the publish link.

## 3. Open the link

The link works once, on the first page that opens it, for 24 hours. The page reads your folder back and checks every
file against the link before it shows a price.

## Notes

- Files that look private (for example `.env`) and hidden folders are left out.
- Everything you publish is public and permanent.
- License: see `LICENSE` (you may run it; you may not copy it). The build steps of the Action follow Orbiter's MIT-licensed GitHub Action; its notice is in `LICENSE-orbiter.txt`.
