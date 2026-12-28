import React, { useState, useMemo, useRef } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  Clipboard,
  Download,
  FileArchive,
  FileCode2,
  Search,
  ShieldCheck,
  TriangleAlert,
  SlidersHorizontal,
  FileText,
  ArrowLeftRight,
} from 'lucide-react'
import { useApp, Modal, Field, Select, Check, Links } from './shared.jsx'
import { Art } from './Art.jsx'
import { save } from './export.mjs'
import { generate, assignPorts, suggestedHost } from './generate.mjs'
import { configReview, precautions, zip, bundleFiles } from './config-package.mjs'
import { ports } from './settings.mjs'
const refName = (url, i) => {
  const name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) || '')
    .replace(/\.(html?|pdf|py)$/i, '')
    .replace(/[-_]/g, ' ')
  return name.length > 3 ? name : 'Reference ' + (i + 1)
}
const warning = (r) => r.blocked || r.checks.length || r.notes.some((n) => n.level === 'omitted')
const title = (r) => r.d.sku || r.d.model
function PortEditor({ row: r, x }) {
  const { p, change } = useApp()
  const e = p.edges.find((e) => e.id === x.e.id),
    o = x.raw
  const update = (patch) =>
    change('edges', e.id, { ports: ports(e).map((v, i) => (i === x.i ? { ...v, ...patch } : v)) })
  const choices = x.bank.map((v) => [v, v])
  const auto = x.auto ? x.name + ' · proposed' : 'Unassigned'
  const current = x.raw.name ? x.name || x.raw.name : ''
  if (current && !x.name) choices.unshift([current, current + ' · check'])
  const bind = (k) => ({ value: o[k], onChange: (v) => update({ [k]: v }) })
  return (
    <div className="cg-fieldset">
      <div className="cg-line">
        <b>To {x.other}</b>
        <small>
          {x.active ? (x.auto ? 'Proposed port' : 'Mapped') : 'Omitted'} · {e.plan?.service || 'data'}
        </small>
      </div>
      {e.source && (
        <Check
          label="Connection reviewed"
          value={e.source.confirmed}
          onChange={(confirmed) => change('edges', e.id, { source: { ...e.source, confirmed } })}
        />
      )}
      <div className="pair">
        <Select
          label="Interface"
          options={[['', auto], ...choices]}
          value={current}
          onChange={(name) => update({ name })}
        />
        <Select
          label="Port mode"
          options={[
            ['unset', 'Description only'],
            ['access', 'Access'],
            ['trunk', 'Trunk'],
            ['routed', 'Routed'],
          ]}
          {...bind('mode')}
        />
      </div>
      {(o.mode === 'trunk' || o.mode === 'access') && (
        <div className="pair">
          <Field label={o.mode === 'trunk' ? 'Native VLAN' : 'Access VLAN'} {...bind('vid')} />
          {o.mode === 'trunk' && <Field label="Allowed VLANs" maxLength={160} {...bind('allowed')} />}
        </div>
      )}
      {o.mode === 'routed' && (
        <Field label="IPv4 / prefix" placeholder="192.0.2.1/30" {...bind('address')} />
      )}
      {o.mode !== 'routed' && o.address && (
        <button className="text-link" onClick={() => update({ address: '' })}>
          Clear routed address {o.address}
        </button>
      )}
      {o.down && <p>Disabled in this design. Review the interface on the canvas.</p>}
      {!r.profile.switching && ['trunk', 'access'].includes(o.mode) && (
        <p>Switching is outside this device’s export profile.</p>
      )}
      {!r.profile.routed && o.mode === 'routed' && (
        <p>Routed physical ports are outside this export profile.</p>
      )}
    </div>
  )
}
function Settings({ row: r }) {
  const { p, change, commit } = useApp()
  const n = r.n
  const patch = (value) => change('nodes', r.id, value)
  const bind = (k) => ({ value: r.plan[k], onChange: (v) => patch({ plan: { ...n.plan, [k]: v } }) })
  const proposals = r.ports.filter((x) => x.active && x.auto).length
  return (
    <div className="cg-fields">
      <p>
        Edits update the design and can be undone on the canvas. Previewing a release leaves the current
        version unchanged.
      </p>
      <div className="pair">
        <Field
          label="Configuration hostname"
          maxLength={31}
          placeholder={suggestedHost(n.name, p.nodes.findIndex((o) => o.id === r.id) + 1)}
          {...bind('hostname')}
        />
        {r.profile.bgp && (
          <Field
            label="Local AS number"
            maxLength={10}
            placeholder={r.asn || 'e.g. 64512'}
            {...bind('routingAs')}
          />
        )}
      </div>
      {r.d.os && (
        <div className="pair">
          <Select
            label="Current release"
            options={[...(!n.version ? [['', 'Unknown']] : []), ...r.d.versions]}
            value={n.version}
            onChange={(version) => patch({ version, target: n.target === version ? '' : n.target })}
          />
          <Select
            label="Target release"
            disabled={!n.version}
            options={[['', 'No change'], ...r.d.versions.filter((v) => v !== n.version)]}
            value={n.target}
            onChange={(target) => patch({ target })}
          />
        </div>
      )}
      {r.profile.svi && (
        <div className="cg-fieldset">
          <b>VLAN interface · optional</b>
          <div className="pair">
            <Field label="Interface VLAN" placeholder="10" maxLength={4} {...bind('sviVlan')} />
            <Field
              label="VLAN IPv4 / prefix"
              placeholder={(n.ip || '10.0.10.2') + '/24'}
              {...bind('sviAddress')}
            />
          </div>
          <p>
            Use the intended host address and prefix. Verify that the VLAN is carried back to management.
          </p>
        </div>
      )}
      {proposals > 0 && (
        <button className="secondary" onClick={() => commit(assignPorts(p, [r]))}>
          Accept {proposals} proposed {proposals === 1 ? 'port' : 'ports'}
        </button>
      )}
      {r.ports.map((x) => (
        <PortEditor key={x.e.id} row={r} x={x} />
      ))}
      {!r.ports.length && (
        <p>
          For connections, VPN settings, console assignments or radio plans, edit the device and links on
          the canvas. Reopen this preview to see changes.
        </p>
      )}
      {r.profile.bgp && (
        <p>
          For a direct internal BGP peer, set the same local AS on both devices. Choose routed IPv4 prefixes
          and mark the link as an ordinary iBGP peer on the canvas.
        </p>
      )}
    </div>
  )
}
function ReviewPanel({ row: r }) {
  return (
    <div className="cg-checks">
      {r.notes.map((o, i) => (
        <div className={'cg-note ' + o.level} key={i}>
          <b>{{ hold: 'Export on hold', omitted: 'Omitted', review: 'Review' }[o.level]}</b>
          <p>{o.text}</p>
        </div>
      ))}
      {r.vpn.map((v, i) => (
        <div className="cg-note" key={'v' + i}>
          <b>VPN intent · {v.peer}</b>
          <p>
            {v.mode} · {v.ike} · {v.route ? 'Route planned' : 'Route missing'}
          </p>
          <p>
            Local {v.local} · Remote {v.remote}
          </p>
        </div>
      ))}
      {r.checks.map((c, i) => (
        <div className={'cg-note ' + (c.level === 'error' ? 'hold' : 'omitted')} key={'c' + i}>
          <b>{c.title}</b>
          <p>{c.summary}</p>
          <p>{c.action}</p>
          <Links ids={c.refs} />
        </div>
      ))}
      <div className="cg-note">
        <b>Verification and recovery</b>
        <p>{r.profile.check}</p>
        {precautions.map((t) => (
          <p key={t}>{t}</p>
        ))}
      </div>
      {!!r.profile.sources.length && (
        <div className="cg-note">
          <b>Vendor references</b>
          <div className="sources">
            {r.profile.sources.map((url, i) => (
              <a key={url} target="_blank" rel="noreferrer" href={url}>
                {r.d.vendor} · {refName(url, i)} <ArrowUpRight size={14} />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
function Code({ row: r, compared }) {
  const body = r.body.trimEnd().split('\n')
  if (compared) {
    const other = compared.body.trimEnd().split('\n')
    const before = new Set(other),
      after = new Set(body)
    const minus = [...before].filter((s) => s && !after.has(s)),
      plus = [...after].filter((s) => s && !before.has(s))
    return (
      <div className="cg-compare">
        <b>
          {r.d.os} {compared.version} → {r.version}
        </b>
        <p>Unique lines removed and added. Verify order and repeated commands in the full preview.</p>
        {minus.length + plus.length ? (
          <pre>
            <code>
              {minus.map((s, i) => (
                <span className="minus" key={i}>
                  − {s}
                  {'\n'}
                </span>
              ))}
              {plus.map((s, i) => (
                <span className="plus" key={i}>
                  + {s}
                  {'\n'}
                </span>
              ))}
            </code>
          </pre>
        ) : (
          <div className="cg-note">
            The same configuration lines apply in both drafts. Check the upgrade path, licensing and
            unsupported features separately.
          </div>
        )}
      </div>
    )
  }
  return (
    <pre className="cg-code" aria-label="Configuration preview" tabIndex="0">
      <code>
        {body.map((line, i) => (
          <span key={i} className="cg-source-line">
            <i aria-hidden="true" data-line={i + 1} />
            <span>
              {line
                .split(
                  /(\b(?:hostname|interface|vlan|set|router|neighbor|description|address|switchport|ogcli|ip|exit|routing|config|end|edit|next)\b|"(?:[^"\\]|\\.)*"|\b\d+(?:\.\d+){3}(?:\/\d+)?\b)/g,
                )
                .map((t, j) =>
                  j % 2 ? (
                    <span
                      key={j}
                      className={t.startsWith('"') ? 'cg-green' : /^\d/.test(t) ? 'cg-addr' : 'cg-key'}
                    >
                      {t}
                    </span>
                  ) : (
                    t
                  ),
                )}
            </span>
          </span>
        ))}
      </code>
    </pre>
  )
}

export function Configurations() {
  const { p, selected, setModal } = useApp()
  const [stage, setStage] = useState('current'),
    [id, choose] = useState(selected),
    [tab, show] = useState('Preview'),
    [filter, search] = useState('')
  const [unchecked, toggle] = useState(new Set()),
    [message, say] = useState('')
  const timer = useRef()
  const batch = useMemo(() => generate(p, stage), [p, stage])
  const { rows } = batch
  const initial = useRef(
    (
      rows.find((o) => o.id === selected) ||
      rows.find((o) => !o.blocked && o.kind === 'CLI' && o.ports.length >= 2) ||
      rows.find((o) => !o.blocked) ||
      rows[0]
    )?.id,
  )
  const r = rows.find((o) => o.id === id) || rows.find((o) => o.id === initial.current) || rows[0]
  const omissions = r?.notes.filter((o) => o.level === 'omitted').length || 0
  const proposed = r?.ports.filter((x) => x.auto && x.active).length || 0
  const picks = rows.filter((r) => !unchecked.has(r.id)),
    total = picks.filter((t) => t.body).length
  const filtered = rows.filter((r) =>
    [r.n.name, r.d.vendor, r.d.model, r.host, r.d.os, r.version]
      .join(' ')
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  )
  const compare = !!(r?.n.target && stage === 'target')
  const view = !compare && tab === 'Changes' ? 'Preview' : tab
  const prior = useMemo(
    () => (view === 'Changes' ? generate(p).rows.find((t) => t.id === r.id) : null),
    [p, view, r?.id],
  )
  function feedback(t) {
    say(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 2800)
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(r.body)
      feedback('Copied ' + r.host)
    } catch {
      const el = document.querySelector('.cg-code')
      if (el) window.getSelection()?.selectAllChildren(el)
      feedback('Select preview text and copy manually')
    }
  }
  const download = () =>
    save(
      { name: r.file },
      '',
      r.body,
      r.file.endsWith('.json') ? 'application/json' : 'text/plain;charset=utf-8',
    )
  const report = () =>
    save(p, ' - Configuration review.txt', configReview(batch, picks), 'text/plain;charset=utf-8')
  const archive = () =>
    save(p, ' - ' + stage + ' configurations.zip', zip(bundleFiles(batch, picks)), 'application/zip')
  const pick = (key) => {
    choose(key)
    show('Preview')
  }
  const handleSelection = (key, checked) => {
    const next = new Set(unchecked)
    if (checked) next.delete(key)
    else next.add(key)
    toggle(next)
  }
  const countHeld = picks.length - total
  return (
    <Modal title="Device configurations" wide>
      {!r ? (
        <div className="cg-empty">
          <FileCode2 size={30} />
          <b>Add a supported device to begin</b>
          <p>
            Generic endpoints remain topology references. Try Templates → Configuration Lab for a complete
            example.
          </p>
          <button className="secondary" onClick={() => setModal('templates')}>
            Browse templates
          </button>
        </div>
      ) : (
        <div className="cg">
          <div className="cg-bar">
            <div>
              <b>
                {rows.length} device{rows.length === 1 ? '' : 's'}
              </b>
              {batch.excluded
                ? ' · ' + batch.excluded + ' generic components excluded'
                : ' · Offline generation'}
            </div>
            <div className="cg-stage">
              <b>Generate for</b>
              <div className="tabs">
                {['current', 'target'].map((k) => (
                  <button
                    key={k}
                    className={k === stage ? 'on' : ''}
                    aria-pressed={k === stage}
                    onClick={() => setStage(k)}
                  >
                    {k === 'current' ? 'Current OS' : 'Target OS'}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="cg-main">
            <aside className="cg-list">
              <label className="cg-search">
                <Search size={15} />
                <input
                  type="search"
                  value={filter}
                  aria-label="Filter export devices"
                  placeholder="Find a device"
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <div className="cg-line">
                <b>{picks.length} selected</b>
                <button
                  className="text-link"
                  onClick={() =>
                    toggle(picks.length === rows.length ? new Set(rows.map((o) => o.id)) : new Set())
                  }
                >
                  {picks.length === rows.length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="cg-items">
                {!filtered.length && <p>No matching devices</p>}
                {filtered.map((o) => (
                  <div key={o.id} className={'cg-item ' + (o.id === r.id ? 'chosen' : '')}>
                    <input
                      type="checkbox"
                      aria-label={'Include ' + o.n.name}
                      checked={!unchecked.has(o.id)}
                      onChange={(e) => handleSelection(o.id, e.target.checked)}
                    />
                    <button aria-label={'Preview ' + o.n.name} onClick={() => pick(o.id)}>
                      <span>
                        <b>{o.n.name}</b>
                        <small>
                          {title(o)} · {o.version || 'Unknown OS'}
                        </small>
                      </span>
                      {o.blocked ? (
                        <TriangleAlert size={15} className="error" />
                      ) : (
                        <small className={'cg-kind ' + o.kind}>{o.kind}</small>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </aside>
            <section className="cg-body">
              <div className="cg-device">
                <span className="cg-art">
                  <Art type={r.n.type} />
                </span>
                <div>
                  <h3>{r.n.name}</h3>
                  <p>
                    {r.d.vendor} · {title(r)} · {r.d.os} {r.version || 'Unknown'}
                    {stage === 'target' && !r.n.target ? ' · Current retained' : ''}
                  </p>
                </div>
                <span className="cg-format">{r.profile.label}</span>
              </div>
              <div className="cg-tabs">
                {[
                  ['Preview', FileCode2],
                  ['Settings', SlidersHorizontal],
                  ['Review', ShieldCheck],
                  ...(compare ? [['Changes', ArrowLeftRight]] : []),
                ].map(([key, Icon]) => (
                  <button
                    key={key}
                    aria-label={key}
                    className={view === key ? 'on' : ''}
                    onClick={() => show(key)}
                  >
                    <Icon size={15} />
                    {key}
                    {key === 'Review' && <span>{r.notes.length + r.checks.length}</span>}
                  </button>
                ))}
              </div>
              <div className={'cg-content ' + (view === 'Preview' ? 'code-view' : '')} key={r.id + view}>
                {view === 'Settings' ? (
                  <Settings row={r} />
                ) : view === 'Review' ? (
                  <ReviewPanel row={r} />
                ) : r.blocked ? (
                  <div className="cg-empty">
                    <TriangleAlert size={24} />
                    <b>Configuration withheld</b>
                    {r.notes
                      .filter((x) => x.level === 'hold')
                      .map((x) => (
                        <p key={x.text}>{x.text}</p>
                      ))}
                    <button className="secondary" onClick={() => show('Settings')}>
                      Review settings
                    </button>
                  </div>
                ) : view === 'Changes' ? (
                  <Code row={r} compared={prior} />
                ) : (
                  <>
                    <div className="cg-codebar">
                      <span>
                        <FileText size={14} />
                        {r.file}
                      </span>
                      <button onClick={copy}>
                        <Clipboard size={14} />
                        Copy
                      </button>
                    </div>
                    <Code row={r} />
                    <div className="cg-hint">
                      <button onClick={() => show('Review')}>
                        {warning(r) ? (
                          <TriangleAlert size={16} className="warning" />
                        ) : (
                          <ShieldCheck size={16} />
                        )}
                        {[
                          r.kind === 'Worksheet'
                            ? 'Manual worksheet'
                            : r.kind === 'API'
                              ? 'API plan · placeholder IDs'
                              : 'Partial CLI draft',
                          proposed > 0 && proposed + ' proposed ' + (proposed === 1 ? 'port' : 'ports'),
                          omissions > 0 && omissions + ' omitted',
                          !omissions && !proposed && 'review before use',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        <ChevronRight size={14} />
                      </button>
                      <button className="secondary" onClick={download}>
                        <Download size={15} />
                        Download file
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
          <div className="cg-foot">
            <div role="status">
              {message || (
                <>
                  <b>
                    {total} file{total === 1 ? '' : 's'}
                    {countHeld ? ' · ' + countHeld + ' withheld' : ''}
                  </b>
                  <p>
                    {stage === 'target'
                      ? 'Current OS retained if no target is set.'
                      : 'No commands run. ZIP includes review and manifest.'}
                  </p>
                </>
              )}
            </div>
            <button disabled={!picks.length} className="secondary" onClick={report}>
              <Download size={15} />
              Review TXT
            </button>
            <button disabled={!total} className="primary" onClick={archive}>
              <FileArchive size={16} />
              Download ZIP
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
