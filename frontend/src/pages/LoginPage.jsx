import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Briefcase, AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react'
import FormInput from '../components/FormInput'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { authApi, extractApiError } from '../services/api'
import { validateEmail } from '../utils/formatters'

export default function LoginPage({ initialMode = 'login' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, authRequired, registrationEnabled, isAuthenticated } = useAuth()
  const toast = useToast()

  const effectiveInitialMode =
    initialMode === 'register' && registrationEnabled ? 'register' : 'login'

  const [mode, setMode] = useState(effectiveInitialMode)
  const [form, setForm] = useState({ full_name: '', email: '', password: '', job_title: '' })
  const [error, setError] = useState('')
  const [pendingSuccess, setPendingSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const fromLocation = location.state?.from
  const redirectPath =
    fromLocation?.pathname && !['/login', '/register', '/signup'].includes(fromLocation.pathname)
      ? `${fromLocation.pathname}${fromLocation.search || ''}`
      : '/'

  if (isAuthenticated) {
    return <Navigate to={redirectPath} replace />
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (mode === 'register' && (!form.full_name.trim() || form.full_name.trim().length < 2)) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }
    if (!form.email || !validateEmail(form.email)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!form.password) {
      setError('Please enter your password.')
      return
    }
    if (mode === 'register' && form.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      if (mode === 'register') {
        const res = await authApi.register({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          job_title: form.job_title.trim() || undefined,
        })
        // Do NOT issue a token or redirect to Dashboard while account is pending approval.
        setPendingSuccess(
          res?.message ||
            'Your registration has been submitted. Please wait for administrator approval.'
        )
        setForm({ full_name: '', email: '', password: '', job_title: '' })
      } else {
        const loggedInUser = await login(form.email.trim(), form.password)
        if (loggedInUser?.must_change_password) {
          toast.info('Please change your temporary password before continuing.')
          navigate('/settings', { replace: true })
          return
        }
        toast.success('Welcome back to Urban CRM.')
        navigate(redirectPath, { replace: true })
      }
    } catch (err) {
      setError(extractApiError(err, 'Authentication failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark">
            <Briefcase size={20} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>Urban CRM</div>
            <div style={{ fontSize: 12.5, color: '#64748b' }}>
              {pendingSuccess
                ? 'Registration submitted'
                : mode === 'login'
                ? 'Sign in to your workspace'
                : 'Request an employee account'}
            </div>
          </div>
        </div>

        {pendingSuccess ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              className="alert-banner info"
              style={{ marginBottom: 0, background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0' }}
            >
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1, color: '#059669' }} />
              <div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Pending Administrator Approval</div>
                <div>{pendingSuccess}</div>
              </div>
            </div>
            <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.55 }}>
              An administrator will review your request. You will be able to sign in once your account is approved and activated.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setPendingSuccess('')
                setMode('login')
                setError('')
              }}
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <>
            {error && (
              <div className="alert-banner error" style={{ marginBottom: 14 }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} noValidate>
              {mode === 'register' && (
                <>
                  <FormInput
                    label="Full Name"
                    name="full_name"
                    value={form.full_name}
                    onChange={handleChange}
                    required
                    placeholder="Your full name"
                  />
                  <FormInput
                    label="Job Title"
                    name="job_title"
                    value={form.job_title}
                    onChange={handleChange}
                    placeholder="e.g. Consultant"
                  />
                </>
              )}
              <FormInput
                label="Email Address"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                required
                placeholder="you@company.com"
              />
              <FormInput
                label="Password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                required
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
              />
              {mode === 'register' && (
                <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.45 }}>
                  New registrations are created as <strong>Employee</strong> accounts and require administrator approval before signing in.
                </div>
              )}
              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>

            {registrationEnabled && (
              <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13, color: '#64748b' }}>
                {mode === 'login' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('register'); setError('') }}
                      style={{ border: 'none', background: 'none', color: '#4f46e5', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Register
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('login'); setError('') }}
                      style={{ border: 'none', background: 'none', color: '#4f46e5', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Sign In
                    </button>
                  </>
                )}
              </div>
            )}

            {!authRequired && (
              <div style={{ marginTop: 16, textAlign: 'center' }}>
                <Link to="/" className="btn btn-ghost btn-sm">
                  <ArrowLeft size={14} />
                  Return to Dashboard
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
