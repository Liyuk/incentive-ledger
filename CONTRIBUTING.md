# Contributing to `incentive-ledger`

Thank you for contributing to `incentive-ledger`! This repository is both an **embeddable zero-dependency Python >= 3.12 double-entry kernel** and an **interactive MECE 4-layer accounting whitepaper** compiled into `docs/index.html`.

## Core Engineering Invariants

Before opening a pull request, read [`AGENTS.md`](./AGENTS.md) and verify your change respects all five boundaries:

1. **Zero Python Runtime Dependencies (`pyproject.toml` `dependencies = []`)**: The core Python kernel (`src/incentive_ledger/`) uses Python >= 3.12 standard library modules only.
2. **Integer Minor Units & Exact `Decimal` Only**: Never introduce Python `float` arithmetic into `CashSettlementFact`, `EntitlementLedger`, `BudgetLedger`, `PriceSnapshotLedger`, or clawback calculations (`TypeError` is enforced on `float`).
3. **Four-Ledger MECE Separation & `$0.00` Conservation**:
   - `CashFactStore` is read-only external settlement truth.
   - `EntitlementLedger` tracks FIFO expirable lots.
   - `BudgetLedger` tracks `allocated`, `committed_outstanding`, `spent_realized`, `frozen`, and `returned`.
   - `PriceSnapshotLedger` pins `rule_version` and `exclusivity_group`.
   - `verify_reconciliation()` must pass all 5 invariants with `drift_cents == 0`.
4. **Tri-Timestamp Discipline & Measurement Isolation**: Keep `occurred_at`, `received_at`, and `decided_at` distinct; never allow `NumberCategory.MEASUREMENT` outputs to mutate S-grade ledgers.
5. **Zero External CDN in `docs/index.html`**: The compiled browser whitepaper in `web/` -> `docs/index.html` must remain completely self-contained (no external script, CSS, or font CDNs) and maintain full `中文 / EN` bilingual parity.

## Local Development & Verification

```bash
# 1. Run Python unit & integration tests (no setuptools/pip install required)
PYTHONPATH=src python3 -m unittest discover -s tests -v

# 2. Run deterministic 6-campaign simulation & hard $0.00 conservation check
PYTHONPATH=src python3 -m incentive_ledger demo
PYTHONPATH=src python3 -m incentive_ledger verify

# 3. Typecheck strict TypeScript & rebuild standalone docs/index.html
npm ci
npm run typecheck
npm run build:demo
```

If you modify ledger mechanics in `src/incentive_ledger/`, update the TypeScript browser mirror in `web/src/engine.ts`, rebuild `docs/index.html`, and verify both `unittest` and headless browser checks pass with zero console or page errors.

## Pull Request Checklist

- [ ] `PYTHONPATH=src python3 -m unittest discover -s tests -v` passes
- [ ] `PYTHONPATH=src python3 -m incentive_ledger verify` reports `passed: true` and `drift_cents: 0`
- [ ] `npm run typecheck` and `npm run build:demo` succeed with clean diffs
- [ ] New ledger rules or bug fixes include regression tests in `tests/`
- [ ] Any UI changes preserve EN/ZH bilingual parity and Swiss archival ledger readability
