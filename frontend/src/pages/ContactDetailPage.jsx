import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2, Mail, Phone, Building2, AlertCircle, Plus } from 'lucide-react'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
import ContactFormModal from '../components/forms/ContactFormModal'
import ActivityFormModal from '../components/forms/ActivityFormModal'
import {
  activitiesApi,
  businessesApi,
  contactsApi,
  extractApiError,
  usersApi,
} from '../services/api'
import useMetaOptions from '../hooks/useMetaOptions'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters'

export default function ContactDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { options } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [contact, setContact] = useState(null)
  const [businesses, setBusinesses] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const loadData = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      contactsApi.get(id),
      businessesApi.list({ page_size: 200, sort_by: 'name', sort_order: 'asc' }),
      isAdmin ? usersApi.list().catch(() => []) : Promise.resolve([]),
    ])
      .then(([detail, bizRes, userList]) => {
        if (!active) return
        setContact(detail)
        setBusinesses(bizRes.items)
        setUsers(userList)
        setError('')
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load contact profile.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, reloadTick, isAdmin])

  const handleUpdate = async (payload) => {
    setSaving(true)
    try {
      await contactsApi.update(contact.id, payload)
      toast.success('Contact updated.')
      setEditOpen(false)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setSaving(true)
    try {
      await contactsApi.remove(contact.id)
      toast.success(`Deleted "${contact.full_name}".`)
      navigate('/contacts')
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleAddActivity = async (payload) => {
    setSaving(true)
    try {
      await activitiesApi.create(payload)
      toast.success('Activity logged.')
      setActivityOpen(false)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner" />
        <span>Loading contact profile...</span>
      </div>
    )
  }

  if (error || !contact) {
    return (
      <div>
        <Link to="/contacts" className="btn btn-secondary btn-sm" style={{ marginBottom: 16 }}>
          <ArrowLeft size={14} />
          Back to Contacts
        </Link>
        <div className="alert-banner error">
          <AlertCircle size={18} />
          <span>{error || 'Contact not found.'}</span>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <Link to="/contacts" className="btn btn-ghost btn-sm" style={{ marginLeft: -10, marginBottom: 6 }}>
            <ArrowLeft size={14} />
            Back to Contacts
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1>{contact.full_name}</h1>
            <StatusBadge value={contact.contact_type} dot={false} />
          </div>
          <p>
            {contact.position || 'Contact'} {contact.business ? `at ${contact.business.name}` : ''} • Added {formatDate(contact.created_at)}
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setActivityOpen(true)}>
            <Plus size={15} />
            Log Activity
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setEditOpen(true)}>
            <Pencil size={15} />
            Edit
          </button>
          {isAdmin && (
            <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={15} />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="detail-grid">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Contact Details</div>
          </div>
          <div className="card-body">
            <div className="info-list">
              <div className="info-row">
                <span className="info-label">Contact ID</span>
                <span className="info-value tabular">#{contact.id}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Associated Business</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={14} color="#64748b" />
                  {contact.business ? (
                    <Link to={`/businesses/${contact.business.id}`} style={{ color: '#4f46e5', fontWeight: 500 }}>
                      {contact.business.name}
                    </Link>
                  ) : '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Position / Job Title</span>
                <span className="info-value">{contact.position || '—'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Email</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={14} color="#64748b" />
                  {contact.email ? <a href={`mailto:${contact.email}`} style={{ color: '#4f46e5' }}>{contact.email}</a> : '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Phone Number</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Phone size={14} color="#64748b" />
                  {contact.phone || '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Notes</span>
                <span className="info-value" style={{ color: '#475569' }}>{contact.notes || 'No notes recorded.'}</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <div className="card-title">Associated Leads ({contact.leads.length})</div>
            </div>
            {contact.leads.length === 0 ? (
              <div className="empty-state" style={{ padding: '28px 16px' }}>
                <p>No leads linked to this contact.</p>
              </div>
            ) : (
              <div className="mini-list">
                {contact.leads.map((l) => (
                  <div key={l.id} className="mini-list-item">
                    <div className="mini-list-main">
                      <Link to={`/leads/${l.id}`} className="table-primary-link">
                        {l.title}
                      </Link>
                      <div className="table-subtext">
                        {formatCurrency(l.estimated_value)} • {l.priority} priority
                      </div>
                    </div>
                    <StatusBadge value={l.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div className="card-title">Communication & Activities ({contact.activities.length})</div>
            </div>
            {contact.activities.length === 0 ? (
              <div className="empty-state" style={{ padding: '28px 16px' }}>
                <p>No activities logged with this contact yet.</p>
              </div>
            ) : (
              <div className="mini-list">
                {contact.activities.map((a) => (
                  <div key={a.id} className="mini-list-item">
                    <div className="mini-list-main">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <StatusBadge value={a.activity_type} dot={false} />
                        <span style={{ fontWeight: 600, color: '#0f172a' }}>{a.title}</span>
                      </div>
                      <div className="table-subtext" style={{ marginTop: 3 }}>
                        {a.description || 'No description'} • {formatDateTime(a.activity_date || a.created_at)}
                      </div>
                    </div>
                    <StatusBadge value={a.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ContactFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdate}
        contact={contact}
        businesses={businesses}
        options={options}
        saving={saving}
      />

      <ActivityFormModal
        isOpen={activityOpen}
        onClose={() => setActivityOpen(false)}
        onSubmit={handleAddActivity}
        businesses={businesses}
        contacts={[contact]}
        leads={contact.leads}
        users={users}
        defaultBusinessId={contact.business_id}
        defaultContactId={contact.id}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Contact"
        message={`Are you sure you want to delete "${contact.full_name}"?`}
      />
    </div>
  )
}
