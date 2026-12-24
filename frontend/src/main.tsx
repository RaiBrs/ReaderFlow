import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { errorMessage, listBooks, login, register, SessionExpired, verifyEmail, type Book } from './api'
import { Bookshelf } from './Bookshelf'
import { Brand } from './Brand'
import '@fontsource-variable/inter'
import './styles.css'

function Login({ onLogin, notice, confirmation }: { onLogin: () => void, notice: string, confirmation?: string }) {
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(notice)
  const [status, setStatus] = useState(confirmation ?? '')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    setBusy(true)
    setError('')
    setStatus('')
    try {
      if (creating) {
        await register(email)
        setStatus('Se o e-mail estiver disponível, você receberá um link para criar sua senha. Confira também o spam.')
        return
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
        {!creating && <label>Senha
          <input name="password" type="password" placeholder="Digite sua senha" required maxLength={128}
            autoComplete="current-password" />
        </label>}
        {error && <p role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Aguarde…' : creating ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
      <p className="switch">
        {creating ? 'Já tem uma conta?' : 'Primeira vez por aqui?'}{' '}
        <button disabled={busy} onClick={() => {
          setCreating(!creating)
          setError('')
          setStatus('')
        }}>{creating ? 'Entrar' : 'Criar conta'}</button>
      </p>
    </main>
  )
}

function VerifyEmail({ token, onFinish }: { token: string, onFinish: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const password = String(new FormData(event.currentTarget).get('password'))
    setBusy(true)
    setError('')
    try {
      await verifyEmail(token, password)
      onFinish('E-mail confirmado. Entre com a senha que você acabou de criar.')
    } catch (problem) {
      setError(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  return <main className="access">
    <h1>Crie sua senha.</h1>
    <form onSubmit={submit}>
      <label>Senha
        <input name="password" type="password" autoComplete="new-password" required minLength={15} maxLength={128}
          aria-describedby="password-length" />
      </label>
      <p id="password-length">Use de 15 a 128 caracteres.</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Aguarde…' : 'Confirmar e-mail'}</button>
    </form>
    <p className="switch"><button disabled={busy} onClick={() => onFinish('')}>Voltar ao login</button></p>
  </main>
}

type Screen =
  | { name: 'loading' }
  | { name: 'error', message: string }
  | { name: 'login', notice: string, confirmation?: string }
  | { name: 'verify', token: string }
  | { name: 'books', books: Book[] }

function App() {
  const [screen, setScreen] = useState<Screen>(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('confirmar-email')
    return token ? { name: 'verify', token } : { name: 'loading' }
  })

  useEffect(() => {
    if (screen.name !== 'loading') return
    let active = true
    // A própria consulta à biblioteca verifica se o cookie ainda é válido.
    listBooks().then(books => {
      if (active) setScreen({ name: 'books', books })
    }).catch(error => {
      if (!active) return
      setScreen(error instanceof SessionExpired
        ? { name: 'login', notice: '' }
        : { name: 'error', message: errorMessage(error) })
    })
    return () => { active = false }
  }, [screen.name])

  if (screen.name === 'books') {
    return <Bookshelf initialBooks={screen.books} onExit={notice => setScreen({ name: 'login', notice })} />
  }
  const load = () => setScreen({ name: 'loading' })
  return (
    <>
      <header><div className="bar"><Brand /></div></header>
      {screen.name === 'login' && <Login onLogin={load} notice={screen.notice} confirmation={screen.confirmation} />}
      {screen.name === 'verify' && <VerifyEmail token={screen.token} onFinish={message => {
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        setScreen({ name: 'login', notice: '', confirmation: message })
      }} />}
      {screen.name === 'loading' && <main role="status">Carregando biblioteca…</main>}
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
