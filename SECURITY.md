# Security & Accounting Integrity Policy

## Supported Versions

Security and ledger-integrity fixes are actively maintained on the latest minor release line:

| Version | Supported |
| --- | --- |
| `1.2.x` | Yes |
| `< 1.2.0` | Upgrade to `1.2.x` |

## Scope of Security & Integrity Reports

Because `incentive-ledger` is an accounting and incentive-governance boundary kernel, we treat the following classes of issues as high-priority security/integrity vulnerabilities:

1. **Conservation & Accounting Bypass**: Any sequence of events, partial refunds, expirations, or freezes that produces negative balances, unrecorded `clawback_deficit`, or non-zero drift without failing `verify_reconciliation()`.
2. **Float / Precision Injection**: Any path where `float` or unquantized rounding slips past `require_int_minor()` / `to_cents()`.
3. **Boundary & Authorization Bypass**:
   - Probabilistic `NumberCategory.MEASUREMENT` values mutating S-grade ledgers without raising `LedgerBoundaryViolationError`.
   - Agent/CLI proposals bypassing four-eyes approval (`approver_id == proposer_id` or mutating state while `PENDING_APPROVAL`).
4. **Cross-Site Scripting (XSS) in `docs/index.html`**: Any unescaped user/event field rendered into the TypeScript UI (`ILUI.esc(...)` is mandatory for dynamic strings).

## Reporting a Vulnerability

**Please do not open a public GitHub issue for undisclosed security or accounting-bypass vulnerabilities.**

- Open a private vulnerability report via GitHub Security Advisories:  
  `https://github.com/Liyuk/incentive-ledger/security/advisories/new`
- Include:
  1. Minimal reproduction script (`PYTHONPATH=src python3 ...`) or `InboundEvent` JSON payload with `occurred_at`, `received_at`, and `decided_at`.
  2. Output of `kernel.verify_reconciliation().to_dict()`.
  3. Expected vs. actual ledger state or authorization behavior.

We will acknowledge reports within 72 hours and coordinate a fix + regression test before public disclosure.
