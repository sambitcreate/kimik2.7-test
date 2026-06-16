import { useEffect, useState } from 'react'

function formatTime(date, timeZone) {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(date)
}

function formatOffset(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    timeZone,
    timeZoneName: 'shortOffset',
  })

  return formatter.formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? ''
}

function getClock(date, timeZone) {
  return {
    time: formatTime(date, timeZone),
    offset: formatOffset(date, timeZone),
  }
}

export function useLiveClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [])

  return {
    newYork: getClock(now, 'America/New_York'),
    newDelhi: getClock(now, 'Asia/Kolkata'),
  }
}
