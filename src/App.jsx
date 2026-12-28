import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Route,
  LayoutTemplate,
  Download,
  CircleCheck,
  ChevronDown,
  PencilLine,
  FileUp,
  Upload,
  FileCode2,
  FileJson,
  FilePlus2,
  Image,
  ClipboardList,
  Table2,
  Keyboard,
  Box,
  SquareDashed,
  Cable,
  TriangleAlert,
  EyeOff,
  Wrench,
  Map as FloorIcon,
  HeartPulse,
  LifeBuoy,
  Database,
  Wifi,
} from 'lucide-react'
import { AppContext, IconBtn, useApp } from './shared.jsx'
import { Library, Overlays } from './Library.jsx'
import { RightPanel } from './Review.jsx'
import { Canvas, bounds } from './Canvas.jsx'
import { Paint } from './Art.jsx'
import { uid, template, newNode, newEdge, validate } from './model.mjs'
import { linkKind } from './expansion.mjs'
import { review, trace, edgeNodes } from './engine.mjs'
import { devices, media } from './catalog.mjs'
import { inventory, report, diagram, save } from './export.mjs'

const storage = 'netform.design.v1'
function read() {
  try {
    const raw = localStorage.getItem(storage)
    if (raw) return { p: validate(JSON.parse(raw)) }
  } catch {
    return { p: template('office'), error: true }
  }
  return { p: template('office') }
}
function Header() {
  const { p, commit, setModal, loadTemplate, importFile, openTrace, checks, saved, notify, traceConfig } =
    useApp()
  const [menu, show] = useState(''),
    [rename, renaming] = useState(false)
  const toggle = (k) => show(menu === k ? '' : k)
  useEffect(() => {
    const esc = (e) => {
      if (e.key === 'Escape') show('')
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  function item(Icon, title, action) {
    return (
      <button
        onClick={() => {
          show('')
          action()
        }}
      >
        <Icon size={16} />
        {title}
      </button>
    )
  }
  function download(kind) {
    if (kind === 'json') save(p, '.json', JSON.stringify(p, null, 2), 'application/json')
    if (kind === 'svg') save(p, '.svg', diagram(p, bounds(p)), 'image/svg+xml')
    if (kind === 'csv') save(p, ' - Inventory.csv', inventory(p), 'text/csv;charset=utf-8')
    if (kind === 'txt') save(p, ' - Review.txt', report(p, checks, traceConfig), 'text/plain;charset=utf-8')
    notify('Export prepared · ' + kind.toUpperCase())
  }
  return (
    <header>
      <div className="brand">
        <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <linearGradient id="brand" x2="1" y2="1">
              <stop stopColor="#8965ff" />
              <stop offset="1" stopColor="#5938dd" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="34" height="34" rx="10" fill="url(#brand)" />
          <path d="M10 25V12L26 24V11" stroke="#fff" strokeWidth="2.8" fill="none" strokeLinejoin="round" />
          {[
            [10, 25],
            [10, 11],
            [26, 25],
            [26, 11],
          ].map(([x, y]) => (
            <circle key={x + '-' + y} cx={x} cy={y} r="3.25" fill="white" />
          ))}
        </svg>
        <span>Netform</span>
      </div>
      <i className="divider" />
      {menu && <button className="backdrop" aria-label="Close menu" onClick={() => show('')} />}
      <div className="file">
        {rename ? (
          <input
            aria-label="Project name"
            className="rename"
            autoFocus
            maxLength={64}
            defaultValue={p.name}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              const name = e.target.value.trim()
              if (name && name !== p.name) commit({ ...p, name })
              renaming(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.target.blur()
              if (e.key === 'Escape') {
                e.target.value = p.name
                e.target.blur()
              }
            }}
          />
        ) : (
          <button className="doc-name" aria-label="Project menu" onClick={() => toggle('file')}>
            <span>{p.name}</span>
            <ChevronDown size={15} />
          </button>
        )}
        {menu === 'file' && (
          <div className="popover">
            {item(PencilLine, 'Rename design', () => renaming(true))}
            {item(FilePlus2, 'New blank design', () => loadTemplate('blank'))}
            {item(LayoutTemplate, 'Browse templates', () => setModal('templates'))}
            {item(FileUp, 'Import design', importFile)}
            {item(Upload, 'Import configurations', () => setModal('configs'))}
            {item(FileJson, 'Save a copy', () => download('json'))}
            {item(Keyboard, 'Keyboard shortcuts', () => setModal('help'))}
          </div>
        )}
      </div>
      <span
        className={'saved ' + (saved ? '' : 'unsaved')}
        title={
          saved
            ? 'Auto-saved in this browser. Export JSON for a backup.'
            : 'Storage unavailable. Export a JSON copy before closing.'
        }
      >
        {saved ? <CircleCheck size={16} /> : <TriangleAlert size={15} />}
        {saved ? 'Saved locally' : 'Export to save'}
      </span>
      <div className="actions">
        <button
          className="templates open-import"
          title="Import configurations"
          aria-label="Import configurations"
          onClick={() => setModal('configs')}
        >
          <Upload size={16} />
          <span>Import</span>
        </button>
        <div className="export tools">
          <button
            className="templates"
            aria-label="Planning tools"
            title="Planning tools"
            onClick={() => toggle('tools')}
          >
            <Wrench size={16} />
            <span>Tools</span>
            <ChevronDown size={14} />
          </button>
          {menu === 'tools' && (
            <div className="popover">
              {item(FloorIcon, 'Floor plan', () => setModal('floor'))}
              {item(HeartPulse, 'Failure drill', () => setModal('failure'))}
              {item(LifeBuoy, 'Troubleshoot', () => setModal('helpdesk'))}
              {item(Wifi, 'Wi-Fi design rules', () => setModal('wifi'))}
              {item(Database, 'Compatibility database', () => setModal('database'))}
            </div>
          )}
        </div>
        <button
          className="templates"
          title="Templates"
          aria-label="Templates"
          onClick={() => setModal('templates')}
        >
          <LayoutTemplate size={16} />
          <span>Templates</span>
        </button>
        <div className="export">
          <button className="secondary" aria-label="Export" title="Export" onClick={() => toggle('export')}>
            <Download size={16} />
            <span>Export</span>
            <ChevronDown size={14} />
          </button>
          {menu === 'export' && (
            <div className="popover">
              {item(FileCode2, 'Device configurations', () => setModal('generate'))}
              {item(FileJson, 'Editable design · JSON', () => download('json'))}
              {item(EyeOff, 'Review copy · JSON', () => setModal('copy'))}
              {item(Image, 'Diagram · SVG', () => download('svg'))}
              {item(Table2, 'Parts list · CSV', () => download('csv'))}
              {item(ClipboardList, 'Design review · TXT', () => download('txt'))}
            </div>
          )}
        </div>
        <button className="primary" onClick={openTrace} title="Trace path" aria-label="Trace path">
          <Route size={17} />
          <span>Trace path</span>
        </button>
      </div>
    </header>
  )
}
function Footer() {
  const { p, setModal } = useApp()
  return (
    <footer>
      <div className="counts">
        {[
          [Box, p.nodes, 'device'],
          [Cable, p.edges, 'link'],
          [SquareDashed, p.sites, 'site'],
        ].map(([Icon, items, n]) => (
          <span key={n}>
            <Icon size={14} />
            {items.length} {n}
            {items.length === 1 ? '' : 's'}
          </span>
        ))}
      </div>
      <div className="legend">
        <span>
          <i />
          Copper
        </span>
        <span>
          <i />
          Fiber
        </span>
        <span>
          <i />
          IPsec VPN
        </span>
        {p.edges.some((e) => e.key === 'serial' || e.key === 'cell' || e.plan?.service === 'oob') && (
          <span>
            <i style={{ borderColor: '#058e9b', borderTopStyle: 'dashed' }} />
            Management
          </span>
        )}
        {p.edges.some((e) => media[e.key].unknown) && (
          <span>
            <i style={{ borderColor: media.unknown.color, borderTopStyle: 'dashed' }} />
            Unspecified cable
          </span>
        )}
        {p.edges.some((e) => e.key === 'ibgp' || e.key === 'ebgp') && (
          <span>
            <i style={{ borderColor: '#ad6c30', borderTopStyle: 'dashed' }} />
            {p.edges.some((e) => e.key === 'ebgp') ? 'BGP' : 'iBGP'}
          </span>
        )}
      </div>
      <button onClick={() => setModal('help')}>
        <Keyboard size={16} />
        Shortcuts
      </button>
    </footer>
  )
}
const initial = read()
function App() {
  const [p, set] = useState(initial.p),
    [saved, storeOk] = useState(!initial.error),
    [selected, choose] = useState(null)
  const [past, setPast] = useState([]),
    [future, setFuture] = useState([])
  const [tool, switchTool] = useState('select'),
    [wire, setWire] = useState({ key: 'cat6', from: null }),
    [modal, setModal] = useState(null)
  const [tab, setTab] = useState('Devices'),
    [msg, say] = useState(''),
    timer = useRef(null)
  const [width, resize] = useState(window.innerWidth),
    [full, setFull] = useState(false)
  const [left, setLeft] = useState(window.innerWidth >= 1100),
    [right, setRight] = useState(window.innerWidth >= 840)
  const [traceConfig, setTrace] = useState(null)
  const lastTrace = useRef(null),
    file = useRef(null),
    board = useRef(null),
    searchRef = useRef(null)
  const checks = useMemo(() => review(p), [p])
  const traceSteps = useMemo(() => {
    const t = traceConfig
    return t
      ? trace(p, t.reverse ? t.to : t.from, t.reverse ? t.from : t.to, t.omit, checks, t.vlan, t.outage)
      : null
  }, [traceConfig, p, checks])
  useEffect(() => {
    if (traceConfig) lastTrace.current = traceConfig
  }, [traceConfig])
  const group = ['nodes', 'edges', 'sites', 'notes'].find((k) => p[k].some((d) => d.id === selected))
  const item = group ? p[group].find((d) => d.id === selected) : null
  const small = width < 1100,
    phone = width < 840
  function notify(text) {
    say(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 2800)
  }
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth
      if (width >= 1100 !== w >= 1100) setLeft(w >= 1100)
      if (width >= 840 !== w >= 840) setRight(w >= 840)
      resize(w)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [width])
  useEffect(() => {
    if (initial.error) return
    try {
      localStorage.setItem(storage, JSON.stringify(p))
      storeOk(true)
    } catch {
      storeOk(false)
    }
  }, [p])
  function commit(next) {
    if (next === p) return
    if (
      next.nodes.length > 300 ||
      next.edges.length > 600 ||
      next.sites.length > 60 ||
      next.notes.length > 100
    ) {
      notify('Design limit reached. Export a copy before splitting this design.')
      return false
    }
    if (new Blob([JSON.stringify(next, null, 2)]).size > 5900000) {
      notify('Reduce the floor image size before saving.')
      return false
    }
    setPast((prev) => [...prev.slice(-79), p])
    setFuture([])
    set(next)
  }
  function change(k, id, patch) {
    commit({ ...p, [k]: p[k].map((d) => (d.id === id ? { ...d, ...patch } : d)) })
  }
  function toggleLeft() {
    if (small) setRight(phone ? false : right)
    setLeft(!left)
  }
  function toggleRight() {
    if (small) setLeft(false)
    setRight(!right)
  }
  function toggleFull() {
    setFull(!full)
    board.current.fit()
  }
  function setTool(t) {
    switchTool(t)
    setWire({ key: t === 'wire' ? wire.key : 'cat6', from: null })
    setTrace(null)
    if (t !== 'select') choose(null)
    if (small) setLeft(false)
    if (phone) setRight(false)
  }
  function select(id) {
    choose(id)
    setTool('select')
    if (id) {
      setRight(true)
      setFull(false)
    }
    if (phone && !id) setRight(false)
  }
  function focus(id) {
    const n = p.nodes.find((d) => d.id === id),
      site = p.sites.find((d) => d.id === id),
      e = p.edges.find((d) => d.id === id)
    if (n) board.current.focus(n.x, n.y)
    if (site) board.current.focus(site.x + site.w / 2, site.y + site.h / 2)
    if (e) {
      const [a, b] = edgeNodes(p, e)
      board.current.focus((a.x + b.x) / 2, (a.y + b.y) / 2)
    }
  }
  function armWire(key, from = null) {
    if (from && key === 'vpn' && !devices[p.nodes.find((n) => n.id === from).type].modes) {
      notify('IPsec needs two VPN-capable gateways.')
      return
    }
    setTool('wire')
    setWire({ key, from })
  }
  function connect(id) {
    const { key, from } = wire
    if (!from) {
      armWire(key, id)
      return
    }
    if (from === id) return
    if (key === 'vpn' && !devices[p.nodes.find((n) => n.id === id).type].modes) {
      notify('Select a firewall or VPN-capable router.')
      return
    }
    const existing = p.edges.find(
      (e) =>
        [e.a, e.b].includes(id) &&
        [e.a, e.b].includes(from) &&
        linkKind(e.key, e.plan?.service) === linkKind(key),
    )
    if (existing) {
      select(existing.id)
      notify('This connection already exists. Edit it here.')
      return
    }
    const edge = newEdge(p, from, id, key)
    if (key === 'serial') {
      const owner = p.nodes.find((n) => [from, id].includes(n.id) && devices[n.type].serial)
      if (owner) {
        const taken = p.edges
          .filter((e) => e.key === 'serial' && [e.a, e.b].includes(owner.id))
          .map((e) => +(e.plan?.serial || 1))
        let next = 1
        while (taken.includes(next)) next++
        edge.plan = { serial: String(next) }
      }
    }
    if (commit({ ...p, edges: p.edges.concat(edge) }) === false) return
    select(edge.id)
  }
  function replaceCable(edge, key) {
    if (media[edge.key].unknown && media[key].rates) {
      select(edge.id)
      notify('Enter a measured cable length in the link details.')
      return
    }
    if (!media[key].rates || !media[edge.key].rates) {
      notify('Select two endpoints to add a separate logical or management link.')
      select(edge.id)
      return
    }
    const rate = media[key].rates[edge.rate] ? edge.rate : +Object.keys(media[key].rates)[0]
    change('edges', edge.id, { key, rate })
    select(edge.id)
  }
  function addDevice(type, at, source) {
    const placed = at || board.current.center()
    const n = newNode(type, Math.round(placed.x / 5) * 5, Math.round(placed.y / 5) * 5)
    const used = (name) => p.nodes.some((d) => d.name === name)
    const base = source?.name || n.name
    for (let i = 2; used(n.name) || (i === 2 && source); i++) n.name = base.slice(0, 57) + ' ' + i
    if (source && (!source.source || source.version))
      Object.assign(n, { version: source.version, target: source.target, external: source.external })
    if (!at || source) {
      // Prefer the nearest empty slot, keeping labels clear of the next device.
      const options = []
      for (let x = -12; x <= 12; x++) for (let y = -12; y <= 12; y++) options.push([x * 255, y * 155])
      options.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
      const [x, y] = options.find(
        ([x, y]) => !p.nodes.some((d) => Math.abs(n.x + x - d.x) < 143 && Math.abs(n.y + y - d.y) < 112),
      ) || [0, 0]
      n.x += x
      n.y += y
      board.current.fit()
    }
    if (commit({ ...p, nodes: p.nodes.concat(n) }) === false) return
    select(n.id)
  }
  function remove() {
    if (!item) return
    const next = { ...p, [group]: p[group].filter((d) => d.id !== selected) }
    if (group === 'nodes') next.edges = next.edges.filter((e) => e.a !== selected && e.b !== selected)
    if (['nodes', 'edges'].includes(group))
      next.sites = next.sites.map((s) =>
        s.floor
          ? {
              ...s,
              floor: {
                ...s.floor,
                pins: s.floor.pins.filter((k) => k.id !== selected),
                paths: s.floor.paths.filter((t) => next.edges.some((e) => e.id === t.id)),
              },
            }
          : s,
      )
    commit(next)
    select(null)
    notify('Removed from design · Undo available')
  }
  function duplicate() {
    if (group === 'nodes') addDevice(item.type, item, item)
  }
  function undo() {
    if (!past.length) return
    setFuture([p, ...future])
    set(past.at(-1))
    setPast(past.slice(0, -1))
    select(null)
    board.current.fit()
  }
  function redo() {
    if (!future.length) return
    setPast([...past, p])
    set(future[0])
    setFuture(future.slice(1))
    select(null)
    board.current.fit()
  }
  function load(next) {
    lastTrace.current = null
    if (commit(next) === false) return
    select(null)
    setModal(null)
    setFull(false)
    board.current.fit()
    setTab('Devices')
    if (!phone) setRight(true)
  }
  function loadTemplate(k) {
    load(template(k))
    notify('Design loaded · Undo to go back')
  }
  function importFile() {
    setModal(null)
    file.current.click()
  }
  async function readFile(e) {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    try {
      if (f.size > 6000000) throw new Error('Choose a design under 6 MB.')
      const data = validate(JSON.parse(await f.text()))
      load(data)
      notify('Imported design · Undo to go back')
    } catch (err) {
      notify(
        err instanceof SyntaxError || err instanceof TypeError
          ? 'Invalid Netform JSON. Design unchanged.'
          : err.message,
      )
    }
  }
  function openTrace() {
    const from =
      p.nodes.find((n) => n.type === 'transit') ||
      p.nodes.find((n) => n.type === 'server') ||
      p.nodes.find((n) => n.type === 'workstation') ||
      p.nodes[0]
    const to =
      p.nodes.find((n) => n.type === 'transit' && n !== from) ||
      p.nodes.find((n) => n.type === 'printer' && n !== from) ||
      [...p.nodes].reverse().find((n) => n !== from)
    setTool('select')
    choose(null)
    setFull(false)
    setRight(true)
    board.current.fit()
    const prev = lastTrace.current
    if (prev && [prev.from, prev.to].every((id) => p.nodes.some((n) => n.id === id))) {
      setTrace({ ...prev, omit: p.edges.some((e) => e.id === prev.omit) ? prev.omit : '' })
    } else setTrace({ from: from?.id, to: to?.id, omit: '', reverse: false })
  }
  useEffect(() => {
    function keys(e) {
      if (e.target.closest('input,textarea,select,dialog') || modal) return
      const k = e.key.toLowerCase(),
        mod = e.metaKey || e.ctrlKey
      if (mod) {
        if (k === 'z') {
          e.preventDefault()
          e.shiftKey ? redo() : undo()
        }
        if (k === 'y') {
          e.preventDefault()
          redo()
        }
        if (k === 'd' && group === 'nodes') {
          e.preventDefault()
          duplicate()
        }
        if (k === 's') {
          e.preventDefault()
          save(p, '.json', JSON.stringify(p, null, 2), 'application/json')
        }
        return
      }
      if (e.altKey) return
      if (k === 'escape') {
        select(null)
        setModal(null)
        if (full) setFull(false)
      }
      if (k === 'backspace' || k === 'delete') {
        e.preventDefault()
        remove()
      }
      if (k === '/') {
        e.preventDefault()
        setLeft(true)
        setFull(false)
        if (phone) setRight(false)
        requestAnimationFrame(() => searchRef.current?.focus())
      }
      if (k === '?') setModal('help')
      if (k === 'f') board.current.fit()
      const tools = { v: 'select', h: 'pan', c: 'wire', s: 'site', n: 'note' }
      if (Object.hasOwn(tools, k)) setTool(tools[k])
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  const ctx = {
    p,
    commit,
    change,
    selected,
    select,
    item,
    group,
    checks,
    saved,
    traceConfig,
    traceSteps,
    setTrace,
    openTrace,
    focus,
    addDevice,
    remove,
    duplicate,
    armWire,
    connect,
    replaceCable,
    wire,
    tool,
    setTool,
    tab,
    setTab,
    searchRef,
    board,
    full,
    toggleFull,
    showLeft: left,
    showRight: right,
    toggleLeft,
    toggleRight,
    loadTemplate,
    loadConfigs: (plan) => {
      load(plan)
      notify('Topology imported · Undo to restore your design')
    },
    importFile,
    modal,
    setModal,
    notify,
    undo,
    redo,
    canUndo: !!past.length,
    canRedo: !!future.length,
  }
  return (
    <AppContext.Provider value={ctx}>
      <Paint />
      <Header />
      <input ref={file} type="file" hidden accept=".json,application/json" onChange={readFile} />
      <div className="editor">
        {!full && ((small && left) || (phone && right)) && (
          <button
            className="dimmer"
            aria-label="Close panel"
            onClick={() => {
              setLeft(false)
              if (phone) setRight(false)
            }}
          />
        )}
        {!full && left && <Library />}
        <Canvas />
        {!full && right && <RightPanel />}
      </div>
      <Footer />
      <Overlays />
      <div className={'toast ' + (msg ? 'visible' : '')} aria-live="polite">
        {msg}
      </div>
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('app')).render(<App />)
