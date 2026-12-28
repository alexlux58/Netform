import { media } from './catalog.mjs'
import { ports } from './settings.mjs'
export const integer = (s, min, max) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max
export const vlan = (v) => integer(v, 1, 4094)
export function parseVlans(str) {
  const set = new Set()
  if (str.trim().toLowerCase() === 'all') str = '1-4094'
  for (const part of str.split(',')) {
    const [first, last = first, ...more] = part.trim().split('-')
    if (more.length || !vlan(first) || !vlan(last) || Number(first) > Number(last)) return null
    for (let n = +first; n <= +last; n++) set.add(n)
  }
  return set
}
export function carries(port, id) {
  if (port.mode === 'trunk') return !!parseVlans(port.allowed)?.has(+id)
  return port.mode === 'access' && +port.vid === +id
}
export function vlanIssue(e, id) {
  if (!id) return ''
  if (!vlan(id)) return 'Choose a VLAN from 1 through 4094'
  if (!media[e.key].rates && !media[e.key].unknown)
    return 'Layer 2 continuity is unknown across ' + media[e.key].name
  const ps = ports(e)
  if (
    ps.some(
      (s) => s.mode === 'unset' || (s.mode === 'trunk' && !s.allowed) || (s.mode === 'access' && !s.vid),
    )
  )
    return 'Port settings incomplete for VLAN ' + id
  if (ps.some((s) => s.mode === 'routed')) return 'Layer 3 boundary for VLAN ' + id
  if (!ps.every((s) => carries(s, id))) return 'VLAN ' + id + ' missing from the link'
  if (ps.some((s) => !s.vid)) return 'Native VLAN unconfirmed for VLAN ' + id
  if ((+ps[0].vid === +id) !== (+ps[1].vid === +id)) return 'VLAN ' + id + ' tagged on one end only'
  return ''
}
