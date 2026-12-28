# Netform 4

Download [Netform.html](./Netform.html) with GitHub’s **Download raw file** button, then open the saved file in a modern browser. The file contains the application, artwork, icons and font. It needs no installer, login or live device access. The right panel updates when you change the design. Click a finding to see its cause, suggested changes and relevant documentation.

[Office preview](./examples/Office.png) · [Example topology](./examples/Office.svg) · [Editable sample](./examples/Office.json) · [Parts list](./examples/Office%20-%20Inventory.csv) · [Review with trace](./examples/Office%20-%20Review.txt)

[ISP PoP preview](./examples/PoP.png) · [Failure drill](./examples/Failure%20drill.png) · [Scaled floor](./examples/Floor%20plan.png) · [Optimized brief](./DESIGN-BRIEF.md) · [Compatibility maintenance](./MAINTENANCE.md)

## Generate device configurations

Choose **Templates → Configuration Lab**, then **Export → Device configurations**. For an existing design, use that export directly or select a device and choose **Generate configuration**. Save a copy of an open design before switching templates.

Use **Settings** to verify ports, VLANs, routed addresses, hardware releases and hostnames. Switch between **Current OS** and **Target OS**. On the lab’s edge-west router, **Target OS → Changes** shows the BGP syntax difference. **Review** explains holds, omissions and how to verify each device. Download one draft or select a group for a ZIP with a manifest and review. Edits persist in the design. No commands run on equipment.

[Optimized prompt, format coverage and verification](./CONFIG-EXPORT.md) · [Configuration preview](./examples/Device%20configurations.png) · [Release comparison](./examples/Configuration%20changes.png) · [Six-device lab](./examples/Configuration%20Lab.json) · [Generated configuration ZIP](./examples/Configuration%20Lab.zip)

## Import existing configurations

Open **Import → Try a sample import → Review → Build topology** for a four-device exercise. Also try **Import → Try a uniFLOW VPN import** to follow a specific server and printer across a Meraki and Check Point tunnel. On narrow screens, use **Project menu → Import configurations**.

Use fictional designs for public demos. When working offline with authorized, sanitized device exports, drop the files or paste text separated by a line containing `---`. Review the recognized equipment, versions and proposed connections. Save a copy of the current design before replacing it, or append a separate group. File analysis runs in the browser. The saved design retains sensitive interface, addressing and peer details. Keep exports private. **Import design** reopens saved Netform projects.

[Optimized import prompt, formats and verification steps](./CONFIG-IMPORT.md) · [Choose connections](./examples/Connection%20preview.png) · [Imported topology](./examples/Imported%20topology.png) · [Findings](./examples/Imported%20-%20Review.txt) · [Editable import](./examples/Imported.json)

## Try the planning designs

### Test an ISP point of presence

Choose **Templates → ISP PoP**. The fictional Metro PoP has two upstream providers, two Juniper edge routers, an Arista gateway pair and an Opengear OM1208-L. Four warnings are intentional. [Open the editable example](./examples/PoP.json) or [read its design review](./examples/PoP%20-%20Review.txt).

1. **Trace an advertisement.** From MX204 West, an internal Border Gateway Protocol (iBGP) route reaches Arista West. An ordinary internal peer does not pass that learned route to the next ordinary peer. Select each vertical MX204-to-Arista link and change **BGP relationship** so the Arista reflects for its adjacent MX204. Leave the two cores as peers. The propagation warning clears. Lose the inter-core link in **Tools → Failure drill** to see the new partition. Check the actual session, received prefix, selected route, advertised route, import policy and next hop in sequence, then trace a reply. See [RFC 4456 on route reflection](https://www.rfc-editor.org/rfc/rfc4456.html).
2. **Separate the gateway pair.** Under **Tools → Failure drill**, choose **Power · Feed A**. Both Virtual Router Redundancy Protocol (VRRP) members lose power. Close the drill and give Arista East a different power domain in **Power & management**. Repeat the drill. Verify one active gateway, advertisements reaching its peer, the virtual MAC location and client replies after failover. A surviving member alone cannot establish service health. See [RFC 9568](https://www.rfc-editor.org/rfc/rfc9568.html).
3. **Recover with production offline.** Both edges have serial consoles through the same Opengear unit and cellular service. Simulate **Carrier · Mobile A**, then the console server itself. Both edge routers lose recovery in this design. [Read the carrier drill](./examples/PoP%20-%20Mobile%20failure.txt). Try a separate management Ethernet exit or another independently powered console server and carrier. Verify console output and return keystrokes through the approved access path, including authentication and name resolution. Production tracing excludes management, synchronization and logical peering links.
4. **Verify link security.** The inter-core cable requests Media Access Control Security (MACsec). Confirm support for the specific ports, line card, speed, software and licenses. Verify matching cipher intent, MACsec Key Agreement sessions, protected and validated counters, frame size and expected fail-closed behavior. Store no keys. The confirmation checkboxes record an engineer’s decision.
5. **Compare a replacement.** Select the Opengear and preview the CM8116. The direct LTE link is flagged. A separate LTE or 5G router can connect over a dedicated Ethernet management path. Verify modem bands, provisioning, antenna location, data allowances, independence and recovery after a production outage. See the [OM1200](https://resources.opengear.com/om/datasheets/om1200/), [OM2200](https://resources.opengear.com/om/datasheets/om2200/) and [CM8100](https://resources.opengear.com/cm/datasheets/cm8100/) specifications.

For a custom PoP, draw a site with **S**, select the site, choose **ISP point of presence** and assign the local autonomous system number. Set routing roles on devices. Use physical links or a separate **Cables → iBGP** session for each internal relationship. Select **External BGP · transit** on provider handoffs and name the carriers. A role label alone never creates a session. The site menu also offers separate reviews for [Ethernet VPN multihoming](https://www.rfc-editor.org/rfc/rfc7432.html) and [Routing Information Protocol split horizon](https://www.rfc-editor.org/rfc/rfc2453.html). Those two reviews use entered intent and verification steps.

### Trace a Wi-Fi client and measure its cable

Choose **Templates → Wi-Fi Office**. [Open the editable example](./examples/Wi-Fi%20Office.json) or [view the floor drawing](./examples/Floor%20plan.svg).

1. In **Trace path**, select AP East and Meraki MX85, then enter **20** in **Trace VLAN**. The AP-to-switch trunk allows the virtual LAN (VLAN). One end of the switch-to-gateway link omits it. Compare **Forward** and **Return**. For this example, change the second allowed list on that cable from `1,30` to `1,20`. Check that the warning clears. In a lab, follow an address request from the client to the server or relay and an offer back to the same client.
2. Open **Tools → Floor plan**. Supply width and depth in meters. An optional cropped PNG or JPEG up to 700 KB should match the entered dimensions. Each site has its own floor. Drag pins, select a device and click its location, or add an AP. Use **Wall** and **Survey point** to mark obstacles and client locations. Saving commits the draft. Closing discards it.
3. Select an access point (AP) and enable **Plan a radio**. Configure a representative band, channel, width, regulatory plan, security, mounting, VLAN, client target and planning radius. The example starts with two overlapping channel blocks. Change AP East to another approved block and recheck. **Tools → Wi-Fi design rules** explains 2.4, 5 and 6 GHz choices. The circles use your radius. No physical attenuation, channel allocation or measured signal strength is inferred. Confirm regional restrictions, power, obstructions, retries, roaming and airtime with real clients. See [Meraki channel planning](https://documentation.meraki.com/Wireless/Design_and_Configure/Architecture_and_Best_Practices/Channel_Planning_Best_Practices) and [Cisco high-density design](https://www.cisco.com/c/en/us/td/docs/wireless/controller/technotes/8-7/b_wireless_high_client_density_design_guide.html).
4. **Closet / panel** creates named physical waypoints. Place both ends of an existing cable at the fixed terminations. Choose **Cable route**, select the cable and click bends or markers in order from the first endpoint. Enter vertical drops and slack separately from the total cords at both ends. **Apply length to cable** transfers the estimate. Moving a marker or rescaling the plan flags changed routes until reapplied. For conventional structured copper, check the 90 m permanent link and 100 m channel separately. Gauge, temperature and the application can further limit reach. See [Fluke Networks](https://www.flukenetworks.com/blog/cabling-chronicles/channel-permanent-link-patch-cords-mptl-e2e-oh-my).

**Tools → Troubleshoot** has branching cases for missing routes, IPsec, gateway failover, wireless service, lost console access and protected links. Choose an observation to see a possible cause, evidence to compare, a verification step and findings drawn from the current design.

## Trace the original printer example

1. **Trace a print job.** In **Templates → Office & Branch**, choose **Trace path**. Follow the uniFLOW server, Catalyst, Meraki MX85, Check Point 6200, Aruba switch and printer. The tunnel uses Internet Key Exchange version 2 (IKEv2). In this fictional example, the branch firewall’s local traffic selector covers 10.20.0.0 through 10.20.0.31. The printer at 10.20.0.50 falls outside it. Select **Return** to see the reverse checks.
2. **Test a narrow change.** Select the IPsec hop and find the Check Point **Local selector**. In this example only, enter `10.20.0.0/27, 10.20.0.50/32`, press Enter and trace again. The host exclusion clears. The mode warning remains because the peers use different methods. Select **Export → Design review** while the trace is open to save both directions.
3. **Check the cable separately.** The red 118 m access-point run is outside the printer path. Click the red link. This plan needs a shorter copper channel or an intermediate switch with power for the access point. Change the length only if your planned physical route changes. Moving topology icons leaves the cable length unchanged. Use the floor editor to update measured runs.
4. **Try a hardware swap.** Select the MX85 and choose **Compare & swap → Cisco Meraki · MX64**. The existing dynamic route-based tunnel is incompatible with the example replacement firmware. Cancel to keep the original. Alternatively, preview a target release in the device inspector.
5. **Compare fiber.** Load **School Campus**. Select the 355 m OM3 run. The proposed OM4 change preserves 10 Gbps and the run length. Confirm matching optics and loss budget. Under **Trace path**, simulate losing the uplink to check whether another drawn path exists.

The example addresses, tunnel modes, firmware and cable lengths are illustrative. They do not establish the cause of an actual incident.

## Build a design

- Click **Templates** for office, school, home, ISP PoP, Wi-Fi Office, Configuration Lab or a blank canvas. Click the project title to rename it, start a new design or import JSON.
- Click a library item to place it, or drag it into position. Search by vendor, model, software family or category. Add a site with **S** and drag its border area into place. Drag the header to move the site with its contents and resize from the lower-right corner. Use **N** for a note.
- Choose **Cables**, select a standard, then click two devices. You can also drag from the + handle, or drop a cable onto an existing physical link to replace it. Select a link to edit its speed and total length in meters. IPsec links require two VPN-capable endpoints.
- Use the category filter to reach routers, console servers, out-of-band equipment, APs, servers and other devices. **Cables** includes serial console links, cellular connections and logical iBGP sessions.
- Under **Ports, VLANs & MACsec**, configure each end separately. Use VLAN IDs 1–4094 and comma-separated ranges such as `1,20,40-45`. Use **Add a parallel cable** on a data link for separate management Ethernet or HA synchronization. A user-confirmed separate 1G management jack is counted outside the modeled production port bank.
- Under **Routing & high availability**, give peers the same group name in the same site. Choose VRRP, active/standby or active/active. Model the virtual address, VLAN, virtual router identifier and priorities for VRRP. For a cluster, draw a synchronization link and verify platform-specific state transfer. Under **Power & management**, use consistent power, rack and carrier names across devices that could fail together.
- Device properties include an IPv4 address, available hardware and power, current and planned software where applicable, and connected links. Click a connection to edit its settings. Selecting a target previews the release. **Use target in design** changes the modeled version only.
- Drag the background to pan, scroll to zoom and press **F** to fit the drawing. Press **?** for shortcuts. On a narrow screen, open either side panel with its top corner button. Tap a device in the library to place it. Use two fingers to zoom.
- Undo and redo work during the current session. Choosing a template or importing a valid project replaces the open design and can be undone before reloading.

## Keeping your work

Netform keeps one current design in browser storage. Storage may be restricted or cleared, particularly for local files and private browsing. Opening a different copy, browser or local URL can create a separate workspace. **Export → Editable design** saves a portable JSON checkpoint. Export before switching projects, moving the file or closing a private session.

| Export | Intended use |
| --- | --- |
| Device configurations | Download a per-device draft or selected batch ZIP. Native command fragments, Dashboard request plans and controller worksheets are labeled separately. |
| JSON | Restore the layout, addresses, settings, sites and notes using the project menu |
| Review copy | Export a separate JSON with replacement labels and remapped IPv4 prefixes. It omits notes and floor information. Inspect the remaining topology, versions, link properties and VLANs before sharing. Use the remapped addresses only for illustration. |
| SVG | Scale the diagram in a browser or document. Floor plan has a separate SVG export which may include the imported background. |
| Failure drill | Save the selected outage and modeled impact as text from the drill dialog |
| CSV | Count devices and optics and total the cable runs by medium and speed |
| TXT | Review findings, equipment and proposed changes with source links. Open Trace path first to include its forward and return results |

Files and browser storage can include sensitive network details. Keep them private and leave credentials out of labels and notes. The app runs locally and sends no telemetry. Opening a source link visits its publisher.

## What the checks mean

The built-in catalog includes 32 vendor-specific profiles across 11 vendor labels and 24 generic building blocks. It includes 10 Opengear variants, 12 server roles and 84 distinct software and version pairs. Small vector illustrations identify device families. Base port counts and power reservations are planning assumptions for the profile shown. Consult the device panel for included ports, exclusions and SKU details. The cable list covers Cat 5e, Cat 6, Cat 6A, OM2, OM3, OM4 and OS2 with selected Ethernet applications through 100GBASE-LR4. The in-app **Standards guide** links the references.

- A pass applies to one modeled condition, such as reach or interface speed. A warning asks for review. An error identifies a conflict in the plan. The counts reflect individual checks.
- Firmware choices are selected release families and examples. Specific rules cover MX hardware boundaries, MX tunnel mode support, Junos traffic selector terms, a Check Point R82 migration and selected PAN-OS jumps. Other upgrades include planning advice. Validate exact maintenance releases, support status, licenses and migration hops with the vendor.
- The trace follows the fewest drawn connections in each direction. It checks the entered address ranges, route flags and selected link properties. Endpoints, wireless access points and the Internet icon do not relay private flows. Each pair supports one data cable, one management cable, one synchronization cable and one of each logical or serial connection kind. A tunnel abstracts the wide area network. The trace checks the chosen path and does not compute a best forwarding path based on a VLAN or policy.
- This is an offline design review. It does not contact devices or model actual routing tables, spanning tree, firewall state, address translation, wireless propagation, application protocols or physical certification. VLAN results cover the declared link endpoints. The iBGP graph excludes imported sessions with incomplete or conflicting peer AS data. It otherwise assumes established sessions and valid next hops and omits best-path selection, filtering and cluster-loop checks. Real port assignments, switch power supplies, optic coding, installed losses, cooling and patch lengths need field verification.
- For IPsec, identify the actual application initiator, service ports and translated addresses. Compare the installed security associations and traffic selectors on both peers. Verify sender encryption and receiver decryption counters increase for the request, then reverse the test for replies. If the packets arrive but printing fails, inspect name resolution, the print service, identity dependencies and application logs.
- Before a production upgrade, validate on a spare or lab device, save a restorable configuration, preserve independent management access and agree on rollback criteria. Test management, routes, tunnel rekey and the real application in both directions afterward.

### Reference highlights

See **Standards guide → Sources**, [catalog.mjs](./src/catalog.mjs) and [expansion.mjs](./src/expansion.mjs). **Tools → Compatibility database** lists dated rules and upgrade guides. The [maintenance procedure](./MAINTENANCE.md) explains weekly local source reviews, updates, and rollback.

- [Meraki IPsec and firmware matrix](https://documentation.meraki.com/SASE_and_SD-WAN/MX/Design_and_Configure/Configuration_Guides/Site-to-site_VPN/IKEv1_and_IKEv2_for_IPsec_VPN_Peers_Compared) and [hardware firmware limits](https://documentation.meraki.com/Platform_Management/Product_Information/Compatibility_and_Firmware/Firmware_Upgrades/Product_Firmware_Version_Restrictions)
- [Check Point VPN domains and routes](https://sc1.checkpoint.com/documents/R81.20/WebAdminGuides/EN/CP_R81.20_SitetoSiteVPN_AdminGuide/Content/Topics-VPNSG/Check-Point-VPN.htm) and [R82 upgrade paths](https://sc1.checkpoint.com/documents/R82/WebAdminGuides/EN/CP_R82_RN/Content/Topics-RN/Supported-Upgrade-Paths.htm)
- [Juniper traffic selectors](https://www.juniper.net/documentation/us/en/software/junos/vpn-ipsec/topics/topic-map/security-traffic-selectors-in-route-based-vpns.html), [PAN-OS upgrade planning](https://docs.paloaltonetworks.com/pan-os/11-1/pan-os-upgrade/upgrade-pan-os/upgrade-the-firewall-pan-os/determine-the-upgrade-path) and [Fortinet Upgrade Path Tool](https://docs.fortinet.com/upgrade-tool/fortigate)
- [Fluke Networks on Category 6 qualification](https://www.flukenetworks.com/knowledge-base/applicationstandards-articles-copper/10gbase-t-field-testing-requirements), [Cisco optical reach](https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/transceiver-modules/data_sheet_c78-455693.html) and [PoE power classes](https://www.cisco.com/c/en/us/support/docs/switches/catalyst-9300-series-switches/220318-verify-differences-between-poe-802-3at-8.html)

## Developer notes

The standalone HTML is generated. Edit [src](./src) and rebuild. Use Node.js 22.12 or newer with npm. Packaging also uses Python 3.9 or newer. The browser tests use a temporary Google Chrome profile with networking disabled. Source inspection and testing require no access to the network being designed.

```sh
npm ci
npm run catalog:check
npm test
npm run build
npm run test:server
npm run test:browser
npm run test:import
npm run test:config
npm run test:planning
npm run examples
npm run package
```

Optional local preview with `npm start` serves [127.0.0.1:4185](http://127.0.0.1:4185/) on loopback. Stop it with Control-C. The standalone HTML needs no server. The examples command regenerates the fictional office samples and writes inspection screenshots to a temporary folder. The planning browser tests generate the ISP and Wi-Fi samples. The import browser tests generate the fictional device exports and import screenshots. The configuration browser tests regenerate the lab design, screenshots and device ZIP. The package command includes only the listed source, docs and fictional examples and verifies archive contents before replacement.

The core model is in [model.mjs](./src/model.mjs), the rules and path evaluator in [engine.mjs](./src/engine.mjs), and replacement comparisons in [compare.mjs](./src/compare.mjs). Add a new vendor with primary references, exact model assumptions and boundary tests. Local projects are limited to 300 devices, 600 links, 60 sites, 100 notes and 6 MB per import. A safety margin limits saved designs to 5.9 MB and floor drafts to 5.4 MB. A browser may impose a smaller storage quota. Third-party licenses for the bundled font, icons and runtime are included in the HTML.

The network and recovery logic lives in [network.mjs](./src/network.mjs), VLAN rules in [vlan.mjs](./src/vlan.mjs), floor measurements in [geometry.mjs](./src/geometry.mjs) and radio checks in [wireless.mjs](./src/wireless.mjs). The [original planning brief](./DESIGN-BRIEF.md) and [import brief](./CONFIG-IMPORT.md) collect the requirements and acceptance examples. Import parsing lives in [config-read.mjs](./src/config-read.mjs), correlation in [reconstruct.mjs](./src/reconstruct.mjs), saved evidence validation in [source.mjs](./src/source.mjs) and additional checks in [import-review.mjs](./src/import-review.mjs).
