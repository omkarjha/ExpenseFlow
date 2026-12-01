import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { workspacePath } from '@/app/navigation'

export default function Breadcrumbs({ role, currentLabel }) {
  return (
    <nav aria-label="Breadcrumb" className="breadcrumbs">
      <ol>
        <li><Link to={workspacePath(role)}>Workspace</Link></li>
        <li aria-hidden="true"><ChevronRight size={15} /></li>
        <li aria-current="page">{currentLabel}</li>
      </ol>
    </nav>
  )
}
