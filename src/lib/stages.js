// The steps a job goes through. "inbox" and "archived" are not shown on the board.
export const STAGES = [
  { id: 'inbox', label: 'Inbox' },
  { id: 'saved', label: 'Saved', color: 'var(--stage-saved)' },
  { id: 'applied', label: 'Applied', color: 'var(--stage-applied)' },
  { id: 'interview', label: 'Interview', color: 'var(--stage-interview)' },
  { id: 'offer', label: 'Offer', color: 'var(--stage-offer)' },
  { id: 'rejected', label: 'Closed', color: 'var(--stage-closed)' },
  { id: 'archived', label: 'Passed' },
]

export const BOARD_STAGES = STAGES.filter((s) => s.color)
