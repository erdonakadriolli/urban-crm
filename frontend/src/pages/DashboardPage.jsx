import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  Users,
  TrendingUp,
  Target,
  Award,
  CalendarClock,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  AlertCircle,
  UserCheck,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts'
import DashboardCard from '../components/DashboardCard'
import StatusBadge from '../components/StatusBadge'
import { activitiesApi, dashboardApi, extractApiError } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters'

const STATUS_COLORS = {
  New: '#3b82f6',
  Contacted: '#06b6d4',
  Qualified: '#4f46e5',
  'Proposal Sent': '#8b5cf6',
  Negotiation: '#f59e0b',
  Won: '#10b981',
  Lost: '#ef4444',
}

const SECTOR_COLORS = ['#4f46e5', '#6366f1', '#2563eb', '#0ea5e9', '#10b981', '#8b5cf6', '#f59e0b', '#64748b']

export default function DashboardPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [completingId, setCompletingId] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)
  const { isAdmin } = useAuth()
  const toast = useToast()

  const loadDashboard = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let active = true
    dashboardApi
      .getOverview()
      .then((overview) => {
        if (active) {
          setData(overview)
          setError('')
        }
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Unable to load dashboard metrics.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  const handleCompleteActivity = async (activity) => {
    setCompletingId(activity.id)
    try {
      await activitiesApi.update(activity.id, { status: 'Completed' })
      toast.success(`Marked "${activity.title}" as completed.`)
      loadDashboard()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update activity status.'))
    } finally {
      setCompletingId(null)
    }
  }

  if (loading && !data) {
    return (
      <div className="loading-state">
        <div className="spinner" />
        <span>Loading CRM dashboard from database...</span>
      </div>
    )
  }

  const stats = data?.stats || {
    total_businesses: 0,
    total_contacts: 0,
    total_leads: 0,
    active_leads: 0,
    converted_leads: 0,
    pending_activities: 0,
    total_pipeline_value: 0,
    won_value: 0,
  }

  const leadDist = data?.lead_status_distribution || []
  const sectorDist = (data?.business_sector_distribution || []).slice(0, 8)
  const recentBusinesses = data?.recent_businesses || []
  const recentLeads = data?.recent_leads || []
  const upcomingActivities = data?.upcoming_activities || []

  return (
    <div>
      <div className="page-header">
        <div className="page-header-info">
          <h1>CRM Overview</h1>
          <p>
            {isAdmin
              ? 'Live snapshot of registered businesses, pipeline opportunities, and follow-up tasks.'
              : 'Your assigned leads, activities, and related client accounts.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={loadDashboard} disabled={loading}>
            <RefreshCw size={15} />
            Refresh
          </button>
          <Link to="/leads" className="btn btn-primary">
            Manage Leads
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      {isAdmin && stats.pending_registrations > 0 && (
        <div
          className="alert-banner warning"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <UserCheck size={18} style={{ flexShrink: 0 }} />
            <span>
              <strong>
                {stats.pending_registrations} pending registration{' '}
                {stats.pending_registrations === 1 ? 'request' : 'requests'}
              </strong>{' '}
              awaiting administrator approval.
            </span>
          </div>
          <Link to="/settings" className="btn btn-secondary btn-sm">
            Review Requests
            <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {error && (
        <div className="alert-banner error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Dashboard Error:</strong> {error}
          </div>
        </div>
      )}

      <div className="stats-grid">
        <DashboardCard
          title="Total Businesses"
          value={stats.total_businesses}
          hint="Registered client & prospect companies"
          icon={Building2}
          color="indigo"
        />
        <DashboardCard
          title="Total Contacts"
          value={stats.total_contacts}
          hint="Associated individuals across accounts"
          icon={Users}
          color="blue"
        />
        <DashboardCard
          title="Total Leads"
          value={stats.total_leads}
          hint={`Pipeline value: ${formatCurrency(stats.total_pipeline_value)}`}
          icon={TrendingUp}
          color="violet"
        />
        <DashboardCard
          title="Active Leads"
          value={stats.active_leads}
          hint="Open opportunities in progress"
          icon={Target}
          color="amber"
        />
        <DashboardCard
          title="Converted Leads"
          value={stats.converted_leads}
          hint={`Won revenue: ${formatCurrency(stats.won_value)}`}
          icon={Award}
          color="emerald"
        />
        <DashboardCard
          title="Pending Activities"
          value={stats.pending_activities}
          hint="Calls, emails & follow-ups awaiting action"
          icon={CalendarClock}
          color="rose"
        />
      </div>

      <div className="dashboard-charts-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Lead Status Distribution</div>
              <div className="card-subtitle">Current count of opportunities by pipeline stage</div>
            </div>
          </div>
          <div className="card-body" style={{ height: 290 }}>
            {stats.total_leads === 0 ? (
              <div className="empty-state" style={{ padding: '48px 16px' }}>
                <p>No leads recorded yet. Create a lead to visualize the pipeline.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leadDist} margin={{ top: 8, right: 12, left: -18, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                    angle={-20}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val, name) => (name === 'count' ? [val, 'Leads'] : [formatCurrency(val), 'Value'])}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {leadDist.map((entry) => (
                      <Cell key={entry.label} fill={STATUS_COLORS[entry.label] || '#4f46e5'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Business Sector Distribution</div>
              <div className="card-subtitle">Top industries across registered businesses</div>
            </div>
          </div>
          <div className="card-body" style={{ height: 290 }}>
            {sectorDist.length === 0 ? (
              <div className="empty-state" style={{ padding: '48px 16px' }}>
                <p>No businesses registered yet. Add a business to view sector breakdown.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sectorDist}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={130}
                    tick={{ fill: '#334155', fontSize: 11.5 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [val, 'Businesses']}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {sectorDist.map((entry, idx) => (
                      <Cell key={entry.label} fill={SECTOR_COLORS[idx % SECTOR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="dashboard-lists-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Recent Businesses</div>
              <div className="card-subtitle">Latest organizations added to Urban CRM</div>
            </div>
            <Link to="/businesses" className="btn btn-ghost btn-sm">
              View all
              <ArrowRight size={13} />
            </Link>
          </div>
          {recentBusinesses.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px 16px' }}>
              <p>No businesses added yet.</p>
            </div>
          ) : (
            <div className="mini-list">
              {recentBusinesses.map((b) => (
                <div key={b.id} className="mini-list-item">
                  <div className="mini-list-main">
                    <Link to={`/businesses/${b.id}`} className="table-primary-link">
                      {b.name}
                    </Link>
                    <div className="table-subtext">
                      {b.sector} {b.municipality ? `• ${b.municipality}` : ''} • Added {formatDate(b.created_at)}
                    </div>
                  </div>
                  <StatusBadge value={b.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Recently Created Leads</div>
              <div className="card-subtitle">Newest potential clients in your pipeline</div>
            </div>
            <Link to="/leads" className="btn btn-ghost btn-sm">
              View all
              <ArrowRight size={13} />
            </Link>
          </div>
          {recentLeads.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px 16px' }}>
              <p>No leads created yet.</p>
            </div>
          ) : (
            <div className="mini-list">
              {recentLeads.map((l) => (
                <div key={l.id} className="mini-list-item">
                  <div className="mini-list-main">
                    <Link to={`/leads/${l.id}`} className="table-primary-link">
                      {l.title}
                    </Link>
                    <div className="table-subtext">
                      {l.business?.name || '—'} • <span className="tabular">{formatCurrency(l.estimated_value)}</span>
                    </div>
                  </div>
                  <StatusBadge value={l.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Upcoming Activities</div>
            <div className="card-subtitle">Pending calls, meetings, emails, and follow-ups ordered by due date</div>
          </div>
          <Link to="/activities" className="btn btn-ghost btn-sm">
            View all
            <ArrowRight size={13} />
          </Link>
        </div>
        {upcomingActivities.length === 0 ? (
          <div className="empty-state" style={{ padding: '32px 16px' }}>
            <p>All caught up! No pending activities scheduled.</p>
          </div>
        ) : (
          <div className="mini-list">
            {upcomingActivities.map((act) => (
              <div key={act.id} className="mini-list-item">
                <div className="mini-list-main">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <StatusBadge value={act.activity_type} dot={false} />
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>{act.title}</span>
                  </div>
                  <div className="table-subtext" style={{ marginTop: 4 }}>
                    {act.business ? (
                      <Link to={`/businesses/${act.business.id}`} style={{ color: '#4f46e5' }}>
                        {act.business.name}
                      </Link>
                    ) : 'No linked business'}
                    {act.contact ? ` • ${act.contact.first_name} ${act.contact.last_name}` : ''}
                    {act.due_date ? ` • Due ${formatDateTime(act.due_date)}` : ' • No due date'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-success-soft btn-sm"
                  disabled={completingId === act.id}
                  onClick={() => handleCompleteActivity(act)}
                >
                  <CheckCircle2 size={14} />
                  {completingId === act.id ? 'Updating...' : 'Complete'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
