import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { analyticsAPI, mlAPI } from '../services/api'
import { useAuthStore } from '../store'
import Layout from '../components/Layout'

export default function Analytics() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const [summary, setSummary] = useState<any>(null)
  const [mlStatus, setMlStatus] = useState<any>(null)
  const [trends, setTrends] = useState<Array<{ timestamp: string; count: number }>>([])
  const [loading, setLoading] = useState(true)
  const [retraining, setRetraining] = useState(false)
  const [retrainMsg, setRetrainMsg] = useState('')

  const fetchAll = useCallback(async () => {
    try {
      const [sumRes, mlRes, trendRes] = await Promise.all([
        analyticsAPI.getDashboardSummary(),
        mlAPI.getStatus(),
        analyticsAPI.getAlertTrends(72),
      ])
      setSummary(sumRes.data)
      setMlStatus(mlRes.data)
      setTrends(trendRes.data?.trends || [])
    } catch (error) {
      console.error('Error loading analytics:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleRetrain = async () => {
    setRetraining(true)
    setRetrainMsg('')
    try {
      const res = await mlAPI.retrain()
      setMlStatus(res.data)
      setRetrainMsg(`Retrained on ${res.data.training_samples} samples.`)
    } catch (error) {
      console.error('Retrain failed:', error)
      setRetrainMsg('Retraining failed.')
    } finally {
      setRetraining(false)
    }
  }

  if (loading) {
    return (
      <Layout onLogout={handleLogout} username={user?.username}>
        <div className="loading-state">
          <div className="spinner" />
          Loading analytics and ML telemetry...
        </div>
      </Layout>
    )
  }

  const alertsByType: Record<string, number> = summary?.alerts_by_type || {}
  const maxType = Math.max(1, ...Object.values(alertsByType))
  const scoreBuckets: Record<string, number> = mlStatus?.score_distribution || {}
  const maxBucket = Math.max(1, ...Object.values(scoreBuckets))
  const maxTrend = Math.max(1, ...trends.map((t) => t.count))

  return (
    <Layout onLogout={handleLogout} username={user?.username}>
      <div>
        <div className="page-intro">
          <div>
            <div className="eyebrow">Intelligence / ML & trends</div>
            <h2>Analytics & ML engine</h2>
            <p>Inspect IsolationForest anomaly scoring distributions, threat vectors, and top sources.</p>
          </div>
          <div className="filters">
            {retrainMsg && <span className="status-pill">{retrainMsg}</span>}
            <button onClick={handleRetrain} disabled={retraining} className="primary-button">
              {retraining ? 'Retraining...' : 'Retrain ML model'}
            </button>
          </div>
        </div>

        <div className="metric-grid">
          <div className="panel metric" style={{ '--accent': 'var(--cyan)' } as React.CSSProperties}>
            <div className="metric-label">Model status</div>
            <div className="metric-value" style={{ fontSize: 24 }}>{mlStatus?.is_trained ? 'Trained & Ready' : 'Not Trained'}</div>
            <div className="metric-note positive">{mlStatus?.model_type}</div>
          </div>
          <div className="panel metric" style={{ '--accent': 'var(--green)' } as React.CSSProperties}>
            <div className="metric-label">Training samples</div>
            <div className="metric-value">{mlStatus?.training_samples || 0}</div>
            <div className="metric-note">Threshold {((mlStatus?.threshold || 0.65) * 100).toFixed(0)}%</div>
          </div>
          <div className="panel metric" style={{ '--accent': 'var(--amber)' } as React.CSSProperties}>
            <div className="metric-label">Scored events</div>
            <div className="metric-value">{mlStatus?.total_scored_logs || 0}</div>
            <div className="metric-note warning">{mlStatus?.anomalous_logs || 0} flagged anomalous</div>
          </div>
          <div className="panel metric" style={{ '--accent': 'var(--red)' } as React.CSSProperties}>
            <div className="metric-label">Unique event types</div>
            <div className="metric-value">{summary?.log_stats?.unique_events || 0}</div>
            <div className="metric-note">Across {summary?.log_stats?.unique_sources || 0} source IPs</div>
          </div>
        </div>

        <div className="two-column" style={{ marginBottom: 12 }}>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">ML anomaly score distribution</h3>
                <div className="panel-kicker">Histogram of scored logs across risk bands</div>
              </div>
            </div>
            <div className="severity-list">
              {Object.entries(scoreBuckets).map(([bucket, count]) => (
                <div className="severity-row" key={bucket} style={{ gridTemplateColumns: '150px 1fr 36px' }}>
                  <span className="severity-name">{bucket}</span>
                  <div className="track">
                    <div
                      className="track-fill"
                      style={{
                        width: `${Math.round((count / maxBucket) * 100)}%`,
                        '--severity': bucket.startsWith('critical')
                          ? 'var(--red)'
                          : bucket.startsWith('elevated')
                          ? 'var(--amber)'
                          : 'var(--cyan)',
                      } as React.CSSProperties}
                    />
                  </div>
                  <span className="severity-count">{count}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Alerts by threat type</h3>
                <div className="panel-kicker">Detected attack classifications</div>
              </div>
            </div>
            <div className="severity-list">
              {Object.entries(alertsByType).map(([type, count]) => (
                <div className="severity-row" key={type} style={{ gridTemplateColumns: '150px 1fr 36px' }}>
                  <span className="severity-name mono">{type}</span>
                  <div className="track">
                    <div
                      className="track-fill"
                      style={{
                        width: `${Math.round((count / maxType) * 100)}%`,
                        '--severity': 'var(--amber)',
                      } as React.CSSProperties}
                    />
                  </div>
                  <span className="severity-count">{count}</span>
                </div>
              ))}
              {Object.keys(alertsByType).length === 0 && (
                <div className="empty-state" style={{ padding: '18px 8px' }}>No alert classifications recorded yet.</div>
              )}
            </div>
          </section>
        </div>

        <div className="two-column">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">72h hourly alert trend</h3>
                <div className="panel-kicker">Alert volume over time</div>
              </div>
            </div>
            {trends.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 8px' }}>No hourly trend buckets available.</div>
            ) : (
              <div className="bars">
                {trends.map((t) => (
                  <div className="bar-wrap" key={t.timestamp} title={`${t.timestamp}: ${t.count}`}>
                    <span className="bar-count">{t.count}</span>
                    <div className="bar" style={{ height: `${Math.max(12, Math.round((t.count / maxTrend) * 100))}%` }} />
                    <span className="bar-label">{t.timestamp.slice(11, 16)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3 className="panel-title">Top source IPs</h3>
                <div className="panel-kicker">Volume and peak ML risk</div>
              </div>
            </div>
            <div className="source-list">
              {(summary?.top_source_ips || []).map((src: any) => (
                <div className="source-row" key={src.ip}>
                  <span className="source-ip">{src.ip}</span>
                  <span className="source-count">
                    {src.count} events · peak {Math.round((src.max_score || 0) * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </Layout>
  )
}
