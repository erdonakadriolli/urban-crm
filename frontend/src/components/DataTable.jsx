import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Inbox } from 'lucide-react'

export default function DataTable({
  columns,
  data = [],
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria, or create a new record.',
  emptyAction = null,
  sortBy,
  sortOrder,
  onSort,
  pagination,
  onPageChange,
  rowKey = 'id',
}) {
  const handleHeaderClick = (col) => {
    if (!col.sortable || !onSort) return
    const field = col.sortField || col.key
    if (sortBy === field) {
      onSort(field, sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      onSort(field, 'asc')
    }
  }

  const renderSortIcon = (col) => {
    if (!col.sortable) return null
    const field = col.sortField || col.key
    if (sortBy !== field) return <ArrowUpDown size={13} opacity={0.45} />
    return sortOrder === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
  }

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner" />
        <span>Loading records...</span>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">
          <Inbox size={22} />
        </div>
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
        {emptyAction}
      </div>
    )
  }

  const startItem = pagination ? (pagination.page - 1) * pagination.page_size + 1 : 1
  const endItem = pagination
    ? Math.min(pagination.total, pagination.page * pagination.page_size)
    : data.length

  return (
    <>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={col.sortable ? 'sortable' : ''}
                  onClick={() => handleHeaderClick(col)}
                  style={col.headerStyle}
                >
                  <span className="th-content">
                    {col.label}
                    {renderSortIcon(col)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row[rowKey]}>
                {columns.map((col) => (
                  <td key={col.key} style={col.cellStyle}>
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && pagination.total > 0 && (
        <div className="pagination">
          <span className="tabular">
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{pagination.total}</strong> records
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange && onPageChange(pagination.page - 1)}
            >
              <ChevronLeft size={14} />
              Prev
            </button>
            <span className="tabular" style={{ padding: '0 4px' }}>
              Page {pagination.page} of {pagination.total_pages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => onPageChange && onPageChange(pagination.page + 1)}
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
