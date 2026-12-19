import { useEffect, useRef, useState } from 'react'

// A button you press and hold. A fill grows across it; let go early and it drains back.
// Mouse, touch and keyboard (Space or Enter) all work.
export default function HoldButton({ onConfirm, ms = 900, className = 'btn', hint, children }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef(null)

  function start() {
    if (timer.current) return
    setHolding(true)
    timer.current = setTimeout(() => {
      timer.current = null
      setHolding(false)
      onConfirm()
    }, ms)
  }

  function cancel() {
    clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <button
      type="button"
      className={`${className} hold-btn ${holding ? 'holding' : ''}`}
      style={{ '--hold-ms': `${ms}ms` }}
      title={hint}
      onPointerDown={(e) => {
        if (e.button === 0) start()
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') cancel()
      }}
      onBlur={cancel}
    >
      <span className="hold-fill" aria-hidden="true" />
      <span className="hold-label">{children}</span>
    </button>
  )
}
