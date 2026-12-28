import React, { useMemo, useRef, useState } from 'react'
import {
  Upload,
  Plus,
  ClipboardPaste,
  ShieldCheck,
  ArrowRight,
  Network,
  TriangleAlert,
  FileCode2,
  ChevronRight,
  Download,
} from 'lucide-react'
import { useApp, Modal, IconBtn, Select, Field, Links } from './shared.jsx'
import { Art } from './Art.jsx'
import { devices, media } from './catalog.mjs'
import { uid } from './model.mjs'
import { review } from './engine.mjs'
import { save, report } from './export.mjs'
import { demoConfigs, vpnDemo } from './import-demo.mjs'
import { parseInput, maxFile, maxBatch, train } from './config-read.mjs'
import { construct, infer, selectLinks } from './reconstruct.mjs'
import { methods } from './source.mjs'

const profiles = Object.entries(devices)
  .filter(([k, d]) => !d.hidden)
  .map(([k, d]) => [k, d.vendor + ' · ' + (d.sku || d.model)])
  .sort((a, b) => a[1].localeCompare(b[1]))
export const mappings = [['unmapped', 'Unmapped · review hardware'], ...profiles]
export function Snapshot({ data }) {
  return (
    <details className="facts">
      <summary>Imported facts · {data.interfaces.length} interfaces</summary>
      <p>
        Original input {data.index} · {data.format} {data.model} {data.release}
        {data.asn && ' · AS ' + data.asn}. These facts stay as imported when you edit the plan.
      </p>
      {data.interfaces.map((o, i) => (
        <div className="fact" key={i}>
          <b>
            {o.name} {o.down && '· down'}
            {o.isolated && ' · isolated'}
          </b>
          <small>{o.line ? 'Line ' + o.line : data.format === 'PAN-OS' ? 'XML' : 'JSON'}</small>
          <p>
            {[
              o.address,
              o.mode !== 'unset' && o.mode,
              o.vid && (o.mode === 'trunk' ? 'native ' : 'VLAN ') + o.vid,
              o.allowed && 'allowed ' + o.allowed,
              o.speed && o.speed + ' Mbps',
              o.mtu && 'MTU ' + o.mtu,
            ]
              .filter(Boolean)
              .join(' · ') || 'Settings unspecified'}
          </p>
        </div>
      ))}
      {data.peers.map((o, i) => (
        <div className="fact" key={i}>
          <b>BGP · {o.ip}</b>
          <small>{o.line ? 'Line ' + o.line : data.format === 'PAN-OS' ? 'XML' : 'JSON'}</small>
          <p>
            Remote AS {o.asn || 'unresolved'}
            {o.client && ' · reflector client'}
          </p>
        </div>
      ))}
    </details>
  )
}
function MapPreview({ design }) {
  const nodes = new Map(design.nodes.map((n) => [n.id, n]))
  const w = Math.max(...design.nodes.map((n) => n.x)) + 130,
    h = Math.max(...design.nodes.map((n) => n.y)) + 104
  return (
    <div className="recon-map">
      <svg aria-label="Topology preview" viewBox={'0 0 ' + w + ' ' + h}>
        {design.edges.map((e) => {
          const a = nodes.get(e.a),
            b = nodes.get(e.b)
          const logical = e.key !== 'unknown'
          return (
            <path
              key={e.id}
              d={
                'M' +
                a.x +
                ',' +
                a.y +
                ' Q' +
                ((a.x + b.x) / 2 + (logical ? 108 : 0)) +
                ',' +
                ((a.y + b.y) / 2 + (logical ? 15 : 0)) +
                ' ' +
                b.x +
                ',' +
                b.y
              }
              fill="none"
              stroke={logical ? '#9461cb' : '#547fbd'}
              strokeWidth={3}
              strokeDasharray={logical ? '8 5' : ''}
            />
          )
        })}
        {design.nodes.map((n) => (
          <g key={n.id} transform={'translate(' + n.x + ' ' + n.y + ')'}>
            <rect x="-68" y="-36" width="136" height="85" rx="10" fill="white" stroke="#ccdaed" />
            <svg x="-37" y="-29" width="74" height="38">
              <Art type={n.type} />
            </svg>
            <text y="30" fontWeight="700" textAnchor="middle" fill="#2a3b5d" fontSize="16">
              {n.name.length > 14 ? n.name.slice(0, 13) + '…' : n.name}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}
function Pairing({ records, add }) {
  const all = records.filter((r) => r.source.interfaces.length)
  const [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [one, setOne] = useState(''),
    [two, setTwo] = useState('')
  const a = all.find((r) => r.id === from) || all[0],
    others = all.filter((r) => r !== a),
    b = others.find((r) => r.id === to) || others[0]
  if (!a || !b) return <p>Pairing requires two devices with named interfaces.</p>
  const names = (rs) => rs.map((r) => [r.id, r.name])
  const ports = (r) => r.source.interfaces.map((o) => o.name)
  const local = ports(a).includes(one) ? one : ports(a)[0],
    remote = ports(b).includes(two) ? two : ports(b)[0]
  return (
    <details className="pairing">
      <summary>
        <Plus size={15} /> Pair ports manually
      </summary>
      <div className="pair">
        <Select
          label="First device"
          value={a.id}
          options={names(all)}
          onChange={(v) => {
            setFrom(v)
            setOne('')
          }}
        />
        <Select label="First port" value={local} options={ports(a)} onChange={setOne} />
      </div>
      <div className="pair">
        <Select
          label="Second device"
          value={b.id}
          options={names(others)}
          onChange={(v) => {
            setTo(v)
            setTwo('')
          }}
        />
        <Select label="Second port" value={remote} options={ports(b)} onChange={setTwo} />
      </div>
      <button className="secondary" onClick={() => add({ a: a.id, b: b.id, local, remote })}>
        Add pairing
      </button>
    </details>
  )
}
export function Importer() {
  const { p, loadConfigs, setModal } = useApp()
  const [records, setRecords] = useState([]),
    [manual, pair] = useState([]),
    [edits, changeLinks] = useState({})
  const [tab, choose] = useState('Devices'),
    [showPaste, togglePaste] = useState(false),
    [hover, dropping] = useState(false)
  const [failures, fail] = useState([]),
    [busy, working] = useState(false),
    [target, setTarget] = useState('replace')
  const [name, rename] = useState('Imported network'),
    [kind, group] = useState('standard')
  const picker = useRef(),
    paste = useRef(),
    index = useRef(1)
  const preview = useMemo(() => {
    if (!records.length) return null
    try {
      const { links, issues } = infer(records, manual)
      const { chosen, problems } = selectLinks(links, edits)
      const params = { name, pop: kind === 'pop' }
      const plan = construct(records, chosen, params)
      const checks = review(plan)
      return { links, issues, chosen, plan, checks, block: problems[0] || '' }
    } catch (error) {
      return {
        links: [],
        issues: [],
        chosen: [],
        checks: [],
        block: error.message || 'Check the input files.',
      }
    }
  }, [records, manual, edits, name, kind])
  async function addSources(files) {
    if (busy || !files.length) return
    togglePaste(false)
    working(true)
    fail([])
    const rows = [],
      errors = []
    let total = 0
    try {
      if (files.length > 300 || files.reduce((v, f) => v + f.size, 0) > maxBatch) {
        fail(['Choose up to 300 UTF-8 files totaling 8 MB per batch.'])
        return
      }
      for (const [i, file] of files.entries()) {
        try {
          if (file.size > maxFile) throw Error('File is larger than 2 MB.')
          const data = await file.text()
          total += data.length
          if (total > maxBatch) throw Error('Batch is larger than 8 MB.')
          const parsed = parseInput(data, index.current)
          if (index.current + parsed.length > 301)
            throw Error('Import limit reached. Clear and split the inputs into smaller groups.')
          if (rows.length + records.length + parsed.length > 300) throw Error('Too many devices.')
          rows.push(...parsed)
          index.current += parsed.length
        } catch (e) {
          errors.push(
            'File ' +
              (i + 1) +
              ' · ' +
              (e.constructor === Error
                ? e.message
                : 'Could not read this configuration. Check the format and size.'),
          )
        }
      }
      if (rows.length) {
        setRecords([...records, ...rows])
        choose('Devices')
      }
      fail(errors)
    } finally {
      working(false)
    }
  }
  const asFile = (text) => ({ size: new Blob([text]).size, text: async () => text })
  const browse = () => picker.current.click()
  const demo = () => {
    rename('Branch uplinks')
    addSources(demoConfigs.map(([, s]) => asFile(s)))
  }
  function edit(id, changes) {
    setRecords(records.map((r) => (r.id === id ? { ...r, ...changes } : r)))
  }
  function remove(id) {
    setRecords(records.filter((r) => r.id !== id))
    pair(manual.filter((o) => ![o.a, o.b].includes(id)))
    fail([])
    if (records.length === 1) {
      index.current = 1
      choose('Devices')
    }
  }
  function clear() {
    setRecords([])
    pair([])
    changeLinks({})
    fail([])
    index.current = 1
    choose('Devices')
    rename('Imported network')
    group('standard')
    setTarget('replace')
    togglePaste(false)
  }
  function apply() {
    if (!preview?.plan || preview.block) return
    try {
      const plan =
        target === 'append'
          ? construct(records, preview.chosen, {
              name,
              pop: kind === 'pop',
              append: p,
              prefix: 'imp-' + uid() + '-',
            })
          : preview.plan
      if (new Blob([JSON.stringify(plan, null, 2)]).size > 5900000)
        throw Error('The editable design exceeds the local limit. Import fewer devices.')
      loadConfigs(plan)
    } catch (e) {
      fail([e.message])
    }
  }
  const findings = preview?.checks.filter((c) => c.level !== 'pass') || []
  const alerts = records
    .flatMap((r) => r.warnings.map((message) => r.name + ' · ' + message))
    .concat(preview?.issues || [])
  const byId = new Map(records.map((r) => [r.id, r]))
  const options = ['Devices', 'Connections', 'Review']
  return (
    <Modal title="Import configurations" wide>
      <div
        className={'importer ' + (hover ? 'hover' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          dropping(true)
        }}
        onDragLeave={(e) => {
          if (!e.relatedTarget?.nodeType || !e.currentTarget.contains(e.relatedTarget)) dropping(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          dropping(false)
          addSources([...e.dataTransfer.files])
        }}
      >
        <input
          type="file"
          hidden
          multiple
          aria-label="Configuration files"
          ref={picker}
          onChange={(e) => {
            const files = [...e.target.files]
            e.target.value = ''
            addSources(files)
          }}
        />
        {!!failures.length && (
          <div className="parse-errors" role="alert">
            {failures.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
            <button className="text-link" onClick={() => fail([])}>
              Dismiss
            </button>
          </div>
        )}
        {!!records.length && (
          <div className="import-toolbar">
            <b>
              {records.length} device{records.length !== 1 ? 's' : ''} · {preview.chosen.length} connection
              {preview.chosen.length !== 1 ? 's' : ''}
            </b>
            <button disabled={busy} className="secondary" onClick={browse}>
              <Plus size={16} />
              Add files
            </button>
            <button className="secondary" onClick={() => togglePaste(!showPaste)}>
              <ClipboardPaste size={15} />
              Paste
            </button>
            <button disabled={busy} onClick={clear} className="text-link">
              Clear
            </button>
          </div>
        )}
        {showPaste && (
          <div className="paste-box">
            <p>
              Paste one device per block. Separate multiple text configs with a line containing only three
              hyphens.
            </p>
            <textarea
              ref={paste}
              aria-label="Configuration text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={'hostname core-west\ninterface Ethernet1\n description to edge-north\n…'}
            />
            <div>
              <button className="secondary" onClick={() => togglePaste(false)}>
                Cancel paste
              </button>
              <button
                className="primary"
                onClick={() => {
                  const value = paste.current.value
                  paste.current.value = ''
                  addSources(
                    value
                      .split(/^\s*---\s*$/m)
                      .filter((s) => s.trim())
                      .map(asFile),
                  )
                }}
              >
                Analyze text
              </button>
            </div>
          </div>
        )}
        {!records.length && !showPaste && (
          <div className="import-start">
            <button className="drop-file" disabled={busy} onClick={browse}>
              <span>
                <Upload size={26} />
              </span>
              <strong>{busy ? 'Reading files…' : 'Drop device configs here'}</strong>
              <p>One config per device or a device inventory in JSON</p>
              <b>Choose files</b>
            </button>
            <div className="import-alternatives">
              <button onClick={() => togglePaste(true)}>
                <ClipboardPaste size={20} />
                <div>
                  <b>Paste configuration</b>
                  <p>Analyze text from the clipboard</p>
                </div>
                <ChevronRight size={16} />
              </button>
              <button onClick={demo}>
                <Network size={20} />
                <div>
                  <b>Try a sample import</b>
                  <p>Four devices with a broken trunk</p>
                </div>
                <ChevronRight size={16} />
              </button>
            </div>
            <button
              className="text-link"
              onClick={() => {
                rename('Print service VPN')
                addSources([asFile(vpnDemo)])
              }}
            >
              <Network size={16} />
              Try a uniFLOW VPN import · Meraki MX85 and Check Point <ArrowRight size={15} />
            </button>
            <div className="format-note">
              <FileCode2 size={18} />
              <div>
                <b>Supported subsets</b>
                <p>
                  Cisco IOS-style, Arista EOS, Aruba AOS-CX, Junos set or hierarchy, FortiOS, Check Point
                  Gaia, RouterOS exports, PAN-OS XML or set commands, and Meraki device JSON. Append Cisco
                  LLDP or CDP neighbor detail to the matching device file for better port pairing.
                </p>
                <p>
                  UTF-8 text · 2 MB per file · 8 MB per batch. Remove passwords, keys and sensitive banners
                  first.
                </p>
              </div>
            </div>
          </div>
        )}
        {records.length > 0 && (
          <>
            <div className="recon-layout">
              <section className="recon-left">
                <div className="tabs">
                  {options.map((t, i) => (
                    <button key={t} className={tab === t ? 'on' : ''} onClick={() => choose(t)}>
                      {t}{' '}
                      <span>
                        {[records.length, preview.links.length, findings.length + alerts.length][i]}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="recon-list" key={tab}>
                  {tab === 'Devices' && (
                    <>
                      <p>
                        Check identities and software. Expand a device to view interfaces or correct the
                        mapping.
                      </p>
                      {records.map((r) => (
                        <details key={r.id} className="import-device">
                          <summary>
                            <span className="import-art">
                              <Art type={r.type} />
                            </span>
                            <div>
                              <b>{r.name}</b>
                              <p>
                                {[
                                  r.type === 'unmapped' ? r.source.format : devices[r.type].model,
                                  r.source.release || 'Release unknown',
                                ].join(' · ')}
                              </p>
                            </div>
                            {!r.version && <TriangleAlert size={16} className="warning" />}
                            <small>#{r.source.index}</small>
                            <ChevronRight size={15} />
                          </summary>
                          <div className="import-fields">
                            <div className="pair">
                              <Field
                                label="Hostname"
                                value={r.name}
                                onChange={(name) => edit(r.id, { name })}
                              />
                              <Field
                                label="Primary IPv4"
                                maxLength={32}
                                value={r.ip}
                                onChange={(ip) => edit(r.id, { ip })}
                              />
                            </div>
                            <Select
                              label="Hardware profile"
                              value={r.type}
                              options={mappings}
                              onChange={(type) =>
                                edit(r.id, { type, version: train(type, r.source.release) })
                              }
                            />
                            {devices[r.type].os && (
                              <Select
                                label="Mapped version"
                                value={r.version}
                                options={[['', 'Unknown · verify release'], ...devices[r.type].versions]}
                                onChange={(version) => edit(r.id, { version })}
                              />
                            )}
                            <Snapshot data={r.source} />
                            <button className="text-link" onClick={() => remove(r.id)}>
                              Remove this device
                            </button>
                          </div>
                        </details>
                      ))}
                    </>
                  )}
                  {tab === 'Connections' && (
                    <>
                      <p>
                        Keep only the connections you expect. A neighbor entry or shared subnet cannot
                        establish the cable type.
                      </p>
                      <Pairing
                        records={records}
                        add={(m) => {
                          pair([...manual, m])
                        }}
                      />
                      {preview.links.map((o) => {
                        const d = [byId.get(o.a), byId.get(o.b)]
                        return (
                          <label className="import-link" key={o.id}>
                            <input
                              type="checkbox"
                              aria-label={'Include ' + d[0].name + ' to ' + d[1].name + ' ' + o.key}
                              checked={edits[o.id] ?? o.selected}
                              onChange={(e) => changeLinks({ ...edits, [o.id]: e.target.checked })}
                            />
                            <div>
                              <b>
                                {d[0].name} ↔ {d[1].name}
                              </b>
                              <p>
                                {o.ports
                                  ? o.ports.map((t) => t.name).join(' ↔ ')
                                  : media[o.key].name + ' · logical'}
                              </p>
                              <small>
                                {o.source.lines
                                  .map((l, i) => '#' + d[i].source.index + (l ? ' line ' + l : ''))
                                  .join(' · ')}
                              </small>
                            </div>
                            <span className={o.ambiguous ? 'caution' : ''}>
                              {methods[o.source.method]}
                              <small>
                                {o.ambiguous
                                  ? 'Check pairing'
                                  : o.source.reciprocal
                                    ? 'Both sides'
                                    : 'One side'}
                              </small>
                            </span>
                          </label>
                        )
                      })}
                      {!preview.links.length && (
                        <p>No reliable matches. Add peer data or pair the interfaces above.</p>
                      )}
                    </>
                  )}
                  {tab === 'Review' && (
                    <>
                      <p>
                        Checks apply to this import. Recheck the full design after adding it to a project.
                      </p>
                      {alerts.map((m, i) => (
                        <div className="import-flag" key={'a' + i}>
                          <b>Input needs review</b>
                          <p>{m}</p>
                        </div>
                      ))}
                      {findings.map((c, i) => (
                        <div className={'import-flag ' + c.level} key={'f' + i}>
                          <b>{c.title}</b>
                          <p>{c.summary}</p>
                          <p>{c.action}</p>
                          <Links ids={c.refs} />
                        </div>
                      ))}
                      {!alerts.length && !findings.length && (
                        <p>
                          No conflicts found among the modeled settings. Confirm the physical layout and
                          installed versions.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
              <section className="recon-right">
                <div className="recon-top">
                  <b>
                    <Network size={16} />
                    Topology preview
                  </b>
                  {preview.plan && (
                    <IconBtn
                      icon={Download}
                      title="Download import review"
                      onClick={() =>
                        save(
                          preview.plan,
                          ' - Import review.txt',
                          report(preview.plan, preview.checks) +
                            '\n\nINPUT NOTES\n' +
                            [...alerts, ...failures].join('\n'),
                          'text/plain',
                        )
                      }
                    />
                  )}
                </div>
                {preview.plan && <MapPreview design={preview.plan} />}
                <div className="recon-count">
                  <span className="error">{findings.filter((c) => c.level === 'error').length} errors</span>
                  <span className="warning">
                    {findings.filter((c) => c.level === 'warning').length} warnings
                  </span>
                  <button onClick={() => choose('Review')} className="text-link">
                    Review <ArrowRight size={14} />
                  </button>
                </div>
                <Field
                  label={target === 'replace' ? 'Design name' : 'Import label'}
                  value={name}
                  onChange={(v) => rename(v || 'Imported network')}
                />
                <div className="pair">
                  <Select
                    label="Destination"
                    options={[
                      ['replace', 'New design'],
                      ['append', 'Add to current'],
                    ]}
                    value={target}
                    onChange={setTarget}
                  />
                  <Select
                    label="Site type"
                    value={kind}
                    options={[
                      ['standard', 'Standard'],
                      ['pop', 'ISP PoP'],
                    ]}
                    onChange={group}
                  />
                </div>
                <p>
                  {target === 'replace'
                    ? 'Applying replaces the current canvas. Undo restores it during this session. Export the current design first to keep a backup.'
                    : 'Adds a separate group to the right of the current layout. Existing devices are not merged or matched.'}
                </p>
                <button
                  className="text-link"
                  onClick={() => save(p, '.json', JSON.stringify(p, null, 2), 'application/json')}
                >
                  <Download size={14} />
                  Save current design
                </button>
              </section>
            </div>
            {preview.block && (
              <div role="alert" className="parse-errors">
                {preview.block}
              </div>
            )}
          </>
        )}
        <div className="import-foot">
          <span>
            <ShieldCheck size={18} />
            {records.length
              ? 'Only extracted design details are saved. Inspect before sharing.'
              : 'Processed locally. Raw configs stay out of saved designs.'}
          </span>
          <button className="secondary" onClick={() => setModal(null)}>
            Cancel
          </button>
          {!!records.length && (
            <button className="primary" disabled={busy || showPaste || !!preview.block} onClick={apply}>
              {target === 'append' ? 'Add to design' : 'Build topology'} <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
