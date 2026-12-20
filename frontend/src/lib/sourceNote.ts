/**
 * Разбирает текст источника вида «Название (https://…), загружено 2026-12-15»,
 * чтобы название стало ссылкой, а адрес не печатался отдельно в скобках.
 */
export interface ParsedSourceNote {
  before: string
  label: string
  url: string | null
  after: string
}

const URL_RE = /https?:\/\/[^\s()<>]+/

export function parseSourceNote(note: string): ParsedSourceNote {
  const text = note.trim()
  // «Название (https://…)…» — ссылкой становится название
  const withLabel = text.match(/^(.*?\S)\s*\((https?:\/\/[^\s()<>]+)\)(.*)$/s)
  if (withLabel) {
    return { before: '', label: withLabel[1], url: withLabel[2], after: withLabel[3] }
  }
  // голый адрес в тексте — ссылкой становится сам адрес
  const bare = text.match(URL_RE)
  if (bare && bare.index !== undefined) {
    const url = bare[0].replace(/[.,;:]+$/, '')
    return { before: text.slice(0, bare.index), label: url, url, after: text.slice(bare.index + url.length) }
  }
  return { before: '', label: text, url: null, after: '' }
}
