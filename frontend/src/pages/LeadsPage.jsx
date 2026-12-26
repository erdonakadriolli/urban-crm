import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Eye, Pencil, Trash2, RotateCcw, AlertCircle } from 'lucide-react'
import DataTable from '../components/DataTable'
import SearchBar from '../components/SearchBar'
import FilterDropdown from '../components/FilterDropdown'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
import LeadFormModal from '../components/forms/LeadFormModal'
import {
  businessesApi,
  contactsApi,
  extractApiError,
  leadsApi,
  usersApi,
} from '../services/api'
import useDebounce from '../hooks/useDebounce'
import useMetaOptions from '../hooks/useMetaOptions'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate } from '../utils/formatters'

export default function LeadsPage() {
  const { options } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [items, setItems] = useState([])
  const [businesses, setBusinesses] = useState([])
  const [contacts, setContacts] = useState([])
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 10, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search)
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [businessFilter, setBusinessFilter] = useState('')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const fetchLeads = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      businessesApi.list({ page_size: 200, sort_by: 'name', sort_order: 'asc' }),
      contactsApi.list({ page_size: 200, sort_by: 'first_name', sort_order: 'asc' }),
      isAdmin ? usersApi.list().catch(() => []) : Promise.resolve([]),
    ])
      .then(([bRes, cRes, uRes]) => {
        if (!active) return
        setBusinesses(bRes.items)
        setContacts(cRes.items)
        setUsers(uRes)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAdmin])

  useEffect(() => {
    let active = true
    leadsApi
      .list({
        search: debouncedSearch,
        status: statusFilter || undefined,
        source: sourceFilter || undefined,
        priority: priorityFilter || undefined,
        business_id: businessFilter || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 10,
      })
      .then((res) => {
        if (!active) return
        setItems(res.items)
        setError('')
        setPagination({
          total: res.total,
          page: res.page,
          page_size: res.page_size,
          total_pages: res.total_pages,
        })
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load leads.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [debouncedSearch, statusFilter, sourceFilter, priorityFilter, businessFilter, sortBy, sortOrder, page, reloadTick])

  const handleSubmit = async (payload) => {
    setSaving(true)
    try {
      if (editing) {
        await leadsApi.update(editing.id, payload)
        toast.success(`Updated lead "${payload.title}".`)
      } else {
        await leadsApi.create(payload)
        toast.success(`Created lead "${payload.title}".`)
      }
      setModalOpen(false)
      setEditing(null)
      fetchLeads()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save lead.'))
    } finally {
      setSaving(false)
    }
  }

  const handleQuickStatusChange = async (lead, nextStatus) => {
    try {
      await leadsApi.update(lead.id, { status: nextStatus })
      toast.success(`Moved "${lead.title}" to ${nextStatus}.`)
      fetchLeads()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update lead status.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await leadsApi.remove(deleteTarget.id)
      toast.success(`Deleted lead "${deleteTarget.title}".`)
      setDeleteTarget(null)
      fetchLeads()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete lead.'))
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = Boolean(search || statusFilter || sourceFilter || priorityFilter || businessFilter)

  const columns = [
    {
      key: 'title',
      label: 'Lead Title',
      sortable: true,
      render: (row) => (
        <div>
          <Link to={`/leads/${row.id}`} className="table-primary-link">
            {row.title}
          </Link>
          <div className="table-subtext">
            {row.business ? (
              <Link to={`/businesses/${row.business.id}`} style={{ color: '#4f46e5' }}>
                {row.business.name}
              </Link>
            ) : '—'}
            {row.contact ? ` • ${row.contact.first_name} ${row.contact.last_name}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
          <StatusBadge value={row.status} />
          <select
            className="inline-select"
            aria-label={`Change status for ${row.title}`}
            value={row.status}
            onChange={(e) => handleQuickStatusChange(row, e.target.value)}
            style={{ fontSize: 11, padding: '2px 6px', color: '#475569' }}
          >
            {(options.lead_statuses?.length ? options.lead_statuses : ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost']).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      sortable: true,
      render: (row) => <StatusBadge value={row.priority} dot={false} />,
    },
    {
      key: 'source',
      label: 'Source',
      sortable: true,
    },
    {
      key: 'estimated_value',
      label: 'Est. Value',
      sortable: true,
      render: (row) => <span className="tabular" style={{ fontWeight: 600, color: '#0f172a' }}>{formatCurrency(row.estimated_value)}</span>,
    },
    {
      key: 'assigned',
      label: 'Owner',
      render: (row) => row.assigned_user?.full_name || 'Unassigned',
    },
    {
      key: 'next_follow_up_date',
      label: 'Follow-up',
      sortable: true,
      render: (row) => <span className="tabular">{formatDate(row.next_follow_up_date)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="table-actions">
          <Link to={`/leads/${row.id}`} className="btn-icon" title="View lead details">
            <Eye size={15} />
          </Link>
          <button
            type="button"
            className="btn-icon"
            title="Edit lead"
            onClick={() => {
              setEditing(row)
              setModalOpen(true)
            }}
          >
            <Pencil size={15} />
          </button>
          {isAdmin && (
            <button
              type="button"
              className="btn-icon danger"
              title="Delete lead"
              onClick={() => setDeleteTarget(row)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1>Leads</h1>
            <span className="count-pill tabular">{pagination.total} opportunities</span>
          </div>
          <p>Track potential clients through every pipeline stage from discovery to conversion.</p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
          >
            <Plus size={16} />
            New Lead
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner error">
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val)
                setPage(1)
              }}
              placeholder="Search by title or business..."
            />
            <FilterDropdown
              label="Statuses"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val)
                setPage(1)
              }}
              options={options.lead_statuses}
            />
            <FilterDropdown
              label="Sources"
              value={sourceFilter}
              onChange={(val) => {
                setSourceFilter(val)
                setPage(1)
              }}
              options={options.lead_sources}
            />
            <FilterDropdown
              label="Priorities"
              value={priorityFilter}
              onChange={(val) => {
                setPriorityFilter(val)
                setPage(1)
              }}
              options={options.lead_priorities}
            />
            <FilterDropdown
              label="Businesses"
              value={businessFilter}
              onChange={(val) => {
                setBusinessFilter(val)
                setPage(1)
              }}
              options={businesses.map((b) => ({ value: String(b.id), label: b.name }))}
            />
            {hasFilters && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('')
                  setSourceFilter('')
                  setPriorityFilter('')
                  setBusinessFilter('')
                  setPage(1)
                }}
              >
                <RotateCcw size={13} />
                Reset
              </button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={(field, order) => {
            setSortBy(field)
            setSortOrder(order)
            setPage(1)
          }}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No leads found"
          emptyDescription={
            hasFilters
              ? 'No leads match your current filter selection.'
              : 'Create your first lead to begin tracking client opportunities.'
          }
        />
      </div>

      <LeadFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSubmit={handleSubmit}
        lead={editing}
        businesses={businesses}
        contacts={contacts}
        users={users}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Lead"
        message={
          deleteTarget
            ? `Are you sure you want to delete lead "${deleteTarget.title}"? Associated activities will remain logged without the lead reference.`
            : ''
        }
      />
    </div>
  )
}
