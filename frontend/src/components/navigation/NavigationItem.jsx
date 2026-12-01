import { NavLink } from 'react-router-dom'
import { workspacePath } from '@/app/navigation'

export default function NavigationItem({ item, role, onNavigate }) {
  const Icon = item.icon

  return (
    <NavLink
      className={({ isActive }) => `navigation-item${isActive ? ' navigation-item--active' : ''}`}
      to={workspacePath(role, item.id)}
      end
      onClick={onNavigate}
    >
      <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
      <span>{item.label}</span>
    </NavLink>
  )
}
