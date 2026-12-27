import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { errorMessage, listBooks, ServerUnavailable, SessionExpired, type Book } from './api'
import { Bookshelf } from './Bookshelf'
import { Brand } from './Brand'
import { Welcome } from './Welcome'
import '@fontsource-variable/inter'
import './styles.css'

type Screen =
  | { name: 'loading', starting: boolean }
  | { name: 'error', message: string }
  | { name: 'login', notice: string }
  | { name: 'books', books: Book[] }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'loading', starting: false })

  useEffect(() => {
    if (screen.name !== 'loading') return
    let active = true
    const controller = new AbortController()
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    const startingTimer = setTimeout(() => {
      if (active) setScreen({ name: 'loading', starting: true })
    }, 3_000)

    async function loadLibrary() {
      try {
        // Somente este GET é repetido; login e gravações não passam por este ciclo.
        const books = await listBooks(controller.signal)
        if (active) setScreen({ name: 'books', books })
      } catch (error) {
        if (!active) return
        if (error instanceof ServerUnavailable) {
          setScreen({ name: 'loading', starting: true })
          // A próxima consulta começa apenas depois de a anterior encerrar.
          retryTimer = setTimeout(loadLibrary, 5_000)
          return
        }
        setScreen(error instanceof SessionExpired
          ? { name: 'login', notice: '' }
          : { name: 'error', message: errorMessage(error) })
      }
    }
    void loadLibrary()
    return () => {
      active = false
      clearTimeout(startingTimer)
      clearTimeout(retryTimer)
      controller.abort()
    }
  }, [screen.name])

  if (screen.name === 'books') {
    return <Bookshelf initialBooks={screen.books} onExit={notice => setScreen({ name: 'login', notice })} />
  }
  if (screen.name === 'login') return <Welcome notice={screen.notice} />
  const load = () => setScreen({ name: 'loading', starting: false })
  return (
    <>
      <header><div className="bar"><Brand /></div></header>
      {screen.name === 'loading' && <main className="access">
        <p role="status">{screen.starting ? 'Iniciando servidor…' : 'Carregando biblioteca…'}</p>
        {screen.starting && <>
          <p>Aguardando o servidor ficar disponível. A biblioteca será carregada automaticamente.</p>
          <button className="outline" onClick={() => setScreen({ name: 'error', message: 'Espera cancelada.' })}>
            Cancelar espera
          </button>
        </>}
      </main>}
      {screen.name === 'error' && (
        <main className="access">
          <p role="alert">{screen.message}</p>
          <button className="outline" onClick={load}>Tentar novamente</button>
        </main>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
