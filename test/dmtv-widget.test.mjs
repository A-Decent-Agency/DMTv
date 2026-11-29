import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mount } from '../widget/dmtv-widget.js';
import { verifyUpstream } from '../scripts/verify-upstream.mjs';

const flush = () => new Promise(resolve => setImmediate(resolve));
const videoCid = 'bafybeih44q5ybakgee2gcvdexmh34tesnjjjlb5hf2f77ytlzd5h5xmvui';
const audioCid = 'bafy' + 'a'.repeat(55);

class Element extends EventTarget {
  constructor(tag, document) {
    super(); this.tagName = tag; this.ownerDocument = document;
    this.attributes = {}; this.dataset = {}; this.children = []; this.textContent = '';
    this.paused = true; this.duration = 240; this.currentTime = 0; this.readyState = 4; this.muted = false; this.src = '';
  }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key]; }
  removeAttribute(key) { delete this.attributes[key]; if (key === 'src') this.src = ''; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  attachShadow() { return (this.shadowRoot = new Element('shadow', this.ownerDocument)); }
  async play() { if (this.playError) throw this.playError; this.paused = false; }
  pause() { this.paused = true; }
  load() {}
}

function setup(track) {
  const window = new EventTarget();
  const document = { defaultView: window, createElement: tag => new Element(tag, document) };
  const element = new Element('div', document);
  let now = track;
  const urls = [];
  const fetchImpl = async url => {
    urls.push(url);
    if (url.includes('/api/nfts')) return { ok: true, json: async () => ({ nfts: [{ name: 'BushMan_BeSeen.mp4' }] }) };
    return { ok: true, json: async () => ({ serverTime: 1_000_000, nowPlaying: now }) };
  };
  const controller = mount(element, { fetchImpl, now: () => 1_000_000, tickMs: 60_000, pollMs: 60_000 });
  const all = () => { const visit = node => [node, ...node.children.flatMap(visit)]; return visit(element.shadowRoot); };
  const find = tag => all().find(node => node.tagName === tag);
  return { controller, urls, all, find, setTrack: value => { now = value; } };
}
const playing = (mediaType, ipfsCid, playId = 'p1') =>
  ({ playId, title: 'BushMan_BeSeen.mp4', uploader: 'bushman.eth', mediaType, ipfsCid, startedAt: 1_000_000 - 30_000 });

test('a video track shows in sync, silent until Play, then with sound', async t => {
  const h = setup(playing('video/mp4', videoCid));
  t.after(() => h.controller.destroy());
  await flush(); await flush();
  const video = h.find('video');
  assert.equal(video.src, `https://decentbusking.onrender.com/api/radio/media?cid=${videoCid}`);
  assert.equal(video.crossOrigin, 'anonymous');
  assert.equal(video.currentTime, 30);
  h.controller.tick(); await flush();
  assert.equal(h.find('section').dataset.video, 'true');
  assert.equal(video.muted, true);
  assert.equal(h.find('audio').src, '');
  h.find('button').dispatchEvent(new Event('click'));
  assert.equal(video.muted, false);
  assert.equal(h.find('button').getAttribute('aria-pressed'), 'true');
  assert.equal(h.find('audio').src, '', 'video sound is used instead of a second audio stream');
  assert.match(h.all().map(node => node.textContent).join(' '), /Now showing: BushMan BeSeen · bushman\.eth/);
});

test('an audio track plays through the radio stream only after Play', async t => {
  const h = setup(playing('audio/mp4', audioCid));
  t.after(() => h.controller.destroy());
  await flush(); await flush();
  const audio = h.find('audio');
  assert.equal(audio.src, '');
  assert.equal(h.find('video').src, '');
  h.find('button').dispatchEvent(new Event('click'));
  await flush();
  assert.equal(audio.src, `https://decentbusking.onrender.com/api/radio/media?cid=${audioCid}`);
  assert.equal(audio.crossOrigin, 'anonymous');
  assert.equal(audio.currentTime, 30);
  assert.equal(audio.paused, false);
  h.find('button').dispatchEvent(new Event('click'));
  assert.equal(audio.src, '');
});

test('a video that cannot play falls back to its audio when sound is on', async t => {
  const h = setup(playing('video/mp4', videoCid));
  t.after(() => h.controller.destroy());
  await flush(); await flush();
  h.find('button').dispatchEvent(new Event('click'));
  h.find('video').error = { code: 4 };
  h.controller.tick(); await flush();
  assert.equal(h.find('section').dataset.video, 'false');
  assert.equal(h.find('audio').src, `https://decentbusking.onrender.com/api/radio/media?cid=${videoCid}`);
  assert.match(h.all().map(node => node.textContent).join(' '), /playing the audio instead/);
});

test('destroy stops media and clears the shadow root', async () => {
  const h = setup(playing('video/mp4', videoCid));
  await flush(); await flush();
  const video = h.find('video');
  h.controller.destroy();
  assert.equal(video.src, '');
  assert.equal(h.all().length, 1);
});

test('frozen upstream files match the Busking commit and the root mounts the real widget', async () => {
  const result = await verifyUpstream();
  assert.equal(result.files, 5);
  assert.equal(result.commit, '6dab35590bb6b0e800ec8b41a6c185dbb8d3e3a8');
  const root = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(root, /import \{ mount \} from '\.\/widget\.js'/);
  assert.doesNotMatch(root, /autoplay|\.play\(\)/);
  const pin = '5032bc4ebd32e929d5abea984b9a01e401ffff16';
  for (const name of ['release', 'announce']) {
    const workflow = await readFile(new URL(`../.github/workflows/supporter-${name}.yml`, import.meta.url), 'utf8');
    assert.match(workflow, new RegExp(`product-supporter-\\w+\\.yml@${pin}`));
    assert.match(workflow, new RegExp(`head_ref: ${pin}`));
    assert.doesNotMatch(workflow, /PRIVATE_KEY/);
  }
});
