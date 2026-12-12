type EventHandler = (payload: any) => void

const WS_BASE_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws'

class ThreatWeaveSocket {
  private socket: WebSocket | null = null
  private listeners: Map<string, Set<EventHandler>> = new Map()
  private reconnectTimer: number | null = null
  private pingTimer: number | null = null
  private userId: number | null = null
  private intentionallyClosed = false

  connect(userId?: number) {
    if (userId) this.userId = userId
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return
    }
    this.intentionallyClosed = false
    const url = `${WS_BASE_URL}/alerts`

    try {
      this.socket = new WebSocket(url)

      this.socket.onopen = () => {
        this.emit('status', { connected: true })
        if (this.userId) {
          this.socket?.send(JSON.stringify({ type: 'subscribe', user_id: this.userId }))
        }
        if (this.pingTimer) window.clearInterval(this.pingTimer)
        this.pingTimer = window.setInterval(() => {
          if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify({ type: 'ping' }))
          }
        }, 25000)
      }

      this.socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data)
          if (message?.type) {
            this.emit(message.type, message.data)
          }
        } catch {
          // ignore malformed messages
        }
      }

      this.socket.onclose = () => {
        this.emit('status', { connected: false })
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer)
          this.pingTimer = null
        }
        if (!this.intentionallyClosed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 3000)
        }
      }

      this.socket.onerror = () => {
        this.emit('status', { connected: false })
      }
    } catch {
      this.emit('status', { connected: false })
    }
  }

  disconnect() {
    this.intentionallyClosed = true
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer)
      this.pingTimer = null
    }
    if (this.socket) {
      this.socket.close()
      this.socket = null
    }
  }

  on(eventType: string, handler: EventHandler): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set())
    }
    this.listeners.get(eventType)!.add(handler)
    return () => {
      this.listeners.get(eventType)?.delete(handler)
    }
  }

  private emit(eventType: string, payload: any) {
    const handlers = this.listeners.get(eventType)
    if (!handlers) return
    handlers.forEach((handler) => handler(payload))
  }
}

export const threatSocket = new ThreatWeaveSocket()
