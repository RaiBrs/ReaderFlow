import type { ReactNode } from 'react'
import type { Book } from './api'

const number = new Intl.NumberFormat('pt-BR')

export function BookProgress({ book, children }: { book: Book, children?: ReactNode }) {
  const remaining = book.remainingPages === 1 ? 'página restante' : 'páginas restantes'
  return (
    <div className="progress">
      <div className="page">
        <span>Página {number.format(book.currentPage)} de {number.format(book.totalPages)}</span>
        <strong>{book.progressPercent}%</strong>
      </div>
      <progress aria-label={'Leitura de ' + book.title} value={book.currentPage} max={book.totalPages} />
      <p>{number.format(book.remainingPages)} {remaining}</p>
      {children}
    </div>
  )
}
