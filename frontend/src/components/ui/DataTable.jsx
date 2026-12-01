import EmptyState from '@/components/ui/EmptyState'

export default function DataTable({
  caption,
  columns,
  rows = [],
  emptyTitle,
  emptyDescription,
}) {
  return (
    <div className="data-table-frame">
      <table className="data-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col">{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => <td key={column.key}>{row[column.key]}</td>)}
            </tr>
          )) : (
            <tr>
              <td colSpan={columns.length}>
                <EmptyState title={emptyTitle} description={emptyDescription} compact />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
