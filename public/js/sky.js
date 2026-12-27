// The drifting stars and shooting stars from the Starri Night preview.
export function startSky() {
  const space = document.querySelector('.space'), night = document.querySelector('.night');
  if (!space || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const wide = Math.max(screen.width, innerWidth, 1200);
  const shadows = (n) => Array.from({ length: n }, () => `${(Math.random() * wide) | 0}px ${(Math.random() * 2000) | 0}px var(--star)`).join(',');
  for (const [size, count, time, twinkle] of [[1, 260, 150, false], [2, 70, 210, true], [3, 22, 280, false]]) {
    const layer = document.createElement('div');
    layer.className = twinkle ? 'layer twinkle' : 'layer';
    layer.style.setProperty('--s', `${size}px`);
    layer.style.setProperty('--t', `${time}s`);
    layer.style.setProperty('--sh', shadows(count));
    space.append(layer);
  }
  for (let i = 0; i < 4; i++) {
    const m = document.createElement('div');
    m.className = 'meteor';
    m.style.left = `${20 + Math.random() * 60}%`;
    m.style.top = `${5 + Math.random() * 60}%`;
    m.style.setProperty('--d', `${14 + Math.random() * 12}s`);
    m.style.animationDelay = `${(Math.random() * 14).toFixed(1)}s`;
    night.append(m);
  }
}
