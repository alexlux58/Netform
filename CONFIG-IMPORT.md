# Netform 3 configuration import

[Open Netform](./Netform.html) · [Import window](./examples/Import%20configs.png) · [Connection preview](./examples/Connection%20preview.png) · [Design findings](./examples/Import%20findings.png) · [Finished topology](./examples/Imported%20topology.png)

## Optimized prompt

Extend the existing offline Netform browser editor so an engineer can drop, select or paste sanitized exports from several devices and get an editable, automatically arranged topology. Preserve recognized hardware, software, interface and peer facts. Show how each proposed link was derived, where to verify it and which assumptions remain unresolved. Separate possible physical connections from routing sessions and tunnels. Support manual correction, a preview of the design review, adding a group to an existing design, new designs, undo and export.

Apply the same compatibility rules used for hand-built plans. Compare endpoint settings, releases, paths and failure dependencies. For each finding, name the affected device or link, explain the evidence and likely impact, recommend a design change and describe a way to verify the request and reply. Leave missing facts unknown. Keep processing local, store only selected design fields, and never contact equipment or apply changes. Validate a mixed-vendor branch, a print service over a VPN, partial files, ambiguous matches, data handling, recovery and earlier projects.

## Try it in a minute

1. Open **Import → Try a sample import**. On a phone, use **Project menu → Import configurations**. Alternatively select all [four fictional files](./examples/configs/) together. The sample creates **four devices, three proposed physical connections and one logical routing session**.
2. Expand **Devices** to inspect a hostname, address, hardware and release. **Imported facts** shows interfaces and peers. Correct wrong mappings before building. Device numbers count accepted records in this import. Text line numbers refer to each input block. JSON and XML have no line references.
3. Inspect **Connections**. Uncheck a proposed link to remove it from the preview. Use **Pair ports manually** for peers that have no reliable relationship in the files. Resolve competing choices before applying. Use **Review** for parsing limitations, conflicts and recommendations. The download icon beside the preview saves a [text review](./examples/Imported%20-%20Review.txt) with input notes.
4. Use **Save current design** to keep the previous canvas. Choose **New design** or **Add to current**. The latter puts a separate group on the right and preserves existing objects. It does not reconcile repeated devices across batches. Select **ISP PoP** for a point of presence with routing checks. Confirm the site’s autonomous system number and draw provider handoffs, power and independent management paths explicitly.
5. Choose **Build topology** or **Add to design**. Select a link for evidence and editable port settings. Check the original snapshots on each device after a proposed edit. Select **Connection reviewed** only after confirming the pairing. Enter the actual medium, rate and length for physical checks. Unspecified cables are excluded from cable and optics totals. The review updates as the design changes.
6. Use **Undo** in the current session to reverse an import, or restore an exported project through **Project menu → Import design**. [Imported.json](./examples/Imported.json) is a ready-made project. Use **Import** for device exports. Preview and cancel leave the open project untouched.

## Verify the mixed-vendor branch

**Virtual LAN (VLAN) 20.** In **Trace path**, follow `access-south` to `core-west` with **Trace VLAN** set to `20`. The first link allows VLAN 20. The next link connects `access-east TenGigabitEthernet1/1/1` to `core-west Ethernet3`. The access switch omits 20 and uses native VLAN 99 while the core uses 10. On the return path the same trunk is the first hop. The tagged traffic gap and the untagged mismatch are separate problems.

In the fictional design, change the access switch’s trunk list to `10,20,30` and its native VLAN to `10`. Repeat the trace both ways. Both VLAN findings should clear. In an authorized lab, confirm the effective trunk state, client MAC learning on the intended VLAN, and a reply reaching the originating client. Compare the [switch export](./examples/configs/access-east.cfg) with the [core export](./examples/configs/core-west.cfg).

**Border Gateway Protocol (BGP).** The core expects its neighbor in autonomous system (AS) 64513. The [Juniper input](./examples/configs/edge-north.set) declares AS 64512, the same AS as the core. Click the **iBGP** line and set the core’s expected remote AS to `64512` to test the intended internal session. The mismatch clears and the original input still shows `64513`. Verify the actual local AS, any override, Established state and accepted prefixes on both peers. For a service, verify a usable next hop and return route. The parallel physical connection also has a maximum transmission unit (MTU) difference. Confirm which units include frame overhead before comparing packet sizes. See [Arista BGP](https://www.arista.com/en/um-eos/eos-border-gateway-protocol-bgp) and [Junos BGP](https://www.juniper.net/documentation/us/en/software/junos/bgp/topics/topic-map/multiprotocol-bgp.html).

**Resilience.** The core-to-access link is the only drawn connection between two branches of the graph. Exclude it in **Trace path** and repeat. Check for missing bundles or parallel paths in the source before recommending another independent uplink. The result only describes the imported graph.

## Reproduce a print VPN ambiguity

Choose **Import → Try a uniFLOW VPN import**, or import [Paired VPN.json](./examples/Paired%20VPN.json) as device data. This fictional case uses explicit peer settings. It illustrates one possible cause of a print failure and makes no claim about a particular production incident.

- The MX85 uses dynamic route-based IPsec. The Check Point gateway uses policy-based IPsec. The ranges intersect. That alone cannot show whether the specific print job fits.
- Build the topology. Trace `uniFLOW` (`10.10.0.20`) to `Printer` (`10.20.0.50`) and inspect the return direction. The branch local selector `10.20.0.0/27` excludes the printer. On the request it excludes the destination. On the reply it excludes the source.
- In this example only, add `,10.20.0.50/32` to the branch’s **local** selector and repeat. The host exclusion clears. The mode warning remains a separate interoperability check. Real implementations may group or negotiate ranges differently.
- For an authorized test, identify the real application initiator, ports and translated addresses. Compare the negotiated ranges and routes. Healthy request counters increase for encryption at the sender and decryption at the receiver. For a reply, those roles reverse. The first missing increment narrows the investigation. With packets received in both directions, inspect service, identity, name resolution and printing logs. Consult [Meraki IPsec modes](https://documentation.meraki.com/SASE_and_SD-WAN/MX/Design_and_Configure/Configuration_Guides/Site-to-site_VPN/IKEv1_and_IKEv2_for_IPsec_VPN_Peers_Compared) and [Check Point VPN domains and routing](https://sc1.checkpoint.com/documents/R81.20/WebAdminGuides/EN/CP_R81.20_SitetoSiteVPN_AdminGuide/Content/Topics-VPNSG/Check-Point-VPN.htm).


## Prepare exports

Use sanitized UTF-8 text, one command-line configuration per device. For paste, put `---` on a line of its own between device blocks. File extensions are optional. A model or release may be absent from a running configuration. For command-line text you can add separate metadata lines such as `! Model: PA-440` or `# Version: R81.20` when verified. A release family is an approximation. Review the full build against vendor release notes. Unrecognized hardware stays unmapped. Revisit the mapping in **Devices** or use **Compare & swap** after building.

| Source | What Netform reads in this release |
| --- | --- |
| Cisco IOS, IOS XE and matching NX-OS syntax | Hostname, selected version and inventory lines, individual interfaces, numeric speed, IPv4, MTU, shutdown, switchport mode and VLANs, basic BGP and selected Virtual Router Redundancy Protocol (VRRP) settings. Append Cisco-style Link Layer Discovery Protocol (LLDP) or Cisco Discovery Protocol (CDP) table or detail output to the **same** file. See [CDP commands](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/cdp/command/cdp-cr-book/cdp-cr-a1.html) and [VLAN commands](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst3850/software/release/3e/vlan/command_reference/b_vlan_3e_3850_cr.pdf#page=52). |
| [Arista EOS](https://www.arista.com/en/um-eos/eos-border-gateway-protocol-bgp) and [Aruba AOS-CX](https://www.arubanetworks.com/techdocs/AOS-CX/10.06/PDF/6200/Fundamentals%206200.pdf#page=89) | Supported IOS-style lines, EOS device header and selected AOS-CX version, native, allowed and access VLAN commands. |
| [Junos](https://www.juniper.net/documentation/us/en/software/junos/bgp/topics/topic-map/multiprotocol-bgp.html) | `set` and brace syntax. Hostname, addresses, switching, named VLANs, basic groups, peer AS and selected VRRP fields. Check inherited groups, logical units and routing instances separately. |
| [FortiOS](https://docs.fortinet.com/document/fortigate/7.4.4/cli-reference/317104469/config-system-interface) and [Check Point Gaia](https://sc1.checkpoint.com/documents/R81.20/WebAdminGuides/EN/CP_R81.20_Gaia_AdminGuide/CP_R81.20_Gaia_AdminGuide.pdf#page=111) | FortiOS global, interface and basic BGP blocks. Gaia Clish hostname, interface IPv4, MTU and state. SmartConsole domains and policy require separate evidence. |
| [RouterOS export](https://help.mikrotik.com/docs/spaces/ROS/pages/328155/Configuration%20Management) | System identity, export header, basic Ethernet records and static addresses. Scripts are never executed. |
| PAN-OS [set commands](https://docs.paloaltonetworks.com/ngfw/pan-os-cli-quick-start/cli-changes/new-set-commands) or [XML hierarchy](https://docs.paloaltonetworks.com/ngfw/api/getting-started/xpath-node-selection) | A standalone device’s hostname, management IP and parent Ethernet or aggregate Layer 3 records. Confirm running software independently of the XML schema. No multiple-device templates or XML document types. |
| Meraki JSON | [Device inventory](https://developer.cisco.com/meraki/api-v1/get-network-devices/) and selected [switch port fields](https://developer.cisco.com/meraki/api-v1/get-device-switch-ports/). For combined exports, Netform's [example wrapper](./examples/configs/access-south.json) groups `device`, `switchPorts` and `lldpCdp.ports`. No API token or live Dashboard connection is needed. |

### JSON for inventory tools

Provide one device object, an array, or an object containing a `devices` array. The following is the Netform interchange format. Supply identity and interface or inventory facts. Use the [complete print sample](./examples/Paired%20VPN.json) for paired VPN records.

```json
{
  "name": "edge-west",
  "model": "MX204",
  "version": "23.4R1.9",
  "managementIp": "192.0.2.10",
  "asn": 64512,
  "interfaces": [
    {"name": "xe-0/1/0", "address": "198.51.100.0/31", "mode": "routed", "mtu": 1500, "speedMbps": 10000}
  ],
  "neighbors": [
    {"localPort": "xe-0/1/0", "device": "peer-east", "remotePort": "Ethernet1", "protocol": "lldp"}
  ],
  "bgp": [{"ip": "198.51.100.1", "remoteAs": 64513}]
}
```

- Add the named peer’s own record to resolve this link. `hostname`, `firmware` and `lanIp` are supported alternatives. A catalog `profile` key such as `print` or `printer` can represent a generic endpoint without a model. Unknown keys are ignored.
- Interface settings can include `mode` (`access`, `trunk` or `routed`), `vlan` or `nativeVlan`, `allowedVlans` such as `10,20-22`, `enabled` and `vrf`. A virtual routing and forwarding (VRF) marker suppresses subnet inference. `neighbors` may specify `lldp` or `cdp`. `bgp` accepts IPv4 peers and optional `client` for reflector intent.
- Each `vpn` entry requires `peer`, a supported `mode` (`dynamic`, `static`, `route` or `policy`), `ike` (`IKEv1` or `IKEv2` for Internet Key Exchange), a boolean `route` indicating route availability and comma-separated `local` and `remote` IPv4 prefixes. Both ends must explicitly provide these values. The importer cannot derive effective tunnel policy from a standalone firewall export. You can also add a tunnel in the editor.

## Evidence and limits

- A manual pairing takes precedence. Neighbor data ranks ahead of reciprocal descriptions. A unique pair of eligible routed interfaces on a /30 or /31 is weaker evidence. A shared LAN does not produce a mesh. A one-sided description with an identifiable device and port starts unchecked. A neighbor table may be stale, a description may be outdated, and even a small subnet can cross intermediate gear. Confirm cabling, optics and actual link state independently.
- Correlation uses names, normalized port names and IPv4 ownership within the batch. Logical BGP sessions are separate from physical paths. An incomplete pair prompts a warning. This version models one proposed physical path and one session of each kind per pair during import. Verify parallel links, bundles, multiple routing instances, peer groups, VRRP groups and inherited defaults separately. For duplicate names, give each device a unique identity and check how its neighbors refer to it.
- These are partial parsers. Unsupported syntax can be skipped. Verify every required field. Encrypted or binary backups, full IPv6 routing, address translation, policy evaluation, route selection, wireless coverage, authentication, power and physical measurements need independent inputs. The app never executes the imported configuration.
- Limits include 2 MB and 60,000 lines per input, 8 MB per selection, 300 devices and 600 links per design, 512 interfaces and 256 BGP peers per device. Split large imports by site. A saved project must fit the existing 5.9 MB guard and available browser storage. Use smaller files for parallel sites.
- Work only with approved, sanitized exports. Remove keys, credentials, hashes, certificates and irrelevant descriptions before selection. Raw files, filenames, descriptions and unknown configuration fields are excluded from the saved model. This is not a guarantee of anonymization. Hostnames, addresses, port identifiers, VLANs, peer data, selected VPN settings and versions may remain in browser storage and reports. Review copies omit the detailed snapshots and remap addresses but still reveal design information. Inspect every export before sharing. Clicking a reference opens its publisher.
- Save a separate backup before a change. The [maintenance guide](./MAINTENANCE.md) covers software rollback. All examples and automated tests use fictional data. No hardware, service, packet flow or compatibility combination is certified by these tests.

