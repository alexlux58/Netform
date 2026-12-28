import React, { useRef, useState } from 'react'
import {
  MousePointer2,
  BrickWall,
  MapPin,
  Cable,
  Undo2,
  ImagePlus,
  Wifi,
  Server,
  Save,
  Download,
  Plus,
  Building2,
} from 'lucide-react'
import { useApp, Modal, Field, Select, IconBtn, Links } from './shared.jsx'
import { isAP, pin, sample, radius, routePoints, cableLength, bends } from './geometry.mjs'
import { devices, media } from './catalog.mjs'
import { uid, siteAt, newSite, newNode, validate } from './model.mjs'
import { config } from './settings.mjs'
import { save } from './export.mjs'
import { WifiFields } from './Planning.jsx'
import { review } from './engine.mjs'
const clamp = (n) => Math.max(0, Math.min(1, n))
const blank = () => ({ width: 30, depth: 18, image: '', pins: [], walls: [], samples: [], paths: [] })
function floorDraft(p) {
  if (p.sites.length) return p
  const xs = p.nodes.map((n) => n.x),
    ys = p.nodes.map((n) => n.y)
  const x = xs.length ? Math.min(...xs) - 95 : -80,
    y = ys.length ? Math.min(...ys) - 100 : -80
  return {
    ...p,
    sites: [
      newSite(
        x,
        y,
        'First floor',
        '',
        2,
        Math.min(10000, Math.max(680, Math.max(...xs) - x + 95)),
        Math.min(10000, Math.max(550, Math.max(...ys) - y + 100)),
      ),
    ],
  }
}
export function Floor() {
  const { p, selected, commit, setModal, notify, board } = useApp()
  const [draft, setDraft] = useState(() => floorDraft(p))
  const [sid, siteID] = useState(
    () =>
      p.sites.find((s) => s.id === selected)?.id ||
      siteAt(p, p.nodes.find((n) => n.id === selected) || {})?.id ||
      draft.sites[0].id,
  )
  const [chosen, pick] = useState(selected || ''),
    [mode, tool] = useState('move'),
    [edgeID, choose] = useState(''),
    [pending, mark] = useState(null)
  const [error, fail] = useState(''),
    [history, hist] = useState([]),
    [addType, type] = useState('u7')
  const [markKind, chooseKind] = useState('Patch panel'),
    [markID, pickMark] = useState('')
  const svg = useRef(),
    drag = useRef(),
    upload = useRef()
  const site = draft.sites.find((s) => s.id === sid),
    f = site.floor || blank()
  const marks = f.marks || [],
    landmark = marks.find((m) => m.id === markID)
  const ns = draft.nodes.filter((n) => siteAt(draft, n)?.id === site.id),
    n = ns.find((o) => o.id === chosen)
  const visible = ns.filter((o) => pin(f, o.id)),
    aps = visible.filter(isAP)
  const edges = draft.edges.filter(
    (e) => media[e.key].rates && [e.a, e.b].every((id) => visible.some((o) => o.id === id)),
  )
  const edge = edges.find((e) => e.id === edgeID) || edges[0],
    lengths = edge ? cableLength(f, edge) : null,
    estimate = lengths?.total ?? null
  const scale = Math.min(800 / f.width, 480 / f.depth),
    w = f.width * scale,
    h = f.depth * scale
  const grid = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((step) => scale * step >= 27) || 500
  const xy = (pt) => [pt.x * w, pt.y * h],
    outcomes = f.samples.map((pt) => sample(f, visible, pt))
  const issues = review(draft).filter(
    (c) =>
      c.level !== 'pass' &&
      (c.id === chosen || c.id === sid || c.id === edge?.id) &&
      ['Wi-Fi', 'Cabling'].includes(c.group),
  )
  function remember() {
    hist((old) => [...old.slice(-39), draft])
  }
  function update(next, log = true) {
    if (log) remember()
    setDraft(next)
    fail('')
  }
  const applyFloor = (next, log = true) =>
    update(
      { ...draft, sites: draft.sites.map((s) => (s.id === sid ? { ...s, floor: { ...f, ...next } } : s)) },
      log,
    )
  function radio(changes) {
    update({ ...draft, nodes: draft.nodes.map((o) => (o.id === chosen ? { ...o, ...changes } : o)) })
  }
  function point(e) {
    const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse())
    return { x: clamp(pos.x / w), y: clamp(pos.y / h) }
  }
  function place(id, pt, log = true) {
    applyFloor({ pins: [...f.pins.filter((t) => t.id !== id), { id, ...pt }] }, log)
  }
  function pathUpdate(points) {
    if (!edge) return
    applyFloor({
      paths: [...f.paths.filter((t) => t.id !== edge.id), { id: edge.id, points: points.slice(0, 50) }],
    })
  }
  function marker(e, m) {
    if (mode === 'route' && edge) {
      e.stopPropagation()
      pathUpdate([...bends(f, edge.id), { via: m.id }])
      return
    }
    if (!['move', 'mark'].includes(mode)) return
    e.stopPropagation()
    setMode('mark')
    pickMark(m.id)
    svg.current.setPointerCapture(e.pointerId)
    drag.current = { waypoint: m.id, origin: m, start: point(e), moved: false }
  }
  function removeMarker(m) {
    applyFloor({
      marks: marks.filter((t) => t !== m),
      paths: f.paths.map((t) => ({
        ...t,
        points: t.points.map((pt) => (pt.via === m.id ? { x: m.x, y: m.y } : pt)),
      })),
    })
    pickMark('')
  }
  function hit(e, id) {
    if (e.button !== 0) return
    e.stopPropagation()
    const pt = point(e)
    if (mode === 'move') {
      if (id) {
        pick(id)
        svg.current.setPointerCapture(e.pointerId)
        drag.current = { id, origin: pin(f, id), start: pt, moved: false }
      } else if (n) place(n.id, pt)
    }
    if (mode === 'mark') {
      if (marks.length >= 100) return fail('This floor already has 100 equipment markers.')
      const m = { kind: markKind, id: uid(), name: markKind + ' ' + (marks.length + 1), ...pt }
      applyFloor({ marks: marks.concat(m) })
      pickMark(m.id)
    }
    if (mode === 'wall') {
      if (!pending) mark(pt)
      else {
        if (f.walls.length < 100) applyFloor({ walls: f.walls.concat({ a: pending, b: pt }) })
        mark(null)
      }
    }
    if (mode === 'sample' && f.samples.length < 100) applyFloor({ samples: f.samples.concat(pt) })
    if (mode === 'route' && edge) pathUpdate([...bends(f, edge.id), pt])
  }
  function move(e) {
    const g = drag.current
    if (!g) return
    const pt = point(e)
    if (!g.moved) {
      remember()
      g.moved = true
    }
    const location = { x: clamp(g.origin.x + pt.x - g.start.x), y: clamp(g.origin.y + pt.y - g.start.y) }
    if (g.waypoint)
      applyFloor({ marks: marks.map((m) => (m.id === g.waypoint ? { ...m, ...location } : m)) }, false)
    else place(g.id, location, false)
  }
  function setMode(m) {
    mark(null)
    tool(m)
  }
  function createAP() {
    if (draft.nodes.length >= 300) return fail('Device limit reached.')
    const count = ns.filter(isAP).length
    const spots = []
    for (let y = site.h - 80; y >= 50; y -= 118)
      for (let x = 80; x <= site.w - 65; x += 150) {
        const xy = { x: site.x + x, y: site.y + y }
        if (siteAt(draft, xy)?.id === site.id) spots.push(xy)
        if (spots.length > draft.nodes.length * 2 + 16) break
      }
    const slot = spots.find((pt) =>
      ns.every((m) => Math.abs(m.x - pt.x) >= 145 || Math.abs(m.y - pt.y) >= 112),
    ) || { x: site.x + site.w / 2, y: site.y + site.h / 2 }
    if (siteAt(draft, slot)?.id !== site.id) return fail('Resolve the overlapping site boundaries first.')
    let suffix = count + 1
    while (draft.nodes.some((n) => n.name === 'AP ' + suffix)) suffix++
    const o = newNode(addType, slot.x, slot.y, '', 'AP ' + suffix)
    o.plan = { radio: true }
    // Keep the topology and measured coordinates separate.
    const pins = f.pins.concat({ id: o.id, x: 0.2 + 0.15 * (count % 5), y: 0.24 + 0.14 * (count % 4) })
    update({
      ...draft,
      nodes: draft.nodes.concat(o),
      sites: draft.sites.map((s) => (s.id === sid ? { ...s, floor: { ...f, pins } } : s)),
    })
    pick(o.id)
    setMode('move')
  }
  function finish() {
    try {
      const data = validate({
        ...draft,
        sites: draft.sites.map((s) => (s.id === sid ? { ...s, floor: f } : s)),
      })
      if (new Blob([JSON.stringify(data, null, 2)]).size > 5400000)
        return fail('Reduce the total image size to keep the design portable.')
      if (commit(data) === false) return
      board.current.fit()
      setModal(null)
      notify('Floor plan saved to design')
    } catch (err) {
      fail(err.message)
    }
  }
  async function background(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 700000 || !['image/jpeg', 'image/png'].includes(file.type))
      return fail('Select a PNG or JPEG under 700 KB.')
    const reader = new FileReader()
    reader.onload = async () => {
      const img = new Image()
      img.src = reader.result
      try {
        await img.decode()
        applyFloor({ image: reader.result })
      } catch {
        fail('Could not decode the image.')
      }
    }
    reader.readAsDataURL(file)
  }
  function exportMap() {
    const clone = svg.current.cloneNode(true)
    clone.setAttribute('width', '1000')
    clone.setAttribute('height', String(((h + 68) / (w + 68)) * 1000))
    clone.setAttribute('font-family', 'Arial, sans-serif')
    save(draft, ' - Floor.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml')
  }
  const message =
    mode === 'move'
      ? 'Drag a device or select a name and click the plan.'
      : mode === 'wall'
        ? pending
          ? 'Click the end of the wall.'
          : 'Click two points to draw a wall.'
        : mode === 'mark'
          ? 'Click to add a marker. Drag it to move attached cable bends.'
          : mode === 'sample'
            ? 'Click to add a survey point. Amber means a wall intervenes.'
            : edge
              ? 'Click bends or equipment markers in order from the first device.'
              : 'Place both ends of a connected cable first.'
  const current = mode === 'route' ? edge : null
  return (
    <Modal title="Floor plan" wide>
      <div className="floor-layout">
        <div className="map-col">
          <div className="map-tools">
            {[
              [MousePointer2, 'move', 'Place'],
              [BrickWall, 'wall', 'Wall'],
              [MapPin, 'sample', 'Survey point'],
              [Server, 'mark', 'Closet / panel'],
              [Cable, 'route', 'Cable route'],
            ].map(([I, k, label]) => (
              <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>
                <I size={16} />
                {label}
              </button>
            ))}
            <IconBtn
              icon={Undo2}
              title="Undo floor edit"
              disabled={!history.length && !pending}
              onClick={() => {
                if (pending) return mark(null)
                setDraft(history.at(-1))
                hist(history.slice(0, -1))
              }}
            />
            <IconBtn icon={Download} title="Export floor SVG" onClick={exportMap} />
          </div>
          <div className="map-box">
            <svg
              ref={svg}
              aria-label="Scaled floor"
              viewBox={[-34, -34, w + 68, h + 68].join(' ')}
              onPointerDown={(e) => hit(e)}
              onPointerMove={move}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              style={{ touchAction: 'none', cursor: mode === 'move' ? 'default' : 'crosshair' }}
            >
              <defs>
                <pattern
                  id="metric"
                  patternUnits="userSpaceOnUse"
                  width={scale * grid}
                  height={scale * grid}
                >
                  <path
                    d={'M0 ' + scale * grid + 'V0H' + scale * grid}
                    fill="none"
                    stroke="#d9e2f0"
                    strokeWidth="1.2"
                  />
                </pattern>
                <clipPath id="footprint">
                  <rect width={w} height={h} />
                </clipPath>
              </defs>
              <rect width={w} height={h} fill="#fff" />
              {f.image && (
                <image href={f.image} width={w} height={h} preserveAspectRatio="none" opacity=".72" />
              )}
              <rect width={w} height={h} fill="url(#metric)" stroke="#56647e" strokeWidth="2.5" />
              <g fill="#596780" textAnchor="middle" fontSize="14" fontWeight="600">
                <text x={w / 2} y="-13">
                  {f.width} m
                </text>
                <text transform={'translate(-13 ' + h / 2 + ') rotate(-90)'}>{f.depth} m</text>
                <text x={w / 2} y={h + 24}>
                  Grid {grid} m · planning radii only
                </text>
              </g>
              <g clipPath="url(#footprint)">
                {aps
                  .filter((o) => o.plan?.radio)
                  .map((o, i) => (
                    <circle
                      key={o.id}
                      cx={pin(f, o.id).x * w}
                      cy={pin(f, o.id).y * h}
                      r={radius(o) * scale}
                      fill={i % 2 ? '#27c5b0' : '#627aff'}
                      stroke={i % 2 ? '#00a797' : '#7357ef'}
                      strokeDasharray="6 4"
                      strokeWidth="1.6"
                      fillOpacity=".14"
                    />
                  ))}
                {f.walls.map(({ a, b }, i) => (
                  <path
                    d={'M' + xy(a) + 'L' + xy(b)}
                    key={i}
                    stroke="#5e6d84"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                ))}
                {pending && <circle cx={pending.x * w} cy={pending.y * h} r="5" fill="#724ae8" />}
                {edges.map((o) => {
                  const active = o.id === current?.id,
                    pts = routePoints(f, o)
                  return (
                    <g key={o.id}>
                      <polyline
                        points={pts.map(xy).join(' ')}
                        fill="none"
                        stroke={active ? '#6743ec' : '#397ac9'}
                        opacity={active ? 1 : 0.55}
                        strokeDasharray={active ? '' : '5 4'}
                        strokeWidth={active ? 4 : 2}
                      />
                      {active &&
                        pts
                          .slice(1, -1)
                          .map((pt, i) => (
                            <circle key={i} cx={pt.x * w} cy={pt.y * h} r="5" fill="#6840e1" />
                          ))}
                    </g>
                  )
                })}
              </g>
              {f.samples.map((pt, i) => (
                <g key={i} transform={'translate(' + xy(pt) + ')'}>
                  <circle
                    r="11"
                    stroke="white"
                    strokeWidth="2"
                    fill={{ gap: '#df4456', near: '#129976', wall: '#d89414' }[outcomes[i]]}
                  />
                  <text fontWeight="700" y="4" textAnchor="middle" fontSize="11" fill="white">
                    {i + 1}
                  </text>
                </g>
              ))}
              {marks.map((m) => (
                <g
                  key={m.id}
                  data-marker={m.id}
                  transform={'translate(' + xy(m) + ')'}
                  onPointerDown={(e) => marker(e, m)}
                  style={{ cursor: mode === 'route' ? 'crosshair' : 'grab' }}
                >
                  <rect
                    x="-15"
                    y="-15"
                    rx="5"
                    width="30"
                    height="30"
                    fill={markID === m.id && mode === 'mark' ? '#7548e7' : '#385772'}
                    stroke="white"
                    strokeWidth="2"
                  />
                  {m.kind === 'Patch panel' ? (
                    <Server x="-9" y="-9" size={18} color="white" />
                  ) : (
                    <Building2 x="-9" y="-9" size={18} color="white" />
                  )}
                  <text
                    textAnchor="middle"
                    fill="#2e4659"
                    paintOrder="stroke"
                    stroke="white"
                    strokeWidth="4"
                    y="28"
                    fontSize="13"
                    fontWeight="bold"
                  >
                    {m.name.slice(0, 20)}
                  </text>
                </g>
              ))}
              {visible.map((o) => {
                const ap = isAP(o),
                  c = config(o),
                  pt = pin(f, o.id)
                return (
                  <g
                    key={o.id}
                    data-pin={o.id}
                    transform={'translate(' + xy(pt) + ')'}
                    onPointerDown={(e) => hit(e, o.id)}
                    style={{ cursor: 'grab' }}
                  >
                    <circle
                      r="18"
                      fill={chosen === o.id ? '#6b47ea' : ap ? '#1a78c9' : '#253550'}
                      stroke="#fff"
                      strokeWidth="3"
                    />
                    {ap ? (
                      <Wifi x="-10" y="-10" size={20} color="white" />
                    ) : (
                      <Building2 x="-9" y="-9" size={18} color="white" />
                    )}
                    <rect x="-57" y="21" width="114" height="22" rx="6" fill="#fff" stroke="#d1dae8" />
                    <text textAnchor="middle" fill="#25324a" y="36" fontWeight="650" fontSize="12">
                      {o.name.slice(0, ap ? 10 : 16)}
                      {ap ? ' · ' + (c.radio ? c.channel : 'off') : ''}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
          <div className="map-hint">{message}</div>
          <div className="map-stats">
            <span>{aps.length} access points</span>
            <span className="pass">{outcomes.filter((o) => o === 'near').length} in radius</span>
            <span className="warning">{outcomes.filter((o) => o === 'wall').length} obstructed</span>
            <span className="error">{outcomes.filter((o) => o === 'gap').length} outside</span>
          </div>
          <p>
            Radii are your planning estimates. Walls flag intervening obstructions at test points. Confirm
            performance with an on-site radio survey.
          </p>
        </div>
        <div className="floor-config">
          <Select
            label="Floor / site"
            options={draft.sites.map((s) => [s.id, s.name])}
            value={sid}
            onChange={(id) => {
              siteID(id)
              pick('')
              choose('')
              setMode('move')
            }}
          />
          <div className="pair">
            {['width', 'depth'].map((k) => (
              <Field
                key={k}
                label={k === 'width' ? 'Width (m)' : 'Depth (m)'}
                value={f[k]}
                number
                onChange={(val) => applyFloor({ [k]: Math.min(5000, Math.max(1, val)) })}
              />
            ))}
          </div>
          <input hidden ref={upload} type="file" accept="image/jpeg,image/png" onChange={background} />
          <button
            className="secondary"
            onClick={() => (f.image ? applyFloor({ image: '' }) : upload.current.click())}
          >
            <ImagePlus size={15} />
            {f.image ? 'Remove background' : 'Import floor image'}
          </button>
          <p>
            Use a cropped plan matching the dimensions. PNG or JPEG, up to 700 KB. Images stay inside the
            design.
          </p>
          {mode === 'mark' ? (
            <div className="plan-fields">
              <Select
                label="Add on next click"
                value={markKind}
                options={['Patch panel', 'Wiring closet']}
                onChange={chooseKind}
              />
              <p>
                Mark a termination or closet on the floor. Select Cable route and click it to include it in
                a run. A marker is a physical waypoint only.
              </p>
              {landmark && (
                <>
                  <Field
                    label="Marker name"
                    maxLength={40}
                    value={landmark.name}
                    onChange={(name) =>
                      applyFloor({ marks: marks.map((o) => (o === landmark ? { ...o, name } : o)) })
                    }
                  />
                  <button className="text-link" onClick={() => removeMarker(landmark)}>
                    Remove marker and keep bends
                  </button>
                </>
              )}
            </div>
          ) : mode === 'route' ? (
            edge ? (
              <div className="plan-fields">
                <Select
                  label="Cable run"
                  value={edge.id}
                  onChange={choose}
                  options={edges.map((e) => [
                    e.id,
                    [e.a, e.b].map((id) => ns.find((o) => o.id === id).name).join(' → '),
                  ])}
                />
                {[
                  ['slack', 'Fixed drops and slack (m)'],
                  ['patch', 'Patch leads, both ends (m)'],
                ].map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    value={config(edge, 'edge')[key]}
                    onChange={(value) =>
                      update({
                        ...draft,
                        edges: draft.edges.map((o) =>
                          o === edge ? { ...o, plan: { ...o.plan, [key]: value } } : o,
                        ),
                      })
                    }
                  />
                ))}
                <p>
                  Pin each device at its cable termination. Use bends to follow the fixed run. Include patch
                  leads separately.
                </p>
                {lengths && (
                  <p>
                    {lengths.fixed} m permanent + {lengths.patch} m patch leads
                    {!media[edge.key].optic
                      ? ' · plan for 90 m fixed and 10 m of cords on conventional copper.'
                      : ''}
                  </p>
                )}
                <Links ids={['permanent']} />
                <div className="rating">
                  <b>{estimate === null ? 'Review allowance' : estimate + ' m estimated'}</b>
                  <p>
                    {edge.length} m entered · {media[edge.key].name}
                  </p>
                  <button
                    className="text-link"
                    disabled={!estimate || estimate > 1e6}
                    onClick={() => {
                      const paths = f.paths.some((t) => t.id === edge.id)
                        ? f.paths
                        : [...f.paths, { id: edge.id, points: [] }]
                      update({
                        ...draft,
                        sites: draft.sites.map((s) =>
                          s.id === sid ? { ...s, floor: { ...f, paths } } : s,
                        ),
                        edges: draft.edges.map((o) => (o === edge ? { ...o, length: estimate } : o)),
                      })
                    }}
                  >
                    Apply length to cable
                  </button>
                </div>
                <button className="secondary" onClick={() => pathUpdate([])}>
                  Clear bends
                </button>
              </div>
            ) : (
              <p>Place both linked devices first.</p>
            )
          ) : (
            <>
              <Select
                label="Place or select device"
                value={n?.id || ''}
                onChange={(id) => {
                  pick(id)
                  setMode('move')
                }}
                options={[
                  ['', 'Select a site device'],
                  ...ns.map((o) => [o.id, o.name + (pin(f, o.id) ? ' ✓' : '')]),
                ]}
              />
              {n && pin(f, n.id) && (
                <button
                  className="text-link"
                  onClick={() => applyFloor({ pins: f.pins.filter((k) => k.id !== n.id) })}
                >
                  Remove from floor
                </button>
              )}
              <div className="ap-add">
                <Select
                  label="New access point"
                  value={addType}
                  onChange={type}
                  options={Object.keys(devices)
                    .filter((k) => devices[k].group === 'Access points')
                    .map((k) => [k, devices[k].model])}
                />
                <IconBtn icon={Plus} title="Add access point" onClick={createAP} />
              </div>
              {n && isAP(n) && <WifiFields key={n.id} node={n} edit={radio} floor />}
              {f.walls.length > 0 && (
                <button className="text-link" onClick={() => applyFloor({ walls: f.walls.slice(0, -1) })}>
                  Remove last wall
                </button>
              )}
              {f.samples.length > 0 && (
                <button
                  className="text-link"
                  onClick={() => applyFloor({ samples: f.samples.slice(0, -1) })}
                >
                  Remove last survey point
                </button>
              )}
            </>
          )}
          {issues.map((r, i) => (
            <p className="floor-issue" key={i}>
              <b>{r.title}</b>
              <br />
              {r.summary} {r.action}
            </p>
          ))}
        </div>
      </div>
      <div className="floor-bottom">
        <span className={error ? 'error' : ''}>
          {error || 'Save to update the network design. Closing discards this draft.'}
        </span>
        <button className="primary" onClick={finish}>
          <Save size={15} />
          Save floor plan
        </button>
      </div>
    </Modal>
  )
}
