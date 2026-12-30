// Turns a mission title into the question that is read aloud:
// "Tender mi cama" -> "¿Ya tendiste tu cama?". Parents can write their own instead.
const IRREGULAR = {
  hacer: 'hiciste', poner: 'pusiste', tener: 'tuviste', decir: 'dijiste', traer: 'trajiste', venir: 'viniste', ir: 'fuiste', ser: 'fuiste',
  estar: 'estuviste', dar: 'diste', ver: 'viste', saber: 'supiste', poder: 'pudiste', querer: 'quisiste', andar: 'anduviste',
};

// Second-person past of a Spanish infinitive (with optional me/te/se), or null if it is not one.
function pastEs(word) {
  const m = /^([a-záéíóúñü]*?(?:ar|er|ir|ír))(me|te|se)?$/.exec(word);
  if (!m) return null;
  const [, verb, reflexive] = m;
  const stem = verb.slice(0, -2);
  let past = IRREGULAR[verb];
  if (!past) {
    if (stem.length < 2) return null;
    const ending = verb.slice(-2);
    past = stem + (ending === 'ar' ? 'aste' : /[aeo]$/.test(stem) ? 'íste' : 'iste');
  }
  return reflexive ? `te ${past}` : past;
}

const swap = (words, table) => words.map((w) => table[w.toLowerCase()] ?? w);

function spanish(title) {
  const words = title.split(/\s+/);
  const first = pastEs(words[0].toLowerCase());
  if (!first) return `¿Ya cumpliste la misión «${title}»?`;
  const rest = swap(words.slice(1), { mi: 'tu', mis: 'tus', mí: 'ti', conmigo: 'contigo' });
  // "Limpiar u ordenar algo": the verb after o/u/y/e is conjugated too.
  for (let i = 1; i < rest.length; i++) {
    if (/^(o|u|y|e)$/i.test(rest[i - 1])) rest[i] = pastEs(rest[i].toLowerCase()) ?? rest[i];
  }
  return `¿Ya ${[first, ...rest].join(' ')}?`;
}

function english(title) {
  const words = swap(title.split(/\s+/), { my: 'your', me: 'you' });
  words[0] = words[0].toLowerCase();
  if (words[0] === 'i') return `Did you ${words.slice(1).join(' ')}?`.replace('Did you helped', 'Did you help').replace('Did you drank', 'Did you drink');
  return `Did you ${words.join(' ')}?`;
}

export function question(task, lang) {
  const own = String(task.ask || '').trim();
  if (own) return own;
  const title = String(task.title || '').trim().replace(/[.!?¿¡]+/g, '');
  if (task.bad) return lang === 'en' ? `Did this happen: ${title}?` : `¿Pasó esto: ${title}?`;
  return lang === 'en' ? english(title) : spanish(title);
}
