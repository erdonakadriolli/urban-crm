const VARIANT_MAP = {
  // Business statuses
  Active: 'badge-green',
  Prospect: 'badge-blue',
  Inactive: 'badge-slate',
  Archived: 'badge-orange',

  // Lead statuses
  New: 'badge-blue',
  Contacted: 'badge-cyan',
  Qualified: 'badge-indigo',
  'Proposal Sent': 'badge-purple',
  Negotiation: 'badge-amber',
  Won: 'badge-green',
  Lost: 'badge-red',

  // Priorities
  Low: 'badge-slate',
  Medium: 'badge-blue',
  High: 'badge-orange',
  Urgent: 'badge-red',

  // Activity statuses
  Pending: 'badge-amber',
  Completed: 'badge-green',

  // Activity types
  'Phone Call': 'badge-blue',
  Email: 'badge-indigo',
  Meeting: 'badge-purple',
  'Follow-up': 'badge-amber',
  'General Note': 'badge-slate',

  // Contact types
  Primary: 'badge-indigo',
  'Decision Maker': 'badge-purple',
  Billing: 'badge-amber',
  Technical: 'badge-cyan',
  General: 'badge-slate',

  // Roles
  admin: 'badge-purple',
  manager: 'badge-blue',
  employee: 'badge-slate',

  // User account statuses
  pending: 'badge-amber',
  active: 'badge-green',
  rejected: 'badge-red',
  suspended: 'badge-orange',
}

export default function StatusBadge({ value, dot = true, className = '' }) {
  if (!value) return <span>—</span>
  const variant = VARIANT_MAP[value] || 'badge-slate'
  return (
    <span className={`badge ${variant} ${className}`}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {value}
    </span>
  )
}
