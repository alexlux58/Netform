# Netform 2 design brief

## Optimized prompt

Extend the existing offline Netform browser designer so a network engineer can drag real equipment onto a canvas, model an Internet service provider (ISP) point of presence (PoP), test a failure and plan a wired and wireless floor. Keep the current office, campus, home and blank workflows. Use fictional examples. Preserve existing designs, undo, local saving and portable exports.

For every risk, identify the affected endpoint, port, service or site. Explain the condition that triggered it, its potential impact, a practical design change and an independent way to verify the result. Separate an entered fact, a rule-based inference, and evidence that still needs to be collected. Link to official documents and identify their release scope. Treat an unlisted combination as unverified. Do not infer that two vendors are incompatible solely from their names.

1. Expand hardware, operating system and management profiles. Support current and proposed versions. Distinguish documented limits, upgrade guidance and illustrative options, with a dated local compatibility database and a repeatable source review.
2. Allow port-level virtual LAN (VLAN) access and trunk settings, allowed lists, native VLANs, Media Access Control Security (MACsec) intent, high availability (HA), Virtual Router Redundancy Protocol (VRRP) and separate state synchronization. Check peers and follow one service in both directions.
3. Offer an ISP PoP starter with upstream diversity, internal and external Border Gateway Protocol (BGP) relationships, route reflection and split horizon checks. Distinguish internal BGP advertisement rules, Ethernet VPN (EVPN) multihoming and Routing Information Protocol (RIP) hub and spoke behavior.
4. Model out-of-band management independently. Include Opengear console models, serial port assignments, management Ethernet, LTE, external 5G, shared power, racks and carriers. Show which critical devices lose recovery when one dependency fails.
5. Add scaled floor plans, access point (AP) placement, walls, survey points, wiring closets, patch panels, bends, patch leads and fixed cable measurements. Evaluate selected Wi-Fi band, width, channel, security, client load and VLAN. Make regional assumptions visible and require a physical survey for radio conclusions.
6. For ambiguous failures, offer multiple explanations based on the symptoms, identify the first observation that distinguishes them and describe a healthy request and reply. Provide editable examples and tests. Keep all work on the local plan without contacting equipment or publishing files.

## Additional ideas implemented

| Engineering question | Where to try it |
| --- | --- |
| Do both gateways or edge routers rely on the same thing? | Open **ISP PoP → Tools → Failure drill** and remove Feed A, the console server or Mobile A. Export a drill to compare with a later design. |
| What new risk does a hardware replacement introduce? | Preview the CM8116 in place of the OM1208-L. Check how losing the embedded cellular path affects recovery. |
| What can distinguish an RF problem from a missing VLAN? | In **Tools → Troubleshoot**, compare “No IP address” with “Slow or intermittent.” Check the same VLAN in **Trace path**. |
| Can I share the shape of a fault without sending a floor plan or original labels? | **Export → Review copy** substitutes labels and IPv4 addressing and removes notes and floor information. Inspect what remains before sharing. |

## Acceptance examples

- In the fictional printer case, the first excluded address appears in the tunnel check. Correcting only the host range preserves the mixed-mode warning.
- In the PoP, a chain of ordinary internal peers leaves some origins unreached. Marking the two core routers as reflectors for their adjacent edge clients clears that structural gap. Losing the core interconnect exposes a partition again.
- In Wi-Fi Office, the AP uplink permits VLAN 20 while one end of the next trunk omits it. Trace both directions. Correct that one list and verify that the missing-VLAN warning clears while RF findings stay independent.
- A 90 m permanent link plus 10 m of cords differs from a 96 m permanent link plus 4 m of cords even though both totals equal 100 m. Review the fixed route separately from total reach. See [Fluke Networks on channel and permanent-link testing](https://www.flukenetworks.com/blog/cabling-chronicles/channel-permanent-link-patch-cords-mptl-e2e-oh-my).
- The offline app, saved JSON and packaged release must pass the rule, browser and packaging checks in [README](./README.md).
