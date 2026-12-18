import { useEffect, useRef, useState, type FormEvent } from 'react'
import { addBook, errorMessage, logout, SessionExpired, updatePage, type Book } from './api'
import { Brand } from './Brand'

const number = new Intl.NumberFormat('pt-BR')

function BookCard({ book, onEdit }: { book: Book, onEdit: () => void }) {
  return (
    <article>
      <div className="identity">
        <h2>{book.title}</h2>
        {book.author && <p>{book.author}</p>}
      </div>
      <button className="outline" onClick={onEdit} aria-label={'Atualizar página de ' + book.title}>
        Atualizar página
      </button>
      <div className="progress">
        <div className="page">
          <span>Página {number.format(book.currentPage)} de {number.format(book.totalPages)}</span>
          <strong>{book.progressPercent}%</strong>
        </div>
        <progress aria-label={'Leitura de ' + book.title} value={book.currentPage} max={book.totalPages} />
        <p>{number.format(book.remainingPages)} {book.remainingPages === 1 ? 'página restante' : 'páginas restantes'}</p>
      </div>
    </article>
  )
}

interface ShelfProps {
  initialBooks: Book[]
  onExit: (notice: string) => void
}

export function Bookshelf({ initialBooks, onExit }: ShelfProps) {
  const [books, setBooks] = useState(initialBooks)
  const [library, setLibrary] = useState(false)
  const [editing, setEditing] = useState<Book | 'new' | null>(null)
  const selected = editing === 'new' ? null : editing
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const visible = library ? books : books.filter(book => book.status === 'LENDO')
  const count = visible.length === 1 ? '1 livro' : visible.length + ' livros'

  useEffect(() => {
    if (editing) dialog.current?.showModal()
  }, [editing])

  function openEditor(book: Book | 'new') {
    setEditing(book)
    setError('')
    setNotice('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setBusy(true)
    setError('')
    try {
      if (selected) {
        const updated = await updatePage(selected.id, Number(data.get('currentPage')))
        setBooks(current => current.map(book => book.id === updated.id ? updated : book))
        const moved = !library && updated.status !== 'LENDO'
        setNotice(moved ? updated.title + ' está na Biblioteca.' : 'Página atualizada.')
      } else {
        const created = await addBook(String(data.get('title')).trim(),
          String(data.get('author')).trim(), Number(data.get('totalPages')))
        setBooks(current => [created, ...current])
        setNotice('Livro adicionado. Atualize a página para iniciar a leitura.')
      }
      dialog.current?.close()
    } catch (error) {
      if (error instanceof SessionExpired) onExit(error.message)
      else setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    try {
      await logout()
      onExit('')
    } catch (error) {
      if (error instanceof SessionExpired) onExit('')
      else setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function showLibrary(showAll: boolean) {
    setLibrary(showAll)
    setNotice('')
    setError('')
  }

  return (
    <>
      <header>
        <div className="bar">
          <Brand />
          <nav aria-label="Leituras">
            <button aria-pressed={!library} onClick={() => showLibrary(false)}>Em leitura</button>
            <button aria-pressed={library} onClick={() => showLibrary(true)}>Biblioteca</button>
          </nav>
          <button className="logout" disabled={busy} onClick={signOut}>Sair</button>
        </div>
      </header>
      <main>
        <div className="heading">
          <div>
            <h1>{library ? 'Biblioteca' : 'Em leitura'}</h1>
            <p>{count} {library ? 'na biblioteca' : 'em andamento'}</p>
          </div>
          {library && <button className="primary" onClick={() => openEditor('new')}>Adicionar livro</button>}
        </div>
        <div role="status">{notice}</div>
        {error && !editing && <p role="alert">{error}</p>}
        <div className="list">
          {visible.map(book => <BookCard key={book.id} book={book} onEdit={() => openEditor(book)} />)}
          {!visible.length && (
            <div className="empty">
              <p>{books.length ? 'Atualize a página de um livro para começar a leitura.' : 'Adicione seu primeiro livro para começar.'}</p>
              {!library && <button className="outline" onClick={() => showLibrary(true)}>Abrir biblioteca</button>}
            </div>
          )}
        </div>
      </main>
      {editing && <dialog ref={dialog} aria-labelledby="editor-title"
        onClose={() => { setEditing(null); setError('') }}
        onCancel={event => { if (busy) event.preventDefault() }}>
        <form onSubmit={save}>
          <h2 id="editor-title">{selected ? 'Atualizar página' : 'Adicionar livro'}</h2>
          {selected ? (
            <>
              <p>{selected.title}</p>
              <label>Página atual (0 a {number.format(selected.totalPages)})
                <input name="currentPage" type="number" inputMode="numeric" required
                  defaultValue={selected.currentPage} min="0" max={selected.totalPages} />
              </label>
            </>
          ) : (
            <>
              <label>Título<input name="title" required pattern=".*\S.*" /></label>
              <label>Autor (opcional)<input name="author" /></label>
              <label>Total de páginas<input name="totalPages" type="number" inputMode="numeric" min="1" required /></label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
            <button className="primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </form>
      </dialog>}
    </>
  )
}
