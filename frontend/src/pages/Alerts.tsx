import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { alertsAPI } from '../services/api'
import { threatSocket } from '../services/websocket'
import { useAlertStore, useAuthStore } from '../store'
import Layout from '../components/Layout'

export default function Alerts() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const { alerts, setAlerts, updateAlert } = useAlertStore()
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all')
  const [selectedAlert, setSelectedAlert] = useState<any | null>(null)

  const fetchAlerts = useCallback(async () => {
    try {
      const res = await alertsAPI.getAlerts(0, 100)
      setAlerts(res.data)
      if (res.data.length > 0 && !selectedAlert) {
        setSelectedAlert(res.data[0])
      }
    } catch (error) {
      console.error('Error fetching alerts:', error)
    } finally {
      setLoading(false)
    }
  }, [setAlerts, selectedAlert])

  useEffect(() => {
    fetchAlerts()
    const offAlert = threatSocket.on('alert', (newAlert) => {
      if (newAlert) setSelectedAlert((prev: any) => prev || newAlert)
    })
    return () => offAlert()
  }, [fetchAlerts])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleResolveAlert = async (alertId: number) => {
    try {
      const res = await alertsAPI.resolveAlert(alertId)
      updateAlert(alertId, res.data)
      if (selectedAlert?.id === alertId) {
        setSelectedAlert(res.data)
      }
    } catch (error) {
      console.error('Error resolving alert:', error)
    }
  }

  const visibleAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (severityFilter !== 'all' && alert.severity !== severityFilter) return false
      if (statusFilter === 'open' && alert.is_resolved) return false
      if (statusFilter === 'resolved' && !alert.is_resolved) return false
      if (!filter.trim()) return true
      const text = `${alert.title} ${alert.description} ${alert.alert_type} ${alert.severity} ${alert.metadata?.source_ip || ''}`.toLowerCase()
      return text.includes(filter.toLowerCase())
    })
  }, [alerts, filter, severityFilter, statusFilter])

  if (loading) {
    return (
      <Layout onLogout={handleLogout} username={user?.username}>
        <div className="loading-state">
          <div className="spinner" />
          Loading alert queue...
        </div>
      </Layout>
    )
  }

  return (
    <Layout onLogout={handleLogout} username={user?.username}>
      <div>
        <div className="page-intro">
          <div>
            <div className="eyebrow">Detection / triage queue</div>
            <h2>Security alerts</h2>
            <p>Review ML-scored detections, inspect threat explanations, and resolve incidents.</p>
          </div>
          <div className="filters">
            <input
              className="filter-input"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search title, IP, type..."
            />
            <span className="timestamp">{visibleAlerts.length} visible</span>
          </div>
        </div>

        <div className="chip-bar">
          <div className="chip-group">
            {['all', 'critical', 'high', 'medium', 'low'].map((sev) => (
              <button
                key={sev}
                className={`chip ${severityFilter === sev ? 'active' : ''}`}
                onClick={() => setSeverityFilter(sev)}
              >
                {sev}
              </button>
            ))}
          </div>
          <div className="chip-group">
            {(['all', 'open', 'resolved'] as const).map((st) => (
              <button
                key={st}
                className={`chip ${statusFilter === st ? 'active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="split-grid">
          <div>
            {visibleAlerts.length === 0 ? (
              <div className="panel empty-state">
                {alerts.length === 0 ? 'No alerts have been detected yet.' : 'No alerts match this filter.'}
              </div>
            ) : (
              <div className="alert-list">
                {visibleAlerts.map((alert) => (
                  <div
                    className={`alert-row selectable ${selectedAlert?.id === alert.id ? 'selected' : ''}`}
                    key={alert.id}
                    onClick={() => setSelectedAlert(alert)}
                  >
                    <div className="alert-main">
                      <p className="alert-title">
                        <span className={`badge ${alert.severity}`}>{alert.severity}</span>
                        {alert.title}
                      </p>
                      <div className="alert-meta">
                        {alert.alert_type} · ML score {((alert.anomaly_score || 0) * 100).toFixed(1)}% · log #{alert.log_id}
                        {alert.metadata?.source_ip ? ` · ${alert.metadata.source_ip}` : ''}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleResolveAlert(alert.id)
                      }}
                      disabled={alert.is_resolved}
                      className="resolve-button"
                    >
                      {alert.is_resolved ? 'Resolved' : 'Resolve'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="panel detail-panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Threat explanation</h3>
                <div className="panel-kicker">Explainable AI & telemetry context</div>
              </div>
            </div>
            {selectedAlert ? (
              <div className="detail-body">
                <div className="detail-header">
                  <span className={`badge ${selectedAlert.severity}`}>{selectedAlert.severity}</span>
                  <span className="timestamp">Alert #{selectedAlert.id}</span>
                </div>
                <h4 className="detail-title">{selectedAlert.title}</h4>
                <p className="detail-desc">{selectedAlert.description}</p>

                <div className="detail-kv">
                  <div><span>Anomaly score</span><strong>{((selectedAlert.anomaly_score || 0) * 100).toFixed(1)}%</strong></div>
                  <div><span>Classification</span><strong>{selectedAlert.alert_type}</strong></div>
                  <div><span>Source IP</span><strong className="mono">{selectedAlert.metadata?.source_ip || 'n/a'}</strong></div>
                  <div><span>Target resource</span><strong className="mono">{selectedAlert.metadata?.resource || 'n/a'}</strong></div>
                  <div><span>Action</span><strong>{selectedAlert.metadata?.action || 'n/a'}</strong></div>
                  <div><span>Status</span><strong>{selectedAlert.is_resolved ? 'Resolved' : 'Open'}</strong></div>
                </div>

                {Array.isArray(selectedAlert.metadata?.indicators) && selectedAlert.metadata.indicators.length > 0 && (
                  <div className="indicator-box">
                    <div className="nav-label" style={{ margin: '0 0 8px' }}>Detection indicators</div>
                    <ul>
                      {selectedAlert.metadata.indicators.map((ind: string, i: number) => (
                        <li key={i}>{ind}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedAlert.metadata?.integrity_hash && (
                  <div className="hash-box">
                    <span>SHA-256 log integrity</span>
                    <code>{selectedAlert.metadata.integrity_hash}</code>
                  </div>
                )}

                {!selectedAlert.is_resolved && (
                  <button
                    onClick={() => handleResolveAlert(selectedAlert.id)}
                    className="primary-button"
                    style={{ width: '100%', marginTop: 16 }}
                  >
                    Mark alert resolved
                  </button>
                )}
              </div>
            ) : (
              <div className="empty-state" style={{ padding: '24px 8px' }}>
                Select an alert to inspect its ML indicators and metadata.
              </div>
            )}
          </aside>
        </div>
      </div>
    </Layout>
  )
}
