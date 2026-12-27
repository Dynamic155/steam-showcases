import { startSky } from './sky.js';
import { h, store } from './util.js';
import { gallery, favouritesPage } from './views/gallery.js';
import { designPage } from './views/design.js';
import { aboutPage, guidePage, notFound } from './views/pages.js';

const main = document.getElementById('main');
let view = null, designs = null, path = null;

async function load() {
  const res = await fetch('/api/designs');
  if (!res.ok) throw new Error('The gallery could not be loaded');
  designs = await res.json();
}

function pick(p) {
  if (p === '/' || p === '/index.html') return gallery(designs);
  if (p === '/favourites') return favouritesPage(designs);
  if (p === '/guide') return guidePage();
  if (p === '/about') return aboutPage();
  const d = p.startsWith('/design/') && designs.find((x) => x.id === p.slice(8));
  return d ? designPage(d, designs) : notFound();
}

async function show({ focus = true, scroll = 0 } = {}) {
  path = location.pathname;
  view?.close?.();
  view = null;
  try {
    // Refresh in the background so download counts and new designs stay current.
    if (!designs) await load(); else load().catch(() => {});
    view = pick(path);
  } catch {
    view = { title: "vixiie's Showcases", el: h('div', { class: 'empty' }, h('h2', {}, 'could not load'), h('p', {}, 'Check your connection and try again.'), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => show() }, 'Try again')) };
  }
  document.title = view.title;
  main.replaceChildren(view.el);
  for (const a of document.querySelectorAll('.menu-links a')) {
    const on = a.pathname === path;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  const target = location.hash.length > 1 && !location.hash.includes('=') && document.getElementById(location.hash.slice(1));
  document.documentElement.style.scrollBehavior = 'auto';
  if (target) target.scrollIntoView(); else scrollTo(0, scroll);
  document.documentElement.style.scrollBehavior = '';
  if (focus) main.focus({ preventScroll: true });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.origin !== location.origin || a.target || a.hasAttribute('download')) return;
  if (a.pathname === location.pathname && a.hash) return;
  e.preventDefault();
  history.replaceState({ y: scrollY }, '');
  history.pushState({ y: 0 }, '', a.href);
  show();
});
addEventListener('popstate', (e) => { if (location.pathname !== path) show({ scroll: e.state?.y || 0 }); });

const toggle = document.getElementById('theme-toggle'), root = document.documentElement;
const label = () => {
  const dark = root.dataset.theme !== 'light';
  toggle.textContent = dark ? 'Light' : 'Dark';
  toggle.setAttribute('aria-label', `Switch to the ${dark ? 'light' : 'dark'} theme`);
};
toggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('theme', root.dataset.theme); } catch { store.drop('theme'); }
  label();
});
label();
startSky();
show({ focus: false });
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.showcaseDebug = { get view() { return view; } };
