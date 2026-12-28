import React, { useState } from 'react'
import {
  PanelLeftClose,
  ChevronDown,
  Search,
  X,
  GripVertical,
  BookOpen,
  ArrowUpRight,
  LockKeyhole,
  Plus,
  Building2,
  House,
  School,
  FileUp,
  Network,
  Wifi,
  Cable,
  FileCode2,
  RadioTower,
  Waypoints,
} from 'lucide-react'
import { Art, Cord } from './Art.jsx'
import { useApp, IconBtn, Modal, Select, Links } from './shared.jsx'
import { devices, media, refs, cableNote } from './catalog.mjs'
import { matchRule } from './engine.mjs'
import { reviewCopy } from './review-copy.mjs'
import { save } from './export.mjs'
import { Configurations } from './Configurations.jsx'
import { Importer } from './Importer.jsx'
import { Tools } from './Tools.jsx'
import { templates } from './model.mjs'
import { replacements, swap } from './compare.mjs'

export function Library() {
  const { toggleLeft, setModal, addDevice, armWire, wire, tool, tab, setTab, searchRef } = useApp()
  const [q, query] = useState(''),
    [closed, toggle] = useState({}),
    [filter, chooseGroup] = useState('')
  const isCable = tab === 'Cables'
  const groups = {}
  for (const [type, d] of Object.entries(isCable ? media : devices)) {
    if (d.hidden) continue
    const group = d.kind || d.group
    if (filter && filter !== group) continue
    const txt = [
      group,
      d.name,
      d.optic,
      d.vendor,
      d.label,
      d.sku,
      d.model,
      d.os,
      d.serial && 'OOB management console serial',
      d.lte && 'cellular LTE',
      d.six && 'wifi 6GHz',
      d.desc,
      d.rates &&
        Object.keys(d.rates)
          .map((r) => r + 'G')
          .join(' '),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    if (
      !q
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((w) => txt.includes(w))
    )
      continue
    groups[group] ??= []
    groups[group].push([type, d])
  }
  return (
    <aside className="panel left" aria-label="Component library">
      <div className="panel-head">
        <h2>Library</h2>
        <IconBtn title="Hide library" icon={PanelLeftClose} onClick={toggleLeft} />
      </div>
      <div className="library-controls">
        <div className="search">
          <Search size={16} />
          <input
            placeholder={isCable ? 'Search cables' : 'Search devices'}
            value={q}
            onChange={(e) => query(e.target.value)}
            ref={searchRef}
            aria-label="Search library"
          />
          {q ? <IconBtn icon={X} title="Clear search" onClick={() => query('')} /> : <kbd>/</kbd>}
        </div>
        <div className="tabs">
          {['Devices', 'Cables'].map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              className={tab === t ? 'on' : ''}
              onClick={() => {
                setTab(t)
                chooseGroup('')
                query('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="select-wrap library-filter">
          <select
            aria-label="Filter library by category"
            value={filter}
            onChange={(e) => {
              chooseGroup(e.target.value)
              toggle({})
            }}
          >
            <option value="">
              {isCable ? 'All connections' : 'All device types'} ·{' '}
              {Object.values(isCable ? media : devices).filter((d) => !d.hidden).length}
            </option>
            {[
              ...new Set(
                Object.values(isCable ? media : devices)
                  .filter((d) => !d.hidden)
                  .map((d) => d.kind || d.group),
              ),
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <ChevronDown size={14} />
        </div>
      </div>
      <div className="scroll parts" key={tab + filter}>
        {isCable && (
          <p className="help-copy">Pick a cable and click two devices, or drag it onto a link.</p>
        )}
        {Object.keys(groups).length === 0 && (
          <div className="empty-state">
            <Search size={22} />
            No matches{' '}
            <button
              className="text-link"
              onClick={() => {
                query('')
                chooseGroup('')
              }}
            >
              Clear search
            </button>
          </div>
        )}
        {Object.entries(groups).map(([group, items]) => (
          <div key={group} className="group">
            <button
              className="category"
              onClick={() => toggle({ ...closed, [group]: !closed[group] })}
              aria-expanded={!!q || !closed[group]}
            >
              <ChevronDown size={14} style={{ transform: !q && closed[group] ? 'rotate(-90deg)' : '' }} />
              {group}
              <span>{items.length}</span>
            </button>
            {(q || !closed[group]) &&
              items.map(([type, d]) => {
                const name = d.model || d.name
                const desc =
                  d.vendor ||
                  d.desc ||
                  (type === 'vpn'
                    ? 'Site-to-site'
                    : d.optic
                      ? d.optic + ' · ' + Object.values(d.rates)[0].toLocaleString() + ' m'
                      : d.name === 'Cat 6'
                        ? '1G · 100 m  /  10G · 55 m*'
                        : Object.keys(d.rates).at(-1) + 'G · 100 m')
                return (
                  <button
                    className={'part ' + (isCable && tool === 'wire' && wire.key === type ? 'on' : '')}
                    key={type}
                    data-type={type}
                    title={
                      isCable
                        ? d.desc ||
                          (type === 'vpn'
                            ? 'Connect two VPN-capable devices'
                            : d.name + ' · ' + cableNote(type, +Object.keys(d.rates).at(-1)))
                        : 'Click or drag to add ' + name + (d.sku ? ' · ' + d.sku : '')
                    }
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'copy'
                      e.dataTransfer.setData('application/netform-' + (isCable ? 'link' : 'device'), type)
                    }}
                    onClick={() => (isCable ? armWire(type) : addDevice(type))}
                  >
                    <span className="preview">
                      {isCable ? (
                        type === 'serial' ? (
                          <Cable size={22} />
                        ) : type === 'cell' ? (
                          <RadioTower size={22} />
                        ) : type === 'ibgp' ? (
                          <Waypoints size={22} />
                        ) : type === 'vpn' ? (
                          <LockKeyhole size={22} />
                        ) : (
                          <Cord media={d} />
                        )
                      ) : (
                        <Art type={type} />
                      )}
                    </span>
                    <span className="part-label">
                      <b>{name}</b>
                      <small>{desc}</small>
                    </span>
                    <GripVertical className="grip" size={15} />
                  </button>
                )
              })}
          </div>
        ))}
        {isCable && (
          <p className="help-copy">
            * Cat 6 at 10G requires testing. See the guide for the 37–55 m qualification range.
          </p>
        )}
      </div>
      <button className="guide-link" onClick={() => setModal('guide')}>
        <BookOpen size={17} />
        Standards guide
        <ArrowUpRight size={15} />
      </button>
    </aside>
  )
}
function Guide() {
  const [page, set] = useState('Cabling')
  return (
    <Modal title="Standards & sources" wide>
      <div className="tabs">
        {['Cabling', 'Compatibility', 'Sources'].map((t) => (
          <button key={t} className={page === t ? 'on' : ''} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {page === 'Cabling' ? (
        <>
          <p>
            Choose the application first. These are planning distances for the listed media and interfaces,
            including patch leads.
          </p>
          <table>
            <thead>
              <tr>
                <th>Medium</th>
                <th>Application</th>
                <th>Channel reach</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(media)
                .filter(([, m]) => m.rates)
                .map(([k, m]) => (
                  <tr key={k}>
                    <td>
                      <span className="dot" style={{ background: m.color }} />
                      {m.name}
                    </td>
                    <td>{m.optic || Object.keys(m.rates).join(' / ') + ' Gbps'}</td>
                    <td>
                      {k === 'cat6'
                        ? '100 m · 10G conditional*'
                        : Object.values(m.rates)[0].toLocaleString() + ' m'}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p>
            <b>* Cat 6 at 10G</b> — {cableNote('cat6', 10)}
          </p>
          <p>
            <b>Copper</b> — {cableNote('cat5e', 5)} No copper SFP module reach is assumed.
          </p>
          <p>
            <b>Fiber</b> — Use paired optics for the exact fiber class. Check connector loss, launch power,
            receive levels and vendor coding. Fiber carries no switch power.
          </p>
          <Links ids={['copper', 'channel', 'permanent', 'cat6', 'sx', 'fiber', 'lr4', 'poe']} />
        </>
      ) : page === 'Compatibility' ? (
        <>
          <h3>Cross-vendor IPsec</h3>
          <p>
            A route selects a tunnel. The negotiated traffic selectors determine which address pairs its
            security associations cover. A policy-based peer can narrow an IKEv2 proposal. Compare those
            ranges before treating a vendor pair as incompatible.
          </p>
          <p>
            Meraki documents dynamic route-based IKEv2 from MX {matchRule('mx85', 'dynamic').value} and
            static route-based IKEv2 from MX {matchRule('mx85', 'static').value}. Check Point supports
            domain-based and route-based designs. For Palo Alto, verify proxy IDs when peering with a
            policy-based device.
          </p>
          <Links ids={['mxVPN', 'cpVPN', 'paVPN', 'junVPN']} />
          <h3>What the review covers</h3>
          <p>
            The local rules check selected port profiles, speed, channel distance, switch power, addressing,
            tunnel modes, IKE versions and specific upgrade boundaries. The firmware menus contain sample
            release families. Confirm current support and licensing separately.
          </p>
          <p>
            Open Tools → Compatibility database for release boundaries and source links. Tools also includes
            Wi-Fi design rules, a scaled floor plan, troubleshooting and failure drills. Verify the exact
            build, upgrade hops, backups and recovery access with the vendor.
          </p>
          <p>
            Trace follows the fewest production links and checks the entered IPv4 ranges and optional VLAN.
            Confirm routing, firewall policy, address translation, VLANs, DNS, MTU and application ports
            independently. No traffic is sent.
          </p>
          <Links ids={['mxOS', 'cpOS', 'paOS', 'fortOS']} />
        </>
      ) : (
        <>
          <p>
            Open the vendor or testing reference for each profile. Generic endpoints and site templates use
            illustrative assumptions. Check your installed equipment before ordering or changing a network.
          </p>
          <div className="source-grid">
            <Links ids={Object.keys(refs)} />
          </div>
        </>
      )}
    </Modal>
  )
}
function Swap() {
  const { p, item: n, commit, setModal, notify } = useApp()
  const list = replacements(p, n)
  const [type, choose] = useState(list[0]),
    [version, set] = useState(devices[list[0]].version || '')
  const a = devices[n.type],
    b = devices[type]
  const { candidate, adjustments, added, removed, remaining } = swap(p, n, type, version)
  const specs = [
    ['Copper ports', (d) => d.ports + ' × ' + d.speeds.join('/') + 'G'],
    ['Fiber ports', (d) => (d.fiber ? d.fiber + ' × ' + d.fspeeds.join('/') + 'G' : 'None')],
    ['Power budget', (d) => d.budget + ' W'],
    ['Power reservation', (d) => (d.watts || 0) + ' W'],
  ]
  return (
    <Modal title="Compare & swap" wide>
      <p>
        Preview a replacement for <b>{n.name}</b>. The design keeps the IP address and connected links. The
        replacement gets the selected release and clears the previous upgrade target.
      </p>
      <div className="swap-select">
        <Select
          label="Replacement"
          value={type}
          onChange={(v) => {
            choose(v)
            set(devices[v].version || '')
          }}
          options={list.map((k) => [k, devices[k].vendor + ' · ' + devices[k].model])}
        />
        {b.os && <Select label={b.os + ' version'} value={version} onChange={set} options={b.versions} />}
      </div>
      <table className="compare">
        <thead>
          <tr>
            <th>Profile</th>
            <th>
              <Art type={n.type} />
              {a.model}
            </th>
            <th>
              <Art type={type} />
              {b.model}
            </th>
          </tr>
        </thead>
        <tbody>
          {specs
            .filter(([name]) =>
              name === 'Power budget'
                ? a.budget || b.budget
                : name === 'Power reservation'
                  ? a.watts || b.watts
                  : true,
            )
            .map(([name, value]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{value(a)}</td>
                <td>{value(b)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <div className="changes">
        {adjustments.map((s, i) => (
          <p key={i}>{s}</p>
        ))}
        {[
          [added, 'New', 'error'],
          [removed, 'Cleared', 'pass'],
          [remaining, 'Still present', 'warning'],
        ].map(([items, label, level]) =>
          items.map((c, i) => (
            <p key={label + i}>
              <b className={level}>
                {label} · {c.title}
              </b>{' '}
              — {c.summary}
            </p>
          )),
        )}
        {!added.length && !removed.length && !remaining.length && (
          <p>No related issues in the modeled checks. Verify actual release support and port mappings.</p>
        )}
      </div>
      <div className="swap-actions">
        <button className="secondary" onClick={() => setModal(null)}>
          Cancel
        </button>
        <button
          className="primary"
          onClick={() => {
            commit(candidate)
            setModal(null)
            notify('Device replaced · Undo available')
          }}
        >
          Use {b.model}
        </button>
      </div>
    </Modal>
  )
}
export function Overlays() {
  const { modal, setModal, loadTemplate, importFile, p, notify } = useApp()
  if (modal === 'generate') return <Configurations />
  if (modal === 'configs') return <Importer />
  if (modal === 'copy')
    return (
      <Modal title="Export a review copy">
        <p>
          Names and internal IDs are replaced. IPv4 addresses and prefixes are remapped together to preserve
          subnet membership. Notes, floor plans, site AS numbers and free-form identifiers are removed or
          replaced.
        </p>
        <p>
          <b>Inspect the file before sharing.</b> Topology, layout, models, software, VLANs, radio settings
          and link details remain identifiable. Invalid or oversized selectors are cleared. Remapped
          addresses may be public or reserved. Use this copy for illustration only.
        </p>
        <button
          className="primary"
          onClick={() => {
            try {
              const copy = reviewCopy(p)
              save(copy, '.json', JSON.stringify(copy, null, 2), 'application/json')
              setModal(null)
              notify('Review copy prepared · original unchanged')
            } catch {
              notify('Unable to prepare a review copy. Check the design fields.')
            }
          }}
        >
          Download review copy
        </button>
      </Modal>
    )
  if (['floor', 'helpdesk', 'failure', 'wifi', 'database'].includes(modal)) return <Tools mode={modal} />
  if (modal === 'swap') return <Swap />
  if (modal === 'templates')
    return (
      <Modal title="Start a design" wide>
        <p>
          Choose a starting point. You can undo a replacement during this session. Export your current
          design to keep a separate copy.
        </p>
        <div className="template-grid">
          {templates.map(([key, name, desc], i) => {
            const Icon = [Building2, School, House, Network, Wifi, FileCode2, Plus][i]
            return (
              <button key={key} onClick={() => loadTemplate(key)}>
                <div className={'tile t' + i}>
                  <Icon size={23} />
                </div>
                <b>{name}</b>
                <p>{desc}</p>
              </button>
            )
          })}
        </div>
        <button className="secondary" onClick={importFile}>
          <FileUp size={16} />
          Import design
        </button>
      </Modal>
    )
  if (modal === 'guide') return <Guide />
  if (modal === 'help')
    return (
      <Modal title="Canvas shortcuts">
        <p>
          Click or drag devices from the library. Use Connect or drag the + handle from one device to
          another. Click any link to edit it. Scroll to zoom and drag the background to pan.
        </p>
        <div className="keys">
          {[
            ['Select', 'V'],
            ['Pan', 'H or hold Space'],
            ['Connect devices', 'C'],
            ['Draw a site', 'S'],
            ['Add a note', 'N'],
            ['Fit design', 'F'],
            ['Search library', '/'],
            ['Duplicate device', '⌘ D'],
            ['Undo / redo', '⌘ Z / ⇧ ⌘ Z'],
            ['Delete selection', '⌫'],
            ['Cancel / deselect', 'Esc'],
            ['Shortcuts', '?'],
          ].map(([a, b]) => (
            <div key={a}>
              {a}
              <kbd>{b}</kbd>
            </div>
          ))}
        </div>
        <p>Use Ctrl in place of ⌘ on Windows and Linux.</p>
      </Modal>
    )
  return null
}
