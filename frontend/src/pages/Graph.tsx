import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { graphAPI } from '../services/api'
import { threatSocket } from '../services/websocket'
import { useAuthStore } from '../store'
import Layout from '../components/Layout'

interface GraphNode {
  id: string
  label: string
  node_type: 'ip' | 'resource' | 'alert'
  risk_score: number
  event_count: number
  metadata: Record<string, any>
}

interface GraphEdge {
  id: string
  source: string
  target: string
  relationship: string
  severity?: string
  count: number
}

export default function Graph() {
  const navigate = useNavigate()
  const { logout, user } = useAuthStore()
  const [nodes, setNodes] = useState<GraphNode[]>([])
  const [edges, setEdges] = useState<GraphEdge[]>([])
  const [chains, setChains] = useState<any[]>([])
  const [neo4jConnected, setNeo4jConnected] = useState(false)
  const [selectedIp, setSelectedIp] = useState<string>('')
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchGraph = useCallback(async (ipFilter?: string) => {
    try {
      const res = ipFilter
        ? await graphAPI.getAttackPathByIp(ipFilter)
        : await graphAPI.getAttackPaths(120)
      setNodes(res.data.nodes || [])
      setEdges(res.data.edges || [])
      setChains(res.data.attack_chains || [])
      setNeo4jConnected(!!res.data.neo4j_connected)
      if (!selectedNode && res.data.nodes?.length > 0) {
        setSelectedNode(res.data.nodes[0])
      }
    } catch (error) {
      console.error('Error loading attack graph:', error)
    } finally {
      setLoading(false)
    }
  }, [selectedNode])

  useEffect(() => {
    fetchGraph(selectedIp || undefined)
  }, [fetchGraph, selectedIp])

  useEffect(() => {
    const offAlert = threatSocket.on('alert', () => fetchGraph(selectedIp || undefined))
    return () => offAlert()
  }, [fetchGraph, selectedIp])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  // Compute clean layered SVG coordinates (IPs -> Resources -> Alerts)
  const layout = useMemo(() => {
    const ips = nodes.filter((n) => n.node_type === 'ip').slice(0, 8)
    const resources = nodes.filter((n) => n.node_type === 'resource').slice(0, 10)
    const alerts = nodes.filter((n) => n.node_type === 'alert').slice(0, 8)

    const maxRows = Math.max(ips.length, resources.length, alerts.length, 1)
    const height = Math.max(420, maxRows * 68 + 60)
    const width = 920

    const pos = new Map<string, { x: number; y: number }>()
    const placeColumn = (list: GraphNode[], x: number) => {
      const step = height / (list.length + 1)
      list.forEach((node, idx) => {
        pos.set(node.id, { x, y: Math.round(step * (idx + 1)) })
      })
    }

    placeColumn(ips, 120)
    placeColumn(resources, 460)
    placeColumn(alerts, 790)

    const visibleNodes = [...ips, ...resources, ...alerts]
    const visibleEdges = edges.filter((e) => pos.has(e.source) && pos.has(e.target))

    return { width, height, pos, visibleNodes, visibleEdges }
  }, [nodes, edges])

  const nodeColor = (node: GraphNode) => {
    if (node.node_type === 'alert' || node.risk_score >= 0.85) return '#ff6b6b'
    if (node.risk_score >= 0.65) return '#f6b95d'
    if (node.node_type === 'resource') return '#61e6dc'
    return '#66d39a'
  }

  const uniqueIps = useMemo(
    () => chains.map((c) => c.source_ip),
    [chains]
  )

  return (
    <Layout onLogout={handleLogout} username={user?.username}>
      <div>
        <div className="page-intro">
          <div>
            <div className="eyebrow">Graph modeling / attack reconstruction</div>
            <h2>Threat & attack path graph</h2>
            <p>Trace how source IPs interact with resources and escalate into security alerts.</p>
          </div>
          <div className="filters">
            <select
              className="filter-select"
              value={selectedIp}
              onChange={(e) => setSelectedIp(e.target.value)}
            >
              <option value="">All source IPs ({uniqueIps.length})</option>
              {uniqueIps.map((ip) => (
                <option key={ip} value={ip}>{ip}</option>
              ))}
            </select>
            <span className="status-pill">
              {neo4jConnected ? 'Neo4j connected' : 'Built-in SQL graph engine'}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="loading-state">
            <div className="spinner" />
            Reconstructing attack paths...
          </div>
        ) : (
          <>
            <div className="split-grid" style={{ marginBottom: 14 }}>
              <section className="panel graph-panel">
                <div className="panel-heading" style={{ marginBottom: 12 }}>
                  <div>
                    <h3 className="panel-title">Entity relationship topology</h3>
                    <div className="panel-kicker">Source IP → Target Resource → Triggered Alert ({layout.visibleNodes.length} nodes · {layout.visibleEdges.length} edges)</div>
                  </div>
                  <div className="legend-row">
                    <span className="legend-item"><i style={{ background: '#66d39a' }} />Benign</span>
                    <span className="legend-item"><i style={{ background: '#61e6dc' }} />Resource</span>
                    <span className="legend-item"><i style={{ background: '#f6b95d' }} />Elevated</span>
                    <span className="legend-item"><i style={{ background: '#ff6b6b' }} />Critical / Alert</span>
                  </div>
                </div>

                {layout.visibleNodes.length === 0 ? (
                  <div className="empty-state">No graph telemetry available yet. Ingest or simulate logs to build attack paths.</div>
                ) : (
                  <div className="svg-scroll">
                    <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="attack-svg">
                      <defs>
                        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f647d" />
                        </marker>
                      </defs>

                      <text x="120" y="24" textAnchor="middle" className="svg-col-label">SOURCE IPs</text>
                      <text x="460" y="24" textAnchor="middle" className="svg-col-label">TARGET RESOURCES</text>
                      <text x="790" y="24" textAnchor="middle" className="svg-col-label">SECURITY ALERTS</text>

                      {layout.visibleEdges.map((edge) => {
                        const s = layout.pos.get(edge.source)!
                        const t = layout.pos.get(edge.target)!
                        const cx = (s.x + t.x) / 2
                        const stroke =
                          edge.severity === 'critical'
                            ? '#ff6b6b'
                            : edge.severity === 'high'
                            ? '#f6b95d'
                            : '#2e4157'
                        return (
                          <g key={edge.id}>
                            <path
                              d={`M ${s.x + 68} ${s.y} C ${cx} ${s.y}, ${cx} ${t.y}, ${t.x - 68} ${t.y}`}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={edge.severity ? 2 : 1.25}
                              strokeOpacity={0.75}
                              markerEnd="url(#arrow)"
                            />
                          </g>
                        )
                      })}

                      {layout.visibleNodes.map((node) => {
                        const p = layout.pos.get(node.id)!
                        const color = nodeColor(node)
                        const isSelected = selectedNode?.id === node.id
                        const shortLabel = node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label
                        return (
                          <g
                            key={node.id}
                            transform={`translate(${p.x}, ${p.y})`}
                            style={{ cursor: 'pointer' }}
                            onClick={() => setSelectedNode(node)}
                          >
                            <rect
                              x={-68}
                              y={-20}
                              width={136}
                              height={40}
                              rx={4}
                              fill="#0e1621"
                              stroke={isSelected ? '#ffffff' : color}
                              strokeWidth={isSelected ? 2 : 1.3}
                            />
                            <circle cx={-54} cy={0} r={4} fill={color} />
                            <text x={-44} y={4} className="svg-node-label">{shortLabel}</text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                )}
              </section>

              <aside className="panel detail-panel">
                <div className="panel-heading">
                  <div>
                    <h3 className="panel-title">Node inspection</h3>
                    <div className="panel-kicker">Selected entity telemetry</div>
                  </div>
                </div>
                {selectedNode ? (
                  <div className="detail-body">
                    <span className="badge medium">{selectedNode.node_type}</span>
                    <h4 className="detail-title" style={{ marginTop: 10 }}>{selectedNode.label}</h4>
                    <div className="detail-kv">
                      <div><span>Risk score</span><strong>{(selectedNode.risk_score * 100).toFixed(1)}%</strong></div>
                      <div><span>Event count</span><strong>{selectedNode.event_count}</strong></div>
                    </div>
                    {selectedNode.node_type === 'ip' && (
                      <button
                        className="action-button"
                        style={{ width: '100%', marginTop: 14 }}
                        onClick={() => setSelectedIp(selectedNode.label === selectedIp ? '' : selectedNode.label)}
                      >
                        {selectedIp === selectedNode.label ? 'Show all IPs' : `Isolate ${selectedNode.label}`}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="empty-state" style={{ padding: '24px 8px' }}>Click any node in the graph to inspect it.</div>
                )}
              </aside>
            </div>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3 className="panel-title">Reconstructed attack chains</h3>
                  <div className="panel-kicker">Chronological progression grouped by source IP</div>
                </div>
              </div>
              <div className="chain-list">
                {chains.slice(0, 6).map((chain) => (
                  <div className="chain-card" key={chain.source_ip}>
                    <div className="chain-header">
                      <div>
                        <span className="source-ip">{chain.source_ip}</span>
                        <span className="timestamp" style={{ marginLeft: 12 }}>
                          {chain.event_count} events · {chain.alert_count} alert(s)
                        </span>
                      </div>
                      <span className={`badge ${chain.max_risk >= 0.85 ? 'critical' : chain.max_risk >= 0.65 ? 'high' : 'low'}`}>
                        Peak risk {Math.round(chain.max_risk * 100)}%
                      </span>
                    </div>
                    <div className="chain-steps">
                      {chain.steps.map((step: any) => (
                        <div className="chain-step" key={step.log_id}>
                          <span className="mono">{step.event_type}</span>
                          <span className="timestamp">→ {step.resource} ({step.action})</span>
                          <span className={step.anomaly_score >= 0.65 ? 'critical' : 'low'}>
                            {Math.round(step.anomaly_score * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </Layout>
  )
}
