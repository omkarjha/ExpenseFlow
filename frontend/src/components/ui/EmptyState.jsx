import { Inbox } from 'lucide-react'

export default function EmptyState({ title, description, icon: Icon = Inbox, compact = false }) {
  return (
    <div className={`empty-state${compact ? ' empty-state--compact' : ''}`}>
      <Icon className="empty-state__icon" aria-hidden="true" size={24} strokeWidth={1.7} />
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  )
}
