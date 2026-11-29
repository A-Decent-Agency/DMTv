# DMTv

**dmtv.decentagency.eth** · Music videos from DecentBusking's community radio, on any page.

When a busker's music video airs on [DBusk radio](https://thejollylama.github.io/DecentBusking/), DMTv shows it in sync with everyone else tuned in. Between videos, it plays the radio's audio with a now-playing card. Sound stays off until the listener presses **Play**.

Live demo: https://a-decent-agency.github.io/DMTv/ · Minimal embed: [widget.html](widget.html)

## Embed

```html
<div id="dmtv"></div>
<script type="module">
  import { mount } from 'https://a-decent-agency.github.io/DMTv/widget.js';
  const tv = mount(document.getElementById('dmtv'));
  // tv.destroy() stops media and removes the player
</script>
```

Options: `workerUrl` (a DecentBusking-compatible worker, default `https://decentbusking.onrender.com`), `pollMs` (default 5000), `tickMs` (default 500), `shelf: false` to hide the list of recent videos.

Style it from the host page with CSS custom properties (`--dmtv-background`, `--dmtv-border`, `--dmtv-accent`, `--dmtv-color`, `--dmtv-radius`, `--dmtv-padding`, `--dmtv-max-width`) or the `::part(panel)`, `::part(screen)` and `::part(play)` selectors.

## How it works

- Polls `GET /api/radio` for `nowPlaying` and the server clock, then keeps playback within about half a second of the broadcast position.
- Video tracks (`video/mp4`) play in a `<video>`; other tracks play through an `<audio>` element. Both load from `/api/radio/media?cid=` in CORS mode so range requests work.
- If a video can't play, DMTv falls back to its audio and says so.
- Recent videos come from `GET /api/nfts?media=video`.

## Provenance

`js/public-radio-video.mjs`, `js/radio-client.mjs`, `LICENSE`, `NOTICE` and `LICENSES/CC-BY-4.0.txt` are frozen byte-for-byte from [TheJollyLaMa/DecentBusking](https://github.com/TheJollyLaMa/DecentBusking) at commit `6dab35590bb6b0e800ec8b41a6c185dbb8d3e3a8`. `upstream.json` records their SHA-256 hashes; `npm run verify` checks them.

```sh
npm test
npm run verify
```

## Supporter DNFT

DMTv has a Supporter edition: 1,000 Base ERC-1155 editions at 10 USDC. See [docs/SUPPORTER-RELEASE.md](docs/SUPPORTER-RELEASE.md).

## License

Apache-2.0 code with upstream notices; see [LICENSE](LICENSE) and [NOTICE](NOTICE).
