// All art is generated here from character grids and seeded noise. Nothing is borrowed.
const P = {
  k: '#1d1b26', w: '#ffffff', W: '#d9dbe4', g: '#5aa83c', G: '#3b7a27', b: '#4a8fe0', B: '#2d5ea8',
  r: '#e0463c', R: '#9e2b2b', y: '#ffd43b', Y: '#d99a00', o: '#f08a24', O: '#b85c12',
  n: '#8a5a33', N: '#5e3b20', s: '#f2c195', S: '#c98f66', p: '#f27ab0', v: '#8d5bd6', V: '#5e38a0',
  t: '#35b89a', T: '#238a73', x: '#b4604a', X: '#8a4436', c: '#6fe3e8', C: '#2ba7b5', a: '#9aa0ad', A: '#666c78',
};

function svg(rows, palette = P) {
  const size = Math.max(rows.length, ...rows.map((r) => r.length));
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${palette[ch]}"/>`;
  }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${rects}</svg>`;
}

const ICONS = {
  sol: ['...YYYY...', '.YYyyyyYY.', '.YyNNNNyY.', 'YyyNyyyyyY', 'YyyNNNNyyY', 'YyyyyyNyyY', 'YyyyyyNyyY', '.YyNNNNyY.', '.YYyyyyYY.', '...YYYY...'],
  gem: ['....GG....', '...GwgG...', '..GwgggG..', '.GwggggGG.', '.GgggggGG.', '.GgggggGG.', '.GgggggGG.', '..GggGGG..', '...GGGG...', '....GG....'],
  ticket: ['..........', '..........', 'rrrrrrrrrr', 'rwwwrwwwwr', '.rrrrrrrr.', '.rwwrwwwr.', 'rrrrrrrrrr', 'rrrrrrrrrr', '..........', '..........'],
  star: ['....yy....', '....yy....', '...yyyy...', 'yyyyyyyyyy', '.yyyyyyyy.', '..yyyyyy..', '..yyyyyy..', '.yyyYYyyy.', '.yyY..Yyy.', '.YY....YY.'],
  heart: ['..........', '.rr....rr.', 'rwrr..rrrr', 'rwrrrrrrrr', 'rrrrrrrrrr', '.rrrrrrrr.', '..rrrrrr..', '...rrrr...', '....rr....', '..........'],
  heartEmpty: ['..........', '.aa....aa.', 'aAAa..aAAa', 'aAAAaaAAAa', 'aAAAAAAAAa', '.aAAAAAAa.', '..aAAAAa..', '...aAAa...', '....aa....', '..........'],
  tooth: ['.kkk..kkk.', 'kwwwkkwwWk', 'kwwwwwwwWk', 'kwwwwwwwWk', 'kwwwwwwwWk', '.kwwwwwWk.', '.kwwkkwWk.', '.kwwk.kWk.', '..kk...kk.', '..........'],
  bed: ['..........', 'N.........', 'N.........', 'NwwwRRRRRR', 'NwwwrrrrrN', 'NWWWrrrrrN', 'NnnnnnnnnN', 'NNNNNNNNNN', 'N........N', '..........'],
  book: ['..........', '.BBBBBBBB.', '.BbbbbbbB.', '.BbwwwwbB.', '.BbbbbbbB.', '.BbwwwbbB.', '.BbbbbbbB.', '.BBBBBBBB.', '.BwwwwwwB.', '.BBBBBBBB.'],
  water: ['....bb....', '....bb....', '...bbbb...', '..bbbbbb..', '..bwbbbb..', '.bwbbbbbb.', '.bwbbbbbB.', '.bbbbbbBB.', '..bbbBBB..', '...BBBB...'],
  box: ['..........', 'NNNNNNNNNN', 'NnnnyynnnN', 'NNNNYYNNNN', 'NnnnyynnnN', 'NnnnnnnnnN', 'NnNNnnNNnN', 'NnnnnnnnnN', 'NNNNNNNNNN', '..........'],
  food: ['..........', '...oooo...', '.ooooooo..', '.oyooooyo.', 'gggggggggg', 'NNNNNNNNNN', 'rrrrrrrrrr', '.oooooooo.', '..OOOOOO..', '..........'],
  screen: ['..........', 'kkkkkkkkkk', 'kbbbbbbbbk', 'kbbwbbbbbk', 'kbbwwbbbbk', 'kbbwbbbbbk', 'kbbbbbbbbk', 'kkkkkkkkkk', '....aa....', '..aaaaaa..'],
  tree: ['...gggg...', '..gggggg..', '.ggGggggg.', '.gggggGgg.', '.gGggggGg.', '..GgggGG..', '....nN....', '....nN....', '....nN....', '..GGnNGG..'],
  broom: ['........nN', '.......nN.', '......nN..', '.....nN...', '....nN....', '..rrrr....', '.yyyyyr...', 'yyYyYyy...', 'yYyYyY....', '.YyYy.....'],
  shirt: ['..........', '.vv.VV.vv.', 'vvvvvvvvvv', 'vvvvvvvvvv', 'vv.vvvv.vv', '...vvvv...', '...vvvv...', '...vvvv...', '...VVVV...', '..........'],
  paw: ['..........', '..nn..nn..', '..nn..nn..', 'nn......nn', 'nn..nn..nn', '...nnnn...', '..nnnnnn..', '.nnnnnnnn.', '..nn..nn..', '..........'],
  music: ['..........', '....vvvvv.', '....vvvvv.', '....v...v.', '....v...v.', '....v...v.', '.vvvv.vvv.', 'vvvvvvvvv.', '.vv...vv..', '..........'],
  school: ['..........', '....kk....', '..kkkkkk..', 'kkkkkkkkkk', '..kkkkkk.y', '..akkkka.y', '..aaaaaa.y', '...aaaa..Y', '..........', '..........'],
  potion: ['...nnnn...', '....WW....', '....WW....', '...W..W...', '..WrrrrW..', '.WrwrrrrW.', '.WrrrrrrW.', '.WrrrrrRW.', '..WRRRRW..', '...WWWW...'],
  pickaxe: ['..cccccc..', '.cCCCCCCc.', 'cC....nNCc', 'C....nN.Cc', '....nN...c', '...nN....C', '..nN......', '.nN.......', 'nN........', 'N.........'],
  helmet: ['..........', '..aaaaaa..', '.awwaaaaa.', 'awaaaaaaAa', 'aaaaaaaaAa', 'aaAAAAAAAa', 'aA......Aa', 'aA......Aa', '..........', '..........'],
  crown: ['..........', '..........', 'y...yy...y', 'yy.yyyy.yy', 'yyyyyyyyyy', 'yycyrrycyy', 'yyyyyyyyyy', 'YYYYYYYYYY', '..........', '..........'],
  scroll: ['.nnnnnnnn.', '..wwwwww..', '..wkkkkw..', '..wwwwww..', '..wkkkww..', '..wwwwww..', '..wkkkkw..', '..wwwwww..', '.nnnnnnnn.', '..........'],
  chest: ['..........', '.NNNNNNNN.', 'NnnnnnnnnN', 'NnnnnnnnnN', 'NNNNyyNNNN', 'NnnnyYnnnN', 'NnnnnnnnnN', 'NnnnnnnnnN', 'NNNNNNNNNN', '..........'],
  cube: ['..tttttt..', '.tttttttt.', 'TTTTTTTTTT', 'xxxxxxxXXX', 'xxXxxxxxXX', 'xxxxxXxXXX', 'xXxxxxxxXX', 'xxxxXxxXXX', 'XXXXXXXXXX', '..........'],
  lock: ['...kkkk...', '..k....k..', '..k....k..', '..k....k..', '.yyyyyyyy.', '.yyykkyyy.', '.yyykkyyy.', '.yyyykyyy.', '.YYYYYYYY.', '..........'],
  speaker: ['..........', '....k...k.', '...kk..k..', 'kkkkk..k.k', 'kkkkk..k.k', 'kkkkk..k.k', 'kkkkk..k.k', '...kk..k..', '....k...k.', '..........'],
};

const PET_ART = {
  chick: ['..........', '...yyyy...', '..yyyyyy..', '..ykyyky..', '..yyooyy..', '.yyyyyyyy.', 'YyyyyyyyyY', '.yyyyyyyy.', '...o..o...', '..oo..oo..'],
  cat: ['.a......a.', '.aa....aa.', '.apaaaapa.', '.aaaaaaaa.', '.akaaaaka.', '.aaappaaa.', '..aaaaaa..', '..aawwaa.a', '..aawwaaaa', '..aa..aa..'],
  frog: ['..........', '.ww....ww.', 'gwkg..gkwg', 'gggggggggg', 'gggggggggg', 'gkkkkkkkkg', '.gggggggg.', '.gyyyyyyg.', 'ggg.gg.ggg', '..........'],
  fox: ['.o......o.', '.oo....oo.', '.oooooooo.', '.okooooko.', '.wwokkoww.', '..wwwwww..', '..oooooo.o', '..owwwwooo', '..owwwwoow', '..NN..NN..'],
  dragon: ['..y....y..', '..vvvvvv..', '..vkvvkv..', '..vvvvvv..', 'V..VkkV..V', 'VVvvyyvvVV', 'VvvvyyvvvV', '..vvyyvv..', '..vvvvvv.v', '..VV..VVv.'],
};

const HERO = ['..hhhhhh..', '.hhhhhhhh.', '.HHHHHHHH.', '.nssssssn.', '.nskssksn.', '..ssSSss..', '.ttttttts.', 'sttmmmmtts', '..tttttt..', '..NN..NN..'];
export const SKINS = [['#4a8fe0', '#2d5ea8', '#e0463c'], ['#e0463c', '#9e2b2b', '#ffd43b'], ['#5aa83c', '#3b7a27', '#8d5bd6'], ['#8d5bd6', '#5e38a0', '#6fe3e8'], ['#f08a24', '#b85c12', '#4a8fe0'], ['#f27ab0', '#b9447c', '#5aa83c']];

const cache = new Map();
const uri = (key, make) => {
  if (!cache.has(key)) cache.set(key, `data:image/svg+xml,${encodeURIComponent(make())}`);
  return cache.get(key);
};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export const ICON_CHOICES = ['star', 'ticket', 'tooth', 'bed', 'book', 'heart', 'water', 'box', 'food', 'screen', 'tree', 'broom', 'shirt', 'paw', 'music', 'school'];
export const iconUri = (name) => (has(ICONS, name) ? uri(`i:${name}`, () => svg(ICONS[name])) : iconUri('star'));
export const petUri = (name) => uri(`p:${name}`, () => svg(PET_ART[has(PET_ART, name) ? name : 'chick']));
export const heroUri = (skin, crown) => uri(`h:${skin}:${crown}`, () => {
  const [h, H, t] = SKINS[skin] || SKINS[0];
  const rows = crown ? ['..y.yy.y..', '..yyyyyy..', ...HERO.slice(2)] : HERO;
  return svg(rows, { ...P, h, H, t, m: H });
});

const BLOCK_COLORS = {
  dirt: ['#b4604a', '#a45544', '#c06b52'], grass: ['#b4604a', '#a45544', '#c06b52'], wood: ['#a9763f', '#96662f', '#b9854c'],
  leaf: ['#1f8f7d', '#197c6d', '#31b09b'], stone: ['#a89cc0', '#9d90b5', '#b3a8ca'], brick: ['#b5523b', '#a34632', '#c35f47'],
  glass: ['#bfeaf5', '#b3e2ef', '#cdf0f9'], iron: ['#8b8f99', '#7a7e88', '#9da1ab'], gold: ['#8b8f99', '#7a7e88', '#9da1ab'],
  diamond: ['#8b8f99', '#7a7e88', '#9da1ab'],
};
const ORE = { iron: '#f1d3bd', gold: '#ffd43b', diamond: '#5ef0f0' };

function texture(name, top = false) {
  const colors = BLOCK_COLORS[name] || BLOCK_COLORS.dirt;
  let seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const palette = { 0: colors[0], 1: colors[1], 2: colors[2], o: ORE[name], g: '#35b89a', G: '#55d1ad', d: '#5e3b20', m: '#e8d9c8', w: '#ffffff' };
  const rows = Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) => {
    if (name === 'grass' && (top || y < 2 || (y === 2 && rnd() < 0.5))) return rnd() < 0.4 ? 'G' : 'g';
    if (name === 'brick' && (y % 4 === 3 || x === (y < 4 ? 3 : 7))) return 'm';
    if (name === 'wood' && (x % 3 === 0)) return 'd';
    if (name === 'glass' && (x === 0 || y === 0 || x === 7 || y === 7 || (x + y === 6 && x > 1 && x < 5))) return 'w';
    if (ORE[name] && x > 0 && x < 7 && y > 0 && y < 7 && rnd() < 0.3) return 'o';
    return String(Math.floor(rnd() * 3));
  }).join(''));
  return { rows, palette };
}

export const blockUri = (name) => uri(`b:${name}`, () => {
  const { rows, palette } = texture(name);
  return svg(rows, palette);
});

// Isometric cube built from the flat texture: top, left and right faces.
export const cubeUri = (name) => uri(`c:${name}`, () => {
  const face = (matrix, top, shade) => {
    const { rows, palette } = texture(name, top);
    const cells = rows.map((row, y) => [...row].map((ch, x) => `<rect x="${x}" y="${y}" width="1.06" height="1.06" fill="${palette[ch]}"/>`).join('')).join('');
    return `<g transform="matrix(${matrix})">${cells}<rect width="8" height="8" fill="#000" opacity="${shade}"/></g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${face('1 .5 -1 .5 8 0', true, 0)}${face('1 .5 0 1 0 4', false, 0.18)}${face('1 -.5 0 1 8 8', false, 0.38)}</svg>`;
});
