import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { alertsAPI } from '../services/api'
import { useAuthStore } from '../store'
import Layout from '../components/Layout'

export default function Alerts() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const [alerts, setAlerts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        const res = await alertsAPI.getAlerts(0, 50)
        setAlerts(res.data)
      } catch (error) {
        console.error('Error fetching alerts:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchAlerts()
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleResolveAlert = async (alertId: number) => {
    try {
      await alertsAPI.resolveAlert(alertId)
      setAlerts(alerts.map(a => a.id === alertId ? { ...a, is_resolved: true } : a))
    } catch (error) {
      console.error('Error resolving alert:', error)
    }
  }

  const visibleAlerts = useMemo(() => alerts.filter((alert) => `${alert.title} ${alert.description} ${alert.alert_type} ${alert.severity}`.toLowerCase().includes(filter.toLowerCase())), [alerts, filter])

  if (loading) {
    return (
      <Layout onLogout={handleLogout} username={user?.username}>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-threat-critical"></div>
        </div>
      </Layout>
    )
  }

  return (
    <Layout onLogout={handleLogout} username={user?.username}>
      <div>
        <div className="page-intro"><div><div className="eyebrow">Detection / triage queue</div><h2>Security alerts</h2><p>Review, prioritize, and close the signals that matter.</p></div><div className="filters"><input className="filter-input" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search alerts" /><span className="timestamp">{visibleAlerts.length} visible</span></div></div>

        {visibleAlerts.length === 0 ? (
          <div className="panel empty-state">{alerts.length === 0 ? 'No alerts have been detected yet.' : 'No alerts match this search.'}</div>
        ) : (
          <div className="alert-list">{visibleAlerts.map((alert) => (
            <div className="alert-row" key={alert.id}><div className="alert-main"><p className="alert-title"><span className={`badge ${alert.severity}`}>{alert.severity}</span>{alert.title}</p><div className="alert-meta">{alert.description} · {alert.alert_type} · score {((alert.anomaly_score || 0) * 100).toFixed(1)}% · log #{alert.log_id}</div></div><button onClick={() => handleResolveAlert(alert.id)} disabled={alert.is_resolved} className="resolve-button">{alert.is_resolved ? 'Resolved' : 'Resolve'}</button></div>
          ))}</div>
        )}
      </div>
    </Layout>
  )
}
