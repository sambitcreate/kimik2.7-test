export default function FilterMenu({ open, allTags, activeFilter, onToggle, onClear, matchCount }) {
  return (
    <>
      <div className={`filter-menu ${open ? 'open' : ''}`} role="menu" aria-hidden={!open}>
        <button
          className={`filter-chip ${!activeFilter ? 'active' : ''}`}
          onClick={onClear}
          role="menuitem"
        >
          All
        </button>
        {allTags.map((tag) => (
          <button
            key={tag}
            className={`filter-chip ${activeFilter === tag ? 'active' : ''}`}
            onClick={() => onToggle(tag)}
            role="menuitem"
          >
            {tag}
          </button>
        ))}
      </div>
      {matchCount === 0 && activeFilter && (
        <div className="filter-empty" role="status">
          No projects match &ldquo;{activeFilter}&rdquo;
        </div>
      )}
    </>
  )
}
