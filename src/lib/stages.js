// The steps a job goes through. "inbox" and "archived" are not shown on the board.
export const STAGES = [
  { id: 'inbox', label: 'Inbox' },
  { id: 'saved', label: 'Saved', color: '#6F8BB3' },
  { id: 'applied', label: 'Applied', color: '#56C6E8' },
  { id: 'interview', label: 'Interview', color: '#FFB020' },
  { id: 'offer', label: 'Offer', color: '#6FE3A8' },
  { id: 'rejected', label: 'Closed', color: '#FF7A6B' },
  { id: 'archived', label: 'Passed' },
]

export const BOARD_STAGES = STAGES.filter((s) => s.color)
