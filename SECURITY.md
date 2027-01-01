# Reporting a security issue

Use [GitHub private vulnerability reporting](https://github.com/EricJunior1/savewise-statement-importer/security/advisories/new) if a bug could expose financial data, compromise a device or silently alter exported amounts. Avoid public issues, pull requests and workflow logs for confidential details.

Include the affected version or commit, operating system, entry point (library, CLI or converter), impact and steps to reproduce with fictional records. State the expected and observed result. Never send a real statement, password, token, account identifier or customer data. Remove file paths and hidden metadata from examples. If a secret was exposed, revoke it with its issuer.

The maintainer reviews reports privately, checks the scope with synthetic fixtures and coordinates a fix and disclosure with the reporter. Keep discussion in the private report until disclosure is agreed. There is no guaranteed response time.

The current stable npm release is the supported line. Please check the [latest release](https://github.com/EricJunior1/savewise-statement-importer/releases/latest) and report older versions if you cannot verify an upgrade safely. See [maintenance and releases](MAINTENANCE.md) for how fixes ship.
