import { careersContent } from '../data/site'

export default function CareersPanel() {
  return (
    <div className="content-panel careers-panel">
      <div className="content-panel-inner">
        <p className="content-eyebrow">Careers</p>
        <h1 className="content-headline">{careersContent.headline}</h1>
        <p className="content-intro">{careersContent.intro}</p>

        <div className="roles-list">
          {careersContent.roles.map((role) => (
            <article key={role.id} className="role-card">
              <div className="role-info">
                <h3>{role.title}</h3>
                <p>{role.location} · {role.type}</p>
              </div>
              <a href={role.link} className="role-apply" onClick={(e) => e.preventDefault()}>
                Apply →
              </a>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
