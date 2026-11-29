# DMTv Supporter release

Approved: 1,000 Base ERC-1155 editions, 10 native Base USDC each, 1,000 bps (10%) secondary royalty to the creator. Supporting DMTv buys no ownership or financial return. Code stays Apache-2.0 with upstream notices.

Product identity: `dmtv.decentagency.eth`. Repository: https://github.com/A-Decent-Agency/DMTv.

## Pipeline

`supporter-release.yml` and `supporter-announce.yml` reuse the DecentHead product kit at immutable commit `5032bc4ebd32e929d5abea984b9a01e401ffff16`. The root site mounts the real widget for the card's front screenshot.

Repository settings:

- Secret `PINATA_JWT`
- Variable `SUPPORTER_ENS_NAME=dmtv.decentagency.eth`
- Variable `SUPPORTER_DISCORD_ENABLED=false` until the mint, listing and ENS are verified

No signing key belongs in CI.

Publishing an exact-commit release runs preparation: it pins the site, source archive, card front and back, rotatable HTML and metadata, freezes `supporter-release.json`, and opens the steward mint issue. Inspect every asset before signing. A failed preparation is not a mint; never invent or substitute CIDs.

## Status

Mint, listing and ENS evidence are recorded in the release's steward issue once they exist.
