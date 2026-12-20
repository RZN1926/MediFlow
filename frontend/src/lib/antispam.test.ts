import { describe, expect, it } from 'vitest'
import { filledTooFast, formatWait, MIN_FILL_MS, parseRetryAfter } from './antispam'

describe('filledTooFast', () => {
  it('блокирует мгновенную отправку', () => {
    expect(filledTooFast(1000, 1000 + MIN_FILL_MS - 1)).toBe(true)
  })
  it('пропускает обычное заполнение', () => {
    expect(filledTooFast(1000, 1000 + MIN_FILL_MS)).toBe(false)
    expect(filledTooFast(0, 60_000)).toBe(false)
  })
})

describe('parseRetryAfter', () => {
  it('читает секунды из строки и числа', () => {
    expect(parseRetryAfter('120')).toBe(120)
    expect(parseRetryAfter(7)).toBe(7)
    expect(parseRetryAfter('1.2')).toBe(2)
  })
  it('игнорирует мусор', () => {
    for (const v of [undefined, null, '', 'abc', '0', '-5', {}]) expect(parseRetryAfter(v)).toBeNull()
  })
})

describe('formatWait', () => {
  it('форматирует секунды, минуты и часы', () => {
    expect(formatWait(45)).toBe('45 с')
    expect(formatWait(125)).toBe('2:05')
    expect(formatWait(3600)).toBe('1 ч 00 мин')
    expect(formatWait(3900)).toBe('1 ч 05 мин')
    expect(formatWait(7199)).toBe('2 ч')
  })
})
