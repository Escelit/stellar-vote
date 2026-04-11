# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.x     | ✅        |

## Reporting a vulnerability

Please **do not** open a public issue for security vulnerabilities.

Instead, report them privately by emailing [solapromise11@gmail.com](mailto:solapromise11@gmail.com) or using [GitHub's private vulnerability reporting](../../security/advisories/new).

Include:

- A description of the vulnerability
- Steps to reproduce
- Potential impact
- Any suggested fix (optional)

You can expect an acknowledgement within 48 hours and a resolution timeline within 7 days depending on severity.

## Scope

Areas of particular concern:

- Private key encryption/decryption (`StellarService`)
- JWT authentication and validation
- Smart contract authorization (`require_auth` enforcement)
- SQL injection in TypeORM queries
- Sensitive data exposure in logs or API responses
