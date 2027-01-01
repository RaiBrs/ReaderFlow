import { useEffect, useRef, useState, type FormEvent } from 'react'
import { errorMessage, getCsrf, getSignupTerms } from './api'
import { Brand } from './Brand'
import { LoadStatus, useLoad } from './useLoad'
import './welcome.css'

const googleLogin = '/api/oauth2/authorization/google'

function GoogleIcon() {
  return <img src="/google-g.png" width="20" height="20" alt="" />
}

function SignUp({ onBack }: { onBack: () => void }) {
  const { data: document, error: loadError, retry } = useLoad(getSignupTerms)
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const csrfField = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!document || !accepted || submitting) return
    const form = event.currentTarget
    setSubmitting(true)
    setError('')
    try {
      const csrf = await getCsrf()
      if (!csrfField.current) return
      if (!form.reportValidity()) {
        setSubmitting(false)
        return
      }
      if (typeof csrf.parameterName !== 'string' || !csrf.parameterName) {
        throw new Error('Falha ao validar a sessão. Recarregue a página.')
      }
      // O navegador segue o redirecionamento do Google após enviar o formulário.
      csrfField.current.name = csrf.parameterName
      csrfField.current.value = csrf.token
      form.submit()
    } catch (problem) {
      setError(errorMessage(problem))
      setSubmitting(false)
    }
  }

  return (
    <main className="signup">
      <button className="back-link" autoFocus disabled={submitting} onClick={onBack}>← Voltar</button>
      <Brand />
      <h1>Criar conta</h1>
      <p>Use seu Gmail para criar uma biblioteca privada.</p>
      {!document ? <LoadStatus error={loadError} retry={retry} loading="Carregando termos de uso…" /> : (
        <form action={googleLogin} method="post" onSubmit={submit}>
          <input type="hidden" name="termsVersion" value={document.version} />
          <input type="hidden" ref={csrfField} />
          <details>
            <summary>Termos de uso</summary>
            <p>{document.terms}</p>
          </details>
          <details>
            <summary>Aviso de coleta e política de privacidade</summary>
            <p>{document.privacy}</p>
          </details>
          <label className="consent">
            <input type="checkbox" name="accepted" value="true" required checked={accepted}
              onChange={event => setAccepted(event.target.checked)} />
            <span>Concordo com os termos de uso e declaro que li o aviso de coleta e a política de privacidade.</span>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="google-login" disabled={!accepted || submitting}>
            <GoogleIcon />{submitting ? 'Aguarde…' : 'Criar conta com Google'}
          </button>
        </form>
      )}
    </main>
  )
}

export function Welcome({ notice }: { notice: string }) {
  const [creating, setCreating] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [message] = useState(() => {
    const result = new URLSearchParams(window.location.search).get('login')
    if (result === 'consent') return 'Para criar sua conta, escolha Começar e aceite os termos de uso.'
    if (result === 'limited') return 'Muitas tentativas. Aguarde 15 minutos e tente novamente.'
    if (result === 'error') return 'Não foi possível entrar. Use uma conta Gmail verificada e tente novamente.'
    return notice
  })

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.has('login')) {
      url.searchParams.delete('login')
      window.history.replaceState(null, '', url)
    }
  }, [])

  if (creating) return <SignUp onBack={() => setCreating(false)} />

  return (
    <div className="welcome">
      <header>
        <Brand />
        <nav aria-label="Acesso">
          <button onClick={() => dialog.current?.showModal()}>Entrar</button>
          <button className="primary" onClick={() => setCreating(true)}>Começar</button>
        </nav>
      </header>
      <main>
        {message && <p role="alert">{message}</p>}
        <section className="intro">
          <div>
            <h1>O conhecimento começa com uma <em>pergunta.</em></h1>
            <p>Guarde passagens dos seus livros e conecte as ideias que merecem uma segunda leitura.</p>
            <button onClick={() => setCreating(true)}>Começar no ReaderFlow</button>
          </div>
          <picture>
            <source type="image/webp" srcSet="/caderno-de-campo-660.webp 660w, /caderno-de-campo-1000.webp 1000w"
              sizes="(max-width: 720px) 330px, (max-width: 1391px) 34vw, 470px" />
            <img src="/caderno-de-campo.png" width="1254" height="1254" alt="" loading="lazy" decoding="async" />
          </picture>
        </section>
        <section className="reading-example" aria-label="Exemplo de anotação">
          <div>
            <h2>Observação</h2>
            <p>A Lua muda de fase. Em algumas imagens, os anéis de Saturno parecem uma linha fina.</p>
          </div>
          <div>
            <h2>Pergunta</h2>
            <p>Como a nossa posição na Terra muda o que vemos no céu?</p>
          </div>
          <div>
            <h2>Conexão</h2>
            <p>Rever o capítulo sobre órbitas e comparar as fases da Lua com a inclinação dos anéis de Saturno.</p>
          </div>
        </section>
      </main>
      <dialog ref={dialog} aria-labelledby="login-title">
        <Brand />
        <h2 id="login-title">Entrar no ReaderFlow</h2>
        <a className="google-login" href={googleLogin}>
          <GoogleIcon />Entrar com Google
        </a>
        <button className="close-login" aria-label="Fechar" onClick={() => dialog.current?.close()}>×</button>
      </dialog>
    </div>
  )
}
