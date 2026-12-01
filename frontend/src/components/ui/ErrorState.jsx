import { Link } from 'react-router-dom'

export default function ErrorState({ title, description, actionHref, actionLabel }) {
  return (
    <section className="message-state message-state--error" role="alert">
      <p className="message-state__eyebrow">Unable to open this page</p>
      <h2>{title}</h2>
      <p>{description}</p>
      {actionHref && <Link className="text-link" to={actionHref}>{actionLabel}</Link>}
    </section>
  )
}
