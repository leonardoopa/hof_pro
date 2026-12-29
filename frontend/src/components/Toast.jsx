import { useCallback, useEffect, useRef, useState } from 'react'

/** Aviso curto no canto. Com `action` ({ label, run }) fica mais tempo e ganha um botão, por exemplo "Desfazer". */
export function useToast() {
  const [toast, setToast] = useState(null)
  const timer = useRef()
  const show = useCallback((text, action = null) => {
    setToast({ text, action })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), action ? 8000 : 2600)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const node = toast ? (
    <div className="toast" role="status">
      <span>{toast.text}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            setToast(null)
            toast.action.run()
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  ) : null
  return [show, node]
}
