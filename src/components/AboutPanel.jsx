import { aboutContent } from '../data/site'

export default function AboutPanel() {
  return (
    <div className="content-panel about-panel">
      <div className="content-panel-inner">
        <p className="content-eyebrow">About</p>
        <h1 className="content-headline">{aboutContent.headline}</h1>
        <p className="content-intro">{aboutContent.intro}</p>

        <div className="capabilities-grid">
          {aboutContent.capabilities.map((cap) => (
            <article key={cap.title} className="capability-card">
              <h3>{cap.title}</h3>
              <p>{cap.desc}</p>
            </article>
          ))}
        </div>

        <div className="stats-row">
          {aboutContent.stats.map((stat) => (
            <div key={stat.label} className="stat-item">
              <span className="stat-value">{stat.value}</span>
              <span className="stat-label">{stat.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
