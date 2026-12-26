import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Plus,
  Mail,
  Phone,
  Globe,
  MapPin,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
import BusinessFormModal from '../components/forms/BusinessFormModal'
import ContactFormModal from '../components/forms/ContactFormModal'
import LeadFormModal from '../components/forms/LeadFormModal'
import ActivityFormModal from '../components/forms/ActivityFormModal'
import {
  activitiesApi,
  businessesApi,
  contactsApi,
  extractApiError,
  leadsApi,
  usersApi,
} from '../services/api'
import useMetaOptions from '../hooks/useMetaOptions'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters'

export default function BusinessDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { options, refresh: refreshMeta } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [business, setBusiness] = useState(null)
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('contacts')

  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [contactModalOpen, setContactModalOpen] = useState(false)
  const [leadModalOpen, setLeadModalOpen] = useState(false)
  const [activityModalOpen, setActivityModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const loadData = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      businessesApi.get(id),
      isAdmin ? usersApi.list().catch(() => []) : Promise.resolve([]),
    ])
      .then(([detail, userList]) => {
        if (!active) return
        setBusiness(detail)
        setUsers(userList)
        setError('')
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load business profile.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, reloadTick, isAdmin])

  const handleUpdateBusiness = async (formData) => {
    setSaving(true)
    try {
      await businessesApi.update(business.id, formData)
      toast.success('Business profile updated.')
      setEditOpen(false)
      refreshMeta()
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteBusiness = async () => {
    setSaving(true)
    try {
      await businessesApi.remove(business.id)
      toast.success(`Deleted "${business.name}".`)
      navigate('/businesses')
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleCreateContact = async (payload) => {
    setSaving(true)
    try {
      await contactsApi.create(payload)
      toast.success('Contact added to business.')
      setContactModalOpen(false)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleCreateLead = async (payload) => {
    setSaving(true)
    try {
      await leadsApi.create(payload)
      toast.success('Lead created for business.')
      setLeadModalOpen(false)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleCreateActivity = async (payload) => {
    setSaving(true)
    try {
      await activitiesApi.create(payload)
      toast.success('Activity logged.')
      setActivityModalOpen(false)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleCompleteActivity = async (act) => {
    try {
      await activitiesApi.update(act.id, { status: 'Completed' })
      toast.success(`Marked "${act.title}" as completed.`)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner" />
        <span>Loading business profile...</span>
      </div>
    )
  }

  if (error || !business) {
    return (
      <div>
        <Link to="/businesses" className="btn btn-secondary btn-sm" style={{ marginBottom: 16 }}>
          <ArrowLeft size={14} />
          Back to Businesses
        </Link>
        <div className="alert-banner error">
          <AlertCircle size={18} />
          <span>{error || 'Business not found.'}</span>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <Link to="/businesses" className="btn btn-ghost btn-sm" style={{ marginLeft: -10, marginBottom: 6 }}>
            <ArrowLeft size={14} />
            Back to Businesses
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1>{business.name}</h1>
            <StatusBadge value={business.status} />
          </div>
          <p>
            {business.sector} {business.municipality ? `• ${business.municipality}` : ''} • Created {formatDate(business.created_at)}
          </p>
        </div>
        <div className="page-header-actions">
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
            <div className="card-title">Business Information</div>
          </div>
          <div className="card-body">
            <div className="info-list">
              <div className="info-row">
                <span className="info-label">Business ID</span>
                <span className="info-value tabular">#{business.id}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Registration Number</span>
                <span className="info-value">{business.registration_number || '—'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Industry / Sector</span>
                <span className="info-value">{business.sector}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Business Size</span>
                <span className="info-value">{business.size || '—'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Municipality</span>
                <span className="info-value">{business.municipality || '—'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Address</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={14} color="#64748b" />
                  {business.address || '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Email</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={14} color="#64748b" />
                  {business.email ? <a href={`mailto:${business.email}`} style={{ color: '#4f46e5' }}>{business.email}</a> : '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Phone</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Phone size={14} color="#64748b" />
                  {business.phone || '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Website</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Globe size={14} color="#64748b" />
                  {business.website ? (
                    <a href={business.website} target="_blank" rel="noreferrer" style={{ color: '#4f46e5' }}>
                      {business.website}
                    </a>
                  ) : '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Description</span>
                <span className="info-value" style={{ color: '#475569' }}>
                  {business.description || 'No description provided.'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Last Updated</span>
                <span className="info-value">{formatDateTime(business.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'contacts' ? 'active' : ''}`}
              onClick={() => setActiveTab('contacts')}
            >
              Contacts ({business.contacts.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'leads' ? 'active' : ''}`}
              onClick={() => setActiveTab('leads')}
            >
              Leads ({business.leads.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'activities' ? 'active' : ''}`}
              onClick={() => setActiveTab('activities')}
            >
              Activities ({business.activities.length})
            </button>
          </div>

          {activeTab === 'contacts' && (
            <div>
              <div className="card-header" style={{ borderBottom: '1px solid #f1f5f9' }}>
                <span className="card-subtitle">Individuals associated with {business.name}</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setContactModalOpen(true)}>
                  <Plus size={14} />
                  Add Contact
                </button>
              </div>
              {business.contacts.length === 0 ? (
                <div className="empty-state">
                  <p>No contacts linked to this business yet.</p>
                </div>
              ) : (
                <div className="mini-list">
                  {business.contacts.map((c) => (
                    <div key={c.id} className="mini-list-item">
                      <div className="mini-list-main">
                        <Link to={`/contacts/${c.id}`} className="table-primary-link">
                          {c.first_name} {c.last_name}
                        </Link>
                        <div className="table-subtext">
                          {c.position || 'No position'} {c.email ? `• ${c.email}` : ''} {c.phone ? `• ${c.phone}` : ''}
                        </div>
                      </div>
                      <StatusBadge value={c.contact_type} dot={false} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'leads' && (
            <div>
              <div className="card-header" style={{ borderBottom: '1px solid #f1f5f9' }}>
                <span className="card-subtitle">Opportunities connected to {business.name}</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setLeadModalOpen(true)}>
                  <Plus size={14} />
                  Add Lead
                </button>
              </div>
              {business.leads.length === 0 ? (
                <div className="empty-state">
                  <p>No leads created for this business yet.</p>
                </div>
              ) : (
                <div className="mini-list">
                  {business.leads.map((l) => (
                    <div key={l.id} className="mini-list-item">
                      <div className="mini-list-main">
                        <Link to={`/leads/${l.id}`} className="table-primary-link">
                          {l.title}
                        </Link>
                        <div className="table-subtext">
                          {formatCurrency(l.estimated_value)} • Source: {l.source} • Priority: {l.priority}
                        </div>
                      </div>
                      <StatusBadge value={l.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'activities' && (
            <div>
              <div className="card-header" style={{ borderBottom: '1px solid #f1f5f9' }}>
                <span className="card-subtitle">Communication & follow-up log</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setActivityModalOpen(true)}>
                  <Plus size={14} />
                  Log Activity
                </button>
              </div>
              {business.activities.length === 0 ? (
                <div className="empty-state">
                  <p>No activities logged for this business yet.</p>
                </div>
              ) : (
                <div className="mini-list">
                  {business.activities.map((a) => (
                    <div key={a.id} className="mini-list-item">
                      <div className="mini-list-main">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <StatusBadge value={a.activity_type} dot={false} />
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{a.title}</span>
                        </div>
                        <div className="table-subtext" style={{ marginTop: 3 }}>
                          {a.description || 'No description'}
                          {a.due_date ? ` • Due ${formatDateTime(a.due_date)}` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <StatusBadge value={a.status} />
                        {a.status === 'Pending' && (
                          <button
                            type="button"
                            className="btn-icon success"
                            title="Mark completed"
                            onClick={() => handleCompleteActivity(a)}
                          >
                            <CheckCircle2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <BusinessFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdateBusiness}
        business={business}
        options={options}
        saving={saving}
      />

      <ContactFormModal
        isOpen={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        onSubmit={handleCreateContact}
        businesses={[business]}
        defaultBusinessId={business.id}
        options={options}
        saving={saving}
      />

      <LeadFormModal
        isOpen={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        onSubmit={handleCreateLead}
        businesses={[business]}
        contacts={business.contacts}
        users={users}
        defaultBusinessId={business.id}
        options={options}
        saving={saving}
      />

      <ActivityFormModal
        isOpen={activityModalOpen}
        onClose={() => setActivityModalOpen(false)}
        onSubmit={handleCreateActivity}
        businesses={[business]}
        contacts={business.contacts}
        leads={business.leads}
        users={users}
        defaultBusinessId={business.id}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteBusiness}
        loading={saving}
        title="Delete Business"
        message={`Deleting "${business.name}" will permanently remove it along with its ${business.contacts.length} contact(s) and ${business.leads.length} lead(s). Continue?`}
      />
    </div>
  )
}
