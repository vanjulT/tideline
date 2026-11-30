export default function Toast({ message, canUndo, onUndo }) {
  return (
    <div className="toast" role="status">
      <span>{message}</span>
      {canUndo && (
        <button className="toast-undo" onClick={onUndo}>
          Undo
        </button>
      )}
    </div>
  )
}
