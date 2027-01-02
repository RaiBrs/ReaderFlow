import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  changeLink, deleteHighlight, errorMessage, getMapOverview, listHighlightEntries, listHighlightMaps, saveHighlightMap,
  deleteHighlightMap, HighlightEditConflict, listHighlights, MapEditConflict, saveHighlight, SessionExpired, updateHighlight,
  type Book, type Highlight, type HighlightEntry, type HighlightLink, type HighlightMap,
} from './api'
import { BookProgress } from './BookProgress'
import { LoadStatus, useLoad } from './useLoad'

type Exit = (notice: string) => void

function pageLabel(item: Highlight) {
  return item.page === null ? 'Sem página' : 'Pág. ' + item.page
}

function textExcerpt(item: Highlight) {
  const line = item.content?.trim().replace(/\s+/g, ' ') ?? ''
  return line.length > 75 ? line.slice(0, 74) + '…' : line
}

function highlightLabel(item: Highlight, bookTitle?: string) {
  const book = bookTitle ? ' de ' + bookTitle : ''
  const page = item.page === null ? '' : ' da página ' + item.page
  const text = textExcerpt(item)
  return 'destaque' + book + page + (text ? ': ' + text : '')
}

function compareHighlights(first: Highlight, second: Highlight) {
  const firstPage = first.page ?? Number.MAX_SAFE_INTEGER
  const secondPage = second.page ?? Number.MAX_SAFE_INTEGER
  return firstPage - secondPage || first.id.localeCompare(second.id)
}

function normalizeSearch(text: string) {
  return text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
}

type HighlightEditor = { mode: 'new' } | { mode: 'edit' | 'delete', item: Highlight }

export function BookHighlights({ book, onBack, onExit, onProgress, notice: progressNotice }: {
  book: Book
  onBack: () => void
  onExit: Exit
  onProgress: () => void
  notice: string
}) {
  const [load] = useState(() => (signal: AbortSignal) => listHighlights(book.id, signal))
  const { data, setData, error: loadError, retry } = useLoad(load, onExit)
  const [editor, setEditor] = useState<HighlightEditor | null>(null)
  const [conflict, setConflict] = useState<Highlight | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const search = normalizeSearch(query)
  const indexed = useMemo(() => [...(data ?? [])].sort(compareHighlights).map(item => ({
    item, text: normalizeSearch(item.content ?? ''),
  })), [data])
  const pageMatch = /^(?:(?:pag\.?|pagina)\s*)?(\d+)$/.exec(search)
  const page = pageMatch ? Number(pageMatch[1]) : null
  const visible = indexed.filter(({ item, text }) =>
    (page !== null && item.page === page) || text.includes(search))

  useEffect(() => {
    if (editor) dialog.current?.showModal()
  }, [editor])

  function open(next: HighlightEditor) {
    setConflict(null)
    setError('')
    setNotice('')
    setEditor(next)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || busy) return
    const fields = new FormData(event.currentTarget)
    const page = fields.get('page') ? Number(fields.get('page')) : null
    const content = String(fields.get('content') ?? '').trim() || null
    if (editor.mode !== 'delete' && page === null && content === null) {
      setError('Informe uma página ou escreva uma anotação.')
      return
    }
    setError('')
    setBusy(true)
    try {
      if (editor.mode === 'delete') {
        await deleteHighlight(book.id, editor.item.id)
        setData(current => current?.filter(item => item.id !== editor.item.id) ?? [])
        setNotice('Destaque excluído.')
      } else {
        const saved = editor.mode === 'edit'
          ? await updateHighlight(book.id, editor.item, { page, content }, conflict ?? editor.item)
          : await saveHighlight(book.id, { page, content })
        setData(current => [...(current ?? []).filter(item => item.id !== saved.id), saved])
        setNotice('Destaque salvo.')
      }
      dialog.current?.close()
    } catch (problem) {
      if (problem instanceof SessionExpired) onExit(problem.message)
      else {
        if (problem instanceof HighlightEditConflict) {
          const latest = problem.current
          setConflict(latest)
          setData(items => items?.map(item => item.id === latest.id ? latest : item) ?? [])
        }
        setError(errorMessage(problem))
      }
    } finally {
      setBusy(false)
    }
  }

  const selected = editor && editor.mode !== 'new' ? editor.item : null
  return (
    <main className="highlights">
      <button className="back-link" autoFocus onClick={onBack}>← Voltar</button>
      <h1>{book.title}</h1>
      {book.author && <p>{book.author}</p>}
      <BookProgress book={book}>
        <div><button className="outline" onClick={onProgress}>Atualizar página</button></div>
        {progressNotice && <p role="status">{progressNotice}</p>}
      </BookProgress>
      <section aria-labelledby="book-highlights-title">
        <div className="highlights-heading">
          <h2 id="book-highlights-title">Destaques</h2>
          {data && <button className="primary" onClick={() => open({ mode: 'new' })}>+ Novo destaque</button>}
        </div>
        <p role="status">{notice}</p>
        {!data && <LoadStatus error={loadError} retry={retry} loading="Carregando destaques…" />}
        {data?.length === 0 && <div className="empty"><p>Marque uma página ou guarde uma ideia deste livro.</p></div>}
        {!!data?.length && <label className="book-highlight-search">
          Buscar neste livro
          <input type="search" placeholder="Texto ou página" value={query} onChange={event => setQuery(event.target.value)} />
        </label>}
        {!!data?.length && visible.length === 0 && (
          <p role="status">Nenhum destaque encontrado. <button onClick={() => setQuery('')}>Limpar busca</button></p>
        )}
        {visible.length > 0 && <ul className="list books" aria-label="Destaques do livro">
          {visible.map(({ item }) => <li key={item.id} className="highlight-row">
            <div><strong className="highlight-page">{pageLabel(item)}</strong><p className="highlight-text">{item.content ?? 'Página marcada'}</p></div>
            <div className="highlight-actions">
              <button aria-label={'Editar ' + highlightLabel(item)}
                onClick={() => open({ mode: 'edit', item })}>Editar</button>
              <button className="danger" aria-label={'Excluir ' + highlightLabel(item)}
                onClick={() => open({ mode: 'delete', item })}>Excluir</button>
            </div>
          </li>)}
        </ul>}
      </section>
      {editor && <dialog ref={dialog} aria-labelledby="highlight-editor-title"
        onClose={() => setEditor(null)} onCancel={event => { if (busy) event.preventDefault() }}>
        <form onSubmit={submit}>
          <h2 id="highlight-editor-title">{editor.mode === 'new' ? 'Novo destaque' : editor.mode === 'edit' ? 'Editar destaque' : 'Excluir destaque?'}</h2>
          {editor.mode === 'delete' ? <p>O destaque e suas conexões serão excluídos.</p> : <>
            <label>Página (1 a {book.totalPages})
              <input name="page" type="number" inputMode="numeric" min={1} max={book.totalPages} defaultValue={selected?.page ?? ''} />
            </label>
            <label>Anotação ou citação<textarea name="content" rows={5} maxLength={10000} defaultValue={selected?.content ?? ''} /></label>
            <p>Preencha a página, o texto ou ambos.</p>
          </>}
          {error && <p role="alert">{error}</p>}
          {conflict && <div>
            <p>Salvo na outra aba · {pageLabel(conflict)}</p>
            <p className="highlight-text">{conflict.content ?? 'Sem anotação'}</p>
          </div>}
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancelar</button>
            <button className={editor.mode === 'delete' ? 'primary delete' : 'primary'} disabled={busy}>
              {busy ? 'Aguarde…' : editor.mode === 'delete' ? 'Excluir destaque' : conflict ? 'Salvar minha edição' : 'Salvar destaque'}
            </button>
          </div>
        </form>
      </dialog>}
    </main>
  )
}

type MapNavigation = {
  onExit: Exit
  openBook: (id: string) => Promise<void>
  busy: boolean
  setBusy: (pending: boolean) => void
}

const mapNameOrder = new Intl.Collator('pt-BR')

function compareMaps(a: HighlightMap, b: HighlightMap) {
  return mapNameOrder.compare(a.name, b.name) || a.id.localeCompare(b.id)
}

export function HighlightMaps({ onExit, openBook, books, onLibrary, busy, setBusy }: MapNavigation & {
  books: Book[]
  onLibrary: () => void
}) {
  const { data: maps, setData, error: loadError, retry } = useLoad(listHighlightMaps, onExit)
  const [selected, setSelected] = useState<HighlightMap | null>(null)
  const [editor, setEditor] = useState<HighlightMap | 'new' | null>(null)
  const [mapConflict, setMapConflict] = useState<MapEditConflict | null>(null)
  const [deleting, setDeleting] = useState<HighlightMap | null>(null)
  const confirmation = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [error, setError] = useState('')

  const renaming = editor !== null && editor !== 'new' ? editor : null
  const visibleMaps = useMemo(() =>
    maps?.filter(map => map.id !== renaming?.id).sort(compareMaps) ?? [], [maps, renaming?.id])
  const bookTitles = useMemo(() => new Map(books.map(book => [book.id, book.title])), [books])

  async function remove() {
    if (!deleting || busy) return
    setBusy(true)
    setError('')
    try {
      await deleteHighlightMap(deleting.id)
      setData(current => current?.filter(item => item.id !== deleting.id) ?? [])
      confirmation.current?.close()
      heading.current?.focus()
    } catch (problem) {
      if (problem instanceof SessionExpired) onExit(problem.message)
      else setError(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    if (!name) { setError('Informe um nome para o mapa.'); return }
    setBusy(true)
    setError('')
    try {
      const map = await saveHighlightMap(name, String(fields.get('bookId')), renaming, mapConflict?.current ?? renaming)
      setMapConflict(null)
      setData(current => [...(current ?? []).filter(item => item.id !== map.id), map])
      setEditor(null)
      if (renaming) heading.current?.focus()
      else setSelected(map)
    } catch (problem) {
      if (problem instanceof SessionExpired) onExit(problem.message)
      else if (problem instanceof MapEditConflict) {
        setMapConflict(problem)
        setData(current => current?.map(item => item.id === problem.current.id ? problem.current : item) ?? [])
      } else setError(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  if (selected) return <HighlightLibrary key={selected.id} map={selected}
    busy={busy} setBusy={setBusy}
    onBack={() => {
      setSelected(null)
      requestAnimationFrame(() => heading.current?.focus())
    }} onExit={onExit} openBook={openBook} />

  return <main className="highlights maps">
    <div className="highlights-heading">
      <h1 ref={heading} tabIndex={-1}>Mapas de conexões</h1>
      {maps && books.length > 0 && !editor && <button className="primary" onClick={() => setEditor('new')}>+ Novo mapa</button>}
    </div>
      {!maps && <LoadStatus error={loadError} retry={retry} loading="Carregando destaques…" />}
    {editor && <form className="map-create" key={renaming?.id ?? 'new'} onSubmit={save}>
      <label>Nome do mapa<input name="name" required maxLength={100} defaultValue={renaming?.name} autoFocus /></label>
      <label>Livro principal
        <select name="bookId" required defaultValue={renaming?.bookId ?? ''}>
          <option value="">Escolha um livro</option>
          {books.map(book => <option key={book.id} value={book.id}>{book.title}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {mapConflict && <p role="alert">
        {mapConflict.message} Nome salvo: {mapConflict.current.name}. Livro principal:{' '}
        {bookTitles.get(mapConflict.current.bookId ?? '') ?? 'Sem livro vinculado'}.
      </p>}
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => {
          setEditor(null)
          setMapConflict(null)
          setError('')
          heading.current?.focus()
        }}>Cancelar</button>
        <button className="primary" disabled={busy}>
          {busy ? 'Salvando…' : mapConflict ? 'Confirmar alterações' : renaming ? 'Salvar alterações' : 'Criar mapa'}
        </button>
      </div>
    </form>}
    {maps && !books.length && <div className="empty">
      <p>Adicione um livro à biblioteca para criar um mapa.</p>
      <button className="outline" onClick={onLibrary}>Abrir biblioteca</button>
    </div>}
    {maps && books.length > 0 && !visibleMaps.length && !editor &&
      <div className="empty"><p>Crie um mapa para reunir conexões sobre um tema.</p></div>}
    {visibleMaps.length > 0 && <ul className="books map-gallery" aria-label="Seus mapas">
      {visibleMaps.map(map => <li key={map.id}>
        <button className="map-card" disabled={busy} onClick={() => {
          setEditor(null)
          setMapConflict(null)
          setError('')
          setSelected(map)
        }}>
          <span>{map.name}<small>{bookTitles.get(map.bookId ?? '') ?? 'Sem livro vinculado'}</small></span>
          <span aria-hidden="true">→</span>
        </button>
        <div className="map-actions">
          <button disabled={busy || !books.length} aria-label={'Editar mapa ' + map.name}
            onClick={() => {
              setEditor(map)
              setMapConflict(null)
              setError('')
            }}>Editar</button>
          <button className="danger" disabled={busy} aria-label={'Excluir mapa ' + map.name}
            onClick={() => {
              setDeleting(map)
              setError('')
              confirmation.current?.showModal()
            }}>Excluir</button>
        </div>
      </li>)}
    </ul>}
    <dialog ref={confirmation} aria-labelledby="delete-map-title" aria-describedby="delete-map-info"
      onCancel={event => { if (busy) event.preventDefault() }}
      onClose={() => { setDeleting(null); setError('') }}>
      <div className="confirmation">
        <h2 id="delete-map-title">Excluir mapa?</h2>
        <p id="delete-map-info">O mapa “{deleting?.name}” e suas conexões serão excluídos. Os livros e destaques serão preservados.</p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button disabled={busy} onClick={() => confirmation.current?.close()}>Cancelar</button>
          <button className="primary delete" disabled={busy} onClick={remove}>Excluir mapa</button>
        </div>
      </div>
    </dialog>
  </main>
}

function neighborsOf(id: string, links: HighlightLink[]) {
  return new Set(links.flatMap(link => {
    if (link.firstId === id) return [link.secondId]
    if (link.secondId === id) return [link.firstId]
    return []
  }))
}

function excerpt(item: HighlightEntry) {
  return textExcerpt(item) || pageLabel(item) + ' · ' + item.bookTitle
}

function HighlightLibrary({
  onExit, openBook, onBack, map, busy, setBusy,
}: MapNavigation & { map: HighlightMap, onBack: () => void }) {
  const [load] = useState(() => (signal: AbortSignal) => getMapOverview(map.id, signal))
  const { data, setData, error: loadError, retry } = useLoad(load, onExit)
  const [loadAll, setLoadAll] = useState(false)
  const collection = useLoad(listHighlightEntries, onExit, loadAll && data?.hasMore === true)
  const [focusedId, setFocusedId] = useState<string>()
  const [mode, setMode] = useState<'list' | 'map'>('map')
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  // A lista e o seletor compartilham a consulta completa, iniciada apenas quando necessária.
  const entries = collection.data ?? data?.entries
  const incomplete = data?.hasMore && !collection.data
  const links = data?.links
  const { focused, neighbors, choices } = useMemo(() => {
    const linkedIds = new Set(links?.flatMap(link => [link.firstId, link.secondId]))
    const focused = entries?.find(item => item.id === focusedId)
      ?? entries?.find(item => linkedIds.has(item.id))
      ?? entries?.find(item => item.bookId === map.bookId)
      ?? (map.bookId ? undefined : entries?.[0])
    const neighborIds = focused && links ? neighborsOf(focused.id, links) : new Set<string>()
    const neighbors = entries?.filter(item => neighborIds.has(item.id)) ?? []
    const choices = entries?.filter(item => item.id !== focused?.id && !neighborIds.has(item.id)) ?? []
    return { focused, neighbors, choices }
  }, [entries, links, focusedId, map.bookId])
  const options = useMemo(() => choices.map(item =>
    <option key={item.id} value={item.id}>{item.bookTitle} · {excerpt(item)}</option>), [choices])
  const showList = mode === 'list' && Boolean(entries?.length) && !incomplete
  const normalized = showList ? normalizeSearch(query) : ''
  const indexed = useMemo(() => entries?.map(item => ({
    item, text: normalizeSearch(`${item.bookTitle} ${pageLabel(item)} ${item.content ?? ''}`),
  })), [entries])
  const results = normalized ? indexed?.filter(row => row.text.includes(normalized)) : indexed

  function focus(id: string) {
    setFocusedId(id)
    setTarget('')
    setError('')
    setNotice('')
  }

  async function open(id: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await openBook(id)
    } catch (problem) {
      if (problem instanceof SessionExpired) onExit(problem.message)
      else setError(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  async function connect(other: string, remove = false) {
    if (!focused || busy || !other) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await changeLink(map.id, focused.id, other, remove)
      const link = { firstId: focused.id, secondId: other }
      setData(current => current && {
        ...current,
        links: remove ? current.links.filter(item => !(
          (item.firstId === focused.id && item.secondId === other) ||
          (item.firstId === other && item.secondId === focused.id)
        )) : [...current.links, link],
      })
      setTarget('')
      setNotice(remove ? 'Conexão removida.' : 'Destaques conectados.')
    } catch (problem) {
      if (problem instanceof SessionExpired) onExit(problem.message)
      else setError(errorMessage(problem))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="highlights">
      <button className="back-link" autoFocus disabled={busy} onClick={onBack}>← Voltar aos mapas</button>
      <div className="highlights-heading">
        <h1>{map.name}</h1>
        <nav aria-label="Visualização dos destaques">
          <button aria-pressed={mode === 'list'} onClick={() => { setMode('list'); setLoadAll(true) }}>Lista</button>
          <button aria-pressed={mode === 'map'} onClick={() => setMode('map')}>Mapa</button>
        </nav>
      </div>
      {!data && <LoadStatus error={loadError} retry={retry} loading="Carregando destaques…" />}
      {incomplete && loadAll && <LoadStatus error={collection.error} retry={collection.retry} loading="Carregando destaques…" />}
      {data && !focused && !showList && <div className="empty">
        <p>{entries?.length || incomplete ? 'Escolha um destaque na Lista ou salve um no livro principal.' : 'Salve um destaque no livro para começar.'}</p>
        {map.bookId && <button className="outline" disabled={busy} onClick={() => open(map.bookId!)}>Abrir livro</button>}
      </div>}
      {(focused || showList) && <div className={showList ? 'highlight-library' : undefined}>
        {showList && <div className="list">
          <label>Buscar destaques<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
          {results?.length ? <ul className="list books">
            {results.map(({ item }) => <li key={item.id}>
              <button className="highlight-choice" aria-pressed={focused?.id === item.id} disabled={busy} onClick={() => focus(item.id)}>
                <span>{excerpt(item)}</span><small>{item.bookTitle} · {pageLabel(item)}</small>
              </button>
            </li>)}
          </ul> : <p>Nenhum destaque encontrado.</p>}
        </div>}
        {focused ? <section className="highlight-detail" aria-label="Destaque selecionado">
          <div className={mode === 'map' ? 'map-center' : undefined}>
            <p className="highlight-page">{focused.bookTitle} · {pageLabel(focused)}</p>
            <p className="highlight-text">{focused.content ?? 'Página marcada'}</p>
            <button disabled={busy} onClick={() => open(focused.bookId)}>Abrir livro ↗</button>
          </div>
          <h2 className={mode === 'map' && neighbors.length ? 'visually-hidden' : undefined}>Conexões</h2>
          {neighbors.length === 0 && <p>Conecte este destaque a outra ideia da sua biblioteca.</p>}
          {neighbors.length > 0 && <ul className={mode === 'map' ? 'map-branches books' : 'list books'}>
            {neighbors.map(item => <li key={item.id} className="highlight-row">
              <button className="connection-node" disabled={busy} onClick={() => focus(item.id)}>
                {excerpt(item)}<small>{item.bookTitle} · {pageLabel(item)}</small>
              </button>
              <button className="danger" disabled={busy} aria-label={'Desconectar ' + highlightLabel(item, item.bookTitle)}
                onClick={() => connect(item.id, true)}>Desconectar</button>
            </li>)}
          </ul>}
          {(choices.length > 0 || incomplete) && <form onSubmit={event => { event.preventDefault(); void connect(target) }}>
            <label>Conectar a outro destaque
              <select value={target} disabled={busy} required onChange={event => setTarget(event.target.value)}
                aria-busy={incomplete && loadAll && !collection.error}
                onFocus={() => setLoadAll(true)} onPointerEnter={() => setLoadAll(true)}>
                <option value="">{incomplete && loadAll ? 'Carregando destaques…' : 'Escolha um destaque'}</option>
                {!incomplete && options}
              </select>
            </label>
            <button className="primary" disabled={busy || !target}>Conectar</button>
          </form>}
          <p role="status">{busy ? 'Atualizando conexão…' : notice}</p>
        </section> : <p>Selecione um destaque para ver suas conexões.</p>}
      </div>}
      {error && <p role="alert">{error}</p>}
    </main>
  )
}
