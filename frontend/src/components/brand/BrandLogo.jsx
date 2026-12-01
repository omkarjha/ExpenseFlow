import { Link } from 'react-router-dom'
import expenseFlowLogo from '@/assets/expenseflow-logo.png'
import { cn } from '@/lib/utils'

export default function BrandLogo({ to = '/', className }) {
  return (
    <Link className={cn('brand-logo-link', className)} to={to} aria-label="ExpenseFlow overview">
      <span className="brand-logo-crop">
        <img
          className="brand-logo-image"
          src={expenseFlowLogo}
          alt="ExpenseFlow, since 2026"
          width="307"
          height="251"
        />
      </span>
    </Link>
  )
}
