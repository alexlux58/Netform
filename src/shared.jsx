import React, { useContext, useState, useEffect, createContext } from 'react'
import { ArrowUpRight, X, CheckCircle2, TriangleAlert, CircleAlert, ChevronDown } from 'lucide-react'
import { refs } from './catalog.mjs'
export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)
export const severity = {
  error: { Icon: CircleAlert, name: 'Error' },
  warning: { Icon: TriangleAlert, name: 'Warning' },
  pass: { Icon: CheckCircle2, name: 'Passed' },
}
export function IconBtn({ title, icon: Icon, active, className = '', ...attrs }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={'icon-btn ' + (active ? 'active ' : '') + className}
      {...attrs}
    >
      <Icon size={18} />
    </button>
  )
}
export function Links({ ids }) {
  return (
    <div className="sources">
      {[...new Set(ids)]
        .filter((id) => refs[id])
        .map((id) => (
          <a key={id} target="_blank" rel="noreferrer" href={refs[id][1]}>
            {refs[id][0]} <ArrowUpRight size={14} />
          </a>
        ))}
    </div>
  )
}
export function Field({
  label,
  value,
  onChange,
  maxLength = 64,
  placeholder,
  multiline = false,
  number = false,
  autoFocus = false,
}) {
  const [draft, set] = useState(String(value))
  useEffect(() => set(String(value)), [value])
  const Tag = multiline ? 'textarea' : 'input'
  function commit() {
    let next = draft.trim()
    if (number)
      next =
        Number.isFinite(+next) && +next > 0 && +next <= 1e6
          ? Math.max(0.01, Math.round(+next * 100) / 100)
          : value
    set(String(next))
    if (next !== value) onChange(next)
  }
  return (
    <label className="field">
      <span>{label}</span>
      <Tag
        aria-label={label}
        autoFocus={autoFocus}
        value={draft}
        maxLength={maxLength}
        placeholder={placeholder}
        inputMode={number ? 'decimal' : undefined}
        onChange={(e) => set(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !multiline) e.target.blur()
          if (e.key === 'Escape') {
            e.stopPropagation()
            set(String(value))
          }
        }}
      />
    </label>
  )
}
export function Select({ label, value, options, onChange, disabled }) {
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <div className="select-wrap">
        <select
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          {options.map((o) => {
            const [key, name] = Array.isArray(o) ? o : [o, o]
            return (
              <option key={key} value={key}>
                {name}
              </option>
            )
          })}
        </select>
        <ChevronDown size={15} />
      </div>
    </label>
  )
}
export function Check({ label, value, onChange }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
export function Modal({ title, children, wide }) {
  const { setModal } = useApp()
  const ref = React.useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      aria-label={title}
      onCancel={() => setModal(null)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setModal(null)
      }}
    >
      <div className="modal-content">
        <div className="modal-header">
          <h2>{title}</h2>
          <IconBtn icon={X} title="Close" onClick={() => setModal(null)} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
