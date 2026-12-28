import { devices, media, catalogLinks } from './catalog.mjs'
import { siteAt } from './model.mjs'
import { ends } from './expansion.mjs'
import { config } from './settings.mjs'
import { dist, pin, radius, isAP, sample, cableLength } from './geometry.mjs'
import { vlanIssue } from './vlan.mjs'
const five = [
  36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157,
  161, 165,
]
export const channels = (band) => [
  'auto',
  ...(band === '2.4'
    ? Array.from({ length: 13 }, (_, i) => 1 + i)
    : band === '5'
      ? five
      : Array.from({ length: 59 }, (_, i) => 1 + i * 4)
  ).map(String),
]
function block(c) {
  if (c.channel === 'auto') return []
  if (c.band === '2.4') return [+c.channel]
  const count = +c.width / 20,
    base = c.band === '6' ? 1 : c.channel >= 149 ? 149 : c.channel >= 100 ? 100 : 36
  const start = base + Math.floor((+c.channel - base) / (count * 4)) * count * 4
  return Array.from({ length: count }, (_, i) => start + 4 * i)
}
const overlap = (a, b) =>
  a.band === b.band &&
  block(a).some((ch) =>
    block(b).some((other) => (a.band === '2.4' ? Math.abs(ch - other) < 5 : ch === other)),
  )
export function wirelessReview(p, note) {
  const radios = p.nodes.filter((n) => isAP(n) && n.plan?.radio)
  for (const [i, n] of radios.entries()) {
    const c = config(n),
      d = devices[n.type],
      s = siteAt(p, n),
      f = s?.floor
    const warn = (t, info, advice, refs = ['channels', 'air'], level = 'warning') =>
      note(n, 'Wi-Fi', t, n.name + ' · ' + info, advice, refs, level)
    if (c.region === 'unset')
      warn(
        'Confirm regulatory domain',
        'Country plan is unset.',
        'Verify allowed channels, power, indoor or outdoor class and client support for the actual location.',
      )
    if (!channels(c.band).includes(c.channel) || (c.region === 'US' && c.band === '2.4' && +c.channel > 11))
      warn(
        'Channel outside plan',
        'Review channel ' + c.channel + ' on ' + c.band + ' GHz.',
        'Use the approved regulatory-domain channel list for this radio.',
        ['channels'],
        'error',
      )
    if (
      c.band === '2.4' &&
      (c.width !== '20' || (c.region === 'US' && !['1', '6', '11', 'auto'].includes(c.channel)))
    )
      warn(
        'Review 2.4 GHz reuse',
        'Wide or overlapping channels reduce available airtime.',
        'Use 20 MHz and plan 1, 6 and 11 in the US. Survey neighboring cells and adjust transmit power.',
      )
    if (c.band === '5' && block(c).some((ch) => ch >= 52 && ch <= 144))
      warn(
        'Check DFS readiness',
        'This block includes channels commonly subject to radar detection.',
        'Confirm regional Dynamic Frequency Selection requirements and client support. Plan alternate channels and check radar event history.',
        ['dfs'],
      )
    if (c.band !== '2.4' && block(c).some((ch) => !channels(c.band).includes(String(ch))))
      warn(
        'Review channel width',
        'The bonded block extends beyond this sample plan.',
        'Choose a narrower width and verify the channel block on the controller.',
      )
    if (c.band === '6') {
      if (!d.six)
        warn(
          '6 GHz radio unavailable',
          'This profile has no modeled 6 GHz radio.',
          'Choose a Wi-Fi 6E or 7 model with a 6 GHz radio or change bands.',
          catalogLinks(n.type),
          'error',
        )
      if (!['WPA3', 'OWE'].includes(c.security) || !c.pmf)
        warn(
          '6 GHz security mismatch',
          'The selected security or management frame protection is incompatible.',
          'Use WPA3 for authenticated access or Enhanced Open (OWE) for unauthenticated access. Require protected management frames.',
          ['air6', 'owe'],
          'error',
        )
      if (c.mount === 'outdoor')
        warn(
          'Check outdoor authorization',
          'Power class and location rules vary.',
          'Verify regional outdoor authorization, hardware rating and any automated frequency coordination requirements.',
          ['air6'],
        )
    }
    if (c.security === 'Open')
      warn(
        'Unencrypted wireless access',
        'An open wireless network has been selected.',
        'Review Enhanced Open, guest isolation and separation from management traffic.',
        ['owe'],
      )
    if (+c.clients > +c.capacity || !(+c.capacity > 0) || !(+c.clients >= 0))
      warn(
        'Check airtime budget',
        c.clients + ' clients for a planning target of ' + c.capacity + '.',
        'Measure concurrent clients, traffic demand, retry rates and airtime at peak load. This target is user-defined.',
      )
    if (radius(n) < 0.1 || !Number.isFinite(+c.radius) || +c.radius > 500)
      warn(
        'Invalid survey radius',
        'Enter a planning radius from 0.1 to 500 m.',
        'Use an on-site measurement for this radio and client population.',
      )
    if (!c.survey)
      warn(
        'Site survey pending',
        'The installation still needs an on-site check.',
        'Verify mounting orientation, obstruction loss, signal-to-noise ratio, retries, capacity and roaming with representative clients.',
        ['wifiPlan', 'air'],
      )
    if (c.ssidVlan)
      for (const e of p.edges.filter((e) => ends(e, n.id) && media[e.key].rates)) {
        const issue = vlanIssue(e, c.ssidVlan)
        if (issue)
          warn(
            'SSID VLAN at risk',
            issue + '.',
            'Check the AP tagging policy, switch port and upstream allowed list for this service.',
            ['vlan'],
          )
      }
    if (f && pin(f, n.id))
      for (const m of radios.slice(0, i)) {
        if (siteAt(p, m)?.id !== s.id || !pin(f, m.id)) continue
        if (dist(f, pin(f, n.id), pin(f, m.id)) < radius(n) + radius(m) && overlap(c, config(m)))
          warn(
            'Potential channel overlap',
            'The planned cells of ' + n.name + ' and ' + m.name + ' share spectrum.',
            'Compare the entire channel blocks. Stagger channels, narrow the width or adjust placement after surveying airtime.',
          )
      }
  }
  for (const s of p.sites.filter((s) => s.floor)) {
    const f = s.floor,
      ns = p.nodes.filter((n) => siteAt(p, n)?.id === s.id)
    for (const ap of ns.filter((n) => isAP(n) && pin(f, n.id) && !n.plan?.radio))
      note(
        ap,
        'Wi-Fi',
        'Radio plan missing',
        ap.name + ' is placed without a radio plan.',
        'Enable Plan a radio before estimating coverage or checking channel reuse.',
        ['wifiPlan'],
      )
    const outcomes = f.samples.map((pt) => sample(f, ns, pt))
    if (outcomes.some((r) => r !== 'near'))
      note(
        s,
        'Wi-Fi',
        'Survey points need attention',
        outcomes.filter((r) => r === 'gap').length +
          ' outside all planned radii and ' +
          outcomes.filter((r) => r === 'wall').length +
          ' behind walls.',
        'Open Floor plan and inspect the marked points. Reposition radios or add capacity, then validate on site. A radius is not a signal prediction.',
        ['wifiPlan'],
      )
    for (const e of p.edges.filter((e) => media[e.key].rates && f.paths.some((t) => t.id === e.id))) {
      const sizes = cableLength(f, e)
      if (!sizes || ![e.a, e.b].every((id) => ns.some((n) => n.id === id))) {
        note(
          e,
          'Cabling',
          'Floor measurement incomplete',
          'An endpoint moved off this floor or an allowance is invalid.',
          'Place both ends on the same floor and check the cable route.',
        )
        continue
      }
      const { total: length, fixed, patch } = sizes
      if (!media[e.key].optic && (fixed > 90 || patch > 10))
        note(
          e,
          'Cabling',
          'Check permanent link and patch leads',
          fixed + ' m fixed and ' + patch + ' m of patch leads.',
          'For conventional structured copper, plan up to 90 m fixed and 10 m of cords. Check gauge, temperature, application and channel certification.',
          ['permanent'],
        )
      if (Math.abs(e.length - length) > 0.09)
        note(
          e,
          'Cabling',
          'Floor measurement changed',
          'Plan estimate ' + length + ' m versus ' + e.length + ' m entered.',
          'Check bends and vertical allowance in Floor plan before applying the new length.',
        )
    }
  }
}
