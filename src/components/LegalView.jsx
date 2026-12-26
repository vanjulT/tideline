import { useLang } from '../lib/i18n.js'

// The page stays hidden on the live site until this address is filled in: the law asks for a way
// to reach you. It will be public. While developing ("npm run dev"), the page always shows.
const CONTACT_EMAIL = ''
export const LEGAL_READY = Boolean(CONTACT_EMAIL) || Boolean(import.meta.env?.DEV)

const PUBLISHER = 'Vanjul Thakur'
const UPDATED = { en: '26 December 2026', fr: '26 décembre 2026' }
const HOST = 'Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA – vercel.com'

const TEXT = {
  en: {
    title: 'Privacy and legal notice',
    updated: 'Last updated:',
    contact: 'Contact:',
    sections: [
      ['In short', ['You can use Tideline without an account: your jobs, CV and letters then stay in your browser.', 'With an account, they are also saved online so your devices stay the same.', 'No ads, no visitor tracking, and your data is never sold.']],
      ['Who runs Tideline', [`Published by ${PUBLISHER}, who is also responsible for your personal data.`, `Hosted by ${HOST}.`]],
      ['What is saved, and why', [
        'Your account: your email address and a scrambled version of your password. Needed to sign you in.',
        'Your data: jobs, notes, CV text, letters, profile and settings. Needed to sync your devices. Your CV file itself is read in your browser and never uploaded, only its text.',
        'The daily email: only if you turn it on and confirm the address. Every email has an unsubscribe link.',
        'Shared jobs: when you copy a link, a copy of the public ad is saved, without your notes.',
        'Safety: your IP address (or email address) is counted for a short time to stop password guessing and spam.',
      ]],
      ['Legal reasons (GDPR)', ['Account and sync: to provide the service you ask for.', 'Daily email: your consent, which you can take back at any time.', 'Safety: our legitimate interest in protecting the site.']],
      ['How long it is kept', ['Account and data: until you delete your account (Account page).', 'Shared jobs: 90 days after the last share.', 'Password links: 1 hour. Confirmation links: 24 hours. Safety counters: 2 days at most.', 'Our service providers may keep technical logs and backups for a limited time.']],
      ['Who helps run Tideline', [
        'Vercel (hosting), MongoDB Atlas (database) and Resend (emails). They only handle your data to provide their service.',
        'Some are American companies, so data may be handled outside the European Union, under the contract terms the EU requires.',
        'Job sites and company search services receive your search words and city, or a company name, but not who you are.',
      ]],
      ['In your browser', ['Tideline uses your browser’s storage for your data, your sign-in, and light or dark mode. It is needed for the site to work, so there is no cookie banner.', 'When you sign out, you can remove your data from the browser.']],
      ['Your rights', ['You can see, correct, download or delete your data, limit or object to its use, and take back your consent.', 'Download it in My profile. Delete everything in Account. For anything else, write to the contact address.', 'You can also complain to the CNIL, the French data protection authority: cnil.fr.']],
    ],
  },
  fr: {
    title: 'Confidentialité et mentions légales',
    updated: 'Dernière mise à jour :',
    contact: 'Contact :',
    sections: [
      ['En bref', ['Vous pouvez utiliser Tideline sans compte : vos offres, votre CV et vos lettres restent alors dans votre navigateur.', 'Avec un compte, ils sont aussi enregistrés en ligne pour synchroniser vos appareils.', 'Pas de publicité, pas de suivi des visiteurs, et vos données ne sont jamais vendues.']],
      ['Qui gère Tideline', [`Édité par ${PUBLISHER}, également responsable du traitement de vos données personnelles.`, `Hébergé par ${HOST}.`]],
      ['Ce qui est enregistré, et pourquoi', [
        'Votre compte : votre adresse email et une version chiffrée de façon irréversible de votre mot de passe. Nécessaire pour vous connecter.',
        'Vos données : offres, notes, texte du CV, lettres, profil et réglages. Nécessaire pour synchroniser vos appareils. Le fichier de votre CV est lu dans votre navigateur et n’est jamais envoyé, seulement son texte.',
        'L’email quotidien : seulement si vous l’activez et confirmez l’adresse. Chaque email contient un lien de désabonnement.',
        'Les offres partagées : quand vous copiez un lien, une copie de l’annonce publique est enregistrée, sans vos notes.',
        'La sécurité : votre adresse IP (ou email) est comptée pendant une courte durée pour bloquer les essais de mots de passe et le spam.',
      ]],
      ['Bases légales (RGPD)', ['Compte et synchronisation : fournir le service que vous demandez.', 'Email quotidien : votre consentement, que vous pouvez retirer à tout moment.', 'Sécurité : notre intérêt légitime à protéger le site.']],
      ['Durée de conservation', ['Compte et données : jusqu’à la suppression de votre compte (page Compte).', 'Offres partagées : 90 jours après le dernier partage.', 'Liens de mot de passe : 1 heure. Liens de confirmation : 24 heures. Compteurs de sécurité : 2 jours maximum.', 'Nos prestataires peuvent garder des journaux techniques et des sauvegardes pendant une durée limitée.']],
      ['Nos prestataires', [
        'Vercel (hébergement), MongoDB Atlas (base de données) et Resend (emails). Ils traitent vos données uniquement pour fournir leur service.',
        'Certains sont américains : des données peuvent donc être traitées hors de l’Union européenne, selon les clauses contractuelles exigées par l’UE.',
        'Les sites d’emploi et les services de recherche d’entreprises reçoivent vos mots de recherche et votre ville, ou un nom d’entreprise, mais pas votre identité.',
      ]],
      ['Dans votre navigateur', ['Tideline utilise le stockage de votre navigateur pour vos données, votre connexion et le mode clair ou sombre. Il est nécessaire au fonctionnement du site : il n’y a donc pas de bandeau cookies.', 'En vous déconnectant, vous pouvez supprimer vos données du navigateur.']],
      ['Vos droits', ['Vous pouvez consulter, corriger, télécharger ou supprimer vos données, limiter leur utilisation ou vous y opposer, et retirer votre consentement.', 'Téléchargez-les dans Mon profil. Supprimez tout dans Compte. Pour le reste, écrivez à l’adresse de contact.', 'Vous pouvez aussi déposer une plainte auprès de la CNIL : cnil.fr.']],
    ],
  },
}

export default function LegalView() {
  const lang = useLang() === 'fr' ? 'fr' : 'en'
  const { title, updated, contact, sections } = TEXT[lang]
  return (
    <div className="view">
      <article className="legal">
        <h1>{title}</h1>
        <p className="muted small">{updated} {UPDATED[lang]}</p>
        {sections.map(([heading, lines]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
          </section>
        ))}
        <p><b>{contact}</b> {CONTACT_EMAIL ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : '[…]'}</p>
      </article>
    </div>
  )
}
