import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { findExact, searchEntries } from '../lib/text'
import { useI18n } from '../lib/i18n'
import { asset } from '../lib/assets'
import { IconArrowRight } from './icons'

export interface Candidate {
  id: number
  label: string
  sublabel?: string
  icon?: string
  terms: string[]
}

interface GuessInputProps {
  candidates: readonly Candidate[]
  /** Ids that can no longer be guessed (already tried). */
  excluded: readonly number[]
  onGuess: (id: number) => void
  placeholder: string
  disabled?: boolean
  /** Extra class on the avatar image (e.g. item glyphs need a dark tile). */
  avatarClassName?: string
}

export function GuessInput({ candidates, excluded, onGuess, placeholder, disabled, avatarClassName }: GuessInputProps) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const [shake, setShake] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const available = useMemo(() => {
    const ex = new Set(excluded)
    return candidates.filter((c) => !ex.has(c.id))
  }, [candidates, excluded])

  const matches = useMemo(() => searchEntries(available, query, 8), [available, query])

  const submit = (id?: number) => {
    const pick = id ?? matches[Math.min(active, matches.length - 1)]?.id ?? findExact(available, query)?.id
    if (pick == null) {
      if (query.trim()) {
        setShake(true)
        window.setTimeout(() => setShake(false), 400)
      }
      return
    }
    onGuess(pick)
    setQuery('')
    setActive(0)
    setOpen(false)
    inputRef.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => (matches.length ? (a + 1) % matches.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (matches.length ? (a - 1 + matches.length) % matches.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = open && query.trim().length > 0
  const listRef = useRef<HTMLUListElement>(null)
  const optionId = (i: number) => `${listId}-opt-${i}`

  // Keep the keyboard-highlighted option visible.
  useEffect(() => {
    if (!showList) return
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, showList])

  return (
    <div className="dd-search">
      <div className="dd-search__field">
        <input
          ref={inputRef}
          className={`dd-input${shake ? ' is-invalid' : ''}`}
          type="text"
          value={query}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && matches.length ? optionId(Math.min(active, matches.length - 1)) : undefined}
          aria-label={placeholder}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
        />
        {showList && (
          <ul className="dd-autocomplete" id={listId} role="listbox" ref={listRef}>
            {matches.length === 0 && <li className="dd-autocomplete__empty">{t('noResults')}</li>}
            {matches.map((c, i) => (
              <li
                key={c.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                className="dd-autocomplete__option"
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  submit(c.id)
                }}
              >
                {c.icon ? (
                  <img className={`dd-autocomplete__avatar ${avatarClassName ?? ''}`} src={asset(c.icon)} alt="" loading="lazy" />
                ) : (
                  <span className={`dd-autocomplete__avatar ${avatarClassName ?? ''}`} aria-hidden="true" />
                )}
                <span className="dd-autocomplete__name">{c.label}</span>
                {c.sublabel && <span className="dd-autocomplete__meta">{c.sublabel}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        className="dd-btn dd-btn--primary dd-btn--icon dd-search__submit"
        onClick={() => submit()}
        disabled={disabled}
        aria-label={t('guess')}
        title={t('guess')}
      >
        <IconArrowRight size={22} />
      </button>
    </div>
  )
}
