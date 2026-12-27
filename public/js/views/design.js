import { h, copy, favButton, mb, money, plural, save, store, toast } from '../util.js';
import { TYPES, readme } from '../types.js';
import { Engine, Player } from '../engine/player.js';
import { FONTS, NAME_MAX, PRESETS, TAGLINE_MAX, cleanSettings, defaults, loadFonts, makeOverlay } from '../engine/text.js';
import { patchForWorkshop } from '../engine/gif.js';
import { STEAM_LIMIT } from '../engine/render.js';
import { makeZip } from '../engine/zip.js';
import { steps } from './pages.js';
import { card } from './gallery.js';

const encode = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
const changed = (design, o) => { const d = defaults(design); return Object.fromEntries(Object.entries(o).filter(([k, v]) => d[k] !== v)); };
const slug = (s) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);

export function designPage(design, designs) {
  const type = TYPES[design.type], draftKey = `draft:${design.id}`;
  let shared = null;
  if (location.hash.startsWith('#s=')) { try { shared = decode(location.hash.slice(3)); } catch { toast('That link is damaged, so the original text is shown.'); } }
  let o = cleanSettings(design, shared || store.get(draftKey, null));
  let engine = null, player = null, panels = null, closed = false, wantPlay = !matchMedia('(prefers-reduced-motion: reduce)').matches, busy = false;
  const inputs = {};

  // ---- stage
  const canvases = design.panels.map((p) => h('canvas', { width: p.w, height: p.h, role: 'img', 'aria-label': `${p.label} preview` }));
  const showcase = h('div', { class: 'showcase', style: { gap: `${type.gap}px` } }, canvases);
  const meter = h('i', {}), noteText = h('span', {}, design.unlocked ? 'Loading the artwork' : ''), note = h('div', { class: 'stage-note', role: 'status' }, noteText, h('div', { class: 'meter' }, meter));
  const stage = h('div', { class: 'stage' }, showcase, note);
  const natural = design.panels.reduce((a, p) => a + p.w, 0) + type.gap * (design.panels.length - 1);
  let full = false;
  const fit = () => {
    const pad = innerWidth <= 640 ? 28 : 48;
    // Fit the whole showcase on screen, so the name stays visible while typing.
    const tall = Math.max(...design.panels.map((p) => p.h));
    const room = Math.max(360, innerHeight - (innerWidth > 1000 ? 79 + 59 + 56 : 200) - pad);
    const scale = full ? 1 : Math.min(1, (stage.clientWidth - pad) / natural, room / tall);
    showcase.style.gap = `${type.gap * scale}px`;
    canvases.forEach((c, i) => { c.style.width = `${design.panels[i].w * scale}px`; c.style.height = `${design.panels[i].h * scale}px`; });
    stage.classList.toggle('full', full);
  };
  const seek = h('input', { type: 'range', min: 0, max: design.frames - 1, value: 0, 'aria-label': 'Position in the loop', oninput: () => { wantPlay = false; player?.pause(); label(); player?.seek(Number(seek.value)); } });
  const playButton = h('button', { class: 'tool', type: 'button', onclick: () => { wantPlay = !wantPlay; if (wantPlay) player?.play(); else player?.pause(); label(); } });
  const label = () => { playButton.textContent = wantPlay ? 'Pause' : 'Play'; };
  label();
  const zoomButton = h('button', { class: 'tool', type: 'button', 'aria-pressed': 'false', onclick: () => { full = !full; zoomButton.setAttribute('aria-pressed', String(full)); fit(); } }, 'Full size');

  // ---- backdrop, to see the art against a profile
  let picture = null;
  const swatches = [['#1b2838', 'Steam blue'], ['#0b0d12', 'Black'], ['#2a475e', 'Light Steam blue'], ['#f2f4f8', 'White']].map(([c, name]) => {
    const b = h('button', { class: 'swatch', type: 'button', style: { '--c': c }, 'aria-label': `${name} backdrop`, 'aria-pressed': String(c === '#1b2838'), onclick: () => { stage.style.backgroundImage = ''; stage.style.backgroundColor = c; mark(b); } });
    return b;
  });
  const mark = (on) => swatches.forEach((s) => s.setAttribute('aria-pressed', String(s === on)));
  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => {
    const f = picker.files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Please choose an image file');
    if (picture) URL.revokeObjectURL(picture);
    picture = URL.createObjectURL(f);
    stage.style.backgroundImage = `url("${picture}")`;
    mark(null);
    picker.value = '';
    return undefined;
  } });

  // ---- text
  let queued = 0, version = 0;
  const redraw = () => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(async () => {
      if (!player) return;
      const mine = ++version;
      await loadFonts(design, o);
      if (closed || mine !== version) return;
      player.setOverlay(makeOverlay(design, o));
    });
  };
  const change = (key, value) => {
    o = cleanSettings(design, { ...o, [key]: value });
    const diff = changed(design, o);
    if (Object.keys(diff).length) store.set(draftKey, diff); else store.drop(draftKey);
    if (location.hash) history.replaceState(history.state, '', location.pathname);
    result.replaceChildren();
    sync(key);
    redraw();
  };
  const sync = (except) => {
    for (const [k, el] of Object.entries(inputs)) {
      if (el.type === 'checkbox') el.checked = o[k];
      else if (k !== except) el.value = o[k];
      el.update?.();
    }
    inputs.tagline.disabled = !o.showTagline;
  };
  const text = (key, labelText, max, hint) => {
    const count = h('span', { class: 'count' });
    const el = h('input', { class: 'input', id: `f-${key}`, type: 'text', maxlength: max, autocomplete: 'off', spellcheck: 'false', placeholder: hint, oninput: () => change(key, el.value) });
    el.update = () => { count.textContent = `${[...el.value].length} / ${max}`; };
    inputs[key] = el;
    return h('div', { class: 'field' }, h('label', { for: `f-${key}` }, labelText, count), el);
  };
  const slider = (key, labelText, min, max, show) => {
    const out = h('output', { for: `f-${key}` });
    const el = h('input', { id: `f-${key}`, type: 'range', min, max, oninput: () => change(key, Number(el.value)) });
    el.update = () => { out.textContent = show(Number(el.value)); };
    inputs[key] = el;
    return h('div', { class: 'field' }, h('label', { for: `f-${key}` }, labelText, out), el);
  };
  const colour = (key, labelText) => { const el = h('input', { type: 'color', oninput: () => change(key, el.value) }); inputs[key] = el; return h('label', {}, el, labelText); };
  const toggle = (key, labelText) => { const el = h('input', { type: 'checkbox', onchange: () => change(key, el.checked) }); inputs[key] = el; return h('label', { class: 'switch' }, el, h('i', {}), labelText); };
  const fontSelect = h('select', { class: 'input', id: 'f-font', onchange: () => change('font', fontSelect.value) },
    [...new Set(FONTS.map((f) => f.group))].map((g) => h('optgroup', { label: g }, FONTS.filter((f) => f.group === g).map((f) => h('option', { value: f.name }, f.name + (f.note ? ' (JP)' : ''), f.name === design.text.name.font ? ', original' : '')))));
  inputs.font = fontSelect;
  const applyColours = (c) => { o = cleanSettings(design, { ...o, ...c }); change('top', o.top); sync(); };
  const base = defaults(design);
  const presets = [{ label: 'Original', top: base.top, bottom: base.bottom, outline: base.outline, glow: base.glow }, ...PRESETS].map((p) => h('button', {
    class: 'preset', type: 'button', style: { '--a': p.top, '--b': p.bottom, '--o': p.outline }, onclick: () => applyColours({ top: p.top, bottom: p.bottom, outline: p.outline, glow: p.glow }),
  }, h('i', {}), p.label));

  // ---- download
  const result = h('div', { role: 'status' });
  const barFill = h('i', {}), work = h('div', { hidden: true }, h('p', { class: 'hint', style: { 'margin-bottom': '8px' } }), h('div', { class: 'meter', style: { width: '100%', 'max-width': 'none' } }, barFill));
  const zipButton = h('button', { class: 'btn btn-primary btn-wide', type: 'button', disabled: true, onclick: () => download() }, 'Download ZIP');
  const setWork = (msg, v) => { work.hidden = !msg; if (msg) work.firstChild.textContent = msg; barFill.style.transform = `scaleX(${v || 0})`; };

  async function download() {
    if (busy || !panels) return;
    busy = true;
    zipButton.disabled = true;
    result.replaceChildren();
    const settings = { ...o };
    try {
      setWork('Preparing the text', 0.02);
      await loadFonts(design, settings);
      const overlay = makeOverlay(design, settings), files = [];
      const person = slug(settings.name) || 'custom';
      let biggest = 0;
      for (let i = 0; i < panels.length; i++) {
        const p = design.panels[i];
        const edited = await engine.run({ type: 'render', gif: panels[i].gif, panel: { x: p.x, y: p.y }, overlay }, (v) => setWork(`Drawing ${p.label.toLowerCase()} (${i + 1} of ${panels.length})`, (i + v) / panels.length));
        if (closed) return;
        const bytes = edited || panels[i].bytes;
        biggest = Math.max(biggest, bytes.length);
        const name = p.name.replace(/(_\d+(?:_[a-z]+)*\.gif)$/i, `_${person}$1`);
        if (design.type === 'workshop') files.push({ name: `upload/${name}`, data: patchForWorkshop(bytes) }, { name: `originals/${name}`, data: bytes });
        else files.push({ name, data: bytes });
      }
      setWork('Packing the ZIP', 1);
      files.push({ name: 'README.txt', data: readme(design, settings) });
      save(makeZip(files), `${design.id}-${person.replace(/_/g, '-')}.zip`);
      fetch(`/api/designs/${design.id}/download`, { method: 'POST' }).catch(() => {});
      result.replaceChildren(biggest <= STEAM_LIMIT
        ? h('p', { class: 'hint good' }, `Done. The largest panel is ${mb(biggest)}, under Steam's 5 MB limit. Upload steps are in the README.`)
        : h('p', { class: 'hint bad' }, `The largest panel is ${mb(biggest)}, which is over Steam's 5 MB limit. Try less glow or a shorter name, then download again.`));
    } catch (err) {
      result.replaceChildren(h('p', { class: 'hint bad' }, `The download did not work: ${err.message}. Reload the page and try again.`));
    } finally {
      setWork('');
      busy = false;
      zipButton.disabled = false;
    }
  }

  const share = () => {
    const diff = changed(design, o);
    copy(`${location.origin}/design/${design.id}${Object.keys(diff).length ? `#s=${encode(diff)}` : ''}`, 'Link copied. It opens with your text and colours.');
  };
  const still = () => player?.snapshot(type.gap).toBlob((b) => b && save(b, `${design.id}-preview.png`), 'image/png');

  const controls = design.unlocked ? h('div', { class: 'controls' },
    h('div', { class: 'group' }, h('h2', {}, 'Your text'), text('name', 'Name', NAME_MAX, 'Leave empty for no name'), text('tagline', 'Tagline', TAGLINE_MAX, 'Leave empty for no tagline'), toggle('showTagline', 'Show the tagline')),
    h('div', { class: 'group' }, h('h2', {}, 'Lettering'), h('div', { class: 'field' }, h('label', { for: 'f-font' }, 'Font'), fontSelect),
      slider('size', 'Size', 50, 130, (v) => `${v}%`), slider('spacing', 'Letter spacing', -10, 40, (v) => (v > 0 ? `+${v}` : `${v}`)), slider('offset', 'Up or down', -60, 40, (v) => (v ? `${Math.abs(v)} px ${v < 0 ? 'up' : 'down'}` : 'original')),
      design.text.avoidGaps && toggle('avoidGaps', 'Keep letters clear of the gaps')),
    h('div', { class: 'group' }, h('h2', {}, 'Colours'), h('div', { class: 'presets' }, presets), h('div', { class: 'colours' }, colour('top', 'Top'), colour('bottom', 'Bottom'), colour('outline', 'Outline'), colour('glow', 'Glow'), colour('taglineColour', 'Tagline'))),
    h('div', { class: 'group' }, h('h2', {}, 'Effects'), slider('glowAmount', 'Glow', 0, 100, (v) => `${v}%`), slider('shadowAmount', 'Shadow behind text', 0, 100, (v) => `${v}%`), toggle('shine', 'Shine that sweeps across'), toggle('divider', 'Lines beside the tagline')),
    h('div', { class: 'group' }, h('h2', {}, 'Download'), zipButton, work, result,
      h('p', { class: 'hint' }, 'Your text never leaves this browser. The panels are made on your own device.'),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: share }, 'Copy link'), h('button', { class: 'btn btn-ghost', type: 'button', onclick: still }, 'Save picture')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { o = defaults(design); store.drop(draftKey); if (location.hash) history.replaceState(history.state, '', location.pathname); result.replaceChildren(); sync(); redraw(); toast('Back to the original'); } }, 'Start over')))
    : h('div', { class: 'controls' }, h('div', { class: 'group' }, h('h2', {}, 'Coming soon'), h('p', { class: 'price paid' }, money(design)), h('p', {}, 'This is a paid design. Buying is not open yet, so for now you can only look at it.'), h('button', { class: 'btn btn-primary btn-wide', disabled: true }, 'Not for sale yet')));

  // ---- page
  const others = designs.filter((d) => d.id !== design.id).sort((a, b) => (b.type === design.type) - (a.type === design.type)).slice(0, 3);
  const root = h('div', {},
    h('div', { class: 'crumbs' }, h('a', { href: '/' }, 'Gallery'), h('a', { href: `/?type=${design.type}` }, type.long), h('span', {}, design.title)),
    h('div', { class: 'sec-title', style: { position: 'relative' } }, h('h1', {}, design.title), h('p', {}, `${design.character} / ${design.series}`), favButton(design)),
    h('div', { class: 'editor' },
      h('div', { class: 'stage-side' }, h('div', { class: 'stage-wrap' },
        design.unlocked && h('div', { class: 'stage-tools' }, playButton, h('div', { class: 'grow' }, seek), zoomButton),
        stage,
        h('div', { class: 'backdrops' }, 'Backdrop', swatches, h('button', { class: 'tool', type: 'button', onclick: () => picker.click() }, 'Use my background'), picker))),
      controls),
    h('div', { class: 'info' },
      h('section', { class: 'prose' }, h('div', { class: 'pane-title' }, 'About this one'), h('p', {}, design.description),
        h('dl', { class: 'facts' }, [
          ['Showcase', type.long], ['Panels', design.panels.map((p) => `${p.w} x ${p.h}`).filter((v, i, a) => a.indexOf(v) === i).map((v) => { const n = design.panels.filter((p) => `${p.w} x ${p.h}` === v).length; return n > 1 ? `${n} at ${v}` : v; }).join(', ')],
          ['Loop', `${design.frames / design.fps} seconds at ${design.fps} fps`], ['Background', design.background.kind === 'any' ? 'Works with any' : design.background.name], ['Price', money(design)], ['Downloads', String(design.downloads)],
        ].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))),
        design.background.kind === 'specific' && h('p', { style: { 'margin-top': '14px' } }, design.background.note, ' ', h('a', { href: design.background.url, rel: 'noopener', target: '_blank' }, 'Get the background')),
        h('div', { class: 'pane-title', style: { 'margin-top': '28px' } }, 'Credits'), h('dl', { class: 'facts' }, design.credits.map((c) => h('div', {}, h('dt', {}, c.role), h('dd', {}, c.url ? h('a', { href: c.url, rel: 'noopener', target: '_blank' }, c.name) : c.name))))),
      h('section', { class: 'prose' }, h('div', { class: 'pane-title' }, 'How to upload it'), steps(design.type), h('p', {}, h('a', { href: `/guide#${design.type}` }, 'Read the full upload guide')))),
    others.length > 0 && h('div', { class: 'sec-title' }, h('h2', { class: 'big' }, 'more like this')), others.length > 0 && h('div', { class: 'grid' }, others.map((d) => card(d))));

  const resize = new ResizeObserver(fit);
  resize.observe(stage);
  addEventListener('resize', fit);
  const onHide = () => { if (!player) return; if (document.hidden) player.pause(); else if (wantPlay) player.play(); };
  document.addEventListener('visibilitychange', onHide);

  (async () => {
    if (!design.unlocked) {
      showcase.replaceChildren(h('img', { src: `/designs/${design.id}/preview.webp?v=${design.version}`, alt: design.title }));
      note.hidden = true;
      return;
    }
    sync();
    fit();
    try {
      engine = new Engine();
      const got = design.panels.map(() => 0), weight = design.panels.map((p) => p.bytes), sum = weight.reduce((a, b) => a + b, 0);
      panels = await Promise.all(design.panels.map((p, i) => engine.run({ type: 'load', url: `/designs/${design.id}/panels/${p.file}?v=${design.version}` }, (v) => {
        got[i] = v * weight[i];
        meter.style.transform = `scaleX(${got.reduce((a, b) => a + b, 0) / sum})`;
      })));
      if (closed) return;
      await loadFonts(design, o);
      if (closed) return;
      player = new Player(panels.map((p, i) => ({ gif: p.gif, x: design.panels[i].x, y: design.panels[i].y })), canvases, design.fps);
      player.onframe = (n) => { if (document.activeElement !== seek || wantPlay) seek.value = n; };
      player.setOverlay(makeOverlay(design, o));
      fit();
      note.hidden = true;
      zipButton.disabled = false;
      root.dataset.ready = '1';
      if (wantPlay && !document.hidden) player.play();
    } catch (err) {
      if (closed) return;
      noteText.textContent = err.message;
      meter.parentNode.replaceWith(h('button', { class: 'btn btn-primary', type: 'button', onclick: () => location.reload() }, 'Try again'));
    }
  })();

  return {
    el: root, title: `${design.title} | vixiie's Showcases`,
    close() {
      closed = true;
      resize.disconnect();
      removeEventListener('resize', fit);
      document.removeEventListener('visibilitychange', onHide);
      player?.destroy();
      engine?.close();
      if (picture) URL.revokeObjectURL(picture);
    },
    get player() { return player; },
  };
}
