import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, Menu, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import BrandLogo from '@/components/brand/BrandLogo'
import Breadcrumbs from '@/components/navigation/Breadcrumbs'
import { workspacePath } from '@/app/navigation'
import { useAuth } from '@/hooks/useAuth'

function userInitials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'EF'
}

export default function AppHeader({ roleConfig, user, pageLabel, onOpenNavigation }) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const profileMenuRef = useRef(null)
  const navigate = useNavigate()
  const { logout } = useAuth()

  useEffect(() => {
    if (!profileMenuOpen) return undefined
    function onPointerDown(event) {
      if (!profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false)
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false)
        document.activeElement?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [profileMenuOpen])

  async function handleLogout() {
    setProfileMenuOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  function openSettings() {
    setProfileMenuOpen(false)
    navigate(workspacePath(roleConfig.id, 'settings'))
  }

  const profileButton = (className, label, compact = false) => (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-expanded={profileMenuOpen}
      aria-controls="profile-actions-menu"
      onClick={() => setProfileMenuOpen((open) => !open)}
    >
      <span className="profile-preview__avatar" aria-hidden="true">{userInitials(user.name)}</span>
      {!compact && <span className="profile-preview__details">
          <span className="profile-preview__name">{user.name}</span>
          <span className="profile-preview__label">{roleConfig.label}</span>
        </span>}
    </button>
  )

  return (
    <header className="app-header">
      <div className="app-header__mobile-row">
        <Button
          className="app-header__menu-button"
          variant="outline"
          size="icon"
          onClick={onOpenNavigation}
          aria-label="Open navigation"
          aria-haspopup="dialog"
        >
          <Menu aria-hidden="true" />
        </Button>
        <BrandLogo to={workspacePath(roleConfig.id)} className="brand-logo-link--mobile" />
        {profileButton('app-header__mobile-profile', `Open profile menu for ${user.name}`, true)}
      </div>

      <div className="app-header__breadcrumb-row">
        <Breadcrumbs role={roleConfig.id} currentLabel={pageLabel} />
        <div className="app-header__workspace-controls">
          {profileButton('profile-preview profile-preview__trigger', `Open profile menu for ${user.name}`)}
          {profileMenuOpen && <div className="profile-actions-menu" id="profile-actions-menu" ref={profileMenuRef} aria-label="Profile options">
            <div className="profile-actions-menu__identity"><strong>{user.name}</strong><span>{user.email}</span></div>
            <button type="button" className="profile-actions-menu__item" onClick={openSettings}><Settings aria-hidden="true" size={17} />Settings</button>
            <button type="button" className="profile-actions-menu__item" onClick={handleLogout}><LogOut aria-hidden="true" size={17} />Log out</button>
          </div>}
        </div>
      </div>
    </header>
  )
}
