# Maintenance and releases

SaveWise maintains one stable release line. Fixes ship when reviewed and tested. Older versions have no guaranteed backports. During 0.x development, use patches for compatible fixes and document breaking changes and migration steps in minor releases.

## Triage and review

- Follow [private reporting](SECURITY.md) for suspected vulnerabilities. Reproduce ordinary bugs with fictional data and track them in a public issue.
- Check for an existing contributor before assigning work. Review the complete diff, including CI, dependencies, generated files and any new commits. Record results using the [review checklist](.github/PULL_REQUEST_TEMPLATE.md).
- Verify amounts against independent expected values. Rejected rows must stay visible and must not silently pass export or reconciliation. Investigate failing checks before approving a merge.
- Merge through a current pull request with all required checks passing and conversations resolved. Review weekly scans, security updates and reports before the next release.

## Release checklist

1. Start a release branch from current main. Review changes since the last tag. Update package and lockfile versions, README, compatibility notes and acknowledgements.
2. Follow [the verification steps](CONTRIBUTING.md). Run tests on Node 22 and 24, rebuild the browser bundle and check the diff. Test both synthetic wallet samples and a rejected row in the browser.
3. Run `npm pack --json`. Inspect the file list and install the tarball in a clean project. Compare exported amounts, references and balances with expected values. Keep private data and credentials out of the archive.
4. Submit the release PR. After merge, verify main CI and CodeQL. Build from that exact commit, repeat package checks and record the final tarball integrity. Tag the tested commit, publish release notes and publish the verified tarball with npm account verification.
5. Deploy only the reviewed static converter files. Check the live bundle, both samples and downloads. Verify the registry version and integrity and install the release from npm before announcing availability.

## Recovery

If verification fails, pause publication and record which steps completed. Check registry status before retrying. For an affected live version, warn users, restore a known-good converter if necessary and ship a tested patch with a new version. Do not reuse a published version or move an existing tag. Explain affected exports and how to regenerate them from original statements. Coordinate security notices privately before disclosure.
