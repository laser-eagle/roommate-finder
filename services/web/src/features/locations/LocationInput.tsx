import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Suggestion } from './catalog'
import './LocationInput.css'

export interface Matches { options: Suggestion[]; empty?: string }
type Lookup = (value: string, caret: number) => Promise<Matches>
interface Props {
  label: string
  value: string
  required?: boolean
  maxLength: number
  hint?: ReactNode
  lookup: Lookup
  onChange: (value: string) => void
  onPick: (option: Suggestion, caret: number) => number | undefined
  onFocus?: () => void
}

export function LocationInput({ label, value, required, maxLength, hint, lookup, onChange, onPick, onFocus }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [caret, setCaret] = useState(0)
  const [active, setActive] = useState(-1)
  const [result, setResult] = useState<{ value: string; caret: number; lookup: Lookup; matches: Matches }>()
  const matches = result?.value === value && result.caret === caret && result.lookup === lookup ? result.matches : undefined
  const options = matches?.options
  const selected = open ? options?.[active] : undefined

  useEffect(() => {
    if (!open) return
    let current = true
    const timer = setTimeout(async () => {
      let matches: Matches
      try {
        matches = await lookup(value, caret)
      } catch {
        matches = { options: [], empty: 'Suggestions are unavailable. You can still enter a location.' }
      }
      if (current) setResult({ value, caret, lookup, matches })
    }, 100)
    return () => { current = false; clearTimeout(timer) }
  }, [open, value, caret, lookup])

  useEffect(() => {
    if (selected) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, active, selected])

  function choose(option: Suggestion) {
    const nextCaret = onPick(option, caret)
    setOpen(false)
    setActive(-1)
    if (nextCaret !== undefined) requestAnimationFrame(() => input.current?.setSelectionRange(nextCaret, nextCaret))
  }

  return <div className="location-field">
    <label htmlFor={id}>{label}</label>
    <div className="location-control">
      <input ref={input} id={id} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined} aria-activedescendant={selected ? `${id}-${active}` : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined} autoComplete="off"
        required={required} pattern={required ? '.*\\S.*' : undefined} maxLength={maxLength} value={value}
        onFocus={event => { onFocus?.(); setCaret(event.currentTarget.selectionStart ?? value.length); setOpen(true) }}
        onSelect={event => setCaret(event.currentTarget.selectionStart ?? value.length)}
        onBlur={() => { setOpen(false); setActive(-1) }}
        onChange={event => {
          onChange(event.target.value)
          setCaret(event.target.selectionStart ?? event.target.value.length)
          setActive(-1)
          setOpen(true)
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape' && open) {
            event.preventDefault()
            setOpen(false)
            setActive(-1)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            if (options?.length) {
              const last = options.length - 1
              setActive(event.key === 'ArrowDown' ? Math.min(active + 1, last) : active < 0 ? last : Math.max(0, active - 1))
            }
          } else if (event.key === 'Enter' && selected) {
            event.preventDefault()
            choose(selected)
          }
        }} />
      {open && <div className="location-popup">
        <ul role="listbox" id={`${id}-list`} aria-label={`${label} suggestions`}>
          {options?.map((option, index) => <li key={option.id} id={`${id}-${index}`} role="option" aria-selected={index === active}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>{option.label}</li>)}
        </ul>
        {!options?.length && <p role="status">{matches ? matches.empty ?? 'No matches. You can enter your own.' : 'Loading suggestions…'}</p>}
      </div>}
    </div>
    {hint && <span id={`${id}-hint`} className="account-field-hint">{hint}</span>}
  </div>
}
