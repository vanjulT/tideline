import { useEffect, useState } from 'react'

// The value, once it has stopped changing for a moment. For requests that depend on what you
// type: one request when you finish, not one per letter.
export function useDebounced(value, ms = 700) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}
