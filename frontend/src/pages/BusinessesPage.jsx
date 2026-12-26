import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Eye, Pencil, Trash2, RotateCcw, AlertCircle } from 'lucide-react'
import DataTable from '../components/DataTable'
import SearchBar from '../components/SearchBar'
import FilterDropdown from '../components/FilterDropdown'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
import BusinessFormModal from '../components/forms/BusinessFormModal'
import { businessesApi, extractApiError } from '../services/api'
import useDebounce from '../hooks/useDebounce'
import useMetaOptions from '../hooks/useMetaOptions'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatDate } from '../utils/formatters'

export default function BusinessesPage() {
  const { options, refresh: refreshMeta } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, page_size: 10, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search)
  const [municipality, setMunicipality] = useState('')
  const [sector, setSector] = useState('')
  const [size, setSize] = useState('')
  const [status, setStatus] = useState('')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const fetchBusinesses = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    businessesApi
      .list({
        search: debouncedSearch,
        municipality,
        sector,
        size,
        status,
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
        if (active) setError(extractApiError(err, 'Failed to load businesses.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [debouncedSearch, municipality, sector, size, status, sortBy, sortOrder, page, reloadTick])

  const resetFilters = () => {
    setSearch('')
    setMunicipality('')
    setSector('')
    setSize('')
    setStatus('')
    setPage(1)
  }

  const handleSort = (field, order) => {
    setSortBy(field)
    setSortOrder(order)
    setPage(1)
  }

  const handleSubmit = async (formData) => {
    setSaving(true)
    try {
      if (editing) {
        await businessesApi.update(editing.id, formData)
        toast.success(`Updated "${formData.name}" successfully.`)
      } else {
        await businessesApi.create(formData)
        toast.success(`Created "${formData.name}" successfully.`)
      }
      setModalOpen(false)
      setEditing(null)
      refreshMeta()
      fetchBusinesses()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save business.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await businessesApi.remove(deleteTarget.id)
      toast.success(`Deleted "${deleteTarget.name}".`)
      setDeleteTarget(null)
      fetchBusinesses()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete business.'))
    } finally {
      setDeleting(false)
    }
  }

  const hasFilters = Boolean(search || municipality || sector || size || status)

  const columns = [
    {
      key: 'name',
      label: 'Business Name',
      sortable: true,
      render: (row) => (
        <div>
          <Link to={`/businesses/${row.id}`} className="table-primary-link">
            {row.name}
          </Link>
          <div className="table-subtext">
            {row.registration_number || 'No reg. #'} {row.email ? `• ${row.email}` : ''}
          </div>
        </div>
      ),
    },
    { key: 'sector', label: 'Sector', sortable: true },
    { key: 'size', label: 'Size', sortable: true },
    { key: 'municipality', label: 'Municipality', sortable: true },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusBadge value={row.status} />,
    },
    {
      key: 'links',
      label: 'Relations',
      render: (row) => (
        <span className="tabular" style={{ fontSize: 12.5, color: '#64748b' }}>
          {row.contacts_count} contacts • {row.leads_count} leads
        </span>
      ),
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
          <Link to={`/businesses/${row.id}`} className="btn-icon" title="View profile">
            <Eye size={15} />
          </Link>
          <button
            type="button"
            className="btn-icon"
            title="Edit business"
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
              title="Delete business"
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
            <h1>Businesses</h1>
            <span className="count-pill tabular">{pagination.total} registered</span>
          </div>
          <p>Central registry of client companies, prospects, and partner organizations.</p>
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
            Add Business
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
              placeholder="Search businesses by name..."
            />
            <FilterDropdown
              label="Municipalities"
              value={municipality}
              onChange={(val) => {
                setMunicipality(val)
                setPage(1)
              }}
              options={options.municipalities}
            />
            <FilterDropdown
              label="Sectors"
              value={sector}
              onChange={(val) => {
                setSector(val)
                setPage(1)
              }}
              options={options.sectors}
            />
            <FilterDropdown
              label="Sizes"
              value={size}
              onChange={(val) => {
                setSize(val)
                setPage(1)
              }}
              options={options.business_sizes}
            />
            <FilterDropdown
              label="Statuses"
              value={status}
              onChange={(val) => {
                setStatus(val)
                setPage(1)
              }}
              options={options.business_statuses}
            />
            {hasFilters && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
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
          onSort={handleSort}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No businesses found"
          emptyDescription={
            hasFilters
              ? 'No businesses match the current search or filter combination.'
              : 'Get started by registering your first business.'
          }
          emptyAction={
            !hasFilters && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditing(null)
                  setModalOpen(true)
                }}
              >
                <Plus size={14} />
                Add Business
              </button>
            )
          }
        />
      </div>

      <BusinessFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSubmit={handleSubmit}
        business={editing}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Business"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? All contacts and leads belonging to this business will also be removed.`
            : ''
        }
      />
    </div>
  )
}
