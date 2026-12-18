// Small SVG icons for the interface: one per tower, balloon, hero and boss. Shapes, not only colours, tell them apart.
import { TOWERS } from '../content/towers.js';
import { BALLOONS } from '../content/balloons.js';
import { HEROES } from '../content/heroes.js';
import { BOSSES } from '../content/bosses.js';

const svg = (body, vb = '0 0 32 32') => `<svg viewBox="${vb}" aria-hidden="true" class="ico">${body}</svg>`;

const TOWER = {
  quill: '<circle cx="16" cy="22" r="8" fill="#8a6a45"/><path d="M6 8 L26 18 L22 20 Z" fill="#f0e2c0" stroke="#5a3d26" stroke-width="1.2"/>',
  pinwheel: '<g transform="translate(16 16)">' + [0, 90, 180, 270].map((a) => `<path transform="rotate(${a})" d="M0 0 L0 -12 L8 -6 Z" fill="${['#ff7aa8', '#ffd166', '#5fc7ff', '#7ed957'][a / 90]}" stroke="#2b3550" stroke-width="1"/>`).join('') + '<circle r="2.5" fill="#2b3550"/></g>',
  catapult: '<rect x="5" y="22" width="22" height="5" rx="2" fill="#7a5232"/><path d="M10 22 L22 8" stroke="#5a3d26" stroke-width="3"/><circle cx="23" cy="7" r="4.5" fill="#9b8f80" stroke="#5c534a"/>',
  frost: '<g stroke="#7fd6ff" stroke-width="2.6" stroke-linecap="round" transform="translate(16 16)">' + [0, 60, 120].map((a) => `<path transform="rotate(${a})" d="M0 -12 V12 M-4 -9 L0 -6 L4 -9 M-4 9 L0 6 L4 9"/>`).join('') + '</g>',
  hive: '<path d="M16 3 L27 9.5 V22.5 L16 29 L5 22.5 V9.5 Z" fill="#ffc43d" stroke="#8a5a10" stroke-width="1.5"/><path d="M8 13 H24 M7 19 H25" stroke="#8a5a10" stroke-width="2"/><circle cx="16" cy="25" r="2.4" fill="#5a3a10"/>',
  mill: '<rect x="12" y="14" width="8" height="15" fill="#f1e6d0" stroke="#7a5232"/><g transform="translate(16 13)" stroke="#7a5232" stroke-width="2">' + [45, 135].map((a) => `<path transform="rotate(${a})" d="M0 -11 V11"/>`).join('') + '</g><circle cx="16" cy="13" r="2.5" fill="#e8c170"/>',
  tesla: '<rect x="13" y="17" width="6" height="12" fill="#6c7684"/><circle cx="16" cy="12" r="6" fill="#9ad0ff" stroke="#2b3550"/><path d="M17 2 L11 13 H16 L13 22 L22 9 H17 L20 2 Z" fill="#ffe26b" stroke="#2b3550" stroke-width="0.8"/>',
  harpoon: '<path d="M4 28 L24 8" stroke="#7b5b3a" stroke-width="3"/><path d="M24 8 L20 7 L28 3 L25 11 Z" fill="#c9d3e0" stroke="#2b3550"/><path d="M8 24 L5 21 M8 24 L11 27" stroke="#2b3550" stroke-width="2"/>',
  sun: '<circle cx="16" cy="16" r="7" fill="#ffb02e" stroke="#c0661a"/>' + Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45} 16 16)" d="M16 2 L18 7 H14 Z" fill="#ffd166"/>`).join(''),
  lantern: '<rect x="10" y="9" width="12" height="16" rx="3" fill="#ffe08a" stroke="#7a5232" stroke-width="1.6"/><path d="M12 5 H20 M16 5 V9 M10 26 H22" stroke="#2b3550" stroke-width="2"/><circle cx="16" cy="17" r="3.5" fill="#fff6c9"/>'
};

export function towerIcon(kind) { return svg(TOWER[kind] ?? ''); }

/** A balloon: a body, a knot and a string; traits drawn on it (Mist faint, Foil shiny, Frost crystals, Patch stitches, Bunch four) */
export function balloonIcon(type) {
  if (type === 'boss') return svg('<circle cx="16" cy="15" r="12" fill="#b34fd1" stroke="#2b3550"/><path d="M8 7 L11 3 L14 7 L16 2 L18 7 L21 3 L24 7" fill="#ffd166" stroke="#2b3550"/>');
  const b = BALLOONS[type];
  const c = b?.color ?? '#ff6f91';
  const one = (cx, cy, r, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 1.15}" fill="${fill}" stroke="#2b3550" stroke-width="1"/>${extra}<path d="M${cx - 1.5} ${cy + r * 1.15 + 1.5} L${cx} ${cy + r * 1.15 - 0.5} L${cx + 1.5} ${cy + r * 1.15 + 1.5} Z" fill="${fill}"/><ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.4}" rx="${r * 0.22}" ry="${r * 0.3}" fill="#fff" opacity=".6"/>`;
  switch (type) {
    case 'bunch': return svg(one(11, 11, 5, '#ff6f91') + one(21, 11, 5, '#ffd166') + one(11, 20, 5, '#5fc7ff') + one(21, 20, 5, '#7ed957'));
    case 'zip': return svg(`<path d="M16 3 C24 6 24 16 16 26 C8 16 8 6 16 3 Z" fill="${c}" stroke="#2b3550"/><path d="M8 26 L4 30 M24 26 L28 30" stroke="#ff6f91" stroke-width="2"/>`);
    case 'mist': return svg(one(16, 14, 10, c, '').replace('stroke="#2b3550"', 'stroke="#8fa8c8" stroke-dasharray="3 2" opacity=".75"'));
    case 'foil': return svg(one(16, 14, 10, c, '<path d="M9 9 L13 13 M18 6 L23 12 M12 19 L17 21" stroke="#fff" stroke-width="1.5"/>'));
    case 'frost': return svg(one(16, 14, 10, c, '<path d="M16 6 V22 M10 10 L22 18 M22 10 L10 18" stroke="#fff" stroke-width="1.4"/>'));
    case 'patch': return svg(one(16, 14, 10, c, '<rect x="11" y="12" width="7" height="6" fill="#ffd166" stroke="#2b3550" stroke-dasharray="1.5 1"/>'));
    case 'rubber': return svg(one(16, 15, 11, c, '<path d="M8 15 Q16 21 24 15" stroke="#4b3aa8" stroke-width="1.5" fill="none"/>'));
    case 'basket': return svg(`<ellipse cx="16" cy="12" rx="11" ry="10" fill="${c}" stroke="#2b3550"/><path d="M8 13 Q16 30 24 13" fill="none" stroke="#fff" stroke-width="1.5"/><rect x="12" y="24" width="8" height="5" fill="#8a5a35" stroke="#2b3550"/>`);
    case 'zeppelin': return svg(`<ellipse cx="16" cy="14" rx="14" ry="7" fill="${c}" stroke="#2b3550"/><path d="M6 11 H26 M6 17 H26" stroke="#fff" stroke-width="1.5"/><path d="M2 14 L0 8 L4 11 Z" fill="${c}"/><rect x="13" y="21" width="7" height="4" fill="#5a3d26"/>`);
    default: return svg(one(16, 14, 10, c));
  }
}

export function heroIcon(id) {
  const h = HEROES[id];
  const initials = h.name[0];
  return svg(`<circle cx="16" cy="16" r="14" fill="${h.color}" stroke="#2b3550" stroke-width="1.5"/><text x="16" y="21.5" text-anchor="middle" font-size="15" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">${initials}</text>`);
}

export function bossIcon(kind) {
  const b = BOSSES[kind];
  return svg(`<circle cx="16" cy="16" r="13" fill="${b.color}" stroke="#2b3550" stroke-width="1.5"/><path d="M10 13 L14 15 M22 13 L18 15" stroke="#2b3550" stroke-width="2"/><path d="M11 21 Q16 18 21 21" stroke="#2b3550" stroke-width="2" fill="none"/>`);
}

export const coinIcon = () => svg('<circle cx="16" cy="16" r="12" fill="#ffd166" stroke="#c0861a" stroke-width="2"/><circle cx="16" cy="16" r="7" fill="none" stroke="#c0861a" stroke-width="1.5"/>');
export const starIcon = (on = true) => svg(`<path d="M16 3 L20 12 L29 12.5 L22 18.5 L24.5 28 L16 22.5 L7.5 28 L10 18.5 L3 12.5 L12 12 Z" fill="${on ? '#ffd166' : 'none'}" stroke="${on ? '#c0861a' : '#8fa0c0'}" stroke-width="1.6"/>`);
export const heartIcon = () => svg('<path d="M16 28 C4 19 3 11 8 7 C12 4 15 6 16 9 C17 6 20 4 24 7 C29 11 28 19 16 28 Z" fill="#ff5d73" stroke="#a8243a" stroke-width="1.4"/>');
export const cashIcon = () => svg('<rect x="3" y="8" width="26" height="16" rx="3" fill="#7ee2a8" stroke="#2c7a4b" stroke-width="1.6"/><circle cx="16" cy="16" r="4.5" fill="none" stroke="#2c7a4b" stroke-width="1.6"/>');
export const lockIcon = () => svg('<rect x="7" y="14" width="18" height="14" rx="3" fill="#8fa0c0"/><path d="M11 14 V10 A5 5 0 0 1 21 10 V14" stroke="#8fa0c0" stroke-width="3" fill="none"/>');
export { TOWERS };
