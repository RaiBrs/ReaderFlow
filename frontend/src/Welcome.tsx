import { useEffect, useRef, useState } from 'react'
import { Brand } from './Brand'
import './welcome.css'

const googleLogin = '/api/oauth2/authorization/google'

function GoogleIcon() {
  return <img src="/google-g.png" width="20" height="20" alt="" />
}

function SignUp({ onBack }: { onBack: () => void }) {
  const [accepted, setAccepted] = useState(false)

  return (
    <main className="signup">
      <button className="back-link" autoFocus onClick={onBack}>← Voltar</button>
      <Brand />
      <h1>Criar conta</h1>
      <p>Use seu Gmail para criar uma biblioteca privada.</p>
      <form action={googleLogin}>
        <details>
          <summary>Termos de uso</summary>
          <p>Use sua conta para organizar suas leituras. Você é responsável pelo conteúdo que decide guardar.</p>
        </details>
        <details>
          <summary>Aviso de coleta e política de privacidade</summary>
          <p>O ReaderFlow recebe do Google seu e-mail e um identificador de conta. Seus livros, páginas, destaques e mapas ficam associados à sua biblioteca privada.</p>
        </details>
        <label className="consent">
          <input type="checkbox" required checked={accepted} onChange={event => setAccepted(event.target.checked)} />
          <span>Concordo com os termos de uso e declaro que li o aviso de coleta e a política de privacidade.</span>
        </label>
        <button className="google-login" disabled={!accepted}>
          <GoogleIcon />Criar conta com Google
        </button>
      </form>
    </main>
  )
}

export function Welcome({ notice }: { notice: string }) {
  const [creating, setCreating] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [message] = useState(() => {
    const result = new URLSearchParams(window.location.search).get('login')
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
          <img src="/caderno-de-campo.png" alt="" />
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
