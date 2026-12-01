import { useOutletContext } from 'react-router-dom'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import EmptyState from '@/components/ui/EmptyState'

export default function WorkspaceSectionPage() {
  const { roleConfig, currentPage } = useOutletContext()
  const Icon = currentPage.icon

  return (
    <PageContainer>
      <PageHeader
        eyebrow={roleConfig.workspaceName}
        title={currentPage.label}
        description={`${currentPage.label} is part of this workspace.`}
      />
      <section className="section-placeholder" aria-label={`${currentPage.label} workspace status`}>
        <EmptyState
          icon={Icon}
          title="This workspace is ready for live data"
          description="This phase establishes navigation and page structure. Expense and approval actions are not connected yet."
        />
      </section>
    </PageContainer>
  )
}
