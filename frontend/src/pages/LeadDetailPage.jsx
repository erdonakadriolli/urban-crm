import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Plus,
  Building2,
  User,
  Calendar,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import StatusBadge from '../components/StatusBadge'
import ConfirmationDialog from '../components/ConfirmationDialog'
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

export default function LeadDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { options } = useMetaOptions()
  const { isAdmin } = useAuth()
  const toast = useToast()

  const [lead, setLead] = useState(null)
  const [businesses, setBusinesses] = useState([])
  const [contacts, setContacts] = useState([])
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
      leadsApi.get(id),
      businessesApi.list({ page_size: 200, sort_by: 'name', sort_order: 'asc' }),
      contactsApi.list({ page_size: 200, sort_by: 'first_name', sort_order: 'asc' }),
      isAdmin ? usersApi.list().catch(() => []) : Promise.resolve([]),
    ])
      .then(([detail, bRes, cRes, uRes]) => {
        if (!active) return
        setLead(detail)
        setBusinesses(bRes.items)
        setContacts(cRes.items)
        setUsers(uRes)
        setError('')
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load lead details.'))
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
      await leadsApi.update(lead.id, payload)
      toast.success('Lead updated.')
      setEditOpen(false)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSaving(false)
    }
  }

  const handleStatusChange = async (newStatus) => {
    try {
      await leadsApi.update(lead.id, { status: newStatus })
      toast.success(`Lead status changed to ${newStatus}.`)
      loadData()
    } catch (err) {
      toast.error(extractApiError(err))
    }
  }

  const handleDelete = async () => {
    setSaving(true)
    try {
      await leadsApi.remove(lead.id)
      toast.success(`Deleted "${lead.title}".`)
      navigate('/leads')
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
        <span>Loading lead details...</span>
      </div>
    )
  }

  if (error || !lead) {
    return (
      <div>
        <Link to="/leads" className="btn btn-secondary btn-sm" style={{ marginBottom: 16 }}>
          <ArrowLeft size={14} />
          Back to Leads
        </Link>
        <div className="alert-banner error">
          <AlertCircle size={18} />
          <span>{error || 'Lead not found.'}</span>
        </div>
      </div>
    )
  }

  const statuses = options.lead_statuses?.length
    ? options.lead_statuses
    : ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost']

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <Link to="/leads" className="btn btn-ghost btn-sm" style={{ marginLeft: -10, marginBottom: 6 }}>
            <ArrowLeft size={14} />
            Back to Leads
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>{lead.title}</h1>
            <StatusBadge value={lead.status} />
            <StatusBadge value={lead.priority} dot={false} />
          </div>
          <p>
            Estimated value: <strong className="tabular">{formatCurrency(lead.estimated_value)}</strong> • Source: {lead.source}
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

      {/* Pipeline stage quick bar */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', marginRight: 6, textTransform: 'uppercase' }}>
            Pipeline Stage:
          </span>
          {statuses.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => handleStatusChange(st)}
              className={`btn btn-sm ${lead.status === st ? 'btn-primary' : 'btn-secondary'}`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="detail-grid">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Lead Information</div>
          </div>
          <div className="card-body">
            <div className="info-list">
              <div className="info-row">
                <span className="info-label">Lead ID</span>
                <span className="info-value tabular">#{lead.id}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Associated Business</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={14} color="#64748b" />
                  {lead.business ? (
                    <Link to={`/businesses/${lead.business.id}`} style={{ color: '#4f46e5', fontWeight: 500 }}>
                      {lead.business.name}
                    </Link>
                  ) : '—'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Associated Contact</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <User size={14} color="#64748b" />
                  {lead.contact ? (
                    <Link to={`/contacts/${lead.contact.id}`} style={{ color: '#4f46e5', fontWeight: 500 }}>
                      {lead.contact.first_name} {lead.contact.last_name}
                    </Link>
                  ) : 'No contact linked'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Assigned Employee</span>
                <span className="info-value">{lead.assigned_user?.full_name || 'Unassigned'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Estimated Value</span>
                <span className="info-value tabular" style={{ fontWeight: 700 }}>{formatCurrency(lead.estimated_value)}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Next Follow-up Date</span>
                <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} color="#64748b" />
                  {formatDate(lead.next_follow_up_date)}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Description</span>
                <span className="info-value" style={{ color: '#475569' }}>
                  {lead.description || 'No description provided.'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Created / Updated</span>
                <span className="info-value" style={{ fontSize: 12.5, color: '#64748b' }}>
                  Created {formatDate(lead.created_at)} • Updated {formatDateTime(lead.updated_at)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Activities & Follow-ups ({lead.activities.length})</div>
              <div className="card-subtitle">Communication history associated with this opportunity</div>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setActivityOpen(true)}>
              <Plus size={14} />
              Log Activity
            </button>
          </div>
          {lead.activities.length === 0 ? (
            <div className="empty-state">
              <p>No activities logged for this lead yet.</p>
            </div>
          ) : (
            <div className="mini-list">
              {lead.activities.map((a) => (
                <div key={a.id} className="mini-list-item">
                  <div className="mini-list-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <StatusBadge value={a.activity_type} dot={false} />
                      <span style={{ fontWeight: 600, color: '#0f172a' }}>{a.title}</span>
                    </div>
                    <div className="table-subtext" style={{ marginTop: 4 }}>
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
      </div>

      <LeadFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdate}
        lead={lead}
        businesses={businesses}
        contacts={contacts}
        users={users}
        options={options}
        saving={saving}
      />

      <ActivityFormModal
        isOpen={activityOpen}
        onClose={() => setActivityOpen(false)}
        onSubmit={handleAddActivity}
        businesses={businesses}
        contacts={contacts}
        leads={[lead]}
        users={users}
        defaultBusinessId={lead.business_id}
        defaultContactId={lead.contact_id || ''}
        defaultLeadId={lead.id}
        options={options}
        saving={saving}
      />

      <ConfirmationDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Lead"
        message={`Are you sure you want to delete "${lead.title}"?`}
      />
    </div>
  )
}
