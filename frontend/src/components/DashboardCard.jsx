export default function DashboardCard({ title, value, hint, icon: Icon, color = 'indigo' }) {
  return (
    <div className="stat-card">
      <div>
        <div className="stat-label">{title}</div>
        <div className="stat-value tabular">{value}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
      {Icon && (
        <div className={`stat-icon ${color}`}>
          <Icon size={21} />
        </div>
      )}
    </div>
  )
}
