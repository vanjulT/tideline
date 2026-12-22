// Is a job's location in (or near) the city you chose? Used by the career boards on the server
// (they don't filter by city) and by the list in the app (for jobs saved before a city change).
// Job sites spell cities differently: "Bangalore" / "Bengaluru", "Munich" / "München"…

// Every French city in Tideline is on the Côte d'Azur, and searches go 10–100 km around it.
const COTE_D_AZUR = ['nice', 'antibes', 'cannes', 'sophia', 'valbonne', 'biot', 'grasse', 'menton', 'cagnes', 'mougins', 'monaco', 'saint-laurent-du-var', 'villeneuve-loubet', 'carros', 'vence', 'alpes-maritimes', "cote d'azur"]

const ALIASES = {
  bengaluru: ['bengaluru', 'bangalore', 'bidadi', 'whitefield', 'electronic city'],
  hyderabad: ['hyderabad', 'secunderabad', 'telangana', 'telengana'],
  pune: ['pune', 'pimpri', 'chinchwad', 'hinjewadi'],
  chennai: ['chennai', 'madras', 'oragadam', 'sriperumbudur'],
  mumbai: ['mumbai', 'bombay', 'thane', 'navi mumbai', 'powai'],
  delhi: ['delhi', 'new delhi'],
  gurugram: ['gurugram', 'gurgaon'],
  noida: ['noida'],
  jaipur: ['jaipur'],
  kolkata: ['kolkata', 'calcutta'],
  ahmedabad: ['ahmedabad', 'gandhinagar', 'sanand'],
  kochi: ['kochi', 'cochin', 'ernakulam'],
  london: ['london'],
  manchester: ['manchester', 'salford'],
  birmingham: ['birmingham'],
  edinburgh: ['edinburgh'],
  bristol: ['bristol'],
  leeds: ['leeds'],
  glasgow: ['glasgow'],
  cambridge: ['cambridge'],
  berlin: ['berlin', 'potsdam'],
  munchen: ['munchen', 'muenchen', 'munich', 'garching', 'unterfohring', 'ismaning'],
  hamburg: ['hamburg'],
  frankfurt: ['frankfurt', 'eschborn', 'offenbach'],
  koln: ['koln', 'koeln', 'cologne'],
  stuttgart: ['stuttgart', 'gerlingen', 'leinfelden', 'ludwigsburg', 'boblingen', 'sindelfingen'],
  dusseldorf: ['dusseldorf', 'duesseldorf'],
  amsterdam: ['amsterdam', 'amstelveen', 'schiphol'],
  rotterdam: ['rotterdam'],
  utrecht: ['utrecht'],
  eindhoven: ['eindhoven', 'veldhoven'],
  'den haag': ['den haag', 'the hague', "'s-gravenhage", 'rijswijk'],
  bruxelles: ['bruxelles', 'brussels', 'brussel', 'machelen', 'zaventem', 'diegem'],
  antwerpen: ['antwerpen', 'antwerp', 'anvers'],
  gent: ['gent', 'ghent', 'gand'],
  liege: ['liege', 'luik'],
  zurich: ['zurich', 'zuerich', 'urdorf', 'schlieren', 'dubendorf', 'wallisellen', 'kloten', 'opfikon'],
  geneve: ['geneve', 'geneva', 'genf'],
  lausanne: ['lausanne'],
  basel: ['basel', 'bale', 'basle'],
  bern: ['bern', 'berne'],
  madrid: ['madrid', 'alcobendas', 'las rozas', 'pozuelo'],
  barcelona: ['barcelona', "l'hospitalet", 'sant cugat'],
  valencia: ['valencia'],
  malaga: ['malaga'],
  sevilla: ['sevilla', 'seville'],
  milano: ['milano', 'milan'],
  roma: ['roma', 'rome'],
  torino: ['torino', 'turin'],
  bologna: ['bologna'],
}

// Lowercase without accents: "München" -> "munchen"
function simple(text = '') {
  return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

// The region also covers Marseille, Toulon and Avignon, 150 km away: its name alone doesn't mean "near Nice"
const REGION = /provence[\s-]+alpes[\s-]+cote[\s-]+d['’]azur/g

// Whole words only: "vence" is not in "Provence", "gent" is not in "Argentina"
const wordCache = new Map()
function wholeWord(name) {
  if (!wordCache.has(name)) {
    wordCache.set(name, new RegExp(`(?<![a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`))
  }
  return wordCache.get(name)
}

// true when the location text is in the city (or its area). No city chosen: always true.
export function isNearCity(location, city, country) {
  if (!city) return true
  const text = simple(location).replace(REGION, ' ')
  if (/remote|teletravail|work from home/.test(text)) return true
  const words = country === 'fr' ? COTE_D_AZUR : ALIASES[simple(city)] ?? [simple(city)]
  return words.some((w) => wholeWord(w).test(text))
}

// ---------- Distances on the Côte d'Azur ----------
// Rough centre of each town (latitude, longitude), so "Nice + 10 km" really means 10 km.
const TOWNS = {
  nice: [43.7009, 7.2683], 'saint-laurent-du-var': [43.673, 7.19], 'cagnes-sur-mer': [43.6637, 7.1489],
  'villeneuve-loubet': [43.6589, 7.1222], antibes: [43.5804, 7.1251], 'juan-les-pins': [43.5683, 7.11],
  'golfe-juan': [43.565, 7.078], vallauris: [43.578, 7.054], biot: [43.6283, 7.096], 'sophia antipolis': [43.6163, 7.0552],
  sophia: [43.6163, 7.0552], valbonne: [43.6415, 7.0089], mougins: [43.6, 6.995], 'le cannet': [43.5769, 7.0191],
  cannes: [43.5528, 7.0174], 'mandelieu-la-napoule': [43.546, 6.938], mandelieu: [43.546, 6.938], 'theoule-sur-mer': [43.508, 6.941],
  'mouans-sartoux': [43.621, 6.971], pegomas: [43.596, 6.933], grasse: [43.6589, 6.9239], 'chateauneuf-grasse': [43.667, 6.978],
  'le bar-sur-loup': [43.702, 6.989], opio: [43.667, 7.009], 'le rouret': [43.68, 7.01], 'roquefort-les-pins': [43.672, 7.059],
  'la colle-sur-loup': [43.686, 7.104], 'saint-paul-de-vence': [43.697, 7.122], vence: [43.7225, 7.1119], 'la gaude': [43.7203, 7.1531],
  'saint-jeannet': [43.747, 7.143], gattieres: [43.76, 7.176], carros: [43.7886, 7.1872], colomars: [43.763, 7.222],
  'saint-andre-de-la-roche': [43.734, 7.291], 'la trinite': [43.742, 7.314], drap: [43.755, 7.322], contes: [43.813, 7.315],
  'tourrette-levens': [43.787, 7.277], 'villefranche-sur-mer': [43.704, 7.311], 'beaulieu-sur-mer': [43.707, 7.332],
  eze: [43.728, 7.362], 'cap-d\'ail': [43.721, 7.405], monaco: [43.7384, 7.4246], beausoleil: [43.7432, 7.4228],
  'roquebrune-cap-martin': [43.76, 7.47], menton: [43.7747, 7.4975], peymeinade: [43.642, 6.877],
}
// Whole words only: "vence" must not match inside "Provence"
const TOWN_NAMES = Object.keys(TOWNS)
  .sort((a, b) => b.length - a.length)
  .map((name) => ({ name, re: new RegExp(`(?<![a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`) }))

// The centre of each city you can pick (INSEE code). Sophia Antipolis is used for Valbonne.
export const FR_CITY_CENTRES = {
  '06088': TOWNS.nice, '06004': TOWNS.antibes, '06029': TOWNS.cannes, '06152': TOWNS.sophia,
  '06027': TOWNS['cagnes-sur-mer'], '06069': TOWNS.grasse, '06083': TOWNS.menton,
}

function km([lat1, lon1], [lat2, lon2]) {
  const rad = Math.PI / 180
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

// Straight-line km from the chosen city to the job's town ("Le Cannet, Grasse" -> Le Cannet).
// null when the ad names no town we know (e.g. only "Alpes-Maritimes").
export function kmFromCity(location, communeCode) {
  const centre = FR_CITY_CENTRES[communeCode] ?? TOWNS.nice
  const text = simple(location).replace(/\s+/g, ' ')
  let best = null
  for (const { name, re } of TOWN_NAMES) {
    const at = text.search(re)
    if (at !== -1 && (best === null || at < best.at)) best = { at, name }
  }
  return best ? km(centre, TOWNS[best.name]) : null
}
