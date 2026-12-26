import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Menu, LogIn, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getInitials } from '../utils/formatters'

const ROUTE_META = [
  { match: (p) => p === '/' || p === '/dashboard', title: 'Dashboard', subtitle: 'Overview of businesses, pipeline leads, and follow-ups' },
  { match: (p) => p.startsWith('/businesses/'), title: 'Business Profile', subtitle: 'Detailed account overview, contacts, leads, and activity history' },
  { match: (p) => p === '/businesses', title: 'Businesses', subtitle: 'Manage registered companies and client organizations' },
  { match: (p) => p.startsWith('/contacts/'), title: 'Contact Profile', subtitle: 'Individual details, associated business, and interactions' },
  { match: (p) => p === '/contacts', title: 'Contacts', subtitle: 'Manage people associated with your registered businesses' },
  { match: (p) => p.startsWith('/leads/'), title: 'Lead Details', subtitle: 'Track opportunity progress and communication timeline' },
  { match: (p) => p === '/leads', title: 'Leads', subtitle: 'Track potential clients and business opportunities' },
  { match: (p) => p === '/activities', title: 'Activities', subtitle: 'Log calls, emails, meetings, and upcoming follow-ups' },
  { match: (p) => p === '/settings', title: 'Settings', subtitle: 'Team accounts, system status, and future module roadmap' },
]

export default function Navbar({ onOpenMobileMenu }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, isAuthenticated, logout } = useAuth()
  const meta = ROUTE_META.find((r) => r.match(pathname)) || {
    title: 'Urban CRM',
    subtitle: 'Business and Client Relationship Management',
  }

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={19} />
        </button>
        <div className="navbar-title-group">
          <span className="navbar-title">{meta.title}</span>
          <span className="navbar-subtitle">{meta.subtitle}</span>
        </div>
      </div>

      <div className="navbar-right">
        {isAuthenticated && user ? (
          <>
            <div className="user-chip">
              <div className="user-avatar">{getInitials(user.full_name)}</div>
              <div className="user-meta">
                <span className="user-name">{user.full_name}</span>
                <span className="user-role">{user.role}</span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
              title="Sign out"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </>
        ) : (
          <Link to="/login" className="btn btn-secondary btn-sm">
            <LogIn size={14} />
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </header>
  )
}
