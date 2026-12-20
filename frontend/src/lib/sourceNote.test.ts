import { describe, expect, it } from 'vitest'
import { parseSourceNote } from './sourceNote'

describe('parseSourceNote', () => {
  it('делает ссылкой название перед адресом в скобках', () => {
    const r = parseSourceNote(
      'Государственный реестр лекарственных средств КР (https://ndb.med.kg/pages/registry/registrymedicinelist), загружено 2026-12-15',
    )
    expect(r).toEqual({
      before: '',
      label: 'Государственный реестр лекарственных средств КР',
      url: 'https://ndb.med.kg/pages/registry/registrymedicinelist',
      after: ', загружено 2026-12-15',
    })
  })

  it('делает ссылкой голый адрес', () => {
    const r = parseSourceNote('См. https://example.org/x.')
    expect(r).toEqual({ before: 'См. ', label: 'https://example.org/x', url: 'https://example.org/x', after: '.' })
  })

  it('оставляет текст без адреса как есть', () => {
    expect(parseSourceNote('Данные аптеки')).toEqual({ before: '', label: 'Данные аптеки', url: null, after: '' })
  })

  it('не принимает javascript:-адреса', () => {
    expect(parseSourceNote('Реестр (javascript:alert(1))').url).toBeNull()
  })
})
