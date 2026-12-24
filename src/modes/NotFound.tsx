import { useI18n } from '../lib/i18n'
import { href } from '../lib/router'
import { NOT_FOUND_COPY } from '../seo/content'
import { MODES } from './meta'

/** Unknown address: GitHub Pages answers with 404.html (HTTP 404), which starts the app here. */
export default function NotFound() {
  const { L, lang } = useI18n()
  const copy = NOT_FOUND_COPY[lang]
  return (
    <div className="dd-container dd-container--narrow dd-notfound">
      <h1 className="dd-mode-head__title">{copy.h1}</h1>
      <p className="dd-muted">{copy.text}</p>
      <p className="dd-about__links">
        <a href={href('')}>{copy.home}</a>
        {MODES.map((m) => (
          <a key={m.id} href={href(m.id)}>
            {L(m.title)}
          </a>
        ))}
      </p>
    </div>
  )
}
