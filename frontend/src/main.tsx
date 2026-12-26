import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { errorMessage, listBooks, login, register, ServerUnavailable, SessionExpired, type Book } from './api'
import { Bookshelf } from './Bookshelf'
import { Brand } from './Brand'
import '@fontsource-variable/inter'
import './styles.css'

function Login({ onLogin, notice }: { onLogin: () => void, notice: string }) {
  const canRegister = import.meta.env.DEV
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(notice)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    setBusy(true)
    setError('')
    try {
      if (creating) {
        await register(email, password)
        setCreating(false)
      }
      await login(email, password)
      onLogin()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="access">
      <h1>{creating ? 'Crie sua conta.' : <>Entre na sua<br />biblioteca.</>}</h1>
      <form onSubmit={submit}>
        <label>E-mail
          <input name="email" type="email" autoComplete="username" placeholder="voce@exemplo.com" required />
        </label>
        <label>Senha
          <input name="password" type="password" placeholder="Digite sua senha" required maxLength={128}
            minLength={creating ? 15 : undefined}
            autoComplete={creating ? 'new-password' : 'current-password'}
            aria-describedby={creating ? 'registration-password-length' : undefined} />
        </label>
        {creating && <p id="registration-password-length">Use de 15 a 128 caracteres.</p>}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Aguarde…' : creating ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
      {canRegister && <p className="switch">
        {creating ? 'Já tem uma conta?' : 'Primeira vez por aqui?'}{' '}
        <button disabled={busy} onClick={() => {
          setCreating(!creating)
          setError('')
        }}>{creating ? 'Entrar' : 'Criar conta'}</button>
      </p>}
    </main>
  )
}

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
  const load = () => setScreen({ name: 'loading', starting: false })
  return (
    <>
      <header><div className="bar"><Brand /></div></header>
      {screen.name === 'login' && <Login onLogin={load} notice={screen.notice} />}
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
