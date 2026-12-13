import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store'
import { authAPI } from '../services/api'

export default function Login() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [registering, setRegistering] = useState(false)
  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (registering) {
        await authAPI.register(username, email, password, fullName)
      }
      await login(username, password)
      navigate('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.detail || `${registering ? 'Registration' : 'Login'} failed. Please try again.`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-dark-900 via-dark-800 to-dark-900 flex items-center justify-center p-4">
      <div className="bg-dark-800 rounded-lg shadow-2xl p-8 w-full max-w-md">
        <h1 className="text-3xl font-bold text-white mb-2 text-center">
          ThreatWeave
        </h1>
        <p className="text-gray-400 text-center mb-8">
          Security Intelligence Platform
        </p>

        <form onSubmit={handleLogin} className="space-y-6">
          {registering && <>
            <div>
              <label className="label" htmlFor="full-name">Full name</label>
              <input id="full-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)}
                className="input" autoComplete="name" required />
            </div>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="input" autoComplete="email" required />
            </div>
          </>}
          <div>
            <label className="label" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input"
              autoComplete="username"
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              autoComplete={registering ? 'new-password' : 'current-password'}
              required
            />
          </div>

          {error && (
            <div className="bg-threat-critical bg-opacity-10 border border-threat-critical rounded-lg p-3">
              <p className="text-threat-critical text-sm">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-threat-critical hover:bg-red-700 text-white font-semibold py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (registering ? 'Creating account...' : 'Signing in...') : registering ? 'Create account' : 'Sign In'}
          </button>
        </form>

        <p className="text-gray-400 text-center text-sm mt-6">
          {registering ? 'Already have an account?' : 'New to ThreatWeave?'}{' '}
          <button type="button" className="text-threat-critical hover:underline"
            onClick={() => { setError(''); setRegistering(!registering) }}>
            {registering ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </div>
  )
}
