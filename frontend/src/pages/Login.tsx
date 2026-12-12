import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store'

export default function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { login, register } = useAuthStore()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (mode === 'login') {
        await login(username, password)
      } else {
        await register(username, email, password, fullName)
      }
      navigate('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Authentication failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const fillDemoCredentials = () => {
    setMode('login')
    setUsername('admin')
    setPassword('password123')
    setError('')
  }

  return (
    <div className="public-page">
      <div className="hero">
        <div className="brand">
          <div className="brand-mark"><span>+</span></div>
          <div>
            <div className="brand-name">ThreatWeave</div>
            <span className="brand-subtitle">Security intelligence</span>
          </div>
        </div>
        <div className="eyebrow">Authorized access only</div>
        <h1>Welcome<br /><em>back.</em></h1>
        <p className="hero-copy">Your monitoring workspace is ready. Sign in to review live detection activity, ML anomaly scores, and attack paths.</p>
      </div>
      <div className="auth-card">
        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => { setMode('login'); setError('') }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => { setMode('register'); setError('') }}
          >
            Create account
          </button>
        </div>

        <h1>{mode === 'login' ? 'Operator sign in' : 'Register operator'}</h1>
        <p>{mode === 'login' ? 'Use your ThreatWeave credentials to continue.' : 'Provision a new security analyst workspace account.'}</p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="form-label">Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="form-input"
              placeholder="admin"
              required
            />
          </label>

          {mode === 'register' && (
            <>
              <label className="form-label">Full Name
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="form-input"
                  placeholder="SOC Analyst"
                  required
                />
              </label>
              <label className="form-label">Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="form-input"
                  placeholder="analyst@threatweave.io"
                  required
                />
              </label>
            </>
          )}

          <label className="form-label">Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="form-input"
              placeholder="••••••••"
              required
            />
          </label>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" disabled={loading} className="auth-submit">
            {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create & Sign In'}
          </button>
        </form>

        <div className="demo-note">
          <span>Demo access · admin / password123</span>
          <button type="button" onClick={fillDemoCredentials} className="link-button" style={{ marginLeft: 10 }}>
            Auto-fill
          </button>
        </div>
      </div>
    </div>
  )
}
