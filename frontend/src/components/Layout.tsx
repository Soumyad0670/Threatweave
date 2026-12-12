import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAlertStore, useAuthStore } from '../store'
import { threatSocket } from '../services/websocket'

interface LayoutProps {
  children: React.ReactNode
  onLogout: () => void
  username?: string
}

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Command overview',
  '/alerts': 'Alert queue',
  '/logs': 'Log explorer & ingestion',
  '/graph': 'Attack path graph',
  '/analytics': 'Analytics & ML engine',
}

export default function Layout({ children, onLogout, username }: LayoutProps) {
  const location = useLocation()
  const { user, hydrateUser } = useAuthStore()
  const { wsConnected, setWsConnected, addAlert, unresolvedCount } = useAlertStore()
  const [liveToast, setLiveToast] = useState<any | null>(null)

  useEffect(() => {
    hydrateUser()
  }, [hydrateUser])

  useEffect(() => {
    threatSocket.connect(user?.id)
    const offStatus = threatSocket.on('status', (data) => {
      setWsConnected(!!data?.connected)
    })
    const offAlert = threatSocket.on('alert', (alert) => {
      if (alert) {
        addAlert(alert)
        setLiveToast(alert)
        window.setTimeout(() => {
          setLiveToast((current: any) => (current?.id === alert.id ? null : current))
        }, 5000)
      }
    })
    return () => {
      offStatus()
      offAlert()
    }
  }, [user?.id, setWsConnected, addAlert])

  const menuItems = [
    { label: 'Overview', href: '/dashboard', icon: '◈' },
    { label: 'Alerts', href: '/alerts', icon: '!', badge: unresolvedCount > 0 ? unresolvedCount : undefined },
    { label: 'Logs', href: '/logs', icon: '≡' },
    { label: 'Threat Graph', href: '/graph', icon: '☍' },
    { label: 'Analytics & ML', href: '/analytics', icon: '∿' },
  ]

  const isActive = (href: string) => location.pathname === href
  const displayName = username || user?.username || 'Operator'

  return (
    <div className="app-shell flex">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><span>+</span></div>
          <div>
            <div className="brand-name">ThreatWeave</div>
            <span className="brand-subtitle">Security intelligence</span>
          </div>
        </div>
        <p className="nav-label">Workspace</p>
        <nav className="nav-list">
          {menuItems.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              className={`nav-item ${isActive(item.href) ? 'active' : ''}`}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="nav-badge">{item.badge}</span>
              )}
            </Link>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="operator">
            <div className="avatar">{displayName.slice(0, 1).toUpperCase()}</div>
            <div>
              <span className="operator-name">{displayName}</span>
              <span className="operator-status">● Session active</span>
            </div>
          </div>
          <button onClick={onLogout} className="logout">Sign out</button>
        </div>
      </aside>
      <main className="main-shell">
        <header className="topbar">
          <div>
            <div className="eyebrow">Threat intelligence console</div>
            <h1>{PAGE_TITLES[location.pathname] || 'Command overview'}</h1>
          </div>
          <div className="system-state">
            <span className={`pulse ${wsConnected ? '' : 'offline'}`} />
            {wsConnected ? 'Live WebSocket stream active' : 'API connected · polling'}
          </div>
        </header>
        {liveToast && (
          <div className={`live-toast ${liveToast.severity}`}>
            <div>
              <span className={`badge ${liveToast.severity}`}>{liveToast.severity}</span>
              <strong>{liveToast.title}</strong>
              <span className="toast-meta"> · score {((liveToast.anomaly_score || 0) * 100).toFixed(0)}%</span>
            </div>
            <Link to="/alerts" className="link-button" onClick={() => setLiveToast(null)}>
              Inspect →
            </Link>
          </div>
        )}
        <div className="content">
          {children}
        </div>
      </main>
    </div>
  )
}
