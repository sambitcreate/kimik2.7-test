import { useCallback, useEffect, useRef, useState } from 'react'

export default function ContactModal({ open, onClose }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const firstInputRef = useRef(null)

  const handleClose = useCallback(() => {
    setSubmitted(false)
    setErrors({})
    setName('')
    setEmail('')
    setMessage('')
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!open) return
    firstInputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, handleClose])

  function validate() {
    const next = {}
    if (!name.trim()) next.name = 'Name is required'
    if (!email.trim()) next.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid email'
    if (!message.trim()) next.message = 'Message is required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!validate()) return
    setSubmitted(true)
  }

  if (!open) return null

  return (
    <>
      <div className="scrim open contact-scrim" onClick={handleClose} aria-hidden="true" />
      <div
        className="contact-modal open"
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-title"
      >
        <button className="detail-close contact-close" onClick={handleClose} aria-label="Close contact form">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {submitted ? (
          <div className="contact-success">
            <h2 id="contact-title">Message sent</h2>
            <p>Thanks for reaching out. We&apos;ll get back to you within 48 hours.</p>
            <button className="btn-cta" onClick={handleClose}>Close</button>
          </div>
        ) : (
          <>
            <h2 id="contact-title" className="contact-title">Let&apos;s Talk</h2>
            <p className="contact-subtitle">Tell us about your project and we&apos;ll respond within 48 hours.</p>
            <form className="contact-form" onSubmit={handleSubmit} noValidate>
              <label className="contact-field">
                <span>Name</span>
                <input
                  ref={firstInputRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={errors.name ? 'invalid' : ''}
                />
                {errors.name && <em>{errors.name}</em>}
              </label>
              <label className="contact-field">
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={errors.email ? 'invalid' : ''}
                />
                {errors.email && <em>{errors.email}</em>}
              </label>
              <label className="contact-field">
                <span>Message</span>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={errors.message ? 'invalid' : ''}
                />
                {errors.message && <em>{errors.message}</em>}
              </label>
              <button type="submit" className="btn-cta contact-submit">Send Message</button>
            </form>
          </>
        )}
      </div>
    </>
  )
}
