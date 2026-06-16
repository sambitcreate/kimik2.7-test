import { useEffect, useRef } from 'react'
import gsap from 'gsap'

export default function DetailPanel({
  project,
  index,
  total,
  onClose,
  onPrev,
  onNext,
  onCaseStudy,
}) {
  const mediaRef = useRef(null)
  const prevIdRef = useRef(null)

  useEffect(() => {
    if (!project || !mediaRef.current) return
    if (prevIdRef.current && prevIdRef.current !== project.id) {
      gsap.fromTo(
        mediaRef.current,
        { opacity: 0, x: 24 },
        { opacity: 1, x: 0, duration: 0.45, ease: 'power2.out' }
      )
    }
    prevIdRef.current = project.id
  }, [project])

  useEffect(() => {
    if (!project) return

    let startY = 0
    const panel = document.querySelector('.detail-panel.open')
    if (!panel) return

    function onTouchStart(e) {
      startY = e.touches[0].clientY
    }

    function onTouchEnd(e) {
      const delta = e.changedTouches[0].clientY - startY
      if (delta > 80) onClose()
    }

    panel.addEventListener('touchstart', onTouchStart, { passive: true })
    panel.addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      panel.removeEventListener('touchstart', onTouchStart)
      panel.removeEventListener('touchend', onTouchEnd)
    }
  }, [project, onClose])

  const indexLabel = index != null && total ? `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}` : null

  return (
    <>
      <div className={`scrim ${project ? 'open' : ''}`} onClick={onClose} aria-hidden={!project} />
      <div
        className={`detail-panel ${project ? 'open' : ''}`}
        aria-hidden={!project}
        role="dialog"
        aria-modal="true"
      >
        {project && (
          <>
            <div className="detail-drag-handle" aria-hidden="true" />
            <div className="detail-media" ref={mediaRef}>
              <img src={project.image} alt={project.title} />
              <button className="detail-close" onClick={onClose} aria-label="Close detail">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
              <div className="detail-nav">
                <button className="detail-nav-btn" onClick={onPrev} aria-label="Previous project">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><polyline points="15 18 9 12 15 6" /></svg>
                </button>
                <button className="detail-nav-btn" onClick={onNext} aria-label="Next project">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><polyline points="9 18 15 12 9 6" /></svg>
                </button>
              </div>
            </div>
            <div className="detail-body">
              {indexLabel && <div className="detail-index">{indexLabel}</div>}
              <div className="detail-client">{project.client}{project.year ? ` · ${project.year}` : ''}</div>
              <h2 className="detail-title">{project.title}</h2>
              <p className="detail-desc">{project.desc}</p>
              <div className="detail-tags">
                {project.tags.map((t) => (
                  <span key={t} className="tag-pill">{t}</span>
                ))}
              </div>
              <button className="btn-case-study" onClick={() => onCaseStudy(project)}>
                View Case Study →
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
