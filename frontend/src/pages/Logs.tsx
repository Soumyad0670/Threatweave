import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { logsAPI } from '../services/api'
import { threatSocket } from '../services/websocket'
import { useAuthStore } from '../store'
import Layout from '../components/Layout'

const SCENARIOS = [
  { id: 'brute_force', label: 'Brute force + escalation' },
  { id: 'data_exfiltration', label: 'Data exfiltration' },
  { id: 'privilege_escalation', label: 'Privilege escalation' },
  { id: 'port_scan', label: 'Port scan' },
  { id: 'normal_traffic', label: 'Normal baseline' },
]

export default function Logs() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [resultFilter, setResultFilter] = useState<string>('')
  const [selectedLog, setSelectedLog] = useState<any | null>(null)
  const [statusMessage, setStatusMessage] = useState<string>('')

  // Manual ingestion form
  const [sourceIp, setSourceIp] = useState('192.168.1.105')
  const [eventType, setEventType] = useState('access')
  const [resource, setResource] = useState('/api/users')
  const [action, setAction] = useState('read')
  const [result, setResult] = useState('success')
  const [submitting, setSubmitting] = useState(false)

  const fetchLogs = useCallback(async () => {
    try {
      const res = await logsAPI.getLogs(0, 100, {
        search: search.trim() || undefined,
        result: resultFilter || undefined,
      })
      setLogs(res.data)
      if (res.data.length > 0) {
        setSelectedLog((prev: any) => prev || res.data[0])
      }
    } catch (error) {
      console.error('Error fetching logs:', error)
    } finally {
      setLoading(false)
    }
  }, [search, resultFilter])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  useEffect(() => {
    const offLog = threatSocket.on('log', (newLog) => {
      if (newLog) {
        setLogs((prev) => [newLog, ...prev.filter((l) => l.id !== newLog.id)].slice(0, 100))
      }
    })
    return () => offLog()
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleIngestLog = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setStatusMessage('')
    try {
      const res = await logsAPI.createLog(sourceIp, eventType, resource, action, result, {
        ingested_from: 'console',
      })
      setSelectedLog(res.data)
      setStatusMessage(
        `Ingested log #${res.data.id} · ML score ${((res.data.anomaly_score || 0) * 100).toFixed(1)}%`
      )
      await fetchLogs()
    } catch (error: any) {
      setStatusMessage(error.response?.data?.detail || 'Failed to ingest log.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSimulate = async (scenario: string) => {
    setSubmitting(true)
    setStatusMessage('')
    try {
      const res = await logsAPI.simulateAttack(scenario)
      setStatusMessage(
        `Simulated ${res.data.scenario}: ${res.data.logs_created} logs ingested, ${res.data.alerts_triggered} alert(s) triggered.`
      )
      await fetchLogs()
    } catch (error: any) {
      setStatusMessage(error.response?.data?.detail || 'Simulation failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Layout onLogout={handleLogout} username={user?.username}>
      <div>
        <div className="page-intro">
          <div>
            <div className="eyebrow">Telemetry / real-time pipeline</div>
            <h2>Security logs</h2>
            <p>Inspect raw log streams, verify SHA-256 integrity hashes, and test live ML ingestion.</p>
          </div>
          <div className="filters">
            <input
              className="filter-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter IP, event, resource..."
            />
            <select
              className="filter-select"
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
            >
              <option value="">All results</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
            </select>
          </div>
        </div>

        <div className="panel" style={{ marginBottom: 14 }}>
          <div className="panel-heading" style={{ marginBottom: 14 }}>
            <div>
              <h3 className="panel-title">Ingest log or simulate threat scenario</h3>
              <div className="panel-kicker">Events flow through FeatureExtractor → IsolationForest → Alert Engine → WebSocket</div>
            </div>
            {statusMessage && <span className="status-pill">{statusMessage}</span>}
          </div>

          <form onSubmit={handleIngestLog} className="ingest-form">
            <input
              className="form-input"
              value={sourceIp}
              onChange={(e) => setSourceIp(e.target.value)}
              placeholder="Source IP"
              required
            />
            <select className="form-input" value={eventType} onChange={(e) => setEventType(e.target.value)}>
              <option value="login">login</option>
              <option value="logout">logout</option>
              <option value="access">access</option>
              <option value="auth_failure">auth_failure</option>
              <option value="port_scan">port_scan</option>
              <option value="brute_force">brute_force</option>
              <option value="api_abuse">api_abuse</option>
              <option value="privilege_escalation">privilege_escalation</option>
              <option value="data_exfiltration">data_exfiltration</option>
              <option value="malware_execution">malware_execution</option>
            </select>
            <input
              className="form-input"
              value={resource}
              onChange={(e) => setResource(e.target.value)}
              placeholder="/api/resource"
              required
            />
            <input
              className="form-input"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="action (read, brute_force, exfiltrate)"
              required
            />
            <select className="form-input" value={result} onChange={(e) => setResult(e.target.value)}>
              <option value="success">success</option>
              <option value="failure">failure</option>
            </select>
            <button type="submit" disabled={submitting} className="primary-button" style={{ whiteSpace: 'nowrap' }}>
              {submitting ? 'Sending...' : 'Ingest log'}
            </button>
          </form>

          <div className="scenario-row">
            <span className="timestamp">Quick scenarios:</span>
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                disabled={submitting}
                onClick={() => handleSimulate(sc.id)}
                className="chip"
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="loading-state">
            <div className="spinner" />
            Loading security logs...
          </div>
        ) : (
          <div className="split-grid">
            <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Source IP</th>
                    <th>Event</th>
                    <th>Resource / Action</th>
                    <th>Result</th>
                    <th>ML Score</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const scorePct = Math.round((log.anomaly_score || 0) * 100)
                    const scoreClass = scorePct >= 75 ? 'critical' : scorePct >= 55 ? 'high' : 'low'
                    return (
                      <tr
                        key={log.id}
                        className={selectedLog?.id === log.id ? 'selected-row' : ''}
                        onClick={() => setSelectedLog(log)}
                      >
                        <td className="mono">{new Date(log.timestamp || log.created_at).toLocaleTimeString()}</td>
                        <td className="mono">{log.source_ip}</td>
                        <td>{log.event_type}</td>
                        <td className="mono">{log.resource} <span className="timestamp">({log.action})</span></td>
                        <td>
                          <span className={`badge ${log.result === 'failure' ? 'high' : 'low'}`}>
                            {log.result}
                          </span>
                        </td>
                        <td>
                          <span className={scoreClass} style={{ fontWeight: 700 }}>{scorePct}%</span>
                        </td>
                      </tr>
                    )
                  })}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty-state">No logs match the current filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <aside className="panel detail-panel">
              <div className="panel-heading">
                <div>
                  <h3 className="panel-title">Log telemetry & integrity</h3>
                  <div className="panel-kicker">Payload inspection</div>
                </div>
              </div>
              {selectedLog ? (
                <div className="detail-body">
                  <div className="detail-kv">
                    <div><span>Log ID</span><strong>#{selectedLog.id}</strong></div>
                    <div><span>Source IP</span><strong className="mono">{selectedLog.source_ip}</strong></div>
                    <div><span>Event Type</span><strong>{selectedLog.event_type}</strong></div>
                    <div><span>Resource</span><strong className="mono">{selectedLog.resource}</strong></div>
                    <div><span>Action</span><strong>{selectedLog.action}</strong></div>
                    <div><span>ML Score</span><strong>{((selectedLog.anomaly_score || 0) * 100).toFixed(1)}%</strong></div>
                  </div>
                  {selectedLog.integrity_hash && (
                    <div className="hash-box">
                      <span>SHA-256 Integrity Digest</span>
                      <code>{selectedLog.integrity_hash}</code>
                    </div>
                  )}
                  <div className="hash-box" style={{ marginTop: 12 }}>
                    <span>Raw JSON</span>
                    <pre className="json-pre">{JSON.stringify(selectedLog.raw_data || {}, null, 2)}</pre>
                  </div>
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '24px 8px' }}>Select a log row to inspect details.</div>
              )}
            </aside>
          </div>
        )}
      </div>
    </Layout>
  )
}
