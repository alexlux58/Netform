import React, { useRef, useEffect, useState, useLayoutEffect, useMemo } from 'react'
import {
  Hand,
  MousePointer2,
  Cable,
  SquareDashed,
  StickyNote,
  Undo2,
  Redo2,
  Focus,
  Maximize2,
  Minimize2,
  Plus,
  Minus,
  LockKeyhole,
  X,
  Building2,
  School,
  House,
  PanelRightOpen,
  PanelLeftOpen,
} from 'lucide-react'
import { useApp, IconBtn } from './shared.jsx'
import { Art } from './Art.jsx'
import { devices, media } from './catalog.mjs'
import { config } from './settings.mjs'
import { uid, colors, newSite } from './model.mjs'

const snap = (v) => Math.round(v / 5) * 5
const limit = (v, min, max) => Math.min(max, Math.max(min, v))
const trim = (s, n = 22) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
export function bounds(p) {
  const boxes = [
    ...p.sites,
    ...p.nodes.map((n) => ({ x: n.x - 84, y: n.y - 40, w: 168, h: 110 })),
    ...p.notes.map((n) => ({ ...n, w: 164, h: 98 })),
  ]
  if (!boxes.length) return { x: 0, y: 0, w: 684, h: 550 }
  const x = Math.min(...boxes.map((b) => b.x)),
    y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  }
}
function rounded(points, r = 12) {
  let d = 'M' + points[0].join(' ')
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i],
      [ax, ay] = points[i - 1],
      [bx, by] = points[i + 1]
    const radius = Math.min(Math.hypot(x - ax, y - ay) / 2, Math.hypot(x - bx, y - by) / 2, r)
    d +=
      ' L' +
      (x + radius * Math.sign(ax - x)) +
      ' ' +
      (y + radius * Math.sign(ay - y)) +
      ' Q' +
      x +
      ' ' +
      y +
      ' ' +
      (x + radius * Math.sign(bx - x)) +
      ' ' +
      (y + radius * Math.sign(by - y))
  }
  return d + ' L' + points.at(-1).join(' ')
}
function shape(a, b, offset) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    abs = Math.abs
  if (abs(dx) > abs(dy) * 1.25 && abs(dx) > 135) {
    const x1 = a.x + 59 * Math.sign(dx),
      x2 = b.x - 59 * Math.sign(dx),
      mx = (x1 + x2) / 2,
      y1 = a.y + offset,
      y2 = b.y + offset
    if (abs(dx) < 260) {
      const y = offset > 0 ? Math.max(y1, y2) + 78 : Math.min(y1, y2) - 64
      return {
        points: [
          [a.x, y < a.y ? a.y - 33 : a.y + 69],
          [a.x, y],
          [b.x, y],
          [b.x, y < b.y ? b.y - 33 : b.y + 69],
        ],
        x: mx,
        y,
      }
    }
    return {
      points: [
        [x1, y1],
        [mx, y1],
        [mx, y2],
        [x2, y2],
      ],
      x: mx,
      y: (y1 + y2) / 2,
    }
  }
  if (dy < 0) return shape(b, a, offset)
  const y1 = a.y + 69,
    y2 = b.y - 33,
    x1 = a.x + offset,
    x2 = b.x + offset
  if (offset || dy < 134) {
    const span = 91 + Math.max(0, Math.abs(offset) - 18) * 2
    const outer = offset < 0 ? Math.min(a.x, b.x) - span : Math.max(a.x, b.x) + span
    return {
      points: [
        [a.x + 59 * Math.sign(outer - a.x), a.y],
        [outer, a.y],
        [outer, b.y],
        [b.x + 59 * Math.sign(outer - b.x), b.y],
      ],
      x: outer,
      y: (a.y + b.y) / 2,
    }
  }
  if (abs(dx) < 8)
    return {
      points: [
        [x1, y1],
        [x2, y2],
      ],
      x: (x1 + x2) / 2,
      y: (y1 + y2) / 2,
    }
  const turn = y1 + Math.min(19, Math.max(0, (y2 - y1) * 0.28))
  return {
    points: [
      [x1, y1],
      [x1, turn],
      [x2, turn],
      [x2, y2],
    ],
    x: x2,
    y: (turn + y2) / 2,
  }
}
function alertIcon(level) {
  return level === 'error' ? (
    <g fill="#e34658">
      <circle r="7.2" />
      <path d="M0 -3.4V.6M0 3.3v.1" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
    </g>
  ) : (
    <g>
      <path d="M-7 4.7 -1.8 -5.5Q0 -8.2 1.8 -5.5L7 4.7Q8.1 7 5.5 7H-5.5Q-8.1 7-7 4.7" fill="#ee9b1d" />
      <path d="M0 -2V1.5M0 4v.1" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
    </g>
  )
}
function Wire({ edge, a, b, level, active, traced, start, offset, handler }) {
  const info = media[edge.key],
    special = info.virtual,
    vpn = edge.key === 'vpn',
    fiber = !!media[edge.key].optic
  const { points, x, y } = shape(a, b, offset)
  const color =
    level === 'error'
      ? '#e64c5c'
      : traced
        ? '#6841ef'
        : special || (info.unknown && edge.plan?.service !== 'oob')
          ? info.color
          : edge.plan?.service === 'oob'
            ? '#058e9b'
            : vpn
              ? '#835bdf'
              : fiber
                ? '#0d9c90'
                : '#4989ee'
  const bgp = edge.plan?.bgp
  const mac = edge.ports?.some((p) => p.mac && !['Off', 'Unknown'].includes(p.mac))
  const label = info.unknown
    ? {
        neighbor: 'Neighbor',
        lldp: 'LLDP',
        cdp: 'CDP',
        point: 'IP pair',
        both: 'Description',
        manual: 'Paired',
        description: 'Proposed',
      }[edge.source?.method] || 'Unspecified'
    : special
      ? edge.key === 'cell'
        ? edge.plan?.network || 'LTE'
        : edge.key === 'serial'
          ? 'Console ' + (edge.plan?.serial || '1')
          : info.name
      : vpn
        ? 'IPsec VPN'
        : edge.plan?.service === 'oob'
          ? 'OOB · ' + edge.length + ' m'
          : edge.plan?.service === 'sync'
            ? 'HA sync'
            : bgp && bgp !== 'none'
              ? (bgp === 'external' ? 'eBGP' : 'iBGP') + ' · ' + edge.rate + 'G' + (mac ? ' · MACsec' : '')
              : mac
                ? 'MACsec · ' + edge.rate + 'G'
                : info.name + ' · ' + edge.length + ' m'
  const w = (vpn ? 106 : label.length * 6.2 + 19) + (level ? 19 : 0)
  const d = rounded(points)
  const startsAtA =
    (points[0][0] === a.x && Math.abs(points[0][1] - a.y) <= 69) ||
    (Math.abs(points[0][0] - a.x) === 59 && Math.abs(points[0][1] - a.y) <= 18)
  return (
    <g
      className={'wire pick' + (traced ? ' route' : '')}
      data-id={edge.id}
      aria-label={a.name + ' to ' + b.name + ', ' + label}
      role="button"
      tabIndex="0"
      {...handler('edge', edge)}
    >
      <title>
        {a.name +
          ' ↔ ' +
          b.name +
          ' · ' +
          label +
          (vpn || special || info.unknown ? '' : ' · ' + edge.rate + ' Gbps')}
      </title>
      <path d={d} fill="none" stroke="transparent" strokeWidth="16" />
      <path
        className="wire-highlight"
        d={d}
        fill="none"
        opacity={active || traced ? 0.19 : 0}
        stroke={active ? '#6b45ed' : color}
        strokeWidth="9"
      />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeWidth={traced ? 3.2 : 2.1}
        strokeDasharray={vpn ? '7 6' : special ? '5 4' : info.unknown ? '4 4' : undefined}
      />
      {traced && (
        <path
          className="flow ui"
          d={d}
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeDasharray="5 17"
          strokeLinecap="round"
          style={{ animationDirection: start === (startsAtA ? a.id : b.id) ? 'normal' : 'reverse' }}
        />
      )}
      {[points[0], points.at(-1)].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="3.2" fill="white" stroke={color} strokeWidth="1.8" />
      ))}
      <g transform={'translate(' + x + ' ' + y + ')'}>
        <rect
          x={-w / 2}
          y={vpn ? -14 : -11}
          width={w}
          height={vpn ? 28 : 22}
          rx={vpn ? 14 : 7}
          fill={level === 'error' ? '#fff4f4' : vpn ? '#f7f4ff' : '#fff'}
          stroke={active ? '#7750e9' : level === 'error' ? '#f6bbc1' : vpn ? '#cdbeff' : '#dce2ed'}
          strokeWidth={active ? 1.8 : 1}
        />
        {vpn && <LockKeyhole x={-w / 2 + 11} y="-7" size="14" color="#7349db" strokeWidth="2.2" />}
        <text
          textAnchor="middle"
          x={(vpn ? 9 : 0) - (level ? 9 : 0)}
          y={vpn ? 4.3 : 3.9}
          fontSize={vpn ? 12.5 : 11.4}
          fontWeight={vpn ? 700 : 600}
          fill={level === 'error' ? '#d73548' : vpn ? '#6840cf' : '#536277'}
        >
          {label}
        </text>
        {level && <g transform={'translate(' + (w / 2 - 14) + ' 0)'}>{alertIcon(level)}</g>}
      </g>
    </g>
  )
}
function Site({ s, active, handler }) {
  const color = colors[s.color],
    Icon = /home/i.test(s.name) ? House : /school|science|admin/i.test(s.name) ? School : Building2
  return (
    <g transform={'translate(' + s.x + ' ' + s.y + ')'} className="site" data-id={s.id}>
      <rect
        x="0"
        y="0"
        width={s.w}
        height={s.h}
        rx="18"
        fill={color}
        fillOpacity=".034"
        stroke={color}
        strokeOpacity={active ? 0.98 : 0.46}
        strokeDasharray="6 5"
        strokeWidth={active ? 2 : 1.45}
        pointerEvents="none"
      />
      <g role="button" tabIndex="0" aria-label={'Site ' + s.name} className="pick" {...handler('site', s)}>
        <rect width={s.w} height="58" fill="transparent" />
        <rect x="17" y="17" width="32" height="32" rx="9" fill={color} fillOpacity=".105" />
        <Icon x={24} y={24} size={18} color={color} />
        <text x="58" y="29.5" fontSize="14" fontWeight="750" fill="#263349">
          {trim(s.name, Math.floor((s.w - 65) / 8.1))}
        </text>
        <text x="58" y="45" fontSize="11.5" fontWeight="500" fill="#717e92">
          {trim(
            s.plan?.kind === 'pop'
              ? 'AS ' + (s.plan.asn || '64512') + ' · ' + (s.plan.fabric || 'ibgp').toUpperCase()
              : s.cidr || 'No subnet',
            Math.floor((s.w - 65) / 7.4),
          )}
        </text>
      </g>
      <g
        className="ui resize"
        {...handler('size', s)}
        transform={'translate(' + (s.w - 14) + ' ' + (s.h - 14) + ')'}
      >
        <rect width="27" height="27" x="-13" y="-13" fill="transparent" />
        <path d="M-5 5 5-5 M2 6 6 2" stroke={color} strokeWidth="1.6" opacity={active ? 1 : 0.45} />
      </g>
    </g>
  )
}
function Node({ n, active, handler, wire, level, trace }) {
  const d = devices[n.type]
  const endpoint = ['Access points', 'Endpoints', 'WAN', 'Servers', 'Out of band'].includes(d.group)
  const plan = config(n)
  const caption =
    n.source && !plan.ha
      ? n.ip || n.source.model || d.model
      : plan.ha
        ? plan.kind === 'vrrp'
          ? 'VRRP ' + plan.vrid + ' · P' + plan.priority
          : 'HA · ' + plan.ha
        : plan.radio
          ? plan.band + ' GHz · Ch ' + plan.channel
          : d.serial
            ? d.serial + ' serial' + (d.lte ? ' · LTE' : '')
            : n.plan?.role
              ? n.plan.role.toUpperCase() + ' · ' + n.ip
              : d.group === 'Firewalls'
                ? d.os + ' ' + n.version
                : n.ip || d.vendor
  return (
    <g
      transform={'translate(' + n.x + ' ' + n.y + ')'}
      className={'device pick' + (active ? ' selected' : '')}
      role="button"
      tabIndex="0"
      aria-label={n.name + ' ' + caption}
      data-id={n.id}
      {...handler('node', n)}
    >
      <title>{d.vendor + ' ' + d.model + (n.ip ? ' · ' + n.ip : '')}</title>
      <rect x="-69" y="-36" width="138" height="102" rx="11" fill="transparent" />
      <rect
        className="outline ui"
        x="-69"
        y="-36"
        width="138"
        height="102"
        rx="11"
        strokeDasharray={wire && !active ? '4 3' : undefined}
        fill="#7c5aff"
        fillOpacity={active ? 0.055 : 0}
        stroke="#8064ee"
        strokeWidth="1.7"
        opacity={active ? 1 : wire ? 0.45 : trace ? 0.5 : 0}
      />
      <svg
        x={endpoint ? -42 : -56}
        y={-31}
        width={endpoint ? 84 : 112}
        height="62"
        overflow="visible"
        className="device-art"
      >
        <Art type={n.type} />
      </svg>
      <text y="45" textAnchor="middle" fontWeight="730" fontSize="13.6" fill="#1c2940">
        {trim(n.name, 19)}
      </text>
      <text y="60.5" textAnchor="middle" fontWeight="500" fontSize="11.7" fill="#65758b">
        {trim(caption)}
      </text>
      {level && <g transform="translate(48 -23)">{alertIcon(level)}</g>}
      <g className="connector ui" {...handler('handle', n)} transform="translate(69 12)">
        <circle r="10" fill="#6945ea" stroke="white" strokeWidth="2" />
        <path d="M-4 0H4M0 -4V4" stroke="white" strokeLinecap="round" strokeWidth="1.8" />
      </g>
    </g>
  )
}
function Note({ note: n, active, handler }) {
  const lines = n.text.match(/.{1,23}(?:\s+|$)|.{1,23}/g) || []
  return (
    <g
      transform={'translate(' + n.x + ' ' + n.y + ')'}
      role="button"
      tabIndex="0"
      className="pick"
      data-id={n.id}
      {...handler('note', n)}
    >
      <rect width="164" height="98" rx="8" fill="#fff8d9" stroke={active ? '#886af2' : '#f0d886'} />
      {lines.slice(0, 5).map((line, i) => (
        <text key={i} x="10" y={20 + 16 * i} fill="#6d561b" fontSize="12">
          {trim(line, 22)}
          {i === 4 && lines.length > 5 ? '…' : ''}
        </text>
      ))}
    </g>
  )
}
export function Canvas() {
  const {
    p,
    commit,
    selected,
    select,
    tool,
    setTool,
    wire,
    armWire,
    connect,
    addDevice,
    replaceCable,
    checks,
    undo,
    redo,
    canUndo,
    canRedo,
    board,
    full,
    toggleFull,
    showLeft,
    showRight,
    toggleLeft,
    toggleRight,
    traceSteps,
    notify,
  } = useApp()
  const surface = useRef(null),
    drag = useRef(null),
    space = useRef(false),
    touches = useRef(new Map()),
    pinch = useRef(null)
  const [size, resize] = useState({ w: 800, h: 720 })
  const [view, setView] = useState(null),
    [preview, setPreview] = useState(null),
    [cursor, point] = useState(null),
    [held, hold] = useState(false)
  const model = preview || p
  const fitted = useMemo(() => {
    const b = bounds(p),
      z = limit(Math.min((size.w - 52) / b.w, (size.h - 160) / b.h, 1.48), 0.08, 3)
    return { x: (size.w - b.w * z) / 2 - b.x * z, y: (size.h - b.h * z) / 2 - b.y * z + 5, z }
  }, [size, p])
  const v = view || fitted
  const locate = (e) => {
    const r = surface.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const toWorld = (pos) => ({ x: (pos.x - v.x) / v.z, y: (pos.y - v.y) / v.z })
  const center = () => ({ x: size.w / 2, y: size.h / 2 })
  function zoom(factor, anchor = center()) {
    const z = limit(v.z * factor, 0.05, 3.5),
      w = toWorld(anchor)
    setView({ x: anchor.x - w.x * z, y: anchor.y - w.y * z, z })
  }
  board.current = {
    fit: () => setView(null),
    freeze: () => setView(v),
    center: () => toWorld(center()),
    zoom,
    focus: (x, y) => {
      // Keep surrounding devices in view when the selected item is already visible.
      const px = x * v.z + v.x,
        py = y * v.z + v.y
      if (px < 65 || px > size.w - 65 || py < 90 || py > size.h - 90)
        setView({ x: size.w / 2 - x * v.z, y: size.h / 2 - y * v.z, z: v.z })
    },
  }
  useLayoutEffect(() => {
    const el = surface.current
    const ob = new ResizeObserver(() => {
      resize({ w: el.clientWidth, h: el.clientHeight })
      setView(null)
    })
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    const el = surface.current
    const wheel = (e) => {
      e.preventDefault()
      zoom(Math.exp(-limit(e.deltaY, -150, 150) * (e.ctrlKey ? 0.01 : 0.002)), locate(e))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  useEffect(() => {
    function down(e) {
      if (e.code === 'Space' && !e.target.closest('input,textarea,select,button,dialog,[role="button"]')) {
        e.preventDefault()
        space.current = true
        hold(true)
      }
      if (e.key === 'Escape') {
        drag.current = null
        setPreview(null)
        point(null)
      }
    }
    function up(e) {
      if (e.type === 'blur' || e.code === 'Space') {
        space.current = false
        hold(false)
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', up)
    }
  }, [])
  function begin(e, kind = 'back', obj) {
    if (e.button > 1) return
    e.stopPropagation()
    if (document.activeElement?.matches('input,textarea,select')) document.activeElement.blur()
    surface.current.setPointerCapture(e.pointerId)
    const start = locate(e)
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, start)
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()]
        pinch.current = {
          w: toWorld({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
          z: v.z,
          dist: Math.hypot(b.x - a.x, b.y - a.y),
        }
        drag.current = null
        setPreview(null)
        return
      }
    }
    if (space.current || tool === 'pan' || e.button === 1) kind = 'pan'
    else if (tool === 'site' || tool === 'note') kind = 'place'
    else if (kind === 'handle' || (tool === 'wire' && kind === 'node')) {
      kind = 'handle'
      if (!wire.from) armWire(wire.key, obj.id)
      point(toWorld(start))
    }
    drag.current = { kind, start, orig: v, obj }
  }
  function handlers(kind, obj) {
    return {
      onPointerDown: (e) => begin(e, kind, obj),
      onKeyDown: (e) => {
        if (['Enter', ' '].includes(e.key)) {
          e.preventDefault()
          e.stopPropagation()
          if (kind === 'node' && tool === 'wire') connect(obj.id)
          else select(obj.id)
        }
      },
    }
  }
  function move(e) {
    const pos = locate(e),
      world = toWorld(pos)
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, pos)
    if (pinch.current && touches.current.size === 2) {
      const [a, b] = [...touches.current.values()],
        orig = pinch.current
      const z = limit((orig.z * Math.hypot(a.x - b.x, a.y - b.y)) / (orig.dist || 1), 0.05, 3.5)
      setView({ x: (a.x + b.x) / 2 - orig.w.x * z, y: (a.y + b.y) / 2 - orig.w.y * z, z })
      return
    }
    if (wire.from) point(world)
    const g = drag.current
    if (!g) return
    const { kind, start, orig, obj: o } = g,
      dx = pos.x - start.x,
      dy = pos.y - start.y
    if (Math.hypot(dx, dy) < 4 && !g.moved) return
    g.moved = true
    if (kind === 'pan' || kind === 'back') {
      setView({ ...orig, x: orig.x + dx, y: orig.y + dy })
      return
    }
    if (kind === 'handle' || kind === 'edge') return
    setView(orig)
    const shift = (d) => ({ ...d, x: d.x + snap(dx / orig.z), y: d.y + snap(dy / orig.z) })
    const next = { ...p }
    if (kind === 'node') next.nodes = p.nodes.map((n) => (n.id === o.id ? shift(n) : n))
    if (kind === 'note') next.notes = p.notes.map((n) => (n.id === o.id ? shift(n) : n))
    if (kind === 'site' || kind === 'size') {
      next.sites = p.sites.map((s) =>
        s.id !== o.id
          ? s
          : kind === 'size'
            ? {
                ...s,
                w: limit(snap(s.w + dx / v.z), 160, 10000),
                h: limit(snap(s.h + dy / v.z), 130, 10000),
              }
            : shift(s),
      )
      if (kind === 'site') {
        const follow = (d) =>
          d.x >= o.x && d.x <= o.x + o.w && d.y >= o.y && d.y <= o.y + o.h ? shift(d) : d
        next.nodes = p.nodes.map(follow)
        next.notes = p.notes.map(follow)
      }
    }
    if (kind === 'place' && tool === 'site') {
      const anchor = toWorld(start)
      g.site = newSite(
        Math.min(world.x, anchor.x),
        Math.min(world.y, anchor.y),
        'New site',
        '',
        p.sites.length % colors.length,
        limit(Math.abs(dx / v.z), 160, 10000),
        limit(Math.abs(dy / v.z), 130, 10000),
      )
      next.sites = p.sites.concat(g.site)
    }
    g.next = next
    setPreview(next)
  }
  function end(e, cancel = false) {
    touches.current.delete(e.pointerId)
    if (touches.current.size < 2) pinch.current = null
    const g = drag.current
    if (!g) return
    drag.current = null
    setPreview(null)
    if (cancel) return
    const at = toWorld(locate(e)),
      o = g.obj
    if (g.kind === 'handle') {
      const dest = hit(at)
      if (dest && dest.id !== wire.from) connect(dest.id)
      else if (!g.moved && wire.from === o.id) notify('Choose a second device to connect.')
      return
    }
    if (g.kind === 'place') {
      const site = tool === 'site',
        k = site ? 'sites' : 'notes'
      const item = site
        ? g.site ||
          newSite(
            snap(at.x - 128),
            snap(at.y - 102),
            'New site',
            '',
            p.sites.length % colors.length,
            256,
            204,
          )
        : { id: uid(), x: snap(at.x - 82), y: snap(at.y - 49), text: 'New note' }
      setView(v)
      commit({ ...p, [k]: p[k].concat(item) })
      select(item.id)
      setTool('select')
      return
    }
    if (g.next) {
      commit(g.next)
      select(o.id)
      return
    }
    if (!g.moved && g.kind !== 'pan') {
      if (g.kind === 'edge' && tool === 'wire' && !wire.from) replaceCable(o, wire.key)
      else if (g.kind === 'back' && tool === 'wire') setTool('select')
      else select(o?.id || null)
    }
  }
  const hit = (at) =>
    [...p.nodes].reverse().find((n) => Math.abs(n.x - at.x) < 72 && at.y > n.y - 38 && at.y < n.y + 68)
  function drop(e) {
    e.preventDefault()
    const at = toWorld(locate(e)),
      type = e.dataTransfer.getData('application/netform-device'),
      key = e.dataTransfer.getData('application/netform-link')
    if (type && Object.hasOwn(devices, type)) {
      setView(v)
      addDevice(type, at)
    }
    if (key && Object.hasOwn(media, key)) {
      const el = e.target.closest('.wire'),
        edge = el && p.edges.find((e) => e.id === el.dataset.id)
      if (edge) replaceCable(edge, key)
      else {
        const n = hit(at)
        armWire(key, n?.id)
        point(at)
      }
    }
  }
  const nodes = new Map(model.nodes.map((n) => [n.id, n])),
    issues = new Map()
  checks.forEach((r) => {
    if (r.level !== 'pass' && !issues.has(r.id)) issues.set(r.id, r.level)
  })
  const connections = new Map()
  const pair = (e) => [e.a, e.b].sort().join('|')
  for (const e of model.edges) {
    const key = pair(e)
    if (!connections.has(key)) connections.set(key, [])
    connections.get(key).push(e)
  }
  const offset = (e) => {
    const group = connections.get(pair(e))
    return (group.indexOf(e) - (group.length - 1) / 2) * 36
  }
  const from = nodes.get(wire.from)
  const banner =
    tool === 'wire'
      ? media[wire.key].name + ' · ' + (wire.from ? 'Choose second device' : 'Choose first device')
      : tool === 'site'
        ? 'Drag to outline a site'
        : tool === 'note'
          ? 'Click to place a note'
          : null
  return (
    <main className="workspace" aria-label="Network designer">
      <div
        className={'surface mode-' + (held ? 'pan' : tool)}
        ref={surface}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }}
        onDrop={drop}
        onPointerDown={(e) => begin(e)}
        onPointerMove={move}
        onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}
        onPointerLeave={() => !drag.current && point(null)}
        style={{
          backgroundPosition: v.x + 'px ' + v.y + 'px',
          backgroundSize: limit(20 * v.z, 13, 36) + 'px ' + limit(20 * v.z, 13, 36) + 'px',
        }}
      >
        <svg className="drawing" aria-label="Topology" width="100%" height="100%">
          <g id="network" transform={'translate(' + v.x + ' ' + v.y + ') scale(' + v.z + ')'}>
            {model.sites.map((s) => (
              <Site key={s.id} s={s} active={selected === s.id} handler={handlers} />
            ))}
            {model.edges.map((e) => (
              <Wire
                key={e.id}
                edge={e}
                a={nodes.get(e.a)}
                b={nodes.get(e.b)}
                handler={handlers}
                level={issues.get(e.id)}
                active={selected === e.id}
                traced={traceSteps?.some((h) => h.edge.id === e.id)}
                start={traceSteps?.find((h) => h.edge.id === e.id)?.src.id}
                offset={offset(e)}
              />
            ))}
            {from && cursor && (
              <path
                className="ui"
                d={'M' + from.x + ' ' + from.y + ' L' + cursor.x + ' ' + cursor.y}
                stroke="#6b47e6"
                strokeDasharray="5 5"
                strokeWidth="2"
                pointerEvents="none"
              />
            )}
            {model.nodes.map((n) => (
              <Node
                key={n.id}
                n={n}
                active={selected === n.id || wire.from === n.id}
                handler={handlers}
                wire={tool === 'wire'}
                level={issues.get(n.id)}
                trace={traceSteps?.some((h) => [h.src, h.dst].includes(n))}
              />
            ))}
            {model.notes.map((n) => (
              <Note key={n.id} note={n} active={selected === n.id} handler={handlers} />
            ))}
          </g>
        </svg>
        {!model.nodes.length && !model.sites.length && !model.notes.length && (
          <div className="empty-board">
            <Cable size={36} />
            <b>Start your network</b>
            <span>Drag a device from the library or click one to add it.</span>
          </div>
        )}
      </div>
      {!full && !showLeft && (
        <IconBtn
          title="Show library"
          className="float reveal-left"
          icon={PanelLeftOpen}
          onClick={toggleLeft}
        />
      )}
      {!full && !showRight && (
        <IconBtn
          title="Show design review"
          className="float reveal-right"
          icon={PanelRightOpen}
          onClick={toggleRight}
        />
      )}
      <div className="float toolbar">
        {[
          [MousePointer2, 'select', 'Select (V)'],
          [Hand, 'pan', 'Pan (H)'],
          [Cable, 'wire', 'Connect devices (C)'],
          [SquareDashed, 'site', 'Draw site (S)'],
          [StickyNote, 'note', 'Add note (N)'],
        ].map(([Icon, k, title]) => (
          <IconBtn
            key={k}
            title={title}
            icon={Icon}
            active={tool === k}
            onClick={() => setTool(tool === k ? 'select' : k)}
          />
        ))}
        <i />
        <IconBtn title="Undo (⌘Z)" icon={Undo2} onClick={undo} disabled={!canUndo} />
        <IconBtn title="Redo (⇧⌘Z)" icon={Redo2} onClick={redo} disabled={!canRedo} />
      </div>
      {banner && (
        <button className="float banner" onClick={() => setTool('select')}>
          {banner} <X size={14} />
        </button>
      )}
      <div className="float zoom">
        <IconBtn title="Zoom out" icon={Minus} onClick={() => zoom(0.85)} />
        <button className="percent" onClick={() => zoom(1 / v.z)} title="Reset to 100%">
          {Math.round(v.z * 100)}%
        </button>
        <IconBtn title="Zoom in" icon={Plus} onClick={() => zoom(1 / 0.85)} />
        <i />
        <IconBtn title="Fit design (F)" icon={Focus} onClick={() => setView(null)} />
      </div>
      <IconBtn
        className="float expand"
        title={full ? 'Exit focus mode' : 'Focus mode'}
        icon={full ? Minimize2 : Maximize2}
        onClick={toggleFull}
      />
    </main>
  )
}
