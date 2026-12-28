# Compatibility evidence and release maintenance

Netform includes a dated snapshot of compatibility data in the standalone HTML. Use this guide to review the evidence, rebuild the file and redistribute an updated copy. Reload the browser tab to see the changes. Each distributed copy keeps its original snapshot until replaced.

## What a record means

- [compatibility.json](./src/compatibility.json) holds versioned release checks, references, evidence dates and repeatable examples. Each source key resolves to a public address in [catalog.mjs](./src/catalog.mjs) or [expansion.mjs](./src/expansion.mjs). **Tools → Compatibility database** displays individual check dates, the review deadline and a downloadable rule snapshot with links.
- A vendor record describes a documented boundary or behavior. A guide records a verification procedure. The version menus contain sample releases. A menu choice alone does not confirm support, lifecycle status or upgrade eligibility.
- The example designs are fictional reproductions of rule behavior. They contain no observations from customer equipment. Keep any authorized lab evidence separate and record the exact hardware, builds, settings, expected outcome, actual observation and limitations. Do not generalize one incident into a vendor-wide ban.
- A minimum is inclusive. A ceiling uses an exclusive upper bound. A hop lists exact source and target menu choices. MX dynamic, static and policy records describe separate third-party IPsec behaviors. Terms refers to Junos selector behavior. Guide provides contextual review text. Other engineering checks live in the source modules and have their own references.

## Configuration export profiles

For hardware or release changes, check [export coverage](./CONFIG-EXPORT.md), [interface banks and vendor references](./src/device-profiles.mjs), [eligibility checks](./src/generate.mjs) and [vendor syntax](./src/render-config.mjs). Require an explicit output format or a documented hold. Verify release-specific syntax and all release transitions, including RouterOS 7.20. Keep automatic port proposals separate from confirmed assignments, never add credentials and retain the independent recovery checks. Device ZIPs must contain only the selected drafts plus review and manifest. The fictional [Configuration Lab](./examples/Configuration%20Lab.json) is the acceptance example.

## Weekly review procedure

1. Check for conflicting edits. Keep the previous verified release and a copy of the files to be edited in a dated local rollback folder outside the package list. Keep the first-release backup intact.
2. Revisit the public references for affected rules and hardware. Pay particular attention to [MX version restrictions](https://documentation.meraki.com/Platform_Management/Product_Information/Compatibility_and_Firmware/Firmware_Upgrades/Product_Firmware_Version_Restrictions), [Check Point release paths](https://sc1.checkpoint.com/documents/R82/WebAdminGuides/EN/CP_R82_RN/Content/Topics-RN/Supported-Upgrade-Paths.htm), and the [Opengear OM1200](https://resources.opengear.com/om/datasheets/om1200/), [OM2200](https://resources.opengear.com/om/datasheets/om2200/) and [CM8100](https://resources.opengear.com/cm/datasheets/cm8100/) families. Follow official release notes and errata. Date only the records actually checked. Keep uncertain limits for manual review, identify the uncertainty and avoid releasing an unverified change.
3. Preserve old model identifiers and version choices so saved projects can reopen. Update tests at the version immediately below and at a changed boundary. Add a regression for affected upgrades or replacements. Record the source URL, model scope and change below. Increment the revision and update the review dates when a new snapshot is verified.
4. Run the following from the project folder on macOS with dependencies installed. Work on a staged copy if there are local changes. The browser tests run offline in temporary Chrome profiles. The server check uses an ephemeral loopback port. The example commands regenerate only the named fictional samples.

```sh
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

5. Compare the expected warnings and exported examples with the updated rules. Confirm the portable archive passes the built-in integrity check. Preserve or restore the previous verified release if tests fail, documentation is unavailable, or a user edit conflicts. Report evidence gaps and the last known good revision. Never inspect private browser storage or user projects, contact managed devices, deploy changes or distribute the archive as part of routine maintenance.

## Changelog

### 2026-12-27 · 2026.12.27.1

First versioned snapshot with 15 records. Includes selected MX, MR and MS limits, MX tunnel modes, Check Point and PAN-OS upgrade examples, Junos selectors, FortiOS and three Opengear family guides. Added review examples for printer selectors, cellular console replacement and a missing VLAN. [Catalog validation](./catalog-check.mjs) checks data and references at build time. It does not fetch or validate the contents of external websites.
