import React from 'react'
import { useApp, Check, Select, Field, Links } from './shared.jsx'
import {
  Waypoints,
  Network,
  ShieldCheck,
  RadioTower,
  Wifi,
  Map,
  HeartPulse,
  PlugZap,
  Cable,
  ArrowUpRight,
  ChevronDown,
} from 'lucide-react'
import { config, ports } from './settings.mjs'
import { devices, media } from './catalog.mjs'
import { channels } from './wireless.mjs'
import { isNetwork, isRadio, recovery } from './network.mjs'
import { ends } from './expansion.mjs'
import { siteAt, newEdge } from './model.mjs'

function Fold({ icon: Icon, title, children, open = false }) {
  return (
    <details className="plan-section" open={open || undefined}>
      <summary>
        <Icon size={16} />
        {title}
        <ChevronDown size={15} />
      </summary>
      <div className="plan-fields">{children}</div>
    </details>
  )
}
function binding(obj, edit, kind) {
  const v = config(obj, kind)
  const set = (changes) => edit({ plan: { ...obj.plan, ...changes } })
  const bind = (k) => ({
    value: v[k],
    onChange: (val) => set({ [k]: typeof v[k] === 'string' ? String(val) : val }),
  })
  return [v, bind, set]
}
export function WifiFields({ node, edit, floor = false }) {
  const { setModal } = useApp()
  const [v, bind, set] = binding(node, edit, 'node')
  return (
    <>
      <Check label="Plan a radio" {...bind('radio')} />
      {v.radio && (
        <>
          <Select
            label="Regulatory plan"
            {...bind('region')}
            options={[
              ['unset', 'Not confirmed'],
              ['US', 'United States'],
              ['local', 'Other · check local rules'],
            ]}
          />
          <div className="pair">
            <Select
              label="Band"
              value={v.band}
              options={['2.4', '5', '6'].map((k) => [k, k + ' GHz'])}
              onChange={(band) => set({ band, channel: 'auto', width: '20' })}
            />
            <Select label="Channel" {...bind('channel')} options={channels(v.band)} />
          </div>
          <div className="pair">
            <Select
              label="Width"
              {...bind('width')}
              options={(v.band === '2.4' ? ['20', '40'] : ['20', '40', '80', '160']).map((k) => [
                k,
                k + ' MHz',
              ])}
            />
            <Select label="Security" {...bind('security')} options={['WPA2', 'WPA3', 'OWE', 'Open']} />
          </div>
          <Check label="Protected management frames required" {...bind('pmf')} />
          <div className="pair">
            <Field label="SSID VLAN" placeholder="Optional" {...bind('ssidVlan')} />
            <Field label="Radius (m)" {...bind('radius')} number />
          </div>
          <div className="pair">
            <Field label="Peak clients" {...bind('clients')} />
            <Field label="Client target" {...bind('capacity')} number />
          </div>
          <Select label="Mount" {...bind('mount')} options={['ceiling', 'wall', 'outdoor']} />
          <Check label="Site survey completed" {...bind('survey')} />
          <p>
            {v.band === '2.4'
              ? 'Start with 20 MHz and stagger 1, 6 and 11 in the US. Check neighboring channels.'
              : v.band === '6'
                ? 'Confirm Wi-Fi 6E or later client support, power class and local rules. Require protected frames with WPA3 or Enhanced Open (OWE).'
                : 'Review radar restrictions and neighboring channel blocks. In dense spaces, compare 20 MHz with wider channels.'}
          </p>
          <p>
            One planning radio per AP. Channel choices are examples. Check the actual controller and local
            rules.
          </p>
          <Links ids={['channels', 'air', 'air6', 'dfs']} />
        </>
      )}
      {!floor && (
        <button className="text-link" onClick={() => setModal('floor')}>
          <Map size={15} />
          Place on floor plan
        </button>
      )}
    </>
  )
}
export function DevicePlan({ n, edit }) {
  const { p, setModal, armWire } = useApp(),
    d = devices[n.type],
    [v, bind] = binding(n, edit, 'node')
  const pop = siteAt(p, n)?.plan?.kind === 'pop'
  const r = recovery(p, n)
  return (
    <>
      {isRadio(n) && (
        <Fold title="Wi-Fi & placement" icon={Wifi} open={v.radio}>
          <WifiFields node={n} edit={edit} />
        </Fold>
      )}
      {isNetwork(n) && (
        <Fold title="Routing & high availability" icon={Network} open={!!v.ha || pop}>
          <Select
            label="Routing role"
            {...bind('role')}
            options={[
              ['', 'Not a routing participant'],
              ['edge', 'Provider edge'],
              ['core', 'Core'],
              ['access', 'Aggregation'],
              ['rr', 'Route reflector'],
            ]}
          />
          {v.role && (
            <p>Set sessions and reflector clients on links. A role label alone does not reflect routes.</p>
          )}
          <Field label="HA group" placeholder="e.g. Gateway pair" {...bind('ha')} />
          {v.ha && (
            <>
              <Select
                label="Redundancy"
                {...bind('kind')}
                options={[
                  ['vrrp', 'VRRP · shared gateway'],
                  ['standby', 'Active / standby'],
                  ['active', 'Active / active'],
                ]}
              />
              {v.kind === 'vrrp' ? (
                <>
                  <Field label="Virtual IPv4 address" {...bind('vip')} />
                  <div className="pair">
                    <Field label="VRID" {...bind('vrid')} />
                    <Field label="Priority" {...bind('priority')} />
                  </div>
                  <Field label="Gateway VLAN" {...bind('vlan')} />
                  <Check label="Upstream tracking planned" {...bind('tracking')} />
                  <p>
                    Give all peers the same group name within one site. The Virtual Router Redundancy
                    Protocol (VRRP) elects a gateway. A shared gateway does not synchronize firewall state.
                  </p>
                  <Links ids={['r9568']} />
                </>
              ) : (
                <>
                  {v.kind === 'standby' && (
                    <Select label="Preferred role" {...bind('state')} options={['primary', 'secondary']} />
                  )}
                  <p>
                    Mark the heartbeat cable as HA synchronization. Verify peer health, split-brain
                    protection and session transfer independently.
                  </p>
                </>
              )}
            </>
          )}
          <button className="text-link" onClick={() => armWire('ibgp', n.id)}>
            Add logical iBGP session <ArrowUpRight size={14} />
          </button>
        </Fold>
      )}
      {!d.tower && !d.hub && (
        <Fold title="Power & management" icon={PlugZap} open={!!d.serial || !!d.lte}>
          <div className="pair">
            <Field label="Power domain" {...bind('power')} placeholder="UPS A" />
            <Field label="Rack" {...bind('rack')} placeholder="Rack 1" />
          </div>
          <Check label="Require independent management" {...bind('critical')} />
          {d.serial && (
            <>
              <b>
                {p.edges.filter((e) => e.key === 'serial' && ends(e, n.id)).length} of {d.serial} serial
                ports assigned
              </b>
              <button className="secondary" onClick={() => armWire('serial', n.id)}>
                <Cable size={15} />
                Connect console
              </button>
            </>
          )}
          {d.lte && (
            <button className="secondary" onClick={() => armWire('cell', n.id)}>
              <RadioTower size={16} />
              Add cellular path
            </button>
          )}
          {(v.critical || d.serial) && (
            <p>
              {r.route.join(' → ')}
              <br />
              {r.message}
            </p>
          )}
          <button className="text-link" onClick={() => setModal('failure')}>
            Run a failure drill <ArrowUpRight size={14} />
          </button>
        </Fold>
      )}
    </>
  )
}
function Session({ e, edit, ns }) {
  const [v, bind] = binding(e, edit, 'edge')
  const roles = [
    ['peer', 'iBGP · ordinary peers'],
    ['a', ns[0].name + ' reflects for ' + ns[1].name],
    ['b', ns[1].name + ' reflects for ' + ns[0].name],
  ]
  return (
    <>
      <Select
        label="BGP relationship"
        value={e.key === 'ibgp' && v.bgp === 'none' ? 'peer' : v.bgp}
        options={
          e.key === 'ibgp' ? roles : [['none', 'None'], ...roles, ['external', 'External BGP · transit']]
        }
        onChange={bind('bgp').onChange}
      />
      {v.bgp === 'external' ? (
        <>
          <Field label="Carrier" {...bind('carrier')} />
          <Check label="Import and export policies defined" {...bind('policy')} />
          <Check label="Prefix limit and alerting planned" {...bind('limit')} />
          <Links ids={['r7454', 'r8212']} />
        </>
      ) : (
        <p>
          Internal Border Gateway Protocol (iBGP) needs a mesh or route reflection. Choose the reflector at
          the end that treats the other router as its client. Verify loopback reachability separately.
        </p>
      )}
    </>
  )
}
export function SpecialLink({ e, edit, ns }) {
  const [v, bind] = binding(e, edit, 'edge'),
    d = ns.map((n) => devices[n.type]).find((d) => d.serial)
  if (e.key === 'ebgp')
    return (
      <>
        <p>
          External BGP session from the imported configuration. Verify both addresses, policy and prefix
          limits. Draw the physical handoff separately.
        </p>
        <Links ids={['r7454', 'r8212']} />
      </>
    )
  if (e.key === 'ibgp') return <Session e={e} edit={edit} ns={ns} />
  if (e.key === 'serial')
    return (
      <>
        <Field label="Serial port" {...bind('serial')} />
        <p>
          {d ? d.model + ' · ports 1–' + d.serial : 'Choose a console server.'} Check RS-232 pinout,
          terminal speed and console naming. This connection carries no production Ethernet.
        </p>
      </>
    )
  return (
    <>
      <Field label="Cellular carrier" {...bind('carrier')} />
      <Select label="Mobile network" {...bind('network')} options={['LTE', '5G']} />
      <Check label="Private management access planned" {...bind('protected')} />
      <Check label="Tested with production offline" {...bind('tested')} />
      <p>
        Check subscriber identity module (SIM) provisioning, antenna position, coverage, carrier address
        translation, data cap and independent power. Keep credentials out of this file.
      </p>
    </>
  )
}
export function LinkPlan({ e, edit, ns }) {
  const [v, , set] = binding(e, edit, 'edge'),
    pair = ports(e)
  const { p, commit, select, notify } = useApp()
  const existing = (service) =>
    p.edges.find(
      (o) =>
        o !== e &&
        (media[o.key].rates || media[o.key].unknown) &&
        ends(o, e.a) &&
        ends(o, e.b) &&
        (o.plan?.service || 'data') === service,
    )
  function purpose(service) {
    if (existing(service)) return notify('A link with that purpose is already present.')
    set({ service, bgp: service === 'data' ? v.bgp : 'none' })
  }
  function parallel(service) {
    const copy = newEdge(p, e.a, e.b, service === 'oob' ? 'cat6' : e.key, e.length)
    if (service !== 'oob') copy.rate = e.rate
    copy.plan = { service }
    if (commit({ ...p, edges: p.edges.concat(copy) }) !== false) {
      select(copy.id)
      notify('Separate cable added · verify length and interfaces')
    }
  }
  const update = (i, key, val) => edit({ ports: pair.map((p, j) => (i === j ? { ...p, [key]: val } : p)) })
  return (
    <>
      <Select
        label="Link purpose"
        value={v.service}
        onChange={purpose}
        options={[
          ['data', 'Production data'],
          ['oob', 'Out-of-band management'],
          ['sync', 'HA synchronization'],
        ]}
      />
      <Fold icon={ShieldCheck} title="Ports, VLANs & MACsec" open={!!e.ports}>
        <p>
          Define each end independently. Use switch access mode for an untagged endpoint, or trunk for
          802.1Q tags.
        </p>
        {pair.map((s, i) => {
          const bindEnd = (key) => ({ value: s[key], onChange: (value) => update(i, key, value) })
          return (
            <div className="port-side" key={i}>
              <b>{ns[i].name}</b>
              <Field label="Port name" placeholder="e.g. Ethernet1" {...bindEnd('name')} />
              {v.service === 'oob' && e.rate === 1 && !media[e.key].optic && (
                <Check label="Separate 1G management jack confirmed" {...bindEnd('management')} />
              )}
              <Select
                label="Port mode"
                {...bindEnd('mode')}
                options={[
                  ['unset', 'Unspecified'],
                  ['access', 'Access'],
                  ['trunk', 'Trunk'],
                  ['routed', 'Routed'],
                ]}
              />
              {['access', 'trunk'].includes(s.mode) && (
                <Field label={s.mode === 'trunk' ? 'Native VLAN' : 'Access VLAN'} {...bindEnd('vid')} />
              )}
              {s.mode === 'trunk' && (
                <Field
                  label="Allowed VLANs"
                  {...bindEnd('allowed')}
                  maxLength={160}
                  placeholder="1,10,20-30 or all"
                />
              )}
              {(e.source || s.mode === 'routed') && (
                <>
                  <Field label="Port IPv4 / prefix" {...bindEnd('address')} placeholder="Unknown" />
                  <div className="pair">
                    <Field label="MTU" {...bindEnd('mtu')} placeholder="Unknown" />
                    <Field label="Speed (Mbps)" {...bindEnd('speed')} placeholder="Unknown" />
                  </div>
                  <Check label="Administratively down" {...bindEnd('down')} />
                </>
              )}
              <Select
                label="MACsec"
                {...bindEnd('mac')}
                options={[...(e.source ? ['Unknown'] : []), 'Off', 'GCM-AES-128', 'GCM-AES-256']}
              />
              {!['Off', 'Unknown'].includes(s.mac) && (
                <Check label="Port and license verified" {...bindEnd('verified')} />
              )}
            </div>
          )
        })}
        <p>
          Media Access Control Security (MACsec) protects an Ethernet hop. Record support and cipher intent
          only. Never store keys.
        </p>
        <Links ids={['vlan', 'macsec']} />
      </Fold>
      {!media[e.key].unknown && v.service === 'data' && (!existing('oob') || !existing('sync')) && (
        <Fold icon={Cable} title="Add a parallel cable">
          {!existing('oob') && (
            <button className="secondary" onClick={() => parallel('oob')}>
              Add management Ethernet
            </button>
          )}
          {!existing('sync') && (
            <button className="secondary" onClick={() => parallel('sync')}>
              Add HA sync cable
            </button>
          )}
          <p>Creates a separate link between these devices. Check both interfaces and the physical run.</p>
        </Fold>
      )}
      {v.service === 'data' && (
        <Fold icon={Waypoints} title="BGP & transit" open={v.bgp !== 'none'}>
          <Session e={e} edit={edit} ns={ns} />
        </Fold>
      )}
    </>
  )
}
export function SitePlan({ s, edit }) {
  const [v, bind, set] = binding(s, edit, 'site'),
    { setModal } = useApp()
  return (
    <>
      <Select
        label="Site type"
        {...bind('kind')}
        options={[
          ['standard', 'Building / campus'],
          ['pop', 'ISP point of presence'],
        ]}
      />
      {v.kind === 'pop' && (
        <>
          <Field label="Local autonomous system number" {...bind('asn')} />
          <Select
            label="Split horizon review"
            value={v.fabric}
            onChange={(fabric) => set({ fabric, sh: false })}
            options={[
              ['ibgp', 'iBGP advertisements'],
              ['evpn', 'EVPN multihoming'],
              ['rip', 'RIP hub and spoke'],
            ]}
          />
          {v.fabric === 'ibgp' ? (
            <p>
              Assign routing roles to devices in this site. Mark links as internal or external BGP and
              select any reflector clients on their sessions.
            </p>
          ) : (
            <>
              {v.fabric === 'evpn' && <Field label="Ethernet segment identifier" {...bind('esi')} />}
              <Check
                label={
                  v.fabric === 'evpn'
                    ? 'Split horizon and DF election checked'
                    : 'Interface advertisement behavior verified'
                }
                {...bind('sh')}
              />
            </>
          )}
          <Links ids={[{ ibgp: 'r4456', evpn: 'r7432', rip: 'r2453' }[v.fabric]]} />
          <button className="secondary" onClick={() => setModal('failure')}>
            <HeartPulse size={15} />
            Failure drill
          </button>
        </>
      )}
      <button className="secondary" onClick={() => setModal('floor')}>
        <Map size={15} />
        Floor plan
      </button>
    </>
  )
}
