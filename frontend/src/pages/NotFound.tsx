import { Link } from 'react-router-dom'
import { ArrowIcon, Aurora, buttonClass, Container } from '../components/ui'
import { useDocumentTitle } from '../lib/useAsync'

export default function NotFound() {
  useDocumentTitle('Страница не найдена')
  return (
    <section className="relative isolate flex min-h-[80vh] items-center overflow-hidden bg-ink-900 pt-28 text-white">
      <Aurora />
      <Container className="relative text-center">
        <p className="text-gradient font-display text-[9rem] font-bold leading-none sm:text-[13rem]">404</p>
        <h1 className="mt-2 font-display text-3xl font-semibold">Страница не найдена</h1>
        <p className="mt-3 text-white/60">Возможно, ссылка устарела или в адресе опечатка.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/" className={buttonClass('accent', 'lg')}>
            На главную <ArrowIcon />
          </Link>
          <Link to="/catalog" className={buttonClass('glass', 'lg')}>
            В каталог
          </Link>
        </div>
      </Container>
    </section>
  )
}
