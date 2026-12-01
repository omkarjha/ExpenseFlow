import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import DataTable from '@/components/ui/DataTable'

describe('DataTable', () => {
  it('renders a labelled table and its empty state without inventing rows', () => {
    render(
      <DataTable
        caption="Expense activity"
        columns={[{ key: 'expense', label: 'Expense' }, { key: 'status', label: 'Status' }]}
        emptyTitle="No expense records yet"
        emptyDescription="Expense details will appear here when available."
      />,
    )

    expect(screen.getByRole('table', { name: 'Expense activity' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Expense' })).toBeInTheDocument()
    expect(screen.getByText('No expense records yet')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(2)
  })
})
