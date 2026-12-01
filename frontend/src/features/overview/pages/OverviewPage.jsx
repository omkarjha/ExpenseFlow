import { useOutletContext } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import DataTable from '@/components/ui/DataTable'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { overviewContent } from '@/features/overview/overviewContent'

export default function OverviewPage() {
  const { roleConfig } = useOutletContext()
  const content = overviewContent[roleConfig.id]
  const SideIcon = content.sideIcon

  return (
    <PageContainer>
      <PageHeader
        eyebrow={roleConfig.workspaceName}
        title={roleConfig.overviewTitle}
        description={content.description}
      />

      <div className="overview-grid">
        <section className="overview-activity" aria-labelledby="activity-title">
          <div className="section-heading">
            <div>
              <h2 id="activity-title">{content.tableTitle}</h2>
              <p>{content.tableDescription}</p>
            </div>
            <Badge variant="outline">No live data</Badge>
          </div>
          <DataTable
            caption={content.tableTitle}
            columns={content.columns}
            emptyTitle={content.emptyTitle}
            emptyDescription={content.emptyDescription}
          />
        </section>

        <aside className="overview-context" aria-labelledby="context-title">
          <div className="overview-context__icon-wrap">
            <SideIcon aria-hidden="true" size={22} strokeWidth={1.8} />
          </div>
          <h2 id="context-title">{content.sideTitle}</h2>
          <p>{content.sideDescription}</p>
          <Badge variant="secondary">Workspace guide</Badge>
        </aside>
      </div>
    </PageContainer>
  )
}
