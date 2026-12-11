// Simple illustrated scenes drawn in SVG (no image files).
// Each scene is a 360×180 landscape banner. Strings are built only from code, never from content.

const SKY_DAY = '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset="1" stop-color="#fde68a"/></linearGradient><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#312e81"/></linearGradient></defs>';

const sun = (x, y, r = 16) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fde047"/>`;
const cloud = (x, y) => `<g fill="#fff" opacity=".9"><ellipse cx="${x}" cy="${y}" rx="18" ry="7"/><ellipse cx="${x + 12}" cy="${y - 5}" rx="12" ry="7"/></g>`;
const palm = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 C 2 -20, 4 -40, 2 -60" stroke="#92400e" stroke-width="5" fill="none"/><g fill="#16a34a"><path d="M2 -60 q -22 -6 -34 8 q 16 -12 34 -8z"/><path d="M2 -60 q 22 -8 34 6 q -16 -10 -34 -6z"/><path d="M2 -60 q -8 -18 -26 -20 q 18 6 26 20z"/><path d="M2 -60 q 10 -18 28 -18 q -18 6 -28 18z"/></g></g>`;
const house = (x, w, h, color, door = '#7c2d12') => `<g><rect x="${x}" y="${150 - h}" width="${w}" height="${h}" fill="${color}"/><rect x="${x}" y="${150 - h}" width="${w}" height="5" fill="#ffffff55"/><rect x="${x + w / 2 - 5}" y="${132}" width="10" height="18" fill="${door}"/><rect x="${x + 5}" y="${150 - h + 12}" width="8" height="10" fill="#ffffffaa"/><rect x="${x + w - 13}" y="${150 - h + 12}" width="8" height="10" fill="#ffffffaa"/></g>`;

// The player's van, La Tortuga.
export function van(x, y, s = 1, flip = false) {
  return `<g class="svg-van" transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">
    <rect x="-34" y="-28" width="62" height="26" rx="6" fill="#16a34a"/>
    <path d="M28 -28 h6 q8 0 10 10 v16 h-16z" fill="#15803d"/>
    <rect x="30" y="-24" width="10" height="9" rx="2" fill="#bae6fd"/>
    <rect x="-28" y="-24" width="14" height="9" rx="2" fill="#bae6fd"/>
    <rect x="-10" y="-24" width="14" height="9" rx="2" fill="#bae6fd"/>
    <rect x="-34" y="-12" width="62" height="3" fill="#fde047"/>
    <g fill="#1f2937"><circle cx="-20" cy="-2" r="7"/><circle cx="24" cy="-2" r="7"/></g>
    <g fill="#9ca3af"><circle cx="-20" cy="-2" r="3"/><circle cx="24" cy="-2" r="3"/></g>
    <text x="-8" y="-31" font-size="9" text-anchor="middle">🐢</text>
  </g>`;
}

const SCENES = {
  port: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#sky)"/>${sun(300, 36)}${cloud(80, 40)}
    <rect y="110" width="360" height="70" fill="#0ea5e9"/><path d="M0 118 q 20 -4 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0" stroke="#e0f2fe" fill="none" stroke-width="2"/>
    <g transform="translate(200 80)"><rect x="0" y="20" width="120" height="22" fill="#1e3a8a"/><rect x="10" y="4" width="40" height="16" fill="#f97316"/><rect x="54" y="4" width="30" height="16" fill="#22c55e"/><rect x="88" y="-6" width="20" height="26" fill="#f1f5f9"/></g>
    <rect y="140" width="360" height="40" fill="#78716c"/><rect x="20" y="132" width="8" height="12" fill="#facc15"/>${van(120, 150, 1.2)}`,
  malecon: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#dusk)"/>${sun(70, 60, 20)}
    <rect y="90" width="360" height="40" fill="#0284c7"/>
    ${house(200, 40, 60, '#f472b6')}${house(242, 46, 70, '#fbbf24')}${house(290, 38, 55, '#60a5fa')}${house(330, 40, 66, '#a3e635')}
    <rect y="128" width="360" height="10" fill="#e7e5e4"/><rect y="138" width="360" height="42" fill="#57534e"/>
    <g transform="translate(250 162)"><rect x="-30" y="-16" width="60" height="14" rx="6" fill="#dc2626"/><rect x="-18" y="-26" width="34" height="12" rx="5" fill="#dc2626"/><rect x="-14" y="-24" width="12" height="8" fill="#bae6fd"/><rect x="2" y="-24" width="12" height="8" fill="#bae6fd"/><circle cx="-18" cy="-2" r="6" fill="#111"/><circle cx="18" cy="-2" r="6" fill="#111"/></g>
    ${van(90, 165, 1)}`,
  paladar: () => `<rect width="360" height="180" fill="#fef3c7"/><rect y="0" width="360" height="24" fill="#b45309"/>
    <g fill="#fde68a" stroke="#b45309" stroke-width="2"><rect x="30" y="40" width="70" height="50"/><rect x="260" y="40" width="70" height="50"/></g>
    <path d="M30 65 h70 M65 40 v50 M260 65 h70 M295 40 v50" stroke="#b45309" stroke-width="2"/>
    <rect y="130" width="360" height="50" fill="#92400e"/><ellipse cx="180" cy="128" rx="90" ry="14" fill="#f8fafc"/>
    <ellipse cx="150" cy="122" rx="22" ry="7" fill="#fff" stroke="#d6d3d1"/><ellipse cx="150" cy="119" rx="14" ry="4" fill="#78350f"/>
    <ellipse cx="210" cy="122" rx="22" ry="7" fill="#fff" stroke="#d6d3d1"/><ellipse cx="210" cy="119" rx="14" ry="4" fill="#facc15"/>
    <text x="180" y="70" font-size="34" text-anchor="middle">🍽️</text>`,
  sanjuan: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#sky)"/>${sun(320, 30)}${cloud(150, 30)}
    ${house(0, 50, 70, '#f87171')}${house(52, 44, 62, '#34d399')}${house(98, 48, 74, '#fbbf24')}${house(148, 46, 66, '#a78bfa')}
    <g transform="translate(250 60)"><rect x="0" y="40" width="80" height="50" fill="#d6d3d1"/><rect x="26" y="10" width="28" height="34" fill="#e7e5e4"/><path d="M22 12 q 18 -20 36 0z" fill="#a8a29e"/></g>
    <rect y="150" width="360" height="30" fill="#1e40af"/><g fill="#3b82f6">${Array.from({ length: 18 }, (_, i) => `<rect x="${i * 20 + 2}" y="${154 + (i % 2) * 8}" width="16" height="6" rx="2"/>`).join('')}</g>
    ${van(205, 168, 0.9)}`,
  taller: () => `<rect width="360" height="180" fill="#cbd5e1"/><rect y="0" width="360" height="30" fill="#475569"/>
    <text x="180" y="22" font-size="14" font-weight="bold" fill="#fff" text-anchor="middle">TALLER WILFREDO</text>
    <g fill="#64748b"><rect x="20" y="50" width="60" height="6"/><rect x="20" y="80" width="60" height="6"/></g>
    <text x="30" y="76" font-size="20">🔧🔩</text><text x="290" y="80" font-size="26">🛞</text>
    <rect y="140" width="360" height="40" fill="#334155"/>${van(180, 158, 1.5)}
    <g transform="translate(222 116)"><rect width="16" height="22" fill="#15803d" transform="rotate(25)"/></g>`,
  colmado: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#sky)"/>${sun(40, 30)}
    <rect x="60" y="50" width="240" height="100" fill="#fde047"/><rect x="60" y="50" width="240" height="22" fill="#dc2626"/>
    <text x="180" y="66" font-size="14" font-weight="bold" fill="#fff" text-anchor="middle">COLMADO DON MANUEL</text>
    <rect x="80" y="84" width="200" height="50" fill="#fef9c3" stroke="#a16207"/>
    <text x="180" y="118" font-size="24" text-anchor="middle">🥤🍌🧃☕🍞</text>
    <g fill="#2563eb"><rect x="70" y="140" width="40" height="6"/><rect x="250" y="140" width="40" height="6"/></g>
    <text x="80" y="140" font-size="18">🁫</text>${palm(330, 150, 0.9)}<rect y="150" width="360" height="30" fill="#a8a29e"/>`,
  monumento: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#sky)"/>${cloud(60, 40)}${cloud(280, 30)}
    <g transform="translate(180 20)"><rect x="-10" y="10" width="20" height="110" fill="#f5f5f4"/><path d="M-10 10 l10 -14 l10 14z" fill="#e7e5e4"/><rect x="-40" y="110" width="80" height="20" fill="#e7e5e4"/></g>
    ${palm(40, 150)}${palm(320, 150, 1.1)}<rect y="150" width="360" height="30" fill="#78716c"/>
    <g transform="translate(110 160)"><circle cx="-14" cy="0" r="8" fill="#111"/><circle cx="16" cy="0" r="8" fill="#111"/><path d="M-14 0 L0 -12 L16 0" stroke="#dc2626" stroke-width="5" fill="none"/><text x="-6" y="-16" font-size="18">🧑</text></g>`,
  road: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#sky)"/>${sun(300, 40)}${cloud(90, 30)}
    <rect y="100" width="360" height="80" fill="#22c55e"/><path d="M150 100 L0 180 H360 L210 100z" fill="#57534e"/>
    <path class="lane" d="M180 104 V180" stroke="#fde047" stroke-width="4" stroke-dasharray="12 12"/>
    ${palm(40, 130, 0.8)}${palm(320, 140, 0.9)}
    <g transform="translate(0 0)"><rect x="0" y="125" width="360" height="55" fill="#1f2937"/><rect x="120" y="135" width="120" height="40" rx="8" fill="#111827" stroke="#f97316" stroke-width="2"/><text x="180" y="160" font-size="13" font-family="monospace" fill="#fdba74" text-anchor="middle">98.7 FM</text><circle cx="135" cy="155" r="5" fill="#374151"/><circle cx="225" cy="155" r="5" fill="#374151"/></g>`,
  night: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#night)"/><circle cx="290" cy="40" r="14" fill="#fef9c3"/><circle cx="296" cy="36" r="12" fill="#1e1b4b"/>
    <g fill="#fff">${[[30, 20], [80, 50], [140, 15], [200, 45], [250, 20], [330, 70], [110, 80], [20, 90]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join('')}</g>
    <path d="M0 125 L60 100 L120 115 L200 95 L280 112 L360 100 V180 H0z" fill="#0f172a"/>
    <rect x="0" y="125" width="360" height="55" fill="#111827"/><rect x="120" y="133" width="120" height="42" rx="8" fill="#0b1220" stroke="#22d3ee" stroke-width="2"/><text x="180" y="160" font-size="13" font-family="monospace" fill="#67e8f9" text-anchor="middle">98.7 FM</text><circle cx="135" cy="155" r="5" fill="#374151"/><circle cx="225" cy="155" r="5" fill="#374151"/>`,
  tow: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#dusk)"/>${sun(60, 90, 22)}
    <rect y="120" width="360" height="60" fill="#57534e"/><path d="M0 150 H360" stroke="#fde047" stroke-width="3" stroke-dasharray="14 12"/>
    ${van(140, 160, 1.1)}
    <g transform="translate(270 160)"><rect x="-36" y="-30" width="50" height="28" fill="#f59e0b"/><rect x="14" y="-22" width="28" height="20" fill="#f59e0b"/><rect x="18" y="-19" width="12" height="9" fill="#bae6fd"/><path d="M-36 -26 L-70 -40" stroke="#1f2937" stroke-width="4"/><circle cx="-22" cy="-2" r="7" fill="#111"/><circle cx="28" cy="-2" r="7" fill="#111"/><rect x="-6" y="-36" width="10" height="6" fill="#ef4444"/></g>`,
  reveal: () => `${SKY_DAY}<rect width="360" height="180" fill="url(#dusk)"/>${sun(180, 90, 30)}
    <rect y="110" width="360" height="70" fill="#0ea5e9"/><rect y="140" width="360" height="40" fill="#fde68a"/>
    ${palm(40, 150)}${palm(320, 150)}${van(150, 165, 1.2)}<text x="230" y="160" font-size="34">👵</text><text x="262" y="132" font-size="20">💚</text>`,
};

export function scene(name) {
  const draw = SCENES[name] || SCENES.road;
  const wrap = document.createElement('div');
  wrap.className = `scene scene-${name}`;
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `<svg viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">${draw()}</svg>`;
  return wrap;
}

// Island map: Cuba, Hispaniola, Puerto Rico. Town pins are HTML buttons placed over it.
export const MAP_POS = {
  port: { x: 8, y: 22 },
  habana: { x: 24, y: 31 },
  santiago: { x: 66, y: 53 },
  sanjuan: { x: 89, y: 58 },
};
export function islandMap() {
  const wrap = document.createElement('div');
  wrap.className = 'island-map';
  wrap.innerHTML = `<svg viewBox="0 0 360 220" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <rect width="360" height="220" fill="#0ea5e9"/>
    <g fill="#38bdf8" opacity=".5">${Array.from({ length: 14 }, (_, i) => `<path d="M${(i * 53) % 340} ${(i * 37) % 200 + 10} q 6 -4 12 0 t 12 0" stroke="#bae6fd" fill="none"/>`).join('')}</g>
    <path d="M40 70 C 70 55, 120 58, 150 72 C 175 82, 200 90, 230 104 C 205 108, 180 100, 160 96 C 120 88, 80 84, 52 82 Z" fill="#86efac" stroke="#15803d" stroke-width="2"/>
    <path d="M205 120 C 220 110, 245 112, 255 118 C 270 116, 280 122, 288 128 C 278 140, 255 142, 240 138 C 225 140, 210 134, 205 120 Z" fill="#86efac" stroke="#15803d" stroke-width="2"/>
    <path d="M300 128 C 310 124, 330 124, 338 128 C 335 134, 312 136, 300 132 Z" fill="#86efac" stroke="#15803d" stroke-width="2"/>
    <text x="150" y="88" font-size="10" fill="#14532d" font-weight="bold">CUBA</text>
    <text x="215" y="152" font-size="9" fill="#14532d" font-weight="bold">LA ESPAÑOLA</text>
    <text x="296" y="148" font-size="8" fill="#14532d" font-weight="bold">PUERTO RICO</text>
  </svg>`;
  return wrap;
}
