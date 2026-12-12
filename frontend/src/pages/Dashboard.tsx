import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { alertsAPI, analyticsAPI, logsAPI } from '../services/api'
import { threatSocket } from '../services/websocket'
import { useAlertStore, useAuthStore } from '../store'
import Layout from '../components/Layout'

export default function Dashboard() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const { setAlerts } = useAlertStore()
  const [summary, setSummary] = useState<any>(null)
  const [alertStats, setAlertStats] = useState<any>(null)
  const [recentAlerts, setRecentAlerts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [simulating, setSimulating] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<string>('Updated just now')

  const fetchData = useCallback(async () => {
    try {
      const [summaryRes, statsRes, alertsRes] = await Promise.all([
        analyticsAPI.getDashboardSummary(),
        alertsAPI.getAlertStats(),
        alertsAPI.getAlerts(0, 20),
      ])
      setSummary(summaryRes.data)
      setAlertStats(statsRes.data)
      setRecentAlerts(alertsRes.data)
      setAlerts(alertsRes.data)
      setLastUpdated(`Synced ${new Date().toLocaleTimeString()}`)
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }, [setAlerts])

  useEffect(() => {
    fetchData()
    const offAlert = threatSocket.on('alert', () => {
      fetchData()
    })
    const offLog = threatSocket.on('log', () => {
      fetchData()
    })
    return () => {
      offAlert()
      offLog()
    }
  }, [fetchData])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleQuickSimulate = async () => {
    setSimulating(true)
    try {
      await logsAPI.simulateAttack('brute_force')
      await fetchData()
    } catch (error) {
      console.error('Simulation failed:', error)
    } finally {
      setSimulating(false)
    }
  }

  if (loading) {
    return (
      <Layout onLogout={handleLogout} username={user?.username}>
        <div className="loading-state">
          <div className="spinner" />
          Loading intelligence summary...
        </div>
      </Layout>
    )
  }

  const trends: Array<{ timestamp: string; count: number }> = summary?.alert_trends || []
  const maxTrend = Math.max(1, ...trends.map((t) => t.count))

  return (
    <Layout onLogout={handleLogout} username={user?.username}>
      <div>
        <div className="page-intro">
          <div>
            <div className="eyebrow">Overview / last 24 hours</div>
            <h2>Welcome, {user?.username || 'operator'}.</h2>
            <p>A live read on security logs, ML anomaly scoring, and active threat signals.</p>
          </div>
          <div className="filters">
            <button onClick={handleQuickSimulate} disabled={simulating} className="action-button">
              {simulating ? 'Simulating...' : '⚡ Simulate attack burst'}
            </button>
            <span className="timestamp">{lastUpdated}</span>
          </div>
        </div>

        <div className="metric-grid">
          <div className="panel metric" style={{ '--accent': 'var(--cyan)' } as React.CSSProperties}>
            <div className="metric-label">Events ingested</div>
            <div className="metric-value">{summary?.log_stats?.total_logs || 0}</div>
            <div className="metric-note positive">
              ↑ {summary?.log_stats?.success_rate || 0}% clean · {summary?.log_stats?.anomalous_logs || 0} anomalous
            </div>
          </div>
          <div className="panel metric" style={{ '--accent': 'var(--red)' } as React.CSSProperties}>
            <div className="metric-label">Critical alerts</div>
            <div className="metric-value critical">{alertStats?.critical_alerts || 0}</div>
            <div className="metric-note warning">Requires immediate review</div>
          </div>
          <div className="panel metric" style={{ '--accent': 'var(--amber)' } as React.CSSProperties}>
            <div className="metric-label">High priority</div>
            <div className="metric-value high">{alertStats?.high_alerts || 0}</div>
            <div className="metric-note">
              Avg ML score {((alertStats?.avg_anomaly_score || 0) * 100).toFixed(1)}%
            </div>
          </div>
          <div className="panel metric" style={{ '--accent': 'var(--green)' } as React.CSSProperties}>
            <div className="metric-label">Unique sources</div>
            <div className="metric-value">{summary?.log_stats?.unique_sources || 0}</div>
            <div className="metric-note">Distinct source IPs tracked</div>
          </div>
        </div>

        <div className="two-column">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Alert activity</h3>
                <div className="panel-kicker">Hourly detection volume from database</div>
              </div>
              <Link to="/analytics" className="link-button">Deep analytics →</Link>
            </div>
            {trends.length === 0 ? (
              <div className="empty-state" style={{ padding: '32px 12px' }}>No alert trend buckets in the last 24h.</div>
            ) : (
              <div className="bars">
                {trends.slice(-12).map((bucket, index) => {
                  const pct = Math.max(12, Math.round((bucket.count / maxTrend) * 100))
                  const hourLabel = bucket.timestamp.slice(11, 16) || `${index}h`
                  return (
                    <div className="bar-wrap" key={bucket.timestamp} title={`${bucket.timestamp}: ${bucket.count} alerts`}>
                      <span className="bar-count">{bucket.count}</span>
                      <div className="bar" style={{ height: `${pct}%` }} />
                      <span className="bar-label">{hourLabel}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Severity mix</h3>
                <div className="panel-kicker">Current alert distribution</div>
              </div>
              <Link to="/alerts" className="link-button">Open queue →</Link>
            </div>
            <div className="severity-list">
              {[
                { label: 'Critical', key: 'critical_alerts', className: 'critical', color: 'var(--red)' },
                { label: 'High', key: 'high_alerts', className: 'high', color: 'var(--amber)' },
                { label: 'Medium', key: 'medium_alerts', className: 'medium', color: '#e8d16b' },
                { label: 'Low', key: 'low_alerts', className: 'low', color: 'var(--green)' },
              ].map((item) => {
                const count = alertStats?.[item.key] || 0
                const total = alertStats?.total_alerts || 1
                return (
                  <div className="severity-row" key={item.key}>
                    <span className={`severity-name ${item.className}`}>{item.label}</span>
                    <div className="track">
                      <div
                        className="track-fill"
                        style={{
                          width: `${Math.min(100, (count / total) * 100)}%`,
                          '--severity': item.color,
                        } as React.CSSProperties}
                      />
                    </div>
                    <span className="severity-count">{count}</span>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        <div className="two-column" style={{ marginTop: 12 }}>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Most active sources</h3>
                <div className="panel-kicker">Where activity & risk are concentrated</div>
              </div>
              <Link to="/graph" className="link-button">View attack graph →</Link>
            </div>
            <div className="source-list">
              {(summary?.top_source_ips || []).slice(0, 5).map((source: any) => (
                <div className="source-row" key={source.ip}>
                  <span className="source-ip">{source.ip}</span>
                  <span className="source-count">
                    {source.count} events · peak {Math.round((source.max_score || 0) * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Triage posture</h3>
                <div className="panel-kicker">Unresolved signals needing a decision</div>
              </div>
              <Link to="/logs" className="link-button">Inspect logs →</Link>
            </div>
            <div className="metric-value" style={{ marginTop: 4 }}>{alertStats?.unresolved_alerts || 0}</div>
            <div className="metric-note warning" style={{ marginBottom: 14 }}>
              Open alerts · {alertStats?.resolved_alerts || 0} resolved
            </div>
            <div className="mini-alert-list">
              {recentAlerts.slice(0, 3).map((alert) => (
                <div key={alert.id} className="mini-alert-row">
                  <span className={`badge ${alert.severity}`}>{alert.severity}</span>
                  <span className="mini-alert-title">{alert.title}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </Layout>
  )
}
