/** h('div', { class: 'x', onclick: fn }, ...children). Text is always inserted as text, never as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, q] of Object.entries(v)) el.style.setProperty(p, q);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function heartIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', 'M12 20.5S3.5 15.4 3.5 9.4A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.7c0 6-8.5 11.1-8.5 11.1z');
  s.append(p);
  return s;
}

let timer;
export function toast(message) {
  const t = document.querySelector('.toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('show'), 3200);
}

export async function copy(text, done = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const a = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    a.value = text;
    document.body.append(a);
    a.select();
    const ok = document.execCommand('copy');
    a.remove();
    if (!ok) return toast('Could not copy. Select the text and copy it yourself.');
  }
  return toast(done);
}

export function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const mb = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const money = (d) => (d.price ? new Intl.NumberFormat(undefined, { style: 'currency', currency: d.currency || 'USD' }).format(d.price) : 'Free');

export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or blocked */ } },
  drop(key) { try { localStorage.removeItem(key); } catch { /* blocked */ } },
};

export const favourites = {
  all: () => store.get('favourites', []).filter((x) => typeof x === 'string'),
  has: (id) => favourites.all().includes(id),
  toggle(id) {
    const now = favourites.all();
    const on = !now.includes(id);
    store.set('favourites', on ? [...now, id] : now.filter((x) => x !== id));
    return on;
  },
};

export function favButton(design, after = () => {}) {
  const b = h('button', { class: 'fav', type: 'button', 'aria-pressed': String(favourites.has(design.id)), 'aria-label': `Favourite ${design.title}` }, heartIcon());
  b.addEventListener('click', () => {
    const on = favourites.toggle(design.id);
    b.setAttribute('aria-pressed', String(on));
    toast(on ? 'Added to favourites' : 'Removed from favourites');
    after(on);
  });
  return b;
}
