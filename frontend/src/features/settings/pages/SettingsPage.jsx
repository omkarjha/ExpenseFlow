import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useAuthState } from '@/hooks/useAuth'
import './settings-page.css'

export default function SettingsPage() {
  const { user } = useAuthState()

  return (
    <PageContainer className="settings-page">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Manage your ExpenseFlow account preferences."
      />
      <section className="settings-profile" aria-labelledby="settings-profile-title">
        <div className="settings-profile__heading">
          <div>
            <h2 id="settings-profile-title">Profile</h2>
            <p>Your account details and profile editing option.</p>
          </div>
          <Button type="button" variant="outline" disabled aria-describedby="profile-edit-status">
            Edit profile
          </Button>
        </div>
        <dl className="settings-profile__details">
          <div><dt>Name</dt><dd>{user?.name || '—'}</dd></div>
          <div><dt>Email</dt><dd>{user?.email || '—'}</dd></div>
          <div><dt>Role</dt><dd>{user?.role || '—'}</dd></div>
        </dl>
        <p className="settings-profile__note" id="profile-edit-status" role="note">
          Profile editing is not available yet because the backend does not provide a self-service profile update endpoint.
        </p>
      </section>
    </PageContainer>
  )
}
