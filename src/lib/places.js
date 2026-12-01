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

// true when the location text is in the city (or its area). No city chosen: always true.
export function isNearCity(location, city, country) {
  if (!city) return true
  const text = simple(location)
  if (/remote|teletravail|work from home/.test(text)) return true
  const words = country === 'fr' ? COTE_D_AZUR : ALIASES[simple(city)] ?? [simple(city)]
  return words.some((w) => text.includes(w))
}
