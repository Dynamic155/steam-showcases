import { h, copy } from '../util.js';
import { CHECKED, GENERAL, HELPER_WARNING, SOURCE, TYPES } from '../types.js';

export function steps(type) {
  const t = TYPES[type];
  return h('div', {},
    h('ol', {}, t.steps.map((s) => h('li', {}, s.text, s.link && [' ', h('a', { href: s.link, target: '_blank', rel: 'noopener' }, 'Open the upload page')],
      s.code && h('div', { class: 'copyline', style: { 'margin-top': '10px' } }, h('code', { tabindex: 0 }, s.code), h('button', { type: 'button', onclick: () => copy(s.code, 'Line copied') }, 'Copy'))))),
    t.warning && h('div', { class: 'alert', style: { '--c': 'var(--sn-yellow)' } }, h('div', {}, h('b', {}, 'Be careful with helpers'), h('span', {}, HELPER_WARNING))));
}

export function guidePage() {
  return {
    title: "Upload guide | vixiie's Showcases",
    el: h('div', {},
      h('div', { class: 'sec-title' }, h('h1', {}, 'upload guide'), h('p', {}, `Last checked ${CHECKED}`)),
      h('div', { class: 'crumbs' }, Object.entries(TYPES).map(([k, t]) => h('a', { href: `#${k}` }, t.label))),
      h('div', { class: 'guide' },
        h('section', {}, h('div', { class: 'prose' }, h('h2', {}, 'before you start'), h('ul', {}, GENERAL.map((g) => h('li', {}, g))),
          h('div', { class: 'alert', style: { '--c': 'var(--sn-cyan)' } }, h('div', {}, h('b', {}, 'These are community methods'), h('span', {}, 'Steam has no official way to upload tall animated showcases, so these steps can stop working if Steam changes its upload page. '))),
          h('p', {}, 'If something changed, compare with the ', h('a', { href: SOURCE, target: '_blank', rel: 'noopener' }, 'ArtworkLoop guide'), ', which these steps are based on.'))),
        Object.entries(TYPES).map(([k, t]) => h('section', { id: k, style: { '--c': t.colour } }, h('div', { class: 'prose' }, h('h2', {}, t.long), h('p', {}, `${t.summary} Sizes: ${t.sizes}.`), steps(k)))),
        h('section', {}, h('div', { class: 'prose' }, h('h2', {}, 'if something goes wrong'),
          h('h3', {}, 'The art looks tiny or blurry'), h('p', {}, 'The console line was skipped, or it was pasted before the file was chosen. Upload it again and paste the line after choosing the file.'),
          h('h3', {}, 'Steam rejects a Workshop panel'), h('p', {}, 'Check that you used the files from the "upload" folder, not the "originals" folder.'),
          h('h3', {}, 'Firefox will not let you paste'), h('p', {}, 'Type "allow pasting" in the console, press Enter, then paste the line.'),
          h('h3', {}, 'Other people cannot see it'), h('p', {}, 'Open the item on Steam and set it to Public.'))))),
  };
}

export function aboutPage() {
  return {
    title: "About | vixiie's Showcases",
    el: h('div', {},
      h('div', { class: 'sec-title' }, h('h1', {}, 'about'), h('p', {}, 'What this site is and who made the art')),
      h('div', { class: 'info' },
        h('section', { class: 'prose' }, h('div', { class: 'pane-title' }, 'The site'),
          h('p', {}, "vixiie's Showcases is a small collection of animated Steam profile art. The backgrounds, effects and lettering are made for this site. The characters come from renders shared by the community, and each design lists who made its render."),
          h('p', {}, 'If you use a design, please credit the render artist in your artwork description. The README in every ZIP has the names ready to copy.'),
          h('p', {}, 'Characters belong to their creators and publishers. This site is a fan project and is not affiliated with them, Valve or Steam.')),
        h('section', { class: 'prose' }, h('div', { class: 'pane-title' }, 'Your privacy'),
          h('p', {}, 'Your name, tagline and any background you load stay in your browser. The panels are drawn and packed on your own device.'),
          h('p', {}, 'Favourites, drafts and the light or dark setting are saved in this browser only.'),
          h('p', {}, 'The server keeps one number per design: how many times it was downloaded.')))),
  };
}

export function notFound() {
  return { title: "Not found | vixiie's Showcases", el: h('div', { class: 'empty' }, h('h2', {}, 'lost in the dark'), h('p', {}, 'There is nothing at this address.'), h('a', { class: 'btn btn-primary', href: '/' }, 'Back to the gallery')) };
}
