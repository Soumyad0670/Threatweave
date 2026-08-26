import { Link, useLocation } from 'react-router-dom'

interface LayoutProps {
  children: React.ReactNode
  onLogout: () => void
  username?: string
}

export default function Layout({ children, onLogout, username }: LayoutProps) {
  const location = useLocation()

  const menuItems = [
    { label: 'Overview', href: '/dashboard', icon: '◈' },
    { label: 'Alerts', href: '/alerts', icon: '!' },
  ]

  const isActive = (href: string) => location.pathname === href

  return (
    <div className="app-shell flex">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><span>+</span></div><div><div className="brand-name">ThreatWeave</div><span className="brand-subtitle">Security intelligence</span></div></div>
        <p className="nav-label">Workspace</p>
        <nav className="nav-list">
          {menuItems.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              className={`nav-item ${isActive(item.href) ? 'active' : ''}`}
            >
              <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="operator"><div className="avatar">{(username || 'U').slice(0, 1).toUpperCase()}</div><div><span className="operator-name">{username || 'Operator'}</span><span className="operator-status">● Session active</span></div></div>
          <button onClick={onLogout} className="logout">Sign out</button>
        </div>
      </aside>
      <main className="main-shell">
        <header className="topbar">
          <div><div className="eyebrow">Threat intelligence console</div><h1>{location.pathname === '/alerts' ? 'Alert queue' : 'Command overview'}</h1></div>
          <div className="system-state"><span className="pulse" /> Monitoring services nominal</div>
        </header>
        <div className="content">
          {children}
        </div>
      </main>
    </div>
  )
}
