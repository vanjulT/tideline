// The steps a job goes through. "inbox" and "archived" are not shown on the board.
export const STAGES = [
  { id: 'inbox', label: 'Inbox' },
  { id: 'saved', label: 'Saved', color: '#7c8aa0' },
  { id: 'applied', label: 'Applied', color: '#1f7a7a' },
  { id: 'interview', label: 'Interview', color: '#c9932a' },
  { id: 'offer', label: 'Offer', color: '#3f9b57' },
  { id: 'rejected', label: 'Closed', color: '#e86a4f' },
  { id: 'archived', label: 'Passed' },
]

export const BOARD_STAGES = STAGES.filter((s) => s.color)
