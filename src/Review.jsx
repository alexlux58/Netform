import React, { useState, useMemo } from 'react'
import {
  PanelRightClose,
  FileCode2,
  ChevronRight,
  ArrowRight,
  Lightbulb,
  SlidersHorizontal,
  Trash2,
  Copy,
  Cable,
  ShieldCheck,
  Route,
  Check,
  ArrowLeft,
  ArrowLeftRight,
  LockKeyhole,
  BookOpen,
  Plus,
  CircleCheck,
  Activity,
} from 'lucide-react'
import { evidence } from './source.mjs'
import { Snapshot } from './Importer.jsx'
import { Art } from './Art.jsx'
import { replacements, alternatives } from './compare.mjs'
import { devices, media, modes, cableNote, mediaRefs, catalogLinks, speedName } from './catalog.mjs'
import { colors } from './model.mjs'
import { edgeNodes, edgeTitle, connected, usage, upgradeNote, path } from './engine.mjs'
import { useApp, IconBtn, Field, Select, Links, severity, Check as CheckBox } from './shared.jsx'

import { DevicePlan, SitePlan, LinkPlan, SpecialLink } from './Planning.jsx'
import { isData } from './expansion.mjs'
import { failureOptions } from './network.mjs'
function PanelHeading({ title, back, children }) {
  const { select, toggleRight } = useApp()
  return (
    <div className="panel-head">
      {back && <IconBtn title="Back to design review" icon={ArrowLeft} onClick={() => select(null)} />}
      <h2>{title}</h2>
      {children}
      {!back && <IconBtn title="Hide design review" icon={PanelRightClose} onClick={toggleRight} />}
    </div>
  )
}
function Badge({ level }) {
  const { name, Icon } = severity[level]
  return (
    <span className={'badge ' + level}>
      <Icon size={14} strokeWidth={2.3} />
      {name}
    </span>
  )
}
function Finding({ r, detail = false }) {
  const { select, focus } = useApp()
  const { title, summary, group, level, id, action } = r
  const content = (
    <>
      <div className="card-meta">
        <Badge level={level} />
        <span>{group}</span>
        {!detail && <ChevronRight className="push" size={16} />}
      </div>
      <h3>{title}</h3>
      <p>{summary}</p>
      {detail && (
        <>
          <p className="advice">{action}</p>
          <Links ids={r.refs} />
        </>
      )}
    </>
  )
  return detail ? (
    <div className={'finding detail ' + level}>{content}</div>
  ) : (
    <button
      className={'finding ' + level}
      onClick={() => {
        select(id)
        focus(id)
      }}
    >
      {content}
    </button>
  )
}

function Review() {
  const { p, checks, focus, select, openTrace, setModal } = useApp()
  const [filter, setFilter] = useState('issues'),
    [menu, open] = useState(false)
  const counts = Object.fromEntries(
    Object.keys(severity).map((level) => [level, checks.filter((r) => r.level === level).length]),
  )
  const issues = counts.error + counts.warning
  const shown = checks.filter((r) => (filter === 'issues' ? r.level !== 'pass' : filter === r.level))
  const vpn = p.edges.find((e) => e.key === 'vpn')
  const fallback = p.edges.find((e) => !path(p, e.a, e.b, e.id))
  const labels = { issues: 'All findings', error: 'Errors', warning: 'Warnings', pass: 'Passed checks' }
  return (
    <>
      <PanelHeading title="Design review">
        <span className="live">
          <i />
          Live
        </span>
      </PanelHeading>
      <div className="scroll">
        <div className="health">
          <div className="stats">
            {Object.entries(severity).map(([level, { name, Icon }]) => (
              <button
                key={level}
                className={filter === level ? 'on' : ''}
                onClick={() => setFilter(filter === level ? 'issues' : level)}
              >
                <div>
                  <Icon size={19} className={level} strokeWidth={2.35} />
                  <strong>{counts[level]}</strong>
                </div>
                <span>
                  {name}
                  {level !== 'pass' && counts[level] !== 1 ? 's' : ''}
                </span>
              </button>
            ))}
          </div>
          <div className="track">
            {Object.keys(counts).map(
              (l) => counts[l] > 0 && <i key={l} className={l} style={{ flex: counts[l] }} />,
            )}
          </div>
        </div>
        <section className="findings">
          <div className="find-head">
            <h3>
              {filter === 'issues' ? 'Findings' : labels[filter]}{' '}
              <span>{filter === 'issues' ? issues : counts[filter]}</span>
            </h3>
            <IconBtn
              title="Filter findings"
              icon={SlidersHorizontal}
              active={filter !== 'issues'}
              onClick={() => open(!menu)}
            />
            {menu && (
              <>
                <button className="backdrop" aria-label="Close filters" onClick={() => open(false)} />
                <div className="popover">
                  {Object.entries(labels).map(([k, t]) => (
                    <button
                      key={k}
                      onClick={() => {
                        setFilter(k)
                        open(false)
                      }}
                    >
                      {t}
                      {filter === k && <Check size={15} />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          {shown.map((r, i) =>
            r.level === 'pass' ? (
              <button
                className="passed"
                onClick={() => {
                  select(r.id)
                  focus(r.id)
                }}
                key={i}
              >
                <CircleCheck size={16} className="pass" />
                <div>
                  <b>{r.title}</b>
                  <p>{r.summary}</p>
                </div>
              </button>
            ) : (
              <Finding r={r} key={i} />
            ),
          )}
          {!shown.length && (
            <div className="empty-state">
              <ShieldCheck size={26} />
              <b>{p.nodes.length ? 'No findings here' : 'Ready to check your design'}</b>
              <p>
                {p.nodes.length
                  ? 'Checks cover the modeled settings only. Confirm exact builds and hardware before deployment.'
                  : 'Place a device to start the live review.'}
              </p>
            </div>
          )}
          {filter === 'issues' && p.nodes.length > 0 && (
            <div className="tip">
              <div>
                <Lightbulb size={17} />
                Design tip
              </div>
              <p>
                {vpn
                  ? 'A tunnel can be up while a specific host is unreachable. Trace a path to check both peers’ traffic selectors.'
                  : fallback
                    ? 'Test a link failure before you order hardware. Exclude a connection in the path trace to look for an alternate route.'
                    : 'Check cable reach and port speeds before choosing the installation route.'}
              </p>
              {vpn || fallback ? (
                <button onClick={openTrace}>
                  Trace a path <ArrowRight size={14} />
                </button>
              ) : (
                <button onClick={() => setModal('guide')}>
                  Cable guide <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}
          {filter !== 'issues' && (
            <button className="text-link" onClick={() => setFilter('issues')}>
              <ArrowLeft size={14} />
              Show all findings
            </button>
          )}
        </section>
        <button className="coverage" onClick={() => setModal('guide')}>
          <BookOpen size={15} />
          Check coverage & sources <ChevronRight size={14} />
        </button>
      </div>
    </>
  )
}
function Device({ n, edit }) {
  const { p, select, focus, armWire, setModal } = useApp()
  const d = devices[n.type],
    u = usage(p, n)
  const rows = [
    ['ports', 'Copper ports'],
    ['fiber', 'Fiber ports'],
    ['poe', 'PoE ports'],
    ['budget', 'PoE budget'],
  ]
  const links = connected(p, n)
  return (
    <>
      <div className="device-head">
        <Art type={n.type} />
        <div>
          <b>{d.model}</b>
          <p>
            {d.vendor}
            {d.sku ? ' · ' + d.sku : ''}
          </p>
        </div>
      </div>
      {(d.vendor !== 'Generic' || n.type === 'unmapped') && (
        <button className="secondary" onClick={() => setModal('generate')}>
          <FileCode2 size={15} />
          Generate configuration
        </button>
      )}
      {replacements(p, n).length > 0 && (
        <button className="secondary" onClick={() => setModal('swap')}>
          <ArrowLeftRight size={15} />
          Compare & swap
        </button>
      )}
      <Field label="Device name" value={n.name} onChange={(v) => edit({ name: v || d.model })} />
      <Field
        label="IPv4 address"
        placeholder="e.g. 10.10.0.20"
        value={n.ip}
        maxLength={32}
        onChange={(ip) => edit({ ip })}
      />
      {n.source && <Snapshot data={n.source} />}
      <DevicePlan n={n} edit={edit} />
      {d.os && (
        <div className="subsection">
          <h3>{d.os} firmware</h3>
          <div className="pair">
            <Select
              label="Current version"
              options={n.version ? d.versions : [['', 'Unknown'], ...d.versions]}
              value={n.version}
              onChange={(version) => edit({ version, target: n.target === version ? '' : n.target })}
            />
            <Select
              label="Target version"
              disabled={!n.version}
              options={[['', 'No change'], ...d.versions.filter((v) => v !== n.version)]}
              value={n.target}
              onChange={(target) => edit({ target })}
            />
          </div>
          <p>{upgradeNote(n)}</p>
          {n.target && (
            <button className="text-link" onClick={() => edit({ version: n.target, target: '' })}>
              Use target in design <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
      {d.watts && (
        <div className="subsection">
          <h3>Power supply</h3>
          <CheckBox
            label="External power or injector"
            value={n.external}
            onChange={(external) => edit({ external })}
          />
          <p>
            {n.external
              ? 'Excluded from switch budget.'
              : 'Reserves ' + d.watts + ' W of Power over Ethernet (PoE) at the source.'}
          </p>
        </div>
      )}
      <div className="subsection">
        <h3>Interfaces & power</h3>
        {rows
          .filter(([key]) => d[key] || u[key])
          .map(([key, name]) => (
            <div className="meter" key={key}>
              <div>
                {name}
                <b>
                  {u[key]} / {d[key]}
                  {key === 'budget' ? ' W' : ''}
                </b>
              </div>
              <div className="track">
                <i
                  style={{ width: Math.min(100, (u[key] / (d[key] || 1)) * 100) + '%' }}
                  className={u[key] > d[key] ? 'error' : 'purple'}
                />
              </div>
            </div>
          ))}
        <p>
          {d.speeds.length
            ? 'Copper · ' + d.speeds.join(' / ') + ' Gbps'
            : d.tower
              ? 'Cellular service endpoint'
              : ''}
          {d.fiber ? '\nFiber · ' + d.fspeeds.join(' / ') + ' Gbps' : ''}
        </p>
        {d.note && <p>{d.note}</p>}
      </div>
      <div className="subsection">
        <h3>Connections</h3>
        {links.map((e) => {
          const peer = edgeNodes(p, e).find((d) => d !== n)
          return (
            <button
              className="link-item"
              key={e.id}
              onClick={() => {
                select(e.id)
                focus(e.id)
              }}
            >
              {e.key === 'vpn' ? <LockKeyhole size={16} /> : <Cable size={16} />}
              <span>
                {peer.name}
                <small>
                  {media[e.key].name}
                  {e.key === 'vpn'
                    ? ' · ' + modes[e.peers[e.a === n.id ? 0 : 1].mode]
                    : media[e.key].virtual || media[e.key].unknown
                      ? ''
                      : ' · ' + e.length + ' m'}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          )
        })}
        <div className="pair">
          <button className="secondary" onClick={() => armWire('cat6', n.id)}>
            <Plus size={14} />
            Cable
          </button>
          {d.modes && (
            <button className="secondary" onClick={() => armWire('vpn', n.id)}>
              <Plus size={14} />
              IPsec VPN
            </button>
          )}
        </div>
      </div>
      <Links ids={catalogLinks(n.type)} />
    </>
  )
}
function UnknownCable({ edit }) {
  const [key, set] = useState(''),
    [rate, speed] = useState(''),
    [length, measure] = useState('')
  const m = media[key]
  return (
    <div className="plan-fields">
      <Select
        label="Cable standard"
        value={key}
        options={[
          ['', 'Unspecified'],
          ...Object.entries(media)
            .filter(([, m]) => m.rates)
            .map(([k, m]) => [k, m.name + ' · ' + (m.optic || 'Copper')]),
        ]}
        onChange={(k) => {
          set(k)
          speed('')
        }}
      />
      {key && (
        <>
          <Select
            label="Link speed"
            value={rate}
            options={[['', 'Select speed'], ...Object.keys(m.rates).map((r) => [r, speedName(r)])]}
            onChange={speed}
          />
          <label className="field">
            <span>Length (m)</span>
            <input
              aria-label="Length (m)"
              value={length}
              inputMode="decimal"
              placeholder="Measured channel"
              onChange={(e) => measure(e.target.value)}
            />
          </label>
          <button
            className="secondary"
            disabled={!rate || !(+length > 0 && +length <= 1e6)}
            onClick={() => edit({ key, rate: +rate, length: +length })}
          >
            Apply cable details
          </button>
        </>
      )}
    </div>
  )
}
function CablePanel({ e, edit }) {
  const { p, select, focus, setModal, openTrace, checks } = useApp()
  const ns = edgeNodes(p, e),
    m = media[e.key]
  const showOptions =
    !!m.rates &&
    checks.some(
      (c) => c.id === e.id && c.level !== 'pass' && ['Cabling', 'Power', 'Interfaces'].includes(c.group),
    )
  const options = useMemo(() => (showOptions ? alternatives(p, e) : []), [p, e, showOptions])
  const patch = (i, props) =>
    edit({ peers: e.peers.map((peer, j) => (j === i ? { ...peer, ...props } : peer)) })
  return (
    <>
      <div className="endpoints">
        {ns.map((n, i) => (
          <React.Fragment key={n.id}>
            {i === 1 && <ArrowLeftRight size={16} />}
            <button
              onClick={() => {
                select(n.id)
                focus(n.id)
              }}
            >
              <Art type={n.type} />
              <span>{n.name}</span>
            </button>
          </React.Fragment>
        ))}
      </div>
      {e.source && (
        <div className="rating">
          <b>Import evidence</b>
          <p>{evidence(e, ns)}</p>
          <CheckBox
            label="Connection reviewed"
            value={e.source.confirmed}
            onChange={(confirmed) => edit({ source: { ...e.source, confirmed } })}
          />
        </div>
      )}
      {e.source?.method === 'bgp' && (
        <div className="plan-fields">
          <b>Expected remote AS</b>
          <p>
            Compare both expectations with the imported local autonomous system numbers. Change these fields
            to test a correction in the design.
          </p>
          {ns.map((n, i) => {
            const key = i ? 'remoteB' : 'remoteA'
            return (
              <Field
                key={n.id}
                label={n.name + ' · remote AS'}
                value={e.plan?.[key] || ''}
                maxLength={10}
                onChange={(val) => edit({ plan: { ...e.plan, [key]: val } })}
              />
            )
          })}
        </div>
      )}
      {m.unknown ? (
        <>
          <UnknownCable edit={edit} />
          <LinkPlan e={e} edit={edit} ns={ns} />
        </>
      ) : m.virtual ? (
        <SpecialLink e={e} edit={edit} ns={ns} />
      ) : e.key === 'vpn' ? (
        <>
          <button className="secondary" onClick={openTrace}>
            <Route size={16} />
            Trace a host pair
          </button>
          <p>
            Set the expected tunnel mode and Internet Key Exchange (IKE) version on each peer. Enter the
            local and remote traffic selectors as comma-separated IPv4 prefixes.
          </p>
          {e.peers.map((peer, i) => {
            const n = ns[i],
              d = devices[n.type]
            return (
              <div className="subsection" key={n.id}>
                <h3>{n.name}</h3>
                {d.os && (
                  <button className="text-link" onClick={() => select(n.id)}>
                    {d.os} {n.version} · Change firmware <ChevronRight size={14} />
                  </button>
                )}
                <Select
                  label="VPN mode"
                  value={peer.mode}
                  onChange={(mode) => patch(i, { mode })}
                  options={d.modes.map((k) => [k, modes[k]])}
                />
                {n.type === 'quantum' && (
                  <p>
                    {peer.mode === 'policy'
                      ? 'Compare against the VPN domains in SmartConsole.'
                      : 'Check the VPN tunnel interface, routing table and directional rules.'}
                  </p>
                )}
                {d.os === 'MX' && peer.mode === 'dynamic' && (
                  <p>
                    Verify the dynamic routing configuration and include health probes in the agreed ranges.
                  </p>
                )}
                <Select
                  label="IKE version"
                  value={peer.ike}
                  onChange={(ike) => patch(i, { ike })}
                  options={['IKEv2', 'IKEv1']}
                />
                <Field
                  label="Local selector"
                  value={peer.local}
                  onChange={(local) => patch(i, { local })}
                  maxLength={160}
                />
                <Field
                  label="Remote selector"
                  value={peer.remote}
                  onChange={(remote) => patch(i, { remote })}
                  maxLength={160}
                />
                <CheckBox
                  label="Route to remote network"
                  value={peer.route}
                  onChange={(route) => patch(i, { route })}
                />
              </div>
            )
          })}
        </>
      ) : (
        <>
          <Select
            label="Cable standard"
            value={e.key}
            onChange={(key) =>
              edit({ key, rate: media[key].rates[e.rate] ? e.rate : +Object.keys(media[key].rates)[0] })
            }
            options={Object.entries(media)
              .filter(([, m]) => m.rates)
              .map(([k, m]) => [k, m.name + ' · ' + (m.optic || 'Copper')])}
          />
          <div className="pair">
            <Field label="Length (m)" value={e.length} number onChange={(length) => edit({ length })} />
            <Select
              label="Link speed"
              options={Object.keys(m.rates).map((rate) => [rate, speedName(rate)])}
              value={e.rate}
              onChange={(v) => edit({ rate: +v })}
            />
          </div>
          <LinkPlan e={e} edit={edit} ns={ns} />
          {showOptions && (
            <div className="subsection">
              <h3>
                Keep {e.rate} Gbps at {e.length} m
              </h3>
              {options.length ? (
                <>
                  <p>
                    These options fit the modeled ports, reach and power requirements. Verify any optics
                    before ordering.
                  </p>
                  {options.map((k) => (
                    <button key={k} className="secondary" onClick={() => edit({ key: k })}>
                      Use {media[k].name} · {media[k].optic || 'RJ45'} <ArrowRight size={14} />
                    </button>
                  ))}
                </>
              ) : (
                <p>
                  No cable in the library resolves this alone. Review port types, distance and power, or add
                  an intermediate switch.
                </p>
              )}
            </div>
          )}
          <div className="rating">
            <b>
              {m.optic || (e.rate === 1 ? '1000' : e.rate + 'G') + 'BASE-T'} ·{' '}
              {m.rates[e.rate].toLocaleString()} m
              {e.key === 'cat6' && e.rate === 10 ? ' conditional' : ' reach'}
            </b>
            <p>{cableNote(e.key, e.rate)}</p>
            <button className="text-link" onClick={() => setModal('guide')}>
              Compare standards <ArrowRight size={14} />
            </button>
          </div>
        </>
      )}
      <Links ids={mediaRefs(e.key)} />
    </>
  )
}
function SitePanel({ s, edit }) {
  return (
    <>
      <Field label="Site name" value={s.name} onChange={(v) => edit({ name: v || 'Site' })} />
      <Field
        label="IPv4 subnet (CIDR)"
        value={s.cidr}
        placeholder="10.10.0.0/24"
        maxLength={32}
        onChange={(cidr) => edit({ cidr })}
      />
      <SitePlan s={s} edit={edit} />
      <div className="swatches">
        {colors.map((color, i) => (
          <button
            key={color}
            title={'Site color ' + (i + 1)}
            style={{ background: color }}
            onClick={() => edit({ color: i })}
          >
            {i === s.color && <Check size={16} />}
          </button>
        ))}
      </div>
      <p>
        Drag the site header to move devices inside. Resize from the lower-right corner. Changing the subnet
        leaves addresses and existing VPN selectors intact.
      </p>
    </>
  )
}
function Detail({ item, group }) {
  const { change, remove, duplicate, checks, select, focus } = useApp()
  const edit = (patch) => change(group, item.id, patch)
  const own = checks.filter((c) => c.level !== 'pass' && c.id === item.id),
    linked = checks.filter((c) => c.level !== 'pass' && c.related.includes(item.id))
  return (
    <>
      <PanelHeading
        title={
          {
            nodes: 'Device',
            edges:
              item.key === 'vpn'
                ? 'IPsec tunnel'
                : media[item.key]?.virtual
                  ? media[item.key].name
                  : 'Cable',
            sites: 'Site',
            notes: 'Note',
          }[group]
        }
        back
      >
        {group === 'nodes' && <IconBtn title="Duplicate device" icon={Copy} onClick={duplicate} />}
        <IconBtn title="Delete selection" className="delete" icon={Trash2} onClick={remove} />
      </PanelHeading>
      <div className="scroll form">
        {own.map((r, i) => (
          <Finding key={i} r={r} detail />
        ))}
        {group === 'nodes' ? (
          <Device n={item} edit={edit} />
        ) : group === 'edges' ? (
          <CablePanel e={item} edit={edit} />
        ) : group === 'sites' ? (
          <SitePanel s={item} edit={edit} />
        ) : (
          <Field
            label="Note text"
            value={item.text}
            onChange={(text) => edit({ text })}
            multiline
            maxLength={200}
            autoFocus
          />
        )}
        {linked.length > 0 && (
          <div className="subsection">
            <h3>Related findings</h3>
            {linked.map((r, i) => (
              <Finding r={r} key={i} />
            ))}
          </div>
        )}
        <button className="secondary" onClick={() => select(null)}>
          <ArrowLeft size={15} />
          Back to design review
        </button>
      </div>
    </>
  )
}

function Trace() {
  const { p, traceConfig: t, setTrace, traceSteps: steps, select, focus } = useApp()
  const options = p.nodes.map((n) => [n.id, n.name + (n.ip ? ' · ' + n.ip : '')])
  const patch = (changes) => setTrace({ ...t, ...changes })
  const blocked = steps?.some((s) => s.problems.length),
    warn = steps?.some((s) => s.warnings.length)
  const vpn = steps?.some((s) => s.edge.key === 'vpn')
  const printer = p.nodes.some((n) => [t.from, t.to].includes(n.id) && n.type === 'printer')
  return (
    <>
      <PanelHeading title="Trace path" back />
      <div className="scroll form">
        {options.length < 2 ? (
          <p>Place at least two devices to trace a path.</p>
        ) : (
          <>
            <Select
              label="Source"
              value={t.from}
              onChange={(from) => patch({ from, to: from === t.to ? t.from : t.to })}
              options={options}
            />
            <Select
              label="Destination"
              value={t.to}
              onChange={(to) => patch({ to, from: to === t.from ? t.to : t.from })}
              options={options}
            />
            <Field
              label="Trace VLAN"
              value={t.vlan || ''}
              placeholder="Optional · Layer 2 only"
              onChange={(vlan) => patch({ vlan })}
            />
            <Select
              label="Failure domain"
              value={t.outage || ''}
              options={failureOptions(p).filter(([k]) => !k.startsWith('link:'))}
              onChange={(outage) => patch({ outage })}
            />
            <Select
              label="Simulate a failed link"
              value={t.omit}
              onChange={(omit) => patch({ omit })}
              options={[
                ['', 'All links available'],
                ...p.edges.filter(isData).map((e) => [e.id, edgeTitle(p, e) + ' · ' + media[e.key].name]),
              ]}
            />
            <div className="tabs">
              <button className={!t.reverse ? 'on' : ''} onClick={() => patch({ reverse: false })}>
                Forward
              </button>
              <button className={t.reverse ? 'on' : ''} onClick={() => patch({ reverse: true })}>
                Return
              </button>
            </div>
            <div className={'trace-result ' + (!steps || blocked ? 'error' : warn ? 'warning' : 'pass')}>
              <Activity size={17} />
              {!steps
                ? 'No drawn path'
                : blocked
                  ? 'Potential blocker'
                  : warn
                    ? 'Review this path'
                    : 'No modeled conflict'}
            </div>
            {steps && (
              <div className="hops">
                {steps.map((s, i) => (
                  <button
                    key={s.edge.id}
                    onClick={() => {
                      select(s.edge.id)
                      focus(s.edge.id)
                    }}
                  >
                    <i>{i + 1}</i>
                    <div>
                      <b>
                        {s.src.name} → {s.dst.name}
                      </b>
                      <p>
                        {media[s.edge.key].name}
                        {s.edge.key === 'vpn' ? '' : ' · ' + s.edge.length + ' m'}
                      </p>
                      {s.problems.map((m, j) => (
                        <p key={j} className="error">
                          {m}
                        </p>
                      ))}
                      {s.warnings.map((m, j) => (
                        <p key={j} className="warning">
                          {m}
                        </p>
                      ))}
                    </div>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            )}
            <p>
              While this panel is open, <b>Export → Design review</b> includes both directions and the
              simulated outage.
            </p>
            <p>
              Fewest drawn hops in each direction. A physical connection does not prove routing, policy or
              service availability.
            </p>
            {vpn && (
              <div className="rating">
                <b>Verify at both firewalls</b>
                <p>
                  Follow one request. Encrypted packet counts should rise at the sender and decrypted counts
                  at the receiver. For the reply, look for the reverse. If they diverge, check selectors,
                  translation, routes and policy logs at the first gap.
                </p>
                {printer && (
                  <p>
                    For uniFLOW, confirm the actual initiator, name resolution and required service ports
                    for your deployment. Test a print job and its response. A ping alone misses application
                    failures.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
export function RightPanel() {
  const { traceConfig, selected, item, group } = useApp()
  return (
    <aside className="right panel" aria-label="Design review and properties">
      {traceConfig ? <Trace /> : item ? <Detail item={item} group={group} key={selected} /> : <Review />}
    </aside>
  )
}
