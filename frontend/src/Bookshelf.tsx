import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import {
  addBook,
  BookEditConflict,
  deleteBook,
  errorMessage,
  getBook,
  logout,
  SessionExpired,
  startReading,
  updateBook,
  updatePage,
  type Book,
  type BookPatch,
} from './api'
import { Brand } from './Brand'
import { BookProgress } from './BookProgress'
import { BookHighlights, HighlightMaps } from './Highlights'

const number = new Intl.NumberFormat('pt-BR')
const titleOrder = new Intl.Collator('pt-BR')

type Editor = { mode: 'new' } | { mode: 'start' } | { mode: 'details' | 'progress' | 'delete', book: Book }

function compareTitles(a: Book, b: Book) {
  return titleOrder.compare(a.title, b.title) || a.id.localeCompare(b.id)
}

function BookCard({ book, library, onEdit, onOpen }: {
  book: Book
  library: boolean
  onEdit: (editor: Editor) => void
  onOpen: () => void
}) {
  return (
    <article>
      <div className="identity">
        <h2><button className="book-title" onClick={onOpen}>{book.title}</button></h2>
        {book.author && <p>{book.author}</p>}
      </div>
      <BookProgress book={book} />
      <div className="book-actions">
        {library ? <>
          <button onClick={() => onEdit({ mode: 'details', book })} aria-label={'Editar livro ' + book.title}>Editar livro</button>
          <button className="danger" onClick={() => onEdit({ mode: 'delete', book })} aria-label={'Excluir livro ' + book.title}>Excluir</button>
        </> : <>
          <button onClick={onOpen} aria-label={'Destaques de ' + book.title}>Destaques</button>
          <button className="outline" onClick={() => onEdit({ mode: 'progress', book })} aria-label={'Atualizar página de ' + book.title}>
            Atualizar página
          </button>
        </>}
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
  const [mapView, setMapView] = useState(false)
  const [openedId, setOpenedId] = useState<string | null>(null)
  const openedBook = books.find(book => book.id === openedId)
  const [editing, setEditing] = useState<Editor | null>(null)
  const [conflict, setConflict] = useState<BookEditConflict | null>(null)
  const selected = editing?.mode === 'details' ? editing.book : null
  const [busy, setBusy] = useState(false)
  const [mapPending, setMapPending] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const visible = library
    ? [...books].sort(compareTitles)
    : books.filter(book => book.status === 'LENDO')
  const available = editing?.mode === 'start'
    ? books.filter(book => book.status === 'QUERO_LER' && book.currentPage === 0).sort(compareTitles)
    : []
  const count = visible.length === 1 ? '1 livro' : visible.length + ' livros'

  useEffect(() => {
    if (editing) dialog.current?.showModal()
  }, [editing])

  function openEditor(editor: Editor) {
    setEditing(editor)
    setError('')
    setNotice('')
  }

  function resetEditor() {
    setEditing(null)
    setConflict(null)
    setError('')
  }

  async function remove(book: Book) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await deleteBook(book.id)
      setBooks(current => current.filter(item => item.id !== book.id))
      setNotice('Livro excluído: ' + book.title + '.')
      dialog.current?.close()
      heading.current?.focus()
    } catch (error) {
      if (error instanceof SessionExpired) onExit(error.message)
      else setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || editing.mode === 'delete' || busy) return
    const form = event.currentTarget
    const data = new FormData(form, event.nativeEvent.submitter)
    setBusy(true)
    setError('')
    try {
      let saved: Book
      if (editing.mode === 'start') {
        const book = available.find(item => item.id === data.get('bookId'))
        if (!book || book.totalPages === 1) return
        saved = await startReading(book.id)
      } else if (editing.mode === 'progress') {
        saved = await updatePage(conflict?.current ?? editing.book, Number(data.get('currentPage')))
      } else {
        const title = String(data.get('title')).trim()
        const author = String(data.get('author')).trim()
        const totalPages = Number(data.get('totalPages'))
        if (editing.mode === 'new') {
          saved = await addBook(title, author, totalPages)
        } else {
          const original = editing.book
          const patch: BookPatch = {}
          if (title !== original.title) patch.title = title
          if (author !== (original.author ?? '').trim()) patch.author = author || null
          if (totalPages !== original.totalPages) patch.totalPages = totalPages
          if (Object.keys(patch).length === 0) {
            setNotice('Nenhuma alteração.')
            dialog.current?.close()
            return
          }
          // O rascunho continua baseado na abertura do formulário. A nova tentativa
          // usa como referência os valores exibidos após o último conflito.
          saved = await updateBook(conflict?.current ?? original, patch)
        }
      }
      if (editing.mode === 'new') {
        setBooks(current => [saved, ...current])
        setNotice('Livro adicionado. Para começar, abra Em leitura e escolha Nova leitura.')
      } else {
        // Alterar o total também pode mudar o status calculado pela API.
        setBooks(current => current.map(book => book.id === saved.id ? saved : book))
        const moved = !library && saved.status !== 'LENDO'
        const success = editing.mode === 'start' ? 'Leitura iniciada: ' + saved.title + '.'
          : editing.mode === 'details' ? 'Livro atualizado.' : 'Página atualizada.'
        setNotice(moved ? saved.title + ' está na Biblioteca.' : success)
      }
      dialog.current?.close()
    } catch (error) {
      if (error instanceof SessionExpired) onExit(error.message)
      else if (error instanceof BookEditConflict) {
        setBooks(current => current.map(book => book.id === error.current.id ? error.current : book))
        if (editing.mode === 'start') setError(error.message)
        else setConflict(error)
      } else setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setLogoutError('')
    try {
      await logout()
      onExit('')
    } catch (error) {
      if (error instanceof SessionExpired) onExit('')
      else setLogoutError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function openMapBook(id: string) {
    // O mapa pode incluir um livro adicionado após a carga inicial da biblioteca.
    if (!books.some(book => book.id === id)) {
      const book = await getBook(id)
      setBooks(current => [...current, book])
    }
    setOpenedId(id)
    setMapView(false)
  }

  function showLibrary(showAll: boolean) {
    // Ao voltar de um livro ou mapa, a lista começa no topo da página.
    window.scrollTo(0, 0)
    setLibrary(showAll)
    setOpenedId(null)
    setMapView(false)
    setNotice('')
    setError('')
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="bar">
          <Brand />
          <nav aria-label="Leituras">
            <button disabled={mapPending} aria-pressed={!mapView && library} onClick={() => showLibrary(true)}>Biblioteca</button>
            <button disabled={mapPending} aria-pressed={!mapView && !library} onClick={() => showLibrary(false)}>Em leitura</button>
            <button disabled={mapPending} aria-pressed={mapView} onClick={() => {
              showLibrary(false)
              setMapView(true)
            }}>Mapas</button>
          </nav>
          <button className="logout" disabled={busy || mapPending} onClick={signOut}>Sair</button>
          {logoutError && <p role="alert">Não foi possível sair. {logoutError}</p>}
        </div>
      </header>
      {mapView ? <HighlightMaps books={books} onExit={onExit} onLibrary={() => showLibrary(true)}
          busy={mapPending} setBusy={setMapPending}
          openBook={openMapBook} />
        : openedBook ? <BookHighlights key={openedBook.id} book={openedBook} onBack={() => {
            setOpenedId(null)
            // O título da lista volta ao DOM após a renderização.
            requestAnimationFrame(() => heading.current?.focus())
          }}
          onExit={onExit} notice={notice}
          onProgress={() => openEditor({ mode: 'progress', book: openedBook })} />
        : <main>
        <div className="heading">
          <div>
            <h1 ref={heading} tabIndex={-1}>{library ? 'Biblioteca' : 'Em leitura'}</h1>
            <p>{count} {library ? 'na biblioteca' : 'em andamento'}</p>
          </div>
          {library
            ? <button className="primary" onClick={() => openEditor({ mode: 'new' })}>Adicionar livro</button>
            : <button className="primary" onClick={() => openEditor({ mode: 'start' })}>Nova leitura</button>}
        </div>
        <div role="status">{notice}</div>
        {visible.length > 0 ? (
            <ul className={library ? 'list books library-grid' : 'list books'} aria-label={library ? 'Livros da biblioteca' : 'Livros em leitura'}>
              {visible.map(book => <li key={book.id}><BookCard book={book} library={library}
                onEdit={openEditor} onOpen={() => { setNotice(''); setOpenedId(book.id) }} /></li>)}
            </ul>
        ) : (
            <div className="empty">
              <p>{books.length ? 'Escolha Nova leitura para começar um livro da Biblioteca.' : 'Adicione seu primeiro livro para começar.'}</p>
              {!library && <button className="outline" onClick={() => showLibrary(true)}>Abrir biblioteca</button>}
            </div>
        )}
      </main>}
      {editing && <dialog ref={dialog} aria-labelledby="editor-title"
        aria-describedby={editing.mode === 'delete' ? 'delete-warning' : undefined}
        onClose={resetEditor}
        onCancel={event => {
          // O navegador devolve o foco antes de emitir close. Finalize a edição no próprio Escape.
          event.preventDefault()
          if (!busy) {
            dialog.current?.close()
            resetEditor()
          }
        }}>
        {editing.mode === 'delete' ? (
          <div className="confirmation">
            <h2 id="editor-title">Excluir livro?</h2>
            <p id="delete-warning">
              O livro <strong>“{editing.book.title}”</strong> e todos os seus destaques serão excluídos.
              Essa ação não pode ser desfeita.
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="actions">
              <button disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
              <button className="primary delete" disabled={busy} onClick={() => remove(editing.book)}>
                {busy ? 'Excluindo…' : 'Excluir livro'}
              </button>
            </div>
          </div>
        ) : editing.mode === 'start' ? (
          <form onSubmit={save}>
            <h2 id="editor-title">Nova leitura</h2>
            {available.length > 0 ? <>
              <p>Escolha um livro para começar na página 1.</p>
              <ul className="list books" aria-label="Livros ainda não iniciados">
                {available.map(book => <li key={book.id}>
                  <button className="reading-choice" name="bookId" value={book.id} disabled={busy || book.totalPages === 1}>
                    <strong>{book.title}</strong>
                    {book.author && <small>{book.author}</small>}
                    {book.totalPages === 1 && <small>Uma página. Atualize pela Biblioteca para concluir.</small>}
                  </button>
                </li>)}
              </ul>
            </> : <p>Não há livros por iniciar. Adicione um livro à Biblioteca para começar.</p>}
            {error && <p role="alert">{error}</p>}
            {busy && <p role="status">Iniciando leitura…</p>}
            <div className="actions">
              <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
              {!available.length && <button type="button" className="primary" onClick={() => {
                dialog.current?.close()
                showLibrary(true)
              }}>Abrir biblioteca</button>}
            </div>
          </form>
        ) : <form onSubmit={save}>
          <h2 id="editor-title">{editing.mode === 'progress' ? 'Atualizar página' : selected ? 'Editar livro' : 'Adicionar livro'}</h2>
          {editing.mode === 'progress' ? (
            <>
              <p>{editing.book.title}</p>
              <label>Página atual (0 a {number.format(conflict?.current.totalPages ?? editing.book.totalPages)})
                <input name="currentPage" type="number" inputMode="numeric" required
                  defaultValue={editing.book.currentPage} min="0" max={conflict?.current.totalPages ?? editing.book.totalPages} />
              </label>
            </>
          ) : (
            <>
              <label>Título<input name="title" defaultValue={selected?.title} required maxLength={300} pattern=".*\S.*" /></label>
              <label>Autor (opcional)<input name="author" maxLength={200} defaultValue={selected?.author ?? ''} /></label>
              <label>Total de páginas
                <input name="totalPages" type="number" inputMode="numeric" required
                  defaultValue={selected?.totalPages} min={Math.max(1, conflict?.current.currentPage ?? selected?.currentPage ?? 0)}
                  max={2147483647} />
              </label>
            </>
          )}
          {conflict && <div role="alert">
            <p>{conflict.message}</p>
            {editing.mode === 'progress' ? (
              <p>Página atual salva: {conflict.current.currentPage} de {conflict.current.totalPages}</p>
            ) : (
              <>
                <p>Título salvo: {conflict.current.title}</p>
                <p>Autor salvo: {conflict.current.author ?? 'Sem autor'}</p>
                <p>Total de páginas salvo: {conflict.current.totalPages}</p>
              </>
            )}
          </div>}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
            <button className="primary" disabled={busy}>
              {busy ? 'Salvando…' : conflict ? 'Salvar minha edição' : 'Salvar'}
            </button>
          </div>
        </form>}
      </dialog>}
    </div>
  )
}
