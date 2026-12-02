import { addDays } from '../lib/dates.js'
import { DEFAULT_PRIORITIES } from '../lib/scoring.js'

// All companies here are made up, so you can play with the app safely.
const SAMPLE_JOBS = [
  {
    title: 'Junior Front-end Developer (React)',
    company: 'Pixel Riviera',
    location: 'Nice',
    remote: 'hybrid',
    contract: 'CDI',
    salaryMin: 32000,
    salaryMax: 38000,
    postedDaysAgo: 1,
    description:
      'Small product studio building booking tools for hotels. You will build React components, work with our REST API and keep the UI fast. Stack: React, JavaScript, CSS, Git. Bonus: TypeScript, Figma. French and English.',
  },
  {
    title: 'Full-stack JavaScript Developer',
    company: 'Olive Grove Software',
    location: 'Sophia Antipolis',
    remote: 'hybrid',
    contract: 'CDI',
    salaryMin: 36000,
    salaryMax: 44000,
    postedDaysAgo: 4,
    description:
      'Join a team of 8 building a logistics platform. Node.js, Express and MongoDB on the back end, React on the front. You write tests with Jest and ship with Docker. Agile team, English daily.',
  },
  {
    title: 'IT Support & Onboarding Specialist',
    company: 'Baie Data',
    location: 'Nice',
    remote: 'onsite',
    contract: 'CDI',
    salaryMin: 28000,
    salaryMax: 32000,
    postedDaysAgo: 2,
    description:
      'Client-facing role: help new customers set up our software, answer support tickets (helpdesk), write short guides. Great communication skills, French and English. Basic SQL and HTML is a plus.',
  },
  {
    title: 'Junior Web Developer — fully remote',
    company: 'Helio Cloud',
    location: 'Remote (France)',
    remote: 'remote',
    contract: 'CDI',
    salaryMin: 34000,
    salaryMax: 40000,
    postedDaysAgo: 9,
    description:
      'Remote-first team. Build marketing pages and internal tools with Next.js, React and Tailwind. Git and code reviews every day. Some work with our REST API in Node.js.',
  },
  {
    title: 'Python Developer (Data)',
    company: 'Portside Health',
    location: 'Marseille',
    remote: 'onsite',
    contract: 'CDD',
    salaryMin: 38000,
    salaryMax: 45000,
    postedDaysAgo: 15,
    description:
      'Build data pipelines in Python and SQL, deploy on AWS with Docker. Linux knowledge needed. English for documentation.',
  },
  {
    title: 'Alternance — Développeur Web',
    company: 'Lavande Studio',
    location: 'Antibes',
    remote: 'hybrid',
    contract: 'Alternance',
    salaryMin: 18000,
    salaryMax: 22000,
    postedDaysAgo: 6,
    description:
      'Work-study role. HTML, CSS, JavaScript and PHP for client websites. You learn React with the team. Communication with clients in French.',
  },
  {
    title: 'AI App Developer (junior)',
    company: 'Azura Systems',
    location: 'Remote (EU)',
    remote: 'remote',
    contract: 'Freelance',
    salaryMin: 40000,
    salaryMax: 50000,
    postedDaysAgo: 3,
    description:
      'Build small AI tools with React, Node.js and LLM APIs (OpenAI, Ollama for local models). TypeScript preferred. Git, English.',
  },
]

// Jobs already in progress, so the board and stats are not empty at first.
const SAMPLE_PIPELINE = [
  { title: 'Junior React Developer', company: 'Corniche Digital', stage: 'interview', appliedDaysAgo: 12, location: 'Nice', remote: 'hybrid', salaryMax: 36000 },
  { title: 'Web Integrator', company: 'Port Lympia Web', stage: 'applied', appliedDaysAgo: 8, location: 'Nice', remote: 'onsite', salaryMax: 30000 },
  { title: 'Technical Support Engineer', company: 'Esterel Networks', stage: 'applied', appliedDaysAgo: 3, location: 'Cannes', remote: 'hybrid', salaryMax: 33000 },
  { title: 'Front-end Developer', company: 'Mercantour Tech', stage: 'rejected', appliedDaysAgo: 20, location: 'Remote', remote: 'remote', salaryMax: 40000 },
  { title: 'Node.js Developer', company: 'Cap Ferrat Labs', stage: 'saved', location: 'Monaco', remote: 'onsite', salaryMax: 45000 },
]

// A made-up person, so new visitors can try the app. Replaced as soon as you upload your own CV.
export const SAMPLE_CV = `EXAMPLE CV (Sam Moreau, a made-up person). Upload your own CV above to replace it.
Junior web developer, coding bootcamp graduate.
Skills: HTML, CSS, JavaScript, React, Node.js, Express, MongoDB, Git, REST API.
Built two small web apps with React and Node.
Before that: 3 years in retail, customer service and teamwork.
Languages: English, French.`

// The example text of older versions: browsers that still have it get the new example instead
const OLD_SAMPLE_CV = `Junior web developer, Master's in Computer Science.
Skills: HTML, CSS, JavaScript, React, Node.js, Express, MongoDB, Git, REST API.
Built portfolio apps with React and Node.
Years of client-facing work in hospitality: customer support, communication, problem solving under pressure.
Languages: English, French.`
const OLD_SAMPLE_PITCH = 'I bring years of client-facing experience and a fresh, hands-on start in web development.'

export function replaceOldSample(profile = {}) {
  return {
    ...profile,
    // The CV always starts empty: example CVs saved earlier are removed
    cvText: profile.cvText === OLD_SAMPLE_CV || profile.cvText === SAMPLE_CV ? '' : profile.cvText ?? '',
    pitch: profile.pitch === OLD_SAMPLE_PITCH ? '' : profile.pitch ?? '',
  }
}

// Example jobs shown to new visitors. Marked "example" so the app can label them and remove them.
// (Older saved data has no mark: we recognise those by their title, no live id and their "s…" id.)
const EXAMPLE_TITLES = new Set([...SAMPLE_JOBS, ...SAMPLE_PIPELINE].map((j) => j.title))
export function isExampleJob(job) {
  return job.example === true || (!job.externalId && EXAMPLE_TITLES.has(job.title) && /^s[0-9a-z]{6,}$/.test(job.id ?? ''))
}

let counter = 0
const id = () => `s${Date.now().toString(36)}${counter++}`

export function makeSampleData() {
  const now = new Date().toISOString()

  const inbox = SAMPLE_JOBS.map(({ postedDaysAgo, ...job }) => ({
    ...job,
    id: id(),
    example: true,
    url: '',
    stage: 'inbox',
    postedAt: addDays(now, -postedDaysAgo),
    appliedAt: null,
    followUpAt: null,
    notes: '',
    history: [],
  }))

  const pipeline = SAMPLE_PIPELINE.map(({ appliedDaysAgo, ...job }) => {
    const appliedAt = appliedDaysAgo != null ? addDays(now, -appliedDaysAgo) : null
    return {
      contract: 'CDI',
      salaryMin: null,
      description: '',
      url: '',
      ...job,
      id: id(),
      example: true,
      postedAt: addDays(now, -((appliedDaysAgo ?? 2) + 2)),
      appliedAt,
      followUpAt: job.stage === 'applied' || job.stage === 'interview' ? addDays(appliedAt, 7) : null,
      notes: job.stage === 'interview' ? 'Video call with the tech lead. Prepare a demo of my portfolio.' : '',
      history: [],
    }
  })

  return {
    jobs: [...inbox, ...pipeline],
    profile: {
      name: '',
      pitch: '',
      cvText: '',
    },
    priorities: { ...DEFAULT_PRIORITIES },
    letters: {},
  }
}
