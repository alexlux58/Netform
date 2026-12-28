import React, { useState, useRef } from 'react'
import {
  ArrowRight,
  RadioTower,
  Map as MapIcon,
  Waypoints,
  AlertTriangle,
  Download,
  HeartPulse,
} from 'lucide-react'
import { useApp, Modal, Links, Select } from './shared.jsx'
import { database } from './engine.mjs'
import { devices, refs } from './catalog.mjs'
import { config } from './settings.mjs'
import { siteAt } from './model.mjs'
import { save } from './export.mjs'
import { recovery, failureOptions, popState, lostDevices } from './network.mjs'
import { Floor } from './Floor.jsx'
const cases = [
  [
    'Routes vanish between routers',
    'Which control plane shows the first missing update?',
    [
      [
        'iBGP',
        'Check whether the middle node learned the prefix from another internal peer. A normal peer does not pass that advertisement onward.',
        'Compare received routes, eligible best path, next-hop reachability and advertised routes at each hop. If the path is eligible but never exported, review policies and reflector clients. If it is exported, check the next peer’s import policy.',
        'A small mesh may be simpler. With reflectors, validate independent clients, cluster IDs, loopbacks and the path after losing one reflector.',
        ['r4456', 'r7454'],
      ],
      [
        'EVPN',
        'Duplicate flooded frames and a missing unicast route call for different checks.',
        'For floods, compare the Ethernet segment identifier on both multihoming peers, split-horizon filtering and designated forwarder election. For unicast, compare advertised MAC/IP routes, imports and the bridge table.',
        'Verify one broadcast from the attached segment never returns to it. Test both peers after a single uplink loss.',
        ['r7432'],
      ],
      [
        'RIP',
        'A hub may learn and need to advertise a prefix on the same logical interface.',
        'Compare incoming and outgoing updates at the hub. An omitted route suggests split horizon. A metric of 16 indicates an unreachable advertisement. Check filters and interface boundaries too.',
        'Consider distinct logical interfaces. Test loop prevention and withdrawal before changing split horizon.',
        ['r2453'],
      ],
    ],
    ['Routing', 'ISP PoP', 'Transit'],
  ],
  [
    'IPsec is up but a host fails',
    'Which observation can you confirm?',
    [
      [
        'One subnet fails',
        'A traffic selector may exclude just this host.',
        'Trace the host pair, check negotiated local and remote ranges and compare encryption and decryption counters in each direction.',
        'If counters match, compare the translated addresses and actual application ports with policy logs.',
        ['mxVPN', 'cpVPN'],
      ],
      [
        'Requests arrive',
        'A missing return route or asymmetric path may explain the timeout.',
        'Follow a single reply from the server gateway to the client. Compare the reply address with the installed selectors and each next hop.',
        'If the reply arrives, check DNS, identity, service logs and packet size.',
        ['mxVPN', 'cpVPN'],
      ],
    ],
    ['IPsec VPN', 'Firmware', 'Addressing'],
  ],
  [
    'Gateway failover causes an outage',
    'Which service fails first?',
    [
      [
        'Gateway itself',
        'Two active gateways can indicate that advertisements are isolated.',
        'Compare virtual IP, VRID, VLAN, priorities and the broadcast domain. Follow one advertisement from the active device to the backup.',
        'Test a single link loss and verify one active gateway, the virtual MAC location and a reply to a real client.',
        ['r9568', 'vlan'],
      ],
      [
        'Only new or existing sessions',
        'The gateway election may be healthy while session state or an upstream route is missing.',
        'Compare route tracking with HA state synchronization, NAT ownership and session counters. Distinguish failure of an established flow from failure of new connections.',
        'Use a non-production test first. Verify new connections and long-lived sessions in both directions after recovery.',
        ['r9568'],
      ],
    ],
    ['High availability', 'VLAN', 'Capacity'],
  ],
  [
    'Clients connect but cannot reach services',
    'Where does it fail?',
    [
      [
        'No IP address',
        'The client VLAN may be missing, or the DHCP relay may be unreachable.',
        'Trace the SSID VLAN from AP to gateway. Locate the last point with a DHCP Discover and the first point missing an Offer. Check relay and address pool state.',
        'Validate a lease, gateway ARP and a DNS reply on the same client.',
        ['vlan'],
      ],
      [
        'Slow or intermittent',
        'Channel reuse, high retries or a congested wired uplink can look alike.',
        'Compare a wired baseline, radio airtime, retries, signal and roaming logs. Match drop times with radar events or power changes.',
        'Survey at peak load. Test a narrower block before adding more APs.',
        ['air', 'dfs'],
      ],
    ],
    ['Wi-Fi', 'VLAN', 'Power', 'Cabling'],
  ],
  [
    'The console disappears during an outage',
    'Which part is still reachable?',
    [
      [
        'No management hub',
        'The fallback may share power, transit or a management dependency with the failed network.',
        'Compare a power outage with a carrier outage. Verify the modem stays on, the SIM registers, and the approved private path can reach the management service.',
        'Confirm operator authentication, name resolution and time sync are available independently of production.',
        ['om12', 'om22'],
      ],
      [
        'Console server only',
        'The last hop may have a reused port, incorrect pinout or unavailable target.',
        'Compare console assignments, straight versus rollover pinout, speed, flow control and target power.',
        'Validate console output and approved login from the secondary path before maintenance.',
        ['cm81', 'om12'],
      ],
    ],
    ['Management', 'Cellular', 'Power'],
  ],
  [
    'A protected link will not pass traffic',
    'Which stage works?',
    [
      [
        'Carrier only',
        'The physical link may be up without a secure association.',
        'Check Media Access Control Security (MACsec) port capability, MKA peer state and cipher agreement. Compare protected and validated counters at both ends.',
        'Verify MTU and the intended fail-closed policy with a test frame. Keep key material outside the plan.',
        ['macsec'],
      ],
      [
        'Small frames pass',
        'Encapsulation overhead, drops or an optical problem can affect large frames.',
        'Compare interface error, oversize and discard counters with a controlled size sweep. Review the minimum path MTU.',
        'Confirm errors stop increasing and test real application traffic in both directions.',
        ['macsec', 'fiber'],
      ],
    ],
    ['Interfaces', 'MACsec', 'Cabling'],
  ],
]
function Troubleshoot() {
  const { checks, select, setModal, focus } = useApp()
  const [index, choose] = useState(0),
    [branch, pick] = useState(0)
  const [, question, choices, groups] = cases[index],
    answer = choices[branch]
  const findings = checks.filter((c) => c.level !== 'pass' && groups.includes(c.group))
  return (
    <Modal title="Troubleshoot" wide>
      <p>
        Use observed symptoms to narrow the possibilities. These checks work from your plan and the
        observations you choose.
      </p>
      <Select
        label="Symptom"
        options={cases.map(([t], i) => [i, t])}
        value={index}
        onChange={(v) => {
          choose(+v)
          pick(0)
        }}
      />
      <h3>{question}</h3>
      <div className="tabs">
        {choices.map(([t], i) => (
          <button key={t} className={branch === i ? 'on' : ''} onClick={() => pick(i)}>
            {t}
          </button>
        ))}
      </div>
      <div className="reasoning">
        {['Possible cause', 'How to tell', 'What to verify next'].map((t, i) => (
          <div key={t}>
            <h3>{t}</h3>
            <p>{answer[i + 1]}</p>
          </div>
        ))}
      </div>
      <Links ids={answer[4]} />
      <h3>Related design findings · {findings.length}</h3>
      {findings.slice(0, 6).map((c, i) => (
        <button
          key={i}
          className="related-risk"
          onClick={() => {
            setModal(null)
            select(c.id)
            focus(c.id)
          }}
        >
          <AlertTriangle size={16} />
          {c.title}
          <ArrowRight size={14} />
        </button>
      ))}
      {!findings.length && (
        <p>No matching flags. Collect evidence from the actual service before concluding it works.</p>
      )}
    </Modal>
  )
}
function Failure() {
  const { p } = useApp()
  const [outage, set] = useState('blackout'),
    results = useRef(null)
  const list = p.nodes.filter(
    (n) =>
      n.plan?.critical ||
      devices[n.type].serial ||
      p.edges.some((e) => e.key === 'serial' && [e.a, e.b].includes(n.id)),
  )
  const lost = lostDevices(p, outage)
  const pairs = new Map()
  for (const n of p.nodes.filter((n) => n.plan?.ha)) {
    const key = (siteAt(p, n)?.id || '') + '|' + n.plan.ha
    if (!pairs.has(key)) pairs.set(key, [])
    pairs.get(key).push({ ...n, plan: config(n) })
  }
  return (
    <Modal title="Failure drill" wide>
      <Select label="Simulated loss" value={outage} onChange={set} options={failureOptions(p)} />
      <p>
        Only the scenario changes. Dedicated console and management paths remain separate from production.
        Power and rack failures remove all devices with that label.
      </p>
      <div className="drill" ref={results}>
        <h3>
          <RadioTower size={16} />
          Out-of-band recovery
        </h3>
        {!list.length && (
          <p>
            Mark a device as requiring independent management or connect its serial console. Add a
            management hub or cellular carrier to terminate the path.
          </p>
        )}
        {list.map((n) => {
          const r = recovery(p, n, outage)
          return (
            <div className="drill-row" key={n.id}>
              <b>{n.name}</b>
              <div>
                <span className={r.state === 'path' ? 'pass' : r.state === 'review' ? 'warning' : 'error'}>
                  {r.message}
                </span>
                <p>{r.route.join(' → ')}</p>
              </div>
            </div>
          )
        })}
        {pairs.size > 0 && (
          <h3>
            <HeartPulse size={16} />
            High availability
          </h3>
        )}
        {[...pairs.entries()].map(([key, ns]) => {
          const name = (siteAt(p, ns[0])?.name || 'Network') + ' / ' + ns[0].plan.ha
          const live = ns
            .filter((n) => !lost.has(n.id))
            .sort((a, b) =>
              a.plan.kind === 'vrrp'
                ? Number(b.plan.priority) - Number(a.plan.priority)
                : Number(b.plan.state === 'primary') - Number(a.plan.state === 'primary'),
            )
          return (
            <div className="drill-row" key={key}>
              <b>{name}</b>
              <div>
                <span className={live.length > 1 ? 'pass' : live.length ? 'warning' : 'error'}>
                  {live.length} of {ns.length} powered
                </span>
                <p>{live.map((n) => n.name).join(' · ')}</p>
                {live.length > 0 && ns[0].plan.kind === 'vrrp' && (
                  <p>
                    Highest configured priority · {live[0].name}. Check ties, VLAN continuity and tracking.
                  </p>
                )}
              </div>
            </div>
          )
        })}
        {p.sites
          .filter((s) => s.plan?.kind === 'pop')
          .map((s) => {
            const r = popState(p, s, outage)
            return (
              <React.Fragment key={s.id}>
                <h3>
                  <Waypoints size={16} />
                  {s.name} · {r.transits.length} upstream links
                </h3>
                {(s.plan.fabric || 'ibgp') === 'ibgp' && r.origins.length < 2 && (
                  <p>Fewer than two routing participants remain.</p>
                )}
                {(s.plan.fabric || 'ibgp') === 'ibgp' &&
                  r.origins.length > 1 &&
                  r.origins.map(({ origin, missing }) => (
                    <div className="drill-row" key={origin.id}>
                      <b>From {origin.name}</b>
                      <span className={missing.length ? 'warning' : 'pass'}>
                        {missing.length
                          ? 'Unreached · ' + missing.map((n) => n.name).join(', ')
                          : 'All other modeled peers reached'}
                      </span>
                    </div>
                  ))}
              </React.Fragment>
            )
          })}
      </div>
      <p>
        Structural estimates only. Power status does not establish gateway election. iBGP considers client
        relationships, assuming established sessions and usable next hops. Use Trace path to examine
        individual service endpoints.
      </p>
      <button
        className="secondary"
        onClick={() =>
          save(
            p,
            ' - Failure drill.txt',
            [
              p.name,
              'Simulated loss · ' + failureOptions(p).find(([k]) => k === outage)[1],
              'Drawn paths and power labels only. Confirm actual routing, failover and service in both directions. No production test was run.',
              '',
              results.current.innerText,
            ].join('\n'),
            'text/plain;charset=utf-8',
          )
        }
      >
        <Download size={16} />
        Export drill results
      </button>
    </Modal>
  )
}
function Rules() {
  const { loadTemplate } = useApp()
  const [q, query] = useState('')
  const rules = database.rules.filter((r) =>
    [r.title, r.id, r.advice, ...r.models.map((t) => devices[t].vendor + ' ' + devices[t].model)]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase()),
  )
  return (
    <Modal title="Compatibility database" wide>
      <div className="db-meta">
        <DatabaseCount />
        <span>
          Revision {database.revision}
          <br />
          Reviewed {database.reviewed} · next review {database.nextReview}
        </span>
      </div>
      {new Date().toISOString().slice(0, 10) > database.nextReview && (
        <p className="warning">
          Review due. Reopen the most recently maintained build and verify vendor notes.
        </p>
      )}
      <p>
        Version-specific rules in this local copy. “Guide” records give review steps only. Unlisted releases
        and hardware combinations need vendor confirmation.
      </p>
      <input
        type="search"
        aria-label="Search compatibility"
        placeholder="Search models, vendors and checks"
        value={q}
        onChange={(e) => query(e.target.value)}
      />
      <div className="rule-list">
        {rules.map((r) => (
          <div key={r.id}>
            <small>
              {r.id} · {r.models.map((t) => devices[t].model).join(' / ')}
            </small>
            <h3>
              {r.title}{' '}
              <span>
                {r.check === 'hop'
                  ? r.value.replaceAll('>', ' → ')
                  : r.check === 'below'
                    ? '< ' + r.value
                    : r.check === 'guide'
                      ? 'Guide'
                      : r.value + '+'}
              </span>
            </h3>
            <p>{r.advice}</p>
            <small>
              {r.evidence === 'guidance' ? 'Review checklist' : 'Documented behavior'} · {r.reviewed}
            </small>
            <Links ids={[r.source]} />
          </div>
        ))}
        {!rules.length && <p>No matching records.</p>}
      </div>
      <button
        className="secondary"
        onClick={() =>
          save(
            { name: 'Netform compatibility' },
            '.json',
            JSON.stringify({ ...database, references: refs }, null, 2),
            'application/json',
          )
        }
      >
        <Download size={16} />
        Export rule snapshot
      </button>
      <h3>Reproduce a planning check</h3>
      <p>
        These fictional designs exercise Netform’s rules. They contain no captured lab results. Opening one
        replaces the current design. Undo restores it in this session.
      </p>
      {database.examples.map((item) => (
        <div key={item.template}>
          <b>{item.name}</b>
          <p>{item.steps}</p>
          <button className="text-link" onClick={() => loadTemplate(item.template)}>
            Open example <ArrowRight size={14} />
          </button>
        </div>
      ))}
    </Modal>
  )
}
function DatabaseCount() {
  return <b>{database.rules.length} records</b>
}
function RadioGuide() {
  const { setModal } = useApp()
  return (
    <Modal title="Wi-Fi design rules" wide>
      <p>
        Radio settings are always subject to the approved controller, client capabilities and local
        regulatory domain. Netform evaluates one representative radio per access point (AP).
      </p>
      <div className="reasoning">
        {[
          [
            'Start from the users',
            'Map peak concurrency, client types and real application requirements. Place test points near workstations, classrooms, stairwells and roaming boundaries. Measure both directions and the noise floor.',
          ],
          [
            '2.4 GHz · plan for reuse',
            'Start with 20 MHz. Use 1, 6 and 11 as a US planning baseline. Avoid adjacent-channel overlap. Keep low-band coverage for devices that need it.',
          ],
          [
            '5 GHz · choose width deliberately',
            'Prefer narrower blocks where reuse matters. Bonded channels can overlap even with different primaries. Check regional radar rules, DFS events and channel changes.',
          ],
          [
            '6 GHz · check clients and location',
            'Confirm radio hardware, supported clients, deployment class and any frequency coordination requirements. Require protected management frames with WPA3 or Enhanced Open for an unauthenticated service.',
          ],
          [
            'Validate the installation',
            'Use the mounting orientation in the hardware guide. Survey around metal, walls and equipment. Verify power, Ethernet speed, VLAN tags, address assignment, authentication, roaming, latency, retry rates and airtime under load.',
          ],
        ].map(([title, copy]) => (
          <div key={title}>
            <h3>{title}</h3>
            <p>{copy}</p>
          </div>
        ))}
      </div>
      <Links ids={['channels', 'air', 'air6', 'dfs', 'owe']} />
      <button className="primary" onClick={() => setModal('floor')}>
        <MapIcon size={16} />
        Open floor plan
      </button>
    </Modal>
  )
}
export function Tools({ mode }) {
  return mode === 'floor' ? (
    <Floor />
  ) : mode === 'failure' ? (
    <Failure />
  ) : mode === 'database' ? (
    <Rules />
  ) : mode === 'wifi' ? (
    <RadioGuide />
  ) : (
    <Troubleshoot />
  )
}
