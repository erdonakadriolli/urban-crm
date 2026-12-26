import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, CheckCircle2, RotateCcw, AlertCircle, Circle } from 'lucide-react'
import DataTable from '../components/DataTable'
import SearchBar from '../components/SearchBar'
import FilterDropdown from '../components/FilterDropdown'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
import ActivityFormModal from '../components/forms/ActivityFormModal'
import {
  activitiesApi,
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
import { formatDateTime } from '../utils/formatters'

export default function ActivitiesPage() {
  const { options } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [items, setItems] = useState([])
  const [businesses, setBusinesses] = useState([])
  const [contacts, setContacts] = useState([])
  const [leads, setLeads] = useState([])
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 12, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search)
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [upcomingOnly, setUpcomingOnly] = useState(false)
  const [sortBy, setSortBy] = useState('due_date')
  const [sortOrder, setSortOrder] = useState('asc')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const fetchActivities = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      businessesApi.list({ page_size: 200, sort_by: 'name', sort_order: 'asc' }),
      contactsApi.list({ page_size: 200, sort_by: 'first_name', sort_order: 'asc' }),
      leadsApi.list({ page_size: 200, sort_by: 'title', sort_order: 'asc' }),
      isAdmin ? usersApi.list().catch(() => []) : Promise.resolve([]),
    ])
      .then(([bRes, cRes, lRes, uRes]) => {
        if (!active) return
        setBusinesses(bRes.items)
        setContacts(cRes.items)
        setLeads(lRes.items)
        setUsers(uRes)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAdmin])

  useEffect(() => {
    let active = true
    activitiesApi
      .list({
        search: debouncedSearch,
        activity_type: typeFilter || undefined,
        status: statusFilter || undefined,
        upcoming_only: upcomingOnly,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 12,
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
        if (active) setError(extractApiError(err, 'Failed to load activities.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [debouncedSearch, typeFilter, statusFilter, upcomingOnly, sortBy, sortOrder, page, reloadTick])

  const handleSubmit = async (payload) => {
    setSaving(true)
    try {
      if (editing) {
        await activitiesApi.update(editing.id, payload)
        toast.success(`Updated "${payload.title}".`)
      } else {
        await activitiesApi.create(payload)
        toast.success(`Logged activity "${payload.title}".`)
      }
      setModalOpen(false)
      setEditing(null)
      fetchActivities()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save activity.'))
    } finally {
      setSaving(false)
    }
  }

  const handleToggleComplete = async (act) => {
    const nextStatus = act.status === 'Completed' ? 'Pending' : 'Completed'
    try {
      await activitiesApi.update(act.id, { status: nextStatus })
      toast.success(`Marked "${act.title}" as ${nextStatus}.`)
      fetchActivities()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update activity status.'))
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await activitiesApi.remove(deleteTarget.id)
      toast.success(`Deleted "${deleteTarget.title}".`)
      setDeleteTarget(null)
      fetchActivities()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete activity.'))
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = Boolean(search || typeFilter || statusFilter || upcomingOnly)

  const columns = [
    {
      key: 'title',
      label: 'Activity',
      sortable: true,
      render: (row) => (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <StatusBadge value={row.activity_type} dot={false} />
            <span
              style={{
                fontWeight: 600,
                color: row.status === 'Completed' ? '#64748b' : '#0f172a',
                textDecoration: row.status === 'Completed' ? 'line-through' : 'none',
              }}
            >
              {row.title}
            </span>
          </div>
          {row.description && (
            <div className="table-subtext" style={{ maxWidth: 360 }}>
              {row.description}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'relations',
      label: 'Related Records',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12.5 }}>
          {row.business && (
            <Link to={`/businesses/${row.business.id}`} style={{ color: '#4f46e5', fontWeight: 500 }}>
              {row.business.name}
            </Link>
          )}
          {row.contact && (
            <Link to={`/contacts/${row.contact.id}`} style={{ color: '#475569' }}>
              {row.contact.first_name} {row.contact.last_name}
            </Link>
          )}
          {row.lead && (
            <Link to={`/leads/${row.lead.id}`} style={{ color: '#64748b' }}>
              Lead: {row.lead.title}
            </Link>
          )}
          {!row.business && !row.contact && !row.lead && <span>—</span>}
        </div>
      ),
    },
    {
      key: 'due_date',
      label: 'Due Date',
      sortable: true,
      render: (row) => <span className="tabular">{formatDateTime(row.due_date)}</span>,
    },
    {
      key: 'activity_date',
      label: 'Activity Date',
      sortable: true,
      render: (row) => <span className="tabular">{formatDateTime(row.activity_date)}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusBadge value={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="table-actions">
          <button
            type="button"
            className="btn-icon success"
            title={row.status === 'Completed' ? 'Reopen activity' : 'Mark as completed'}
            onClick={() => handleToggleComplete(row)}
          >
            {row.status === 'Completed' ? <Circle size={15} /> : <CheckCircle2 size={15} />}
          </button>
          <button
            type="button"
            className="btn-icon"
            title="Edit activity"
            onClick={() => {
              setEditing(row)
              setModalOpen(true)
            }}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="btn-icon danger"
            title="Delete activity"
            onClick={() => setDeleteTarget(row)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1>Activities</h1>
            <span className="count-pill tabular">{pagination.total} logged</span>
          </div>
          <p>Maintain communication history and manage upcoming follow-up tasks.</p>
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
            Log Activity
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
              placeholder="Search activities..."
            />
            <FilterDropdown
              label="Types"
              value={typeFilter}
              onChange={(val) => {
                setTypeFilter(val)
                setPage(1)
              }}
              options={options.activity_types}
            />
            <FilterDropdown
              label="Statuses"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val)
                setPage(1)
              }}
              options={options.activity_statuses}
            />
            <button
              type="button"
              className={`btn btn-sm ${upcomingOnly ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setUpcomingOnly((v) => !v)
                setPage(1)
              }}
            >
              Upcoming Only
            </button>
            {hasFilters && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearch('')
                  setTypeFilter('')
                  setStatusFilter('')
                  setUpcomingOnly(false)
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
          emptyTitle="No activities found"
          emptyDescription={
            hasFilters
              ? 'No activities match the current filters.'
              : 'Log your first call, email, meeting, or follow-up task.'
          }
        />
      </div>

      <ActivityFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSubmit={handleSubmit}
        activity={editing}
        businesses={businesses}
        contacts={contacts}
        leads={leads}
        users={users}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Activity"
        message={
          deleteTarget
            ? `Are you sure you want to delete activity "${deleteTarget.title}"?`
            : ''
        }
      />
    </div>
  )
}
