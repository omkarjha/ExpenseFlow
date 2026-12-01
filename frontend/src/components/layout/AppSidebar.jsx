import { DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import NavigationItem from '@/components/navigation/NavigationItem'
import { X } from 'lucide-react'

export default function AppSidebar({ roleConfig, mobile = false, onNavigate }) {
  return (
    <aside className={`app-sidebar${mobile ? ' app-sidebar--mobile' : ''}`}>
      {mobile && (
        <div className="app-sidebar__mobile-head">
          <span>Navigation</span>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close navigation">
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
      )}

      <div className="app-sidebar__workspace">
        <span className="app-sidebar__workspace-label">Workspace</span>
        <span className="app-sidebar__role-name">{roleConfig.label}</span>
      </div>

      <nav aria-label={`${roleConfig.label} navigation`} className="app-sidebar__navigation">
        {roleConfig.navigation.map((item) => (
          <NavigationItem
            key={item.id}
            item={item}
            role={roleConfig.id}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <footer className="app-sidebar__footer">
        <p>Employee expense and reimbursement management</p>
      </footer>
    </aside>
  )
}
