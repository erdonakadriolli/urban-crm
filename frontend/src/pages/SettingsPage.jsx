import { useCallback, useEffect, useState } from 'react'
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Shield,
  Layers,
  Database,
  UserCircle,
  KeyRound,
  UserCheck,
  UserX,
  Clock,
} from 'lucide-react'
import StatusBadge from '../components/StatusBadge'
import Modal from '../components/Modal'
import FormInput from '../components/FormInput'
import ConfirmationDialog from '../components/ConfirmationDialog'
import { authApi, extractApiError, healthApi, usersApi } from '../services/api'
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
  const { authRequired, registrationEnabled, isAdmin, user: currentUser, updateCurrentUser } = useAuth()
  const toast = useToast()

  // Own profile state
  const [profileForm, setProfileForm] = useState({
    full_name: currentUser?.full_name || '',
    job_title: currentUser?.job_title || '',
  })
  const [profileSaving, setProfileSaving] = useState(false)

  // Own password state
  const [pwForm, setPwForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [pwError, setPwError] = useState('')
  const [pwSaving, setPwSaving] = useState(false)

  // Admin state
  const [health, setHealth] = useState(null)
  const [users, setUsers] = useState([])
  const [pendingUsers, setPendingUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'employee',
    job_title: '',
    must_change_password: true,
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [suspendTarget, setSuspendTarget] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)

  const loadSettings = useCallback(() => {
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (!isAdmin) return undefined
    let active = true
    Promise.all([
      healthApi.check().catch((err) => ({ status: 'offline', database: 'disconnected', detail: extractApiError(err) })),
      usersApi.listAdmin().catch(() => []),
      usersApi.listPending().catch(() => []),
    ])
      .then(([hRes, uRes, pRes]) => {
        if (!active) return
        setHealth(hRes)
        setUsers(uRes)
        setPendingUsers(pRes)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick, isAdmin])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!profileForm.full_name.trim() || profileForm.full_name.trim().length < 2) {
      toast.error('Full name must be at least 2 characters.')
      return
    }
    setProfileSaving(true)
    try {
      const updated = await authApi.updateMe({
        full_name: profileForm.full_name.trim(),
        job_title: profileForm.job_title.trim() || null,
      })
      updateCurrentUser(updated)
      toast.success('Profile updated successfully.')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update profile.'))
    } finally {
      setProfileSaving(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setPwError('')
    if (!pwForm.current_password) {
      setPwError('Current password is required.')
      return
    }
    if (!pwForm.new_password || pwForm.new_password.length < 8) {
      setPwError('New password must be at least 8 characters.')
      return
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwError('New password and confirmation do not match.')
      return
    }
    setPwSaving(true)
    try {
      await authApi.changePassword({
        current_password: pwForm.current_password,
        new_password: pwForm.new_password,
      })
      setPwForm({ current_password: '', new_password: '', confirm_password: '' })
      if (currentUser?.must_change_password) {
        updateCurrentUser({ ...currentUser, must_change_password: false })
      }
      toast.success('Password changed successfully.')
    } catch (err) {
      setPwError(extractApiError(err, 'Could not change password.'))
    } finally {
      setPwSaving(false)
    }
  }

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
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
      toast.success(`Created active account for "${form.full_name}".`)
      setModalOpen(false)
      setForm({
        full_name: '',
        email: '',
        password: '',
        role: 'employee',
        job_title: '',
        must_change_password: true,
      })
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not create user.'))
    } finally {
      setSaving(false)
    }
  }

  const handleApproveUser = async (targetUser) => {
    setActionBusy(true)
    try {
      await usersApi.approve(targetUser.id)
      toast.success(`Approved "${targetUser.full_name}". They can now sign in.`)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not approve registration.'))
    } finally {
      setActionBusy(false)
    }
  }

  const handleRejectUser = async () => {
    if (!rejectTarget) return
    setActionBusy(true)
    try {
      await usersApi.reject(rejectTarget.id)
      toast.success(`Rejected registration request for "${rejectTarget.full_name}".`)
      setRejectTarget(null)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not reject registration.'))
    } finally {
      setActionBusy(false)
    }
  }

  const handleSuspendUser = async () => {
    if (!suspendTarget) return
    setActionBusy(true)
    try {
      await usersApi.suspend(suspendTarget.id)
      toast.success(`Suspended "${suspendTarget.full_name}".`)
      setSuspendTarget(null)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not suspend account.'))
    } finally {
      setActionBusy(false)
    }
  }

  const handleActivateUser = async (targetUser) => {
    setActionBusy(true)
    try {
      await usersApi.activate(targetUser.id)
      toast.success(`Activated "${targetUser.full_name}".`)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not activate account.'))
    } finally {
      setActionBusy(false)
    }
  }

  const handleRoleChange = async (targetUser, newRole) => {
    try {
      await usersApi.update(targetUser.id, { role: newRole })
      toast.success(`Updated role for "${targetUser.full_name}" to ${newRole}.`)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not change user role.'))
    }
  }

  const handleDeleteUser = async () => {
    if (!deleteTarget) return
    setActionBusy(true)
    try {
      await usersApi.remove(deleteTarget.id)
      toast.success(`Removed "${deleteTarget.full_name}".`)
      setDeleteTarget(null)
      loadSettings()
    } catch (err) {
      toast.error(extractApiError(err, 'Could not delete user.'))
    } finally {
      setActionBusy(false)
    }
  }

  const isHealthy = health?.status === 'healthy'
  const managedUsers = users.filter((u) => u.status !== 'pending')

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <h1>Settings</h1>
          <p>
            {isAdmin
              ? 'Manage your profile, approve new registrations, and configure team accounts.'
              : 'Manage your personal profile and account password.'}
          </p>
        </div>
      </div>

      {currentUser?.must_change_password && (
        <div className="alert-banner warning">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            <strong>Action Required:</strong> You are signed in with a temporary password created by an administrator. Please update your password below.
          </span>
        </div>
      )}

      {/* Personal Profile & Password (available to all authenticated users) */}
      <div className="dashboard-charts-grid">
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserCircle size={17} color="#4f46e5" />
              <div className="card-title">My Profile</div>
            </div>
            <StatusBadge value={currentUser?.role} dot={false} />
          </div>
          <div className="card-body">
            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <FormInput
                label="Email Address"
                name="profile_email"
                type="email"
                value={currentUser?.email || ''}
                onChange={() => {}}
                disabled
              />
              <FormInput
                label="Full Name"
                name="profile_full_name"
                value={profileForm.full_name}
                onChange={(e) => setProfileForm((p) => ({ ...p, full_name: e.target.value }))}
                required
              />
              <FormInput
                label="Job Title"
                name="profile_job_title"
                value={profileForm.job_title}
                onChange={(e) => setProfileForm((p) => ({ ...p, job_title: e.target.value }))}
                placeholder="e.g. Client Relations Specialist"
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={profileSaving}>
                  {profileSaving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <KeyRound size={17} color="#4f46e5" />
              <div className="card-title">Change Password</div>
            </div>
          </div>
          <div className="card-body">
            {pwError && (
              <div className="alert-banner error" style={{ marginBottom: 12 }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{pwError}</span>
              </div>
            )}
            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <FormInput
                label="Current Password"
                name="current_password"
                type="password"
                value={pwForm.current_password}
                onChange={(e) => setPwForm((p) => ({ ...p, current_password: e.target.value }))}
                required
              />
              <FormInput
                label="New Password"
                name="new_password"
                type="password"
                value={pwForm.new_password}
                onChange={(e) => setPwForm((p) => ({ ...p, new_password: e.target.value }))}
                required
                placeholder="Minimum 8 characters"
              />
              <FormInput
                label="Confirm New Password"
                name="confirm_password"
                type="password"
                value={pwForm.confirm_password}
                onChange={(e) => setPwForm((p) => ({ ...p, confirm_password: e.target.value }))}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={pwSaving}>
                  {pwSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Administrative Settings (Admin Only) */}
      {isAdmin && (
        <>
          {/* Pending Registration Requests */}
          <div className="card" style={{ marginBottom: 22 }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Clock size={17} color="#d97706" />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div className="card-title">Pending Requests</div>
                    <span className="badge badge-amber tabular">{pendingUsers.length}</span>
                  </div>
                  <div className="card-subtitle">
                    New self-registrations awaiting administrator approval
                  </div>
                </div>
              </div>
            </div>
            {pendingUsers.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 16px' }}>
                <p>No pending registration requests.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Job Title</th>
                      <th>Requested Role</th>
                      <th>Submitted</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingUsers.map((u) => (
                      <tr key={u.id}>
                        <td style={{ fontWeight: 600, color: '#0f172a' }}>{u.full_name}</td>
                        <td>{u.email}</td>
                        <td>{u.job_title || '—'}</td>
                        <td><StatusBadge value={u.role} dot={false} /></td>
                        <td className="tabular">{formatDate(u.created_at)}</td>
                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn btn-success-soft btn-sm"
                              disabled={actionBusy}
                              onClick={() => handleApproveUser(u)}
                            >
                              <UserCheck size={14} />
                              Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={actionBusy}
                              onClick={() => setRejectTarget(u)}
                              style={{ color: '#dc2626', borderColor: '#fecaca' }}
                            >
                              <UserX size={14} />
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Team Users */}
          <div className="card" style={{ marginBottom: 22 }}>
            <div className="card-header">
              <div>
                <div className="card-title">Team Users ({managedUsers.length})</div>
                <div className="card-subtitle">Approved, rejected, and suspended accounts</div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
                <Plus size={14} />
                Add User
              </button>
            </div>
            {managedUsers.length === 0 ? (
              <div className="empty-state" style={{ padding: '28px 16px' }}>
                <p>No managed users configured yet.</p>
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
                      <th>Status</th>
                      <th>Joined</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {managedUsers.map((u) => (
                      <tr key={u.id}>
                        <td style={{ fontWeight: 600, color: '#0f172a' }}>{u.full_name}</td>
                        <td>{u.email}</td>
                        <td>{u.job_title || '—'}</td>
                        <td>
                          <select
                            className="inline-select"
                            aria-label={`Role for ${u.full_name}`}
                            value={u.role}
                            onChange={(e) => handleRoleChange(u, e.target.value)}
                            disabled={u.status === 'rejected'}
                          >
                            <option value="admin">admin</option>
                            <option value="employee">employee</option>
                            {u.role === 'manager' && <option value="manager">manager</option>}
                          </select>
                        </td>
                        <td>
                          <StatusBadge value={u.status || (u.is_active ? 'active' : 'suspended')} />
                        </td>
                        <td className="tabular">{formatDate(u.created_at)}</td>
                        <td>
                          <div className="table-actions">
                            {u.status === 'active' ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setSuspendTarget(u)}
                                disabled={currentUser?.id === u.id || actionBusy}
                                title={currentUser?.id === u.id ? 'Cannot suspend your own account' : undefined}
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-success-soft btn-sm"
                                onClick={() => handleActivateUser(u)}
                                disabled={actionBusy}
                              >
                                Activate
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-icon danger"
                              title={currentUser?.id === u.id ? 'Cannot delete your own account' : 'Delete user'}
                              disabled={currentUser?.id === u.id || actionBusy}
                              onClick={() => setDeleteTarget(u)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
                      {registrationEnabled
                        ? 'Enabled (creates pending employee, requires Admin approval)'
                        : 'Disabled (admin-only)'}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Password Storage</span>
                    <span className="info-value">Salted bcrypt hashing — plaintext passwords are never stored.</span>
                  </div>
                </div>
              </div>
            </div>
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
                <FormInput label="Full Name" name="full_name" value={form.full_name} onChange={handleChange} required error={errors.full_name} placeholder="e.g. Jordan Lee" />
                <FormInput label="Job Title" name="job_title" value={form.job_title} onChange={handleChange} placeholder="e.g. Senior Consultant" />
                <FormInput label="Email" name="email" type="email" value={form.email} onChange={handleChange} required error={errors.email} placeholder="jordan@company.com" />
                <FormInput
                  label="Role"
                  name="role"
                  type="select"
                  value={form.role}
                  onChange={handleChange}
                  options={[
                    { value: 'admin', label: 'Admin' },
                    { value: 'employee', label: 'Employee' },
                  ]}
                />
                <FormInput label="Initial Password" name="password" type="password" value={form.password} onChange={handleChange} required error={errors.password} placeholder="Minimum 8 characters" fullWidth />
                <div className="form-group full">
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', color: '#334155' }}>
                    <input
                      type="checkbox"
                      name="must_change_password"
                      checked={form.must_change_password}
                      onChange={handleChange}
                    />
                    Require password change on first login
                  </label>
                </div>
              </div>
            </form>
          </Modal>

          <ConfirmationDialog
            isOpen={Boolean(rejectTarget)}
            onClose={() => setRejectTarget(null)}
            onConfirm={handleRejectUser}
            loading={actionBusy}
            title="Reject Registration Request"
            confirmLabel="Reject Request"
            message={
              rejectTarget
                ? `Reject the registration request from "${rejectTarget.full_name}" (${rejectTarget.email})? They will not be able to sign in, and the record will remain preserved for administrative review.`
                : ''
            }
          />

          <ConfirmationDialog
            isOpen={Boolean(suspendTarget)}
            onClose={() => setSuspendTarget(null)}
            onConfirm={handleSuspendUser}
            loading={actionBusy}
            title="Suspend Account"
            confirmLabel="Suspend"
            message={
              suspendTarget
                ? `Suspend "${suspendTarget.full_name}" (${suspendTarget.email})? Their active sessions will stop working immediately until reactivated.`
                : ''
            }
          />

          <ConfirmationDialog
            isOpen={Boolean(deleteTarget)}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleDeleteUser}
            loading={actionBusy}
            title="Delete User"
            message={
              deleteTarget
                ? `Are you sure you want to remove "${deleteTarget.full_name}"? Leads and activities assigned to them will become unassigned.`
                : ''
            }
          />
        </>
      )}
    </div>
  )
}
