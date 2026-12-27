import { h, favButton, favourites, money, plural } from '../util.js';
import { TYPES } from '../types.js';

const SORTS = {
  newest: ['Newest first', (a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title)],
  oldest: ['Oldest first', (a, b) => a.added.localeCompare(b.added) || a.title.localeCompare(b.title)],
  popular: ['Most downloaded', (a, b) => b.downloads - a.downloads || b.added.localeCompare(a.added)],
  name: ['Name, A to Z', (a, b) => a.title.localeCompare(b.title)],
  character: ['Character, A to Z', (a, b) => a.character.localeCompare(b.character)],
  series: ['Series, A to Z', (a, b) => a.series.localeCompare(b.series) || a.title.localeCompare(b.title)],
  type: ['Showcase type', (a, b) => Object.keys(TYPES).indexOf(a.type) - Object.keys(TYPES).indexOf(b.type) || a.title.localeCompare(b.title)],
  cheap: ['Price, low to high', (a, b) => a.price - b.price || a.title.localeCompare(b.title)],
};
const COLOUR = { red: '#ec5468', orange: '#f0944c', yellow: '#f0cc5c', green: '#78c070', teal: '#4cb4b0', blue: '#5c8cf0', purple: '#a078ec', pink: '#f08cb8', white: '#f4f6fc', black: '#181a24' };
const MULTI = ['tag', 'colour'];
const EMPTY = { q: '', type: '', bg: '', price: '', series: '', sort: 'newest', tag: [], colour: [] };

export function readState(search) {
  const p = new URLSearchParams(search), s = { ...EMPTY };
  for (const k of ['q', 'type', 'bg', 'price', 'series', 'sort']) if (p.get(k)) s[k] = p.get(k).slice(0, 80);
  for (const k of MULTI) s[k] = p.getAll(k).slice(0, 20);
  if (!Object.hasOwn(SORTS, s.sort)) s.sort = 'newest';
  if (!Object.hasOwn(TYPES, s.type)) s.type = '';
  if (!['any', 'specific'].includes(s.bg)) s.bg = '';
  if (!['free', 'paid'].includes(s.price)) s.price = '';
  return s;
}
export function writeState(s) {
  const p = new URLSearchParams();
  for (const k of ['q', 'type', 'bg', 'price', 'series']) if (s[k]) p.set(k, s[k]);
  if (s.sort !== 'newest') p.set('sort', s.sort);
  for (const k of MULTI) s[k].forEach((v) => p.append(k, v));
  const out = p.toString();
  return out ? `?${out}` : '';
}
const fold = (t) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function matches(d, s, skip = '') {
  if (s.q && skip !== 'q') {
    const hay = fold([d.title, d.character, d.series, TYPES[d.type].long, ...d.tags, ...d.colours].join(' '));
    if (!fold(s.q).split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  if (s.type && skip !== 'type' && d.type !== s.type) return false;
  if (s.bg && skip !== 'bg' && d.background.kind !== s.bg) return false;
  if (s.price && skip !== 'price' && (s.price === 'free') !== (d.price === 0)) return false;
  if (s.series && skip !== 'series' && d.series !== s.series) return false;
  if (skip !== 'tag' && !s.tag.every((t) => d.tags.includes(t))) return false;
  if (skip !== 'colour' && s.colour.length && !s.colour.some((c) => d.colours.includes(c))) return false;
  return true;
}
export const sortDesigns = (list, by) => [...list].sort(SORTS[by][1]);

export function card(d, after) {
  const still = `/designs/${d.id}/poster.webp?v=${d.version}`, moving = `/designs/${d.id}/preview.webp?v=${d.version}`;
  const img = h('img', { src: still, alt: `${d.title}: ${d.character} from ${d.series}`, loading: 'lazy' });
  const el = h('article', { class: 'item' },
    h('div', { class: 'item-art' }, img), favButton(d, after),
    h('div', { class: 'item-body' },
      h('div', {}, h('h2', {}, h('a', { href: `/design/${d.id}` }, d.title)), h('div', { class: 'by' }, `${d.character} / ${d.series}`)),
      h('div', { class: 'tags' },
        h('span', { class: 'tag', style: { '--c': TYPES[d.type].colour } }, TYPES[d.type].label),
        d.background.kind === 'specific' ? h('span', { class: 'tag', style: { '--c': 'var(--sn-orange)' } }, 'Needs background') : h('span', { class: 'tag', style: { '--c': 'var(--sn-teal)' } }, 'Any background')),
      h('div', { class: 'item-foot' }, h('span', { class: d.price ? 'price paid' : 'price' }, money(d)), h('span', {}, plural(d.downloads, 'download')))));
  // Cards move while they are on screen, unless the visitor prefers less motion.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      const want = e.isIntersecting ? moving : still;
      if (img.getAttribute('src') === want) return;
      const next = new Image();
      next.onload = () => { if (img.isConnected) img.src = want; };
      next.src = want;
    }, { rootMargin: '80px' }).observe(img);
  }
  return el;
}

export function gallery(designs) {
  let state = readState(location.search);
  const root = h('div', {});
  const count = (key, value) => designs.filter((d) => matches(d, { ...state, [key]: MULTI.includes(key) ? [value] : value }, '')).length;
  const results = h('div', { class: 'grid' }), empty = h('div', {}), bar = h('span', { role: 'status' });
  const clear = h('button', { class: 'link', type: 'button', onclick: () => { state = { ...EMPTY, tag: [], colour: [], sort: state.sort }; search.value = ''; update(); } }, 'Clear filters');

  const search = h('input', { class: 'input', type: 'search', id: 'q', placeholder: 'Name, character, series or mood', value: state.q, oninput: () => { state.q = search.value.trim(); update(); } });
  const sort = h('select', { class: 'input', id: 'sort', onchange: () => { state.sort = sort.value; update(); } }, Object.entries(SORTS).map(([k, [label]]) => h('option', { value: k }, label)));
  const series = h('select', { class: 'input', id: 'series', onchange: () => { state.series = series.value; update(); } },
    h('option', { value: '' }, 'Every series'), [...new Set(designs.map((d) => d.series))].sort().map((s) => h('option', { value: s }, s)));
  const more = h('div', { class: 'filter-more', id: 'more-filters' });
  const moreButton = h('button', { class: 'btn btn-ghost', type: 'button', 'aria-controls': 'more-filters', onclick: () => { more.hidden = !more.hidden; moreButton.setAttribute('aria-expanded', String(!more.hidden)); } }, 'Filters');
  more.hidden = innerWidth < 700 && !state.bg && !state.price && !state.series && !state.tag.length && !state.colour.length;
  moreButton.setAttribute('aria-expanded', String(!more.hidden));

  const tabs = h('div', { class: 'type-tabs', role: 'group', 'aria-label': 'Showcase type' });
  const tabList = [['', 'All'], ...Object.entries(TYPES).map(([k, t]) => [k, t.label])].map(([k, label]) => {
    const n = h('span', {});
    const b = h('button', { type: 'button', onclick: () => { state.type = k; update(); } }, label, n);
    tabs.append(b);
    return { k, b, n };
  });
  const pills = [];
  const pill = (key, value, label, colour) => {
    const b = h('button', { class: 'pill', type: 'button', onclick: () => {
      if (MULTI.includes(key)) state[key] = state[key].includes(value) ? state[key].filter((x) => x !== value) : [...state[key], value];
      else state[key] = state[key] === value ? '' : value;
      update();
    } }, colour && h('i', { class: 'dot', style: { '--c': colour } }), label);
    pills.push({ key, value, b });
    return b;
  };
  const all = (k) => [...new Set(designs.flatMap((d) => d[k]))].sort();
  more.append(
    h('fieldset', {}, h('legend', {}, 'Background'), h('div', { class: 'pills' }, pill('bg', 'any', 'Works with any'), pill('bg', 'specific', 'Needs a specific one')),
      h('div', { style: { height: '20px' } }), h('div', { class: 'field' }, h('label', { for: 'series' }, 'Series'), series)),
    h('fieldset', {}, h('legend', {}, 'Mood'), h('div', { class: 'pills' }, all('tags').map((t) => pill('tag', t, t)))),
    h('fieldset', {}, h('legend', {}, 'Colour'), h('div', { class: 'pills' }, all('colours').map((c) => pill('colour', c, c, COLOUR[c] || c))),
      h('div', { style: { height: '20px' } }), h('div', { class: 'field' }, h('span', { class: 'label' }, 'Price'), h('div', { class: 'pills' }, pill('price', 'free', 'Free'), pill('price', 'paid', 'Paid')))));

  function update(first) {
    const shown = sortDesigns(designs.filter((d) => matches(d, state)), state.sort);
    results.replaceChildren(...shown.map((d) => card(d)));
    empty.replaceChildren(...(shown.length ? [] : [h('div', { class: 'empty' }, h('h2', {}, 'no showcases match'), h('p', {}, 'Try fewer filters or a different search.'))]));
    bar.textContent = plural(shown.length, 'showcase');
    clear.hidden = !(state.q || state.type || state.bg || state.price || state.series || state.tag.length || state.colour.length);
    for (const t of tabList) {
      const n = designs.filter((d) => (!t.k || d.type === t.k) && matches(d, state, 'type')).length;
      t.n.textContent = n;
      t.b.setAttribute('aria-pressed', String(state.type === t.k));
      t.b.disabled = !n && state.type !== t.k && !!t.k;
    }
    for (const p of pills) p.b.setAttribute('aria-pressed', String(MULTI.includes(p.key) ? state[p.key].includes(p.value) : state[p.key] === p.value));
    sort.value = state.sort;
    series.value = state.series;
    if (!first) history.replaceState(history.state, '', location.pathname + writeState(state) + location.hash);
  }

  const toGallery = () => root.querySelector('#gallery').scrollIntoView();
  root.append(
    h('section', { class: 'hero' },
      h('div', { class: 'hero-left' },
        h('div', { class: 'hero-art', 'aria-hidden': 'true' }, h('img', { src: '/img/hero.webp', alt: '' })),
        h('div', { class: 'hero-tag' }, 'Steam profile art'),
        h('h1', { class: 'hero-name' }, "vixiie's", h('span', {}, 'showcases')),
        h('p', { class: 'hero-blurb' }, 'Animated showcases for your Steam profile. Pick one, put ', h('b', {}, 'your own name'), ' and tagline on it, watch it move, then download a ZIP that is ready to upload.'),
        h('div', { class: 'hero-actions' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: toGallery }, 'Browse the art'), h('a', { class: 'btn btn-ghost', href: '/guide' }, 'How to upload'))),
      h('div', { class: 'hero-rule' }),
      h('div', { class: 'hero-right' }, h('h3', {}, 'Showcase types'),
        Object.entries(TYPES).map(([k, t], i) => {
          const n = designs.filter((d) => d.type === k).length;
          return h('button', { class: 'chip-row', type: 'button', disabled: !n, style: { '--c': t.colour, '--n': i }, onclick: () => { state.type = k; update(); toGallery(); } }, h('b', {}, t.label), h('em', {}, n ? plural(n, 'design') : 'Coming soon'));
        }))),
    h('div', { class: 'band' }),
    h('section', { id: 'gallery' },
      h('div', { class: 'sec-title' }, h('h2', { class: 'big' }, 'the gallery'), h('p', {}, 'Every design has a name and tagline you can change')),
      h('div', { class: 'filters' },
        h('div', { class: 'filter-top' }, h('div', { class: 'field' }, h('label', { for: 'q' }, 'Search'), search), h('div', { class: 'field' }, h('label', { for: 'sort' }, 'Sort by'), sort), h('div', { class: 'field' }, h('span', { class: 'label' }, 'More'), moreButton)),
        tabs, more),
      h('div', { class: 'result-bar' }, bar, clear), results, empty));
  update(true);
  return { el: root, title: "vixiie's Showcases" };
}

export function favouritesPage(designs) {
  const root = h('div', {}), body = h('div', {});
  const draw = () => {
    const list = favourites.all().map((id) => designs.find((d) => d.id === id)).filter(Boolean);
    body.replaceChildren(list.length
      ? h('div', { class: 'grid' }, list.map((d) => card(d, draw)))
      : h('div', { class: 'empty' }, h('h2', {}, 'nothing here yet'), h('p', {}, 'Tap the heart on a showcase to keep it here. Favourites are saved in this browser.'), h('a', { class: 'btn btn-primary', href: '/' }, 'Browse the art')));
  };
  root.append(h('div', { class: 'sec-title' }, h('h1', {}, 'favourites'), h('p', {}, 'Saved in this browser')), body);
  draw();
  return { el: root, title: "Favourites | vixiie's Showcases" };
}
