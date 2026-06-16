import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'portfolio-hint-seen'

function hasSeenHint() {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(STORAGE_KEY)
  } catch {
    return false
  }
}

function markHintSeen() {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(STORAGE_KEY, '1')
    }
  } catch {
    // Browsers can block storage; the hint should still dismiss.
  }
}

export function useFirstVisitHint() {
  const [showHint, setShowHint] = useState(() => !hasSeenHint())

  const dismiss = useCallback(() => {
    markHintSeen()
    setShowHint(false)
  }, [])

  useEffect(() => {
    if (!showHint) return
    const timer = setTimeout(() => dismiss(), 4000)
    return () => clearTimeout(timer)
  }, [showHint, dismiss])

  return { showHint, dismissHint: dismiss }
}
