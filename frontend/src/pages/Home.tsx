import { Link } from 'react-router-dom'

export default function Home() {
  return (
    <div className="public-page">
      <div className="hero">
        <div className="brand"><div className="brand-mark"><span>+</span></div><div><div className="brand-name">ThreatWeave</div><span className="brand-subtitle">Security intelligence</span></div></div>
        <div className="eyebrow">AI-assisted security operations</div>
        <h1>See the signal<br /><em>inside the noise.</em></h1>
        <p className="hero-copy">ThreatWeave turns security logs into an explainable, prioritized view of what deserves your attention now.</p>
        <div className="hero-actions"><Link to="/login" className="primary-button">Enter console <span aria-hidden="true">→</span></Link><span className="secondary-link">Live detection workspace</span></div>
        <div className="signal-grid"><div className="signal"><strong>01 / Detect</strong><span>Surface unusual behavior as it happens.</span></div><div className="signal"><strong>02 / Connect</strong><span>Trace related events across sources.</span></div><div className="signal"><strong>03 / Act</strong><span>Move from alert to resolution quickly.</span></div></div>
      </div>
    </div>
  )
}
