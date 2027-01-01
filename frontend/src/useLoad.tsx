import { useEffect, useState } from 'react'
import { errorMessage, SessionExpired } from './api'

export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, onExit?: (notice: string) => void, enabled = true) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    load(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result)
    }).catch(problem => {
      if (controller.signal.aborted) return
      controller.abort()
      if (onExit && problem instanceof SessionExpired) onExit(problem.message)
      else setError(errorMessage(problem))
    })
    return () => controller.abort()
  }, [load, onExit, attempt, enabled])
  return {
    data, setData, error,
    retry: () => { setError(''); setAttempt(current => current + 1) },
  }
}

export function LoadStatus({ error, retry, loading }: { error: string, retry: () => void, loading: string }) {
  if (!error) return <p role="status">{loading}</p>
  return <><p role="alert">{error}</p><button className="outline" onClick={retry}>Tentar novamente</button></>
}
