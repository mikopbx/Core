# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| Latest release | Yes |
| Previous release | Critical security fixes only |
| Older versions | No |

We recommend always running the latest version of MikoPBX. Updates can be applied through the web interface, console, or by pulling a new Docker image.

## Reporting a Vulnerability

**Do NOT open a public GitHub issue, pull request, or discussion for security vulnerabilities.**

Please report vulnerabilities privately using one of these channels:

1. **Preferred:** [GitHub private vulnerability reporting](https://github.com/mikopbx/Core/security/advisories/new)
2. **Alternative:** email **security@mikopbx.com**

### What a Report Must Include

- The affected MikoPBX version and installation type (ISO, cloud image, Docker)
- A description of the vulnerability and its impact
- A working proof of concept or exact steps to reproduce on a default installation
- The conditions required for exploitation (network position, authentication, configuration)
- A suggested fix, if you have one

Reports without a reproducible proof of concept, including unverified output of automated scanners or AI tools, will be closed without further analysis. You are welcome to resubmit once the issue is reproduced.

## What to Expect

| Step | Target time |
|------|-------------|
| Acknowledgment of the report | 2 business days |
| Initial assessment and severity rating | 7 days |
| Fix for critical severity | Out-of-band patch release, usually within 7 days of confirmation |
| Fix for high severity | Next scheduled security patch release, usually within 30 days |
| Fix for medium and low severity | Next regular release |

Severity is rated using CVSS, taking into account how MikoPBX is typically deployed. We treat a vulnerability as critical when it can be exploited remotely without authentication through SIP, the web interface, or the REST API.

These are targets, not guarantees. If a fix needs more time, we will tell you why and agree on a new date.

## Disclosure Policy

We follow coordinated vulnerability disclosure:

- Fixes are developed privately and become public together with the release that contains them.
- After the fixed release is available, we publish a GitHub Security Advisory and request a CVE where applicable. Publication of technical details may be delayed by a few days to give users time to update.
- We ask reporters not to disclose details until the fixed release is published, or until 90 days have passed since the report, whichever comes first. If we need more time, we will ask you before the deadline.
- Reporters are credited in the advisory and release notes, unless they prefer to remain anonymous.

We do not currently run a bug bounty program.

## Scope

In scope:

- MikoPBX Core (this repository)
- Official MikoPBX modules
- The web administration interface
- The REST API
- Authentication and authorization mechanisms
- Crashes or service outages that can be triggered remotely by a single request or a small number of requests
- Vulnerabilities in bundled third-party components (for example Asterisk, PHP, Nginx) when they are exploitable in MikoPBX as shipped

Out of scope:

- Third-party modules not developed by MIKO LLC
- Vulnerabilities in upstream components that are not exploitable in MikoPBX as shipped (please report these to the respective projects)
- Volumetric denial of service (flooding, resource exhaustion by traffic volume)
- Social engineering attacks
- Issues that require an already compromised administrator account or root access
- Findings on installations that ignore the best practices below (for example, unchanged default credentials)

## Security Best Practices

When deploying MikoPBX, we recommend:

1. **Change default credentials** immediately after installation (default: `admin`/`admin`)
2. **Enable the firewall** and restrict access to management ports
3. **Enable Fail2Ban** to protect against brute-force attacks
4. **Use HTTPS** for the web interface (Let's Encrypt module available in marketplace)
5. **Keep MikoPBX updated** to the latest version
6. **Restrict SIP access** to known IP ranges when possible
7. **Use strong passwords** for all SIP extensions and web accounts
