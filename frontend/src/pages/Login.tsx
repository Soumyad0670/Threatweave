import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      await login(username, password)
      navigate('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="public-page">
      <div className="hero"><div className="brand"><div className="brand-mark"><span>+</span></div><div><div className="brand-name">ThreatWeave</div><span className="brand-subtitle">Security intelligence</span></div></div><div className="eyebrow">Authorized access only</div><h1>Welcome<br /><em>back.</em></h1><p className="hero-copy">Your monitoring workspace is ready. Sign in to review the latest detection activity.</p></div>
      <div className="auth-card">
        <h1>Operator sign in</h1><p>Use your ThreatWeave credentials to continue.</p>
        <form onSubmit={handleLogin} className="auth-form">
          <label className="form-label">Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="form-input"
              placeholder="operator@team"
              required
            />
          </label>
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

          {error && (
            <div className="form-error">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="auth-submit"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="demo-note">Demo access · admin / password123</p>
      </div>
    </div>
  )
}
