import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Briefcase, AlertCircle, ArrowLeft } from 'lucide-react'
import FormInput from '../components/FormInput'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { authApi, extractApiError } from '../services/api'
import { validateEmail } from '../utils/formatters'

export default function LoginPage() {
  const navigate = useNavigate()
  const { login, authRequired } = useAuth()
  const toast = useToast()

  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ full_name: '', email: '', password: '', job_title: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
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
        await authApi.register({
          full_name: form.full_name,
          email: form.email,
          password: form.password,
          job_title: form.job_title || undefined,
        })
        await login(form.email, form.password)
        toast.success('Account created and signed in.')
      } else {
        await login(form.email, form.password)
        toast.success('Welcome back to Urban CRM.')
      }
      navigate('/')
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
              {mode === 'login' ? 'Sign in to your workspace' : 'Create an employee account'}
            </div>
          </div>
        </div>

        {error && (
          <div className="alert-banner error" style={{ marginBottom: 14 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            placeholder="Enter password"
          />
          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>
        </form>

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

        {!authRequired && (
          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <Link to="/" className="btn btn-ghost btn-sm">
              <ArrowLeft size={14} />
              Return to Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
