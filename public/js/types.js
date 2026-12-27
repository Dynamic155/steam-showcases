// Everything that depends on the kind of showcase: names, panel gaps and upload steps.
// The steps are also written into the README inside every ZIP.

export const CONSOLE_LINE = "$J('#image_width').val(1000).attr('id',''),$J('#image_height').val(1).attr('id','');";
export const UPLOAD_PAGE = 'https://steamcommunity.com/sharedfiles/edititem/767/3/';
export const SOURCE = 'https://artworkloop.com/guide';
export const CHECKED = '27 December 2026';

const artworkSteps = (profile, files) => [
  { text: `Sign in to Steam in a desktop browser and open the upload page. Choose ${files}.`, link: UPLOAD_PAGE },
  { text: 'Open the browser console (Ctrl+Shift+J in Chrome and Edge, Ctrl+Shift+K in Firefox), paste this line and press Enter. It stops Steam from shrinking tall images.', code: CONSOLE_LINE },
  { text: 'Add a title, tick the box to confirm, set it to Public, then save. A thin black line in the preview is normal.' },
  ...profile,
];

const helper = 'Install an upload helper for your browser. Steam changed its upload page in December 2026, so these files can no longer be sent from the normal page.';

export const TYPES = {
  artwork: {
    label: 'Artwork', long: 'Artwork Showcase', colour: 'var(--sn-blue)', gap: 8,
    summary: 'One large panel with a narrow one beside it.',
    sizes: '506 px and 100 px wide, same height',
    steps: artworkSteps([
      { text: 'Do the same again for the side panel.' },
      { text: 'On your profile, go to Edit Profile, then Featured Showcase, and choose Artwork Showcase. Put the main panel in the large slot and the side panel in the narrow slot, then save.' },
    ], 'the main panel'),
  },
  workshop: {
    label: 'Workshop', long: 'Workshop Showcase', colour: 'var(--sn-pink)', gap: 8,
    summary: 'Five panels standing side by side.',
    sizes: 'five panels, each 150 px wide',
    steps: [
      { text: helper },
      { text: 'Use the files in the "upload" folder. They are patched so that Steam accepts tall panels. Keep the "originals" folder as your backup, since some programs cannot open patched files.' },
      { text: 'Accept the Steam Workshop agreement if Steam asks, then upload the five panels and set them to Public.' },
      { text: 'On your profile, go to Edit Profile, then Featured Showcase, and choose Workshop Showcase. Pick panels 1 to 5 from left to right, then save. They look squashed in the picker, but not on your profile.' },
    ],
    warning: true,
  },
  featured: {
    label: 'Featured', long: 'Featured Artwork Showcase', colour: 'var(--sn-teal)', gap: 0,
    summary: 'A single wide panel.',
    sizes: 'one panel, 630 px wide',
    steps: artworkSteps([{ text: 'On your profile, go to Edit Profile, then Featured Showcase, and choose Featured Artwork Showcase. Pick the file you uploaded, then save.' }], 'the panel'),
  },
  screenshot: {
    label: 'Screenshot', long: 'Screenshot Showcase', colour: 'var(--sn-yellow)', gap: 8,
    summary: 'One large panel with three small ones beside it.',
    sizes: '506 px wide, plus three 100 px wide',
    steps: [
      { text: helper },
      { text: 'Upload the main panel first, then the three side panels, and set them all to Public.' },
      { text: 'On your profile, go to Edit Profile, then Featured Showcase, and choose Screenshot Showcase. Fill the large slot first. The showcase stays hidden without a main image.' },
    ],
    warning: true,
  },
};

export const GENERAL = [
  'You need Steam level 10 for your first showcase, and you get another slot every 10 levels.',
  'Every file must be under 5 MB. Files from this site are made to fit.',
  'Upload from a desktop browser. The Steam app has no console.',
];
export const HELPER_WARNING = 'Upload helpers are made by other people, and Steam does not support them. Check the reviews and permissions first, and never type your Steam password into one.';

export function readme(design, settings) {
  const t = TYPES[design.type], line = '-'.repeat(60), out = [];
  out.push(`${design.title} - ${t.long}`, "Made with vixiie's Showcases", line, '');
  if (settings?.name?.trim()) out.push(`Name:     ${settings.name}`);
  if (settings?.showTagline && settings?.tagline?.trim()) out.push(`Tagline:  ${settings.tagline}`);
  out.push(`Panels:   ${design.panels.map((p) => `${p.w} x ${p.h}`).join(', ')}`, '', 'HOW TO UPLOAD', line);
  t.steps.forEach((s, i) => {
    out.push(`${i + 1}. ${s.text}`);
    if (s.link) out.push(`   ${s.link}`);
    if (s.code) out.push('', `   ${s.code}`, '');
  });
  if (t.warning) out.push('', `Note: ${HELPER_WARNING}`);
  out.push('', 'GOOD TO KNOW', line, ...GENERAL.map((g) => `* ${g}`), `* Background: ${design.background.note}`);
  if (design.background.url) out.push(`  ${design.background.url}`);
  out.push('', 'CREDITS', line, ...design.credits.map((c) => `${c.role}: ${c.name}${c.url ? ` (${c.url})` : ''}`), '',
    'Please credit the render artist in your artwork description.', `Upload steps checked on ${CHECKED}. They come from the Steam community, not from Valve.`, '');
  return out.join('\r\n');
}
