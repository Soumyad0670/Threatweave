import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { analyticsAPI, alertsAPI } from '../services/api'
import { useAuthStore } from '../store'
import Layout from '../components/Layout'

export default function Dashboard() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const [summary, setSummary] = useState<any>(null)
  const [alertStats, setAlertStats] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [summaryRes, statsRes] = await Promise.all([
          analyticsAPI.getDashboardSummary(),
          alertsAPI.getAlertStats(),
        ])
        setSummary(summaryRes.data)
        setAlertStats(statsRes.data)
      } catch (error) {
        console.error('Error fetching dashboard data:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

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
        <div className="page-intro"><div><div className="eyebrow">Overview / last 24 hours</div><h2>Good morning, {user?.username || 'operator'}.</h2><p>A live read on the activity moving through your environment.</p></div><span className="timestamp">Updated just now</span></div>
        <div className="metric-grid">
          <div className="panel metric" style={{ '--accent': 'var(--cyan)' } as React.CSSProperties}><div className="metric-label">Events ingested</div><div className="metric-value">{summary?.log_stats?.total_logs || 0}</div><div className="metric-note positive">↑ {summary?.log_stats?.success_rate || 0}% processed cleanly</div></div>
          <div className="panel metric" style={{ '--accent': 'var(--red)' } as React.CSSProperties}><div className="metric-label">Critical alerts</div><div className="metric-value critical">{alertStats?.critical_alerts || 0}</div><div className="metric-note warning">Requires immediate review</div></div>
          <div className="panel metric" style={{ '--accent': 'var(--amber)' } as React.CSSProperties}><div className="metric-label">High priority</div><div className="metric-value high">{alertStats?.high_alerts || 0}</div><div className="metric-note">Active investigation queue</div></div>
          <div className="panel metric" style={{ '--accent': 'var(--green)' } as React.CSSProperties}><div className="metric-label">Unique sources</div><div className="metric-value">{summary?.log_stats?.unique_sources || 0}</div><div className="metric-note">Distinct source IPs</div></div>
        </div>
        <div className="two-column">
          <section className="panel"><div className="panel-heading"><div><h3 className="panel-title">Alert activity</h3><div className="panel-kicker">Detection volume by recent interval</div></div><span className="eyebrow">24H</span></div><div className="bars">{[32, 48, 38, 65, 52, 74, 46, 86, 63, 77, 57, 92].map((height, index) => <div className="bar-wrap" key={index}><div className="bar" style={{ height: `${height}%` }} /><span className="bar-label">{index * 2}h</span></div>)}</div></section>
          <section className="panel"><div className="panel-heading"><div><h3 className="panel-title">Severity mix</h3><div className="panel-kicker">Current alert distribution</div></div></div><div className="severity-list">{[{ label: 'Critical', key: 'critical_alerts', className: 'critical' }, { label: 'High', key: 'high_alerts', className: 'high' }, { label: 'Medium', key: 'medium_alerts', className: 'medium' }, { label: 'Low', key: 'low_alerts', className: 'low' }].map((item) => { const count = alertStats?.[item.key] || 0; const total = alertStats?.total_alerts || 1; return <div className="severity-row" key={item.key}><span className={`severity-name ${item.className}`}>{item.label}</span><div className="track"><div className={`track-fill ${item.className}`} style={{ width: `${Math.min(100, count / total * 100)}%` }} /></div><span className="severity-count">{count}</span></div> })}</div></section>
        </div>
        <div className="two-column" style={{ marginTop: 12 }}><section className="panel"><div className="panel-heading"><div><h3 className="panel-title">Most active sources</h3><div className="panel-kicker">Where activity is concentrated</div></div></div><div className="source-list">{(summary?.top_source_ips || []).slice(0, 5).map((source: any) => <div className="source-row" key={source.ip}><span className="source-ip">{source.ip}</span><span className="source-count">{source.count} events</span></div>)}</div></section><section className="panel"><div className="panel-heading"><div><h3 className="panel-title">Triage posture</h3><div className="panel-kicker">Unresolved signals needing a decision</div></div></div><div className="metric-value" style={{ marginTop: 8 }}>{alertStats?.unresolved_alerts || 0}</div><div className="metric-note warning">Open alerts across all severities</div></section></div>
      </div>
    </Layout>
  )
}
