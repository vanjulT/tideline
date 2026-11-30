import { useT } from '../lib/i18n.js'

export default function Toast({ message, canUndo, onUndo }) {
  const t = useT()
  return (
    <div className="toast" role="status">
      <span>{message}</span>
      {canUndo && (
        <button className="toast-undo" onClick={onUndo}>
          {t('Undo')}
        </button>
      )}
    </div>
  )
}
