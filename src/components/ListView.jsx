export default function ListView({ projects, activeFilter, onSelect }) {
  const label = activeFilter ? `Filtered by ${activeFilter}` : 'All projects'

  return (
    <div className="list-view">
      <div className="list-view-header">
        <span className="list-view-count">{projects.length} projects</span>
        <span className="list-view-filter">{label}</span>
      </div>
      <div className="list-view-rows">
        {projects.map((project, i) => (
          <button
            key={project.id}
            className="list-row"
            onClick={() => onSelect(project)}
          >
            <img src={project.thumb} alt="" className="list-row-thumb" />
            <div className="list-row-body">
              <span className="list-row-client">{project.client}</span>
              <span className="list-row-title">{project.title}</span>
              <div className="list-row-tags">
                {project.tags.map((t) => (
                  <span key={t} className="tag-pill">{t}</span>
                ))}
              </div>
            </div>
            <span className="list-row-index">{String(i + 1).padStart(2, '0')}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
