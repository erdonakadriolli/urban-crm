import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2, CheckCircle2, AlertCircle, Shield, Layers, Database } from 'lucide-react'
import StatusBadge from '../components/StatusBadge'
import Modal from '../components/Modal'
import FormInput from '../components/FormInput'
import ConfirmationDialog from '../components/ConfirmationDialog'
import { extractApiError, healthApi, usersApi } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatDate, validateEmail } from '../utils/formatters'

const FUTURE_MODULES = [
  'AI Automation & Business Categorization',
  'Automatic Grant Matching & Application Tracking',
  'Client Portal & Partner Portal',
  'WhatsApp, Viber, SMS & Social Integrations',
  'Automated Marketing Campaigns',
  'Subscriptions, Payments & Financial Reporting',
]

export default function SettingsPage() {
  const { authRequired, registrationEnabled, isAdmin, user: currentUser } = useAuth()
  const toast = useToast()

  const [health, setHealth] = useState(null)
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'employee',
    job_title: '',
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reloadTick, setReloadTick] = useState(0)

  const loadSettings = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    const usersPromise = isAdmin
      ? usersApi.listAdmin().catch(() => [])
      : Promise.resolve([])
    Promise.all([
      healthApi.check().catch((err) => ({ status: 'offline', database: 'disconnected', detail: extractApiError(err) })),
      usersPromise,
    ])
      .then(([hRes, uRes]) => {
        if (!active) return
        setHealth(hRes)
        setUsers(uRes)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick, isAdmin])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const handleCreateUser = async (e) => {
    e.preventDefault()
    const next = {}
    if (!form.full_name.trim()) next.full_name = 'Full name is required.'
    if (!form.email.trim() || !validateEmail(form.email)) next.email = 'Valid email is required.'
    if (!form.password || form.password.length < 8) next.password = 'Password must be at least 8 characters.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await usersApi.create(form)
      toast.success(`Created team account for "${form.full_name}".`)
      setModalOpen(false)
      setForm({ full_name: '', email: '', password: '', role: 'employee', job_title: '' })
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not create user.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await usersApi.remove(deleteTarget.id)
      toast.success(`Removed "${deleteTarget.full_name}".`)
      setDeleteTarget(null)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete user.'))
    } finally {
      setDeleting(false)
    }
  }

  const isHealthy = health?.status === 'healthy'

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <h1>Settings</h1>
          <p>System health, team member accounts, security configuration, and module roadmap.</p>
        </div>
      </div>

      <div className="dashboard-charts-grid">
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Database size={17} color="#4f46e5" />
              <div className="card-title">System & Database Status</div>
            </div>
            {health && (
              <span className={`badge ${isHealthy ? 'badge-green' : 'badge-red'}`}>
                {isHealthy ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                {isHealthy ? 'Connected' : 'Unavailable'}
              </span>
            )}
          </div>
          <div className="card-body">
            <div className="info-list">
              <div className="info-row">
                <span className="info-label">Backend API</span>
                <span className="info-value">FastAPI REST API (`/docs` for Swagger UI)</span>
              </div>
              <div className="info-row">
                <span className="info-label">Database Connection</span>
                <span className="info-value">
                  {loading ? 'Checking...' : health?.database === 'connected' ? 'PostgreSQL / SQLAlchemy connected' : health?.detail || 'Disconnected'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">API Version</span>
                <span className="info-value">Urban CRM MVP v1.0.0</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={17} color="#4f46e5" />
              <div className="card-title">Authentication Architecture</div>
            </div>
          </div>
          <div className="card-body">
            <div className="info-list">
              <div className="info-row">
                <span className="info-label">Enforcement Mode</span>
                <span className="info-value">
                  {authRequired ? 'JWT Required (AUTH_REQUIRED=true)' : 'Open Dev Mode (AUTH_REQUIRED=false)'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Public Registration</span>
                <span className="info-value">
                  {registrationEnabled ? 'Enabled (default role: employee)' : 'Disabled (admin-only)'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Password Storage</span>
                <span className="info-value">Salted bcrypt hashing — plaintext passwords are never stored.</span>
              </div>
              <div className="info-row">
                <span className="info-label">Token Strategy</span>
                <span className="info-value">Stateless JWT Bearer tokens ready for production RBAC.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Team Users{isAdmin ? ` (${users.length})` : ''}</div>
            <div className="card-subtitle">System users who can be assigned leads and activities</div>
          </div>
          {isAdmin && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
              <Plus size={14} />
              Add User
            </button>
          )}
        </div>
        {!isAdmin ? (
          <div className="empty-state" style={{ padding: '28px 16px' }}>
            <p>User account management requires Administrator privileges.</p>
          </div>
        ) : users.length === 0 ? (
          <div className="empty-state" style={{ padding: '28px 16px' }}>
            <p>No users configured yet. Run `python seed.py` or add a team member.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Job Title</th>
                  <th>Role</th>
                  <th>Joined</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600, color: '#0f172a' }}>{u.full_name}</td>
                    <td>{u.email}</td>
                    <td>{u.job_title || '—'}</td>
                    <td><StatusBadge value={u.role} dot={false} /></td>
                    <td className="tabular">{formatDate(u.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-icon danger"
                        title={currentUser?.id === u.id ? 'Cannot delete your own account' : 'Delete user'}
                        disabled={currentUser?.id === u.id}
                        onClick={() => setDeleteTarget(u)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={17} color="#4f46e5" />
            <div>
              <div className="card-title">Future Development Roadmap</div>
              <div className="card-subtitle">Modular architecture prepared for upcoming phases (not active in MVP)</div>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {FUTURE_MODULES.map((mod) => (
              <div
                key={mod}
                style={{
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px dashed #cbd5e1',
                  background: '#f8fafc',
                  color: '#475569',
                  fontSize: 13,
                }}
              >
                {mod}
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Team User"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="user-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create User'}
            </button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleCreateUser} noValidate>
          <div className="form-grid">
            <FormInput
              label="Full Name"
              name="full_name"
              value={form.full_name}
              onChange={handleChange}
              required
              error={errors.full_name}
              placeholder="e.g. Jordan Lee"
            />
            <FormInput
              label="Job Title"
              name="job_title"
              value={form.job_title}
              onChange={handleChange}
              placeholder="e.g. Senior Consultant"
            />
            <FormInput
              label="Email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              required
              error={errors.email}
              placeholder="jordan@company.com"
            />
            <FormInput
              label="Role"
              name="role"
              type="select"
              value={form.role}
              onChange={handleChange}
              options={[
                { value: 'admin', label: 'Admin' },
                { value: 'manager', label: 'Manager' },
                { value: 'employee', label: 'Employee' },
              ]}
            />
            <FormInput
              label="Password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              required
              error={errors.password}
              placeholder="Minimum 8 characters"
              fullWidth
            />
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteUser}
        loading={deleting}
        title="Delete User"
        message={
          deleteTarget
            ? `Are you sure you want to remove "${deleteTarget.full_name}"? Leads and activities assigned to them will become unassigned.`
            : ''
        }
      />
    </div>
  )
}
