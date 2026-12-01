export default function RoleUnavailablePage() {
  return (
    <main className="auth-route-loading">
      <section aria-labelledby="role-unavailable-title">
        <h1 id="role-unavailable-title">Workspace unavailable</h1>
        <p>This account does not have a recognized ExpenseFlow workspace. Contact your administrator.</p>
      </section>
    </main>
  )
}
