// All drawings are original vector shapes made here: flat clay tones, light from the top left.
const has = (o, k) => Object.hasOwn(o, k);
const cache = new Map();
const uri = (key, make) => {
  if (!cache.has(key)) cache.set(key, `data:image/svg+xml,${encodeURIComponent(make())}`);
  return cache.get(key);
};
const wrap = (body, box = 48) => `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 ${box} ${box}">${body}</svg>`;
const r = (x, y, w, h, rx, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
const c = (x, y, rad, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" ${extra}/>`;
const e = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const p = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, color, w = 4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const INK = '#2B2145';

const HEART = 'M24 41C10 31 5 24 5 16.500C5 10.500 9.500 7 14.500 7C18.500 7 22 9.500 24 13C26 9.500 29.500 7 33.500 7C38.500 7 43 10.500 43 16.500C43 24 38 31 24 41Z';
const ICONS = {
  // money: a coin with the S of "sol" and a little rising sun rim
  sol: c(24, 24, 20, '#D98A14') + c(24, 22.500, 20, '#FFC94D') + c(24, 22.500, 15, '#FFB733') + line('M29 17C27.500 14.500 20 14 19.500 18.500C19 23 29 21.500 28.700 26.500C28.400 31 20.500 30.800 18.700 27.500', '#7A4A05', 3.800),
  gem: p('M24 4L40 17L24 44L8 17Z', '#2F9583') + p('M24 4L33 17L24 44L15 17Z', '#58C9A8') + p('M24 4L33 17H15Z', '#A5EBD3') + p('M8 17L24 4L15 17Z', '#7ADABC'),
  star: p('M24 5C25.500 5 26.500 6 27.200 7.500L31.200 16L40.500 17.300C43.500 17.800 44.500 21 42.300 23.200L35.500 29.800L37.200 39C37.700 42 34.700 44 32.200 42.700L24 38.300Z', '#F09A1A') + p('M24 5C22.500 5 21.500 6 20.800 7.500L16.800 16L7.500 17.300C4.500 17.800 3.500 21 5.700 23.200L12.500 29.800L10.800 39C10.300 42 13.300 44 15.800 42.700L24 38.300Z', '#FFC94D'),
  ticket: p('M6 14H42V21A4 4 0 0 0 42 29V36H6V29A4 4 0 0 0 6 21Z', '#D9574A', 'stroke="#D9574A" stroke-width="4" stroke-linejoin="round"') + line('M31 15V35', '#FFE1C9', 2.500) + p('M18 18L20 22.500L25 23L21.200 26.200L22.500 31L18 28.400L13.500 31L14.800 26.200L11 23L16 22.500Z', '#FFE1C9'),
  heart: p(HEART, '#E2574C') + e(14.500, 15.500, 4, 3, '#FF9C8F', 'transform="rotate(-35 14.500 15.500)"'),
  tooth: p('M14 6C19 6 20.500 8.500 24 8.500C27.500 8.500 29 6 34 6C40.500 6 43 11.500 41.500 18C40 24.500 38 27 37 34C36.200 40 34.500 43 31.500 43C27 43 28.500 31 24 31C19.500 31 21 43 16.500 43C13.500 43 11.800 40 11 34C10 27 8 24.500 6.500 18C5 11.500 7.500 6 14 6Z', '#CFE3EE') + p('M14 6C19 6 20.500 8.500 24 8.500C27.500 8.500 29 6 34 6C38 6 39 12 37 18C35 24 30 27 24 27C18 27 21 41 16.500 41C13.500 41 11.800 38 11 32C10 25 8 24.500 6.500 18C5 11.500 7.500 6 14 6Z', '#FFFFFF') + line('M17 18C19 21 28 21 30.500 18', '#58A9C9', 2.500),
  bed: r(4, 10, 6, 30, 3, '#A9714B') + r(38, 20, 6, 20, 3, '#8A5838') + r(6, 27, 36, 9, 3, '#C98C5F') + r(9, 17, 13, 10, 4, '#FFFFFF') + p('M20 19H36A5 5 0 0 1 41 24V31H20Z', '#E2705A') + r(20, 19, 5, 12, 2, '#F6B36B'),
  book: p('M24 13C19 8 11 8 5 9.500V38C11 36.500 19 36.500 24 41Z', '#F3E3C4') + p('M24 13C29 8 37 8 43 9.500V38C37 36.500 29 36.500 24 41Z', '#FFF8EC') + line('M24 13V41', '#4F6FC4', 3) + line('M5 9.500V38C11 36.500 19 36.500 24 41C29 36.500 37 36.500 43 38V9.500', '#4F6FC4', 3.500) + line('M30 17L37 16M30 23L37 22M30 29L37 28', '#C9B48E', 2.500),
  water: p('M24 4C30 13 38 20 38 29.500A14 14 0 0 1 10 29.500C10 20 18 13 24 4Z', '#4FB3D9') + p('M17 30A8 8 0 0 0 24 37', 'none', 'stroke="#D6F3FF" stroke-width="3.500" stroke-linecap="round"'),
  box: p('M6 18H42V38A4 4 0 0 1 38 42H10A4 4 0 0 1 6 38Z', '#C98C5F') + p('M24 18H42V38A4 4 0 0 1 38 42H24Z', '#B2764C') + c(17, 15, 8, '#E2574C') + r(26, 5, 11, 14, 3, '#58B895', 'transform="rotate(12 31 12)"') + r(4, 17, 40, 7, 3, '#E0A878') + r(19, 29, 10, 5, 2.500, '#8A5838'),
  food: e(24, 34, 20, 7, '#D9C7F0') + e(24, 32, 20, 7, '#F4ECFF') + e(24, 31, 13, 4.500, '#DCCBEF') + p('M13 29C13 20 18 15 24 15C30 15 35 20 35 29Z', '#E8944A') + p('M13 29C13 20 18 15 24 15C20 19 19 24 19 29Z', '#F7B56B') + line('M18 10C16 8 20 6 18 3.500M26 9C24 7 28 5 26 2.500', '#B9A9D0', 2.500),
  screen: r(4, 8, 40, 27, 5, '#3D3462') + r(8, 12, 32, 19, 2.500, '#6EC7E8') + p('M8 31V25L17 18L25 26L31 21L40 28.500V31Z', '#58B895') + c(33, 17, 2.500, '#FFE08A') + r(20, 35, 8, 5, 0, '#3D3462') + r(13, 39, 22, 4, 2, '#5B4F86'),
  tree: r(20.500, 28, 7, 16, 3, '#A9714B') + c(24, 17, 13, '#2F9583') + c(14, 24, 8.500, '#2F9583') + c(34, 24, 8.500, '#277C6D') + c(20, 13, 7, '#58B895') + c(31, 20, 2, '#F29BB8') + c(16, 25, 2, '#F29BB8'),
  broom: line('M39 5L24 24', '#A9714B', 5) + p('M17 20L29 30C28 37 23 43 16 44L4 34C6 27 11 21 17 20Z', '#F6C25B', 'stroke="#F6C25B" stroke-width="2" stroke-linejoin="round"') + p('M17 20L29 30L26 34L13.500 23.500Z', '#D9574A') + line('M13 30L9 36M18 33L14 40', '#D9971F', 2.500),
  shirt: p('M16 7L4 14L9 24L13 22V41H35V22L39 24L44 14L32 7C30 12 18 12 16 7Z', '#6C7FD8', 'stroke="#6C7FD8" stroke-width="3" stroke-linejoin="round"') + r(13, 25, 22, 5, 0, '#FFC94D') + r(13, 32, 22, 3, 0, '#F29BB8'),
  paw: e(24, 32, 11, 9.500, '#A9714B') + e(9.500, 22, 4.500, 6, '#A9714B') + e(38.500, 22, 4.500, 6, '#A9714B') + e(18, 12, 4.700, 6.500, '#A9714B') + e(30, 12, 4.700, 6.500, '#A9714B') + e(24, 33, 6, 4.500, '#D9A27C'),
  music: line('M18 36V11L38 7V31', '#7C5BC2', 5) + e(13, 37, 6.500, 5.500, '#9A78DD') + e(33, 32, 6.500, 5.500, '#9A78DD'),
  school: p('M11 17A13 13 0 0 1 37 17V38A5 5 0 0 1 32 43H16A5 5 0 0 1 11 38Z', '#D9574A') + line('M18 7C18 3 30 3 30 7', '#A83A30', 3.500) + r(15, 26, 18, 13, 4, '#F08373') + r(15, 29, 18, 3, 0, '#A83A30') + r(22, 28, 4, 6, 2, '#FFC94D') + r(7, 24, 5, 14, 2.500, '#A83A30') + r(36, 24, 5, 14, 2.500, '#A83A30'),
  // tools and treats of the valley
  pickaxe: line('M13 41L27 21', '#A9714B', 6) + r(16, 6, 24, 15, 6, '#7C5BC2', 'transform="rotate(35 28 13.500)"') + r(18, 7, 9, 13, 5, '#A98BE6', 'transform="rotate(35 28 13.500)"') + c(40, 32, 2, '#FFC94D') + c(9, 14, 2, '#FFC94D') + c(35, 39, 1.500, '#F29BB8'),
  helmet: p('M6 30C6 17 14 9 24 9C34 9 42 17 42 30Z', '#58B895') + p('M20 9.500C22 9 26 9 28 9.500V30H20Z', '#FFC94D') + r(3, 28, 42, 8, 4, '#2F9583'),
  crown: p('M6 37L4 15L15 23L24 8L33 23L44 15L42 37Z', '#FFC94D', 'stroke="#FFC94D" stroke-width="4" stroke-linejoin="round"') + r(5, 32, 38, 8, 3, '#F09A1A') + c(24, 36, 2.800, '#E2574C') + c(13, 36, 2.200, '#58C9A8') + c(35, 36, 2.200, '#58C9A8'),
  // navigation
  scroll: r(8, 5, 32, 38, 7, '#FFFFFF', 'stroke="#D9C7AE" stroke-width="2"') + c(16, 15, 4, '#58B895') + c(16, 25, 4, '#FFB733') + c(16, 35, 4, '#D9CDE8') + line('M24 15H33M24 25H33M24 35H33', '#6A5F80', 3.200),
  cube: p('M4 41C4 33 10 31 24 31C38 31 44 33 44 41Z', '#D9795D') + p('M9 32C9 25 15 23 24 23C33 23 39 25 39 32Z', '#F3D9A0') + p('M15 24C15 17 19 15 24 15C29 15 33 17 33 24Z', '#58B895') + c(35, 10, 6, '#FFC94D'),
  chest: r(6, 17, 36, 25, 5, '#E2705A') + r(20, 17, 8, 25, 0, '#FFC94D') + r(3, 13, 42, 10, 4, '#F08373') + r(19, 13, 10, 10, 0, '#FFD877') + p('M24 13C16 13 11 10 13 6C15 2 22 5 24 13C26 5 33 2 35 6C37 10 32 13 24 13Z', 'none', 'stroke="#F09A1A" stroke-width="3.500"'),
  lock: line('M15 22V15A9 9 0 0 1 33 15V22', '#6A5F80', 5) + r(8, 20, 32, 23, 7, INK) + c(24, 30, 3.500, '#FFC94D') + r(22.500, 31, 3, 6, 1.500, '#FFC94D'),
  speaker: p('M8 18H15L25 10V38L15 30H8Z', INK, `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`) + line('M32 18C35 21 35 27 32 30M37 12C43 18 43 30 37 36', INK, 3.800),
  check: line('M11 25L20 34L37 15', '#FFFFFF', 7),
  clock: c(24, 24, 18, '#FFFFFF') + line('M24 13V24L31 29', '#8A5300', 5),
  bag: p('M13 14H35L42 36C43 41 40 43 36 43H12C8 43 5 41 6 36Z', '#A98BE6') + r(12, 9, 24, 8, 4, '#7C5BC2') + r(15, 26, 18, 10, 4, '#D9C7F0'),
  jump: line('M24 40V12M12 23L24 11L36 23', INK, 6),
  home: p('M5 24L24 7L43 24', 'none', `stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`) + p('M11 23V39A3 3 0 0 0 14 42H34A3 3 0 0 0 37 39V23L24 12Z', INK) + r(20, 29, 8, 13, 3, '#FFF8EC'),
  undo: line('M16 9L7 18L16 27M8 18H29A11 11 0 0 1 29 40H17', INK, 5),
  close: line('M12 12L36 36M36 12L12 36', INK, 6),
};

// ---- companions and hero ----
const eyes = (x, y, gap, size = 2.400) => [-gap, gap].map((d) => c(x + d, y, size, INK) + c(x + d - size * 0.300, y - size * 0.350, size * 0.350, '#fff')).join('');
const cheeks = (x, y, gap) => c(x - gap, y, 2.200, '#F29BB8', 'opacity=".75"') + c(x + gap, y, 2.200, '#F29BB8', 'opacity=".75"');
const PETS = {
  chick: r(17, 41, 4, 5, 2, '#E8854A') + r(27, 41, 4, 5, 2, '#E8854A') + r(8, 13, 32, 30, 13, '#FFD166') + e(9, 30, 4, 7, '#F2B63C') + e(39, 30, 4, 7, '#F2B63C') + line('M24 13C23 8 26 7 27 4', '#F2B63C', 3.500) + eyes(24, 25, 7) + cheeks(24, 30, 11.500) + p('M20.500 28H27.500L24 33Z', '#E8854A', 'stroke="#E8854A" stroke-width="1.500" stroke-linejoin="round"'),
  cat: p('M9 20V7L19 13H29L39 7V20Z', '#8E86B5', 'stroke="#8E86B5" stroke-width="3" stroke-linejoin="round"') + r(7, 12, 34, 29, 12, '#A39BC9') + r(20, 12, 8, 7, 3, '#8E86B5') + eyes(24, 25, 8) + cheeks(24, 31, 12) + p('M22 29H26L24 31.500Z', '#F29BB8') + line('M24 32C23 35 19 35 18.500 33M24 32C25 35 29 35 29.500 33', INK, 1.800),
  frog: c(13, 13, 7.500, '#6CBF5B') + c(35, 13, 7.500, '#6CBF5B') + r(4, 14, 40, 27, 13, '#7FD06B') + e(24, 34, 13, 6, '#CBEFB6') + eyes(24, 13.500, 11, 3.200) + cheeks(24, 25, 15) + line('M15 25C19 30 29 30 33 25', INK, 2.200),
  fox: p('M7 21L8 6L20 14H28L40 6L41 21Z', '#C9562F', 'stroke="#C9562F" stroke-width="3" stroke-linejoin="round"') + r(6, 13, 36, 28, 12, '#EE8648') + p('M6 28C13 26 20 28 24 34C28 28 35 26 42 28C42 37 36 41 30 41H18C12 41 6 37 6 28Z', '#FFF3E2') + eyes(24, 24, 8.500) + c(24, 32.500, 2.500, INK),
  dragon: p('M12 15L9 4L19 11ZM36 15L39 4L29 11Z', '#FFC94D', 'stroke="#FFC94D" stroke-width="3" stroke-linejoin="round"') + r(6, 12, 36, 30, 13, '#9A78DD') + e(24, 34, 12, 7, '#C4ADF0') + eyes(24, 23, 8.500, 2.800) + cheeks(24, 29, 13.500) + c(21, 32, 1.300, '#5E4499') + c(27, 32, 1.300, '#5E4499') + line('M20 36.500C22 38 26 38 28 36.500', '#5E4499', 2),
};

// Woven poncho colours: [main, band, hat]. Same order as older saves (0-5).
export const SKINS = [['#4F7FD8', '#FFC94D', '#E2574C'], ['#E2574C', '#FFE1A8', '#2F9583'], ['#3FA37F', '#F6A5C0', '#7C5BC2'], ['#8E68D4', '#7ADABC', '#F09A1A'], ['#F0883A', '#FFF3E2', '#4F7FD8'], ['#EC7FA6', '#FFD877', '#3FA37F']];
const hero = ([main, band, hat], crown) => r(15, 41, 7, 6, 3, '#5B4F86') + r(26, 41, 7, 6, 3, '#5B4F86')
  + p('M24 25C32 25 38 29 41 40C41 43 38 44 24 44C10 44 7 43 7 40C10 29 16 25 24 25Z', main) + p('M8.500 36C14 38.500 34 38.500 39.500 36L41 40C36 42.500 12 42.500 7 40Z', band)
  + r(12, 9, 24, 21, 9.500, '#E9B083') + eyes(24, 20, 5.500, 2.200) + cheeks(24, 24.500, 8.500) + line('M21 25C22.500 26.800 25.500 26.800 27 25', INK, 1.800)
  + (crown ? p('M11 14L9 3L17 8L24 1.500L31 8L39 3L37 14Z', '#FFC94D', 'stroke="#FFC94D" stroke-width="2" stroke-linejoin="round"') + c(24, 10, 1.800, '#E2574C')
    : p('M10 16C10 6 16 3 24 3C32 3 38 6 38 16C33 13.500 15 13.500 10 16Z', hat) + p('M10.500 13C16 10.500 32 10.500 37.500 13L38 16.500C32 14 16 14 10 16.500Z', band) + c(24, 3.500, 3, band) + r(8, 14, 5, 13, 2.500, hat) + r(35, 14, 5, 13, 2.500, hat));

export const ICON_CHOICES = ['star', 'ticket', 'tooth', 'bed', 'book', 'heart', 'water', 'box', 'food', 'screen', 'tree', 'broom', 'shirt', 'paw', 'music', 'school'];
const iconBody = (name) => (has(ICONS, name) ? ICONS[name] : ICONS.star);
export const iconUri = (name) => uri(`i:${name}`, () => wrap(iconBody(name)));
export const petUri = (name) => uri(`p:${name}`, () => wrap(has(PETS, name) ? PETS[name] : PETS.chick));
export const heroUri = (skin, crown) => uri(`h:${skin}:${crown}`, () => wrap(hero(SKINS[skin] || SKINS[0], crown)));
// App mark: the sun rising behind the terraces.
export const logoUri = () => uri('logo', () => wrap(c(33, 15, 9, '#FFC94D') + p('M2 44C2 34 10 32 24 32C38 32 46 34 46 44Z', '#D9795D') + p('M7 34C7 26 14 24 23 24C32 24 39 26 39 34Z', '#F3D9A0') + p('M12 26C12 17 17 14 22 14C28 14 32 18 32 26Z', '#58B895') + eyes(22, 21, 4, 1.500)));

// Mission marker in the world: picture plus a state shape, so it never relies on colour alone.
export const badgeUri = (name, state) => uri(`m:${name}:${state}`, () => {
  const corner = { todo: '', wait: c(47, 47, 12, '#8A5300') + `<g transform="translate(36.500 36.500) scale(.44)">${ICONS.clock}</g>`, done: c(47, 47, 12, '#0E7C6B') + `<g transform="translate(37 37) scale(.42)">${ICONS.check}</g>` }[state];
  return wrap(c(30, 30, 29, '#FFF8EC') + `<g transform="translate(11 11) scale(.8)">${iconBody(name)}</g>${corner}`, 60);
});

// ---- blocks ----
// [base, light, dark, accent]
export const CLAY = {
  dirt: ['#D9795D', '#E8937A', '#B95F47', '#F3D9A0'], grass: ['#58B895', '#7BCFAF', '#3E967A', '#A5EBD3'], wood: ['#A9714B', '#C48D66', '#875637', '#E0B48C'],
  leaf: ['#2F9583', '#4CB09D', '#227265', '#58B895'], stone: ['#B9A9D0', '#D0C4E2', '#9585B0', '#E3DAF0'], brick: ['#C4533F', '#DA6F5A', '#9E3D2D', '#F6D2B5'],
  glass: ['#A9E3F2', '#D8F5FC', '#7CC6DC', '#FFFFFF'], iron: ['#6F7FA8', '#8D9CC2', '#546289', '#F2A97E'], gold: ['#7E6BB0', '#9B89CB', '#61508F', '#FFC94D'],
  diamond: ['#3F5E8C', '#5A7BAC', '#2E476E', '#7FF0E6'], sand: ['#F3D9A0', '#FBE9C2', '#D9BA78', '#FFF3DA'], snow: ['#FFF8EC', '#FFFFFF', '#E3DCEB', '#FFFFFF'],
};
const mark = (name, [, light, dark, accent]) => ({
  dirt: r(0, 9, 24, 5, 0, accent, 'opacity=".85"'), wood: r(0, 4, 24, 5, 0, dark) + r(0, 15, 24, 5, 0, dark), leaf: c(7, 8, 3.500, accent) + c(17, 15, 4, accent),
  stone: r(4, 6, 10, 5, 2.500, light) + r(11, 14, 9, 4, 2, light), brick: r(0, 7, 24, 1.800, 0, accent) + r(0, 15.500, 24, 1.800, 0, accent) + r(11, 0, 1.800, 7, 0, accent) + r(5, 8, 1.800, 8, 0, accent) + r(17, 8, 1.800, 8, 0, accent) + r(11, 17, 1.800, 7, 0, accent),
  glass: r(4, 4, 16, 16, 3, light) + r(6, 7, 3, 9, 1.500, accent), iron: c(12, 12, 6.500, accent) + c(10, 10, 2, '#FFE0CC'), gold: r(6, 6, 12, 12, 4, accent) + r(8, 8, 4, 4, 2, '#FFF0C2'), diamond: p('M12 3.500L20 12L12 20.500L4 12Z', accent) + p('M12 3.500L15 12L12 20.500L4 12Z', '#C9FFF8'),
})[name] || '';

// A clay cube seen from above, for the block bar.
export const cubeUri = (name) => uri(`c:${name}`, () => {
  const tones = CLAY[name] || CLAY.dirt;
  const [base, light, dark] = tones;
  const face = (matrix, fill, shade) => `<g transform="matrix(${matrix})">${r(0, 0, 24, 24, 3.500, fill)}<g opacity=".95">${mark(name, tones)}</g>${shade ? r(0, 0, 24, 24, 3.500, INK, `opacity="${shade}"`) : ''}</g>`;
  return wrap(p('M24 4L43 14V34L24 44L5 34V14Z', dark, `stroke="${dark}" stroke-width="4" stroke-linejoin="round"`) + face('.79 .415 -.79 .415 24 4', light, 0) + face('.79 .415 0 .83 5 14', base, 0.04) + face('.79 -.415 0 .83 24 24', base, 0.2));
});
