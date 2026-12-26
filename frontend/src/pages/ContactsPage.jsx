import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Eye, Pencil, Trash2, RotateCcw, AlertCircle } from 'lucide-react'
import DataTable from '../components/DataTable'
import SearchBar from '../components/SearchBar'
import FilterDropdown from '../components/FilterDropdown'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
import ContactFormModal from '../components/forms/ContactFormModal'
import { businessesApi, contactsApi, extractApiError } from '../services/api'
import useDebounce from '../hooks/useDebounce'
import useMetaOptions from '../hooks/useMetaOptions'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatDate } from '../utils/formatters'

export default function ContactsPage() {
  const { options } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [items, setItems] = useState([])
  const [businesses, setBusinesses] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 10, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search)
  const [businessFilter, setBusinessFilter] = useState('')
  const [contactType, setContactType] = useState('')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const fetchContacts = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    businessesApi
      .list({ page_size: 200, sort_by: 'name', sort_order: 'asc' })
      .then((res) => {
        if (active) setBusinesses(res.items)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    contactsApi
      .list({
        search: debouncedSearch,
        business_id: businessFilter || undefined,
        contact_type: contactType || undefined,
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
        if (active) setError(extractApiError(err, 'Failed to load contacts.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [debouncedSearch, businessFilter, contactType, sortBy, sortOrder, page, reloadTick])

  const handleSubmit = async (payload) => {
    setSaving(true)
    try {
      if (editing) {
        await contactsApi.update(editing.id, payload)
        toast.success(`Updated "${payload.first_name} ${payload.last_name}".`)
      } else {
        await contactsApi.create(payload)
        toast.success(`Added "${payload.first_name} ${payload.last_name}".`)
      }
      setModalOpen(false)
      setEditing(null)
      fetchContacts()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save contact.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await contactsApi.remove(deleteTarget.id)
      toast.success(`Deleted "${deleteTarget.full_name}".`)
      setDeleteTarget(null)
      fetchContacts()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete contact.'))
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = Boolean(search || businessFilter || contactType)

  const columns = [
    {
      key: 'first_name',
      label: 'Contact Name',
      sortable: true,
      render: (row) => (
        <div>
          <Link to={`/contacts/${row.id}`} className="table-primary-link">
            {row.full_name}
          </Link>
          <div className="table-subtext">{row.position || 'No title'}</div>
        </div>
      ),
    },
    {
      key: 'business',
      label: 'Associated Business',
      render: (row) =>
        row.business ? (
          <Link to={`/businesses/${row.business.id}`} style={{ color: '#4f46e5', fontWeight: 500 }}>
            {row.business.name}
          </Link>
        ) : (
          '—'
        ),
    },
    {
      key: 'email',
      label: 'Email',
      sortable: true,
      render: (row) => (row.email ? <a href={`mailto:${row.email}`}>{row.email}</a> : '—'),
    },
    { key: 'phone', label: 'Phone' },
    {
      key: 'contact_type',
      label: 'Type',
      sortable: true,
      render: (row) => <StatusBadge value={row.contact_type} dot={false} />,
    },
    {
      key: 'created_at',
      label: 'Created',
      sortable: true,
      render: (row) => <span className="tabular">{formatDate(row.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="table-actions">
          <Link to={`/contacts/${row.id}`} className="btn-icon" title="View profile">
            <Eye size={15} />
          </Link>
          <button
            type="button"
            className="btn-icon"
            title="Edit contact"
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
              title="Delete contact"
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
            <h1>Contacts</h1>
            <span className="count-pill tabular">{pagination.total} total</span>
          </div>
          <p>Directory of decision makers and team contacts linked to registered businesses.</p>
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
            Add Contact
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
              placeholder="Search by name, email, or phone..."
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
            <FilterDropdown
              label="Types"
              value={contactType}
              onChange={(val) => {
                setContactType(val)
                setPage(1)
              }}
              options={options.contact_types}
            />
            {hasFilters && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearch('')
                  setBusinessFilter('')
                  setContactType('')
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
          emptyTitle="No contacts found"
          emptyDescription={
            hasFilters
              ? 'No contacts match your current filters.'
              : 'Add your first contact to start tracking individual relationships.'
          }
        />
      </div>

      <ContactFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSubmit={handleSubmit}
        contact={editing}
        businesses={businesses}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Contact"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.full_name}"? Linked leads and activities will be retained without this contact reference.`
            : ''
        }
      />
    </div>
  )
}
