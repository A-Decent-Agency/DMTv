import { radioEndpoint, radioMediaUrl, readRadioState, radioShowLabel } from '../js/radio-client.mjs';
import { createPublicRadioVideo } from '../js/public-radio-video.mjs';

const mounted = new WeakMap();
const DEFAULT_WORKER = 'https://decentbusking.onrender.com';
const CSS = `
:host{display:block;color:var(--dmtv-color,#f4efe6);font:13px/1.4 system-ui,sans-serif}
.dmtv{background:var(--dmtv-background,#0c0a14);border:var(--dmtv-border-width,2px) solid var(--dmtv-border,#7ef0e6);border-radius:var(--dmtv-radius,16px);padding:var(--dmtv-padding,12px);max-width:var(--dmtv-max-width,720px);box-sizing:border-box;box-shadow:0 0 24px #7ef0e633}
.screen{position:relative;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden}
video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;transition:opacity .4s}
.dmtv[data-video=true] video{opacity:1}.dmtv[data-video=true] .idle{opacity:0}
.idle{position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:6px;transition:opacity .4s;
background:radial-gradient(circle at 50% 40%,#2a1d4a,#0c0a14 70%)}
.logo{font:900 clamp(32px,9vw,84px)/1 Georgia,serif;letter-spacing:.04em;background:linear-gradient(90deg,#ffd34d,#ff6fb5,#7ef0e6);-webkit-background-clip:text;background-clip:text;color:transparent}
.onair{font-size:11px;letter-spacing:.3em;color:#7ef0e6}.idle .song{font-size:15px;max-width:80%;margin:auto}
.bar{display:flex;align-items:center;gap:10px;margin-top:10px}
button{font:inherit;color:#0c0a14;background:var(--dmtv-accent,#ffd34d);border:0;border-radius:999px;padding:7px 16px;font-weight:700;cursor:pointer}
button:focus-visible{outline:2px solid var(--dmtv-accent,#ffd34d);outline-offset:2px}
.now{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.show{font-size:11px;opacity:.7}
.status{font-size:11px;min-height:1.4em;color:#ffb3b3}.shelf{font-size:11px;opacity:.75;margin-top:4px}
.brand{font-size:11px;opacity:.6;margin-top:6px}
@media(prefers-reduced-motion:reduce){video,.idle{transition:none}}
`;

const tidy = name => String(name || '').replace(/\.(mp4|mp3|m4a)$/i, '').replace(/\s*\(\d+\)$/, '').replace(/[_-]+/g, ' ').trim();

/** Mount the DMTv player. It shows music videos as they air on DBusk radio; sound starts only after Play. */
export function mount(element, options = {}) {
  if (!element?.ownerDocument || typeof element.attachShadow !== 'function') throw new TypeError('A DOM element is required');
  mounted.get(element)?.destroy();
  const document = element.ownerDocument;
  const window = document.defaultView;
  const fetchImpl = options.fetchImpl || window.fetch?.bind(window) || fetch;
  const clock = options.now || (() => Date.now());
  const worker = String(options.workerUrl || DEFAULT_WORKER).replace(/\/+$/, '');
  if (!/^https?:\/\//.test(worker)) throw new TypeError('workerUrl must be an http(s) URL');
  const radioUrl = radioEndpoint(worker);
  const root = element.shadowRoot || element.attachShadow({ mode: 'open' });
  const node = (tag, text, attrs = {}) => {
    const value = document.createElement(tag);
    if (text) value.textContent = text;
    for (const [key, entry] of Object.entries(attrs)) value.setAttribute(key, String(entry));
    return value;
  };

  const panel = node('section', '', { class: 'dmtv', 'aria-label': 'DMTv music video player', part: 'panel' });
  panel.dataset.video = 'false';
  const screen = node('div', '', { class: 'screen', part: 'screen' });
  const video = node('video', '', { playsinline: '', 'aria-label': 'DMTv music video' });
  video.muted = true;
  video.playsInline = true;
  const idle = node('div', '', { class: 'idle' });
  const song = node('div', 'Tuning in…', { class: 'song' });
  idle.append(node('div', 'ON DBUSK RADIO', { class: 'onair' }), node('div', 'DMTv', { class: 'logo' }), song);
  screen.append(video, idle);
  const play = node('button', '▶ Play', { type: 'button', 'aria-pressed': 'false', part: 'play' });
  const now = node('div', '', { class: 'now', 'aria-live': 'polite' });
  const bar = node('div', '', { class: 'bar' });
  bar.append(play, now);
  const show = node('div', '', { class: 'show' });
  const status = node('div', '', { class: 'status', role: 'status' });
  const shelf = node('div', '', { class: 'shelf' });
  const brand = node('div', 'DMTv.decentagency.eth · music videos from DecentBusking', { class: 'brand' });
  const audio = node('audio', '', { preload: 'none' });
  // CORS mode, as in public-radio-video.mjs: Chrome's ORB blocks no-cors mid-file range responses.
  audio.crossOrigin = 'anonymous';
  panel.append(screen, bar, show, status, shelf, brand, audio);
  root.replaceChildren(node('style', CSS), panel);

  let state = null, offset = 0, soundOn = false, videoActive = false, failedPlayId = null;
  let audioPlayId = null, audioPending = false, destroyed = false, controller = null;
  const media = cid => radioMediaUrl(radioUrl, cid, { validate: false });
  const serverNow = () => clock() + offset;
  const setStatus = text => { status.textContent = text || ''; };

  const player = createPublicRadioVideo({
    video,
    mediaUrl: media,
    onActive(active) {
      videoActive = active;
      panel.dataset.video = String(active);
      if (active) video.muted = !soundOn;
    },
    onError(message) {
      failedPlayId = state?.nowPlaying?.playId || null;
      setStatus(soundOn ? message.replace('radio audio continues', 'playing the audio instead') : message);
    },
  });

  function stopAudio() {
    if (audioPlayId === null) return;
    audioPlayId = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function syncAudio(track, at) {
    if (audioPlayId !== track.playId) {
      stopAudio();
      audioPlayId = track.playId;
      audio.src = media(track.ipfsCid);
    }
    const target = Math.max(0, (at - track.startedAt) / 1000);
    if (audio.readyState >= 1 && Math.abs(audio.currentTime - target) > 2 && !audio.seeking) audio.currentTime = target;
    if (!audio.paused || audioPending) return;
    audioPending = true;
    const id = audioPlayId;
    void Promise.resolve(audio.play()).catch(error => {
      if (id === audioPlayId && error?.name !== 'AbortError') setStatus('Press Play to hear DBusk radio.');
    }).finally(() => { audioPending = false; });
  }

  function tick() {
    if (destroyed) return;
    const track = state?.nowPlaying;
    const at = serverNow();
    const program = track?.playId && Number.isFinite(track.startedAt)
      ? { playId: track.playId, at: track.startedAt, mediaType: track.mediaType, ipfsCid: track.ipfsCid, live: false }
      : null;
    player.update(program ? { program, at } : null);
    const isVideo = program?.mediaType === 'video/mp4' && failedPlayId !== program.playId;
    if (!isVideo && videoActive) { videoActive = false; panel.dataset.video = 'false'; }
    if (soundOn && program && track.ipfsCid && !isVideo) syncAudio(track, at);
    else stopAudio();
  }

  function render() {
    const track = state?.nowPlaying;
    const label = track ? `${tidy(track.title || track.filename) || 'Untitled'}${track.uploader ? ` · ${track.uploader}` : ''}` : 'Waiting for the next track';
    now.textContent = label;
    song.textContent = track?.mediaType === 'video/mp4' ? `Now showing: ${label}` : `Now playing: ${label}`;
    show.textContent = state ? radioShowLabel(state) : '';
  }

  async function refresh() {
    if (destroyed || controller) return;
    controller = new AbortController();
    try {
      const signal = AbortSignal.any ? AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) : controller.signal;
      const next = await readRadioState({ radioUrl, fetchImpl, signal });
      if (destroyed) return;
      if (Number.isFinite(next.serverTime)) offset = next.serverTime - clock();
      if (next.nowPlaying?.playId !== state?.nowPlaying?.playId) failedPlayId = null;
      state = next;
      if (!status.textContent.startsWith('Video')) setStatus('');
      render();
      tick();
    } catch (error) {
      if (!destroyed && error?.name !== 'AbortError') setStatus('DBusk radio is unreachable right now; retrying.');
    } finally { controller = null; }
  }

  async function loadShelf() {
    try {
      const response = await fetchImpl(`${worker}/api/nfts?media=video&offset=0&limit=6`, { cache: 'no-store' });
      if (!response.ok) return;
      const names = ((await response.json()).nfts || []).map(item => tidy(item.name)).filter(Boolean).slice(0, 5);
      if (!destroyed && names.length) shelf.textContent = `On the DMTv shelf: ${names.join(' · ')}`;
    } catch {}
  }

  function setSound(on) {
    soundOn = Boolean(on);
    play.textContent = soundOn ? '❚❚ Mute' : '▶ Play';
    play.setAttribute('aria-pressed', String(soundOn));
    if (videoActive) video.muted = !soundOn;
    if (soundOn) setStatus('');
    tick();
  }
  play.addEventListener('click', () => setSound(!soundOn));
  audio.addEventListener('error', () => { if (audioPlayId !== null) setStatus('This track could not load; trying again shortly.'); });

  const tickTimer = setInterval(tick, options.tickMs || 500);
  const pollTimer = setInterval(() => { void refresh(); }, options.pollMs || 5000);
  void refresh();
  if (options.shelf !== false) void loadShelf();

  const handle = {
    refresh,
    tick,
    setSound,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearInterval(tickTimer);
      clearInterval(pollTimer);
      controller?.abort();
      player.stop();
      stopAudio();
      root.replaceChildren();
      mounted.delete(element);
    },
  };
  mounted.set(element, handle);
  return handle;
}
