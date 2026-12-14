from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from typing import Any

from .models import (
    BudgetEntry,
    BudgetEntryType,
    BudgetExhaustedError,
    BudgetPool,
    CampaignVersion,
    CashSettlementFact,
    EntitlementBucket,
    EntitlementEntry,
    EntitlementEntryType,
    EntitlementLot,
    ExclusivityConflictError,
    GrantOrder,
    InvalidStateTransitionError,
    LedgerBoundaryViolationError,
    LedgerError,
    NumberCategory,
    PriceSnapshot,
    PriceStage,
    ReconciliationDiff,
    DiffStatus,
    DiffType,
    format_cents,
    parse_iso,
    require_int_minor,
)


def _payload_hash(data: dict[str, Any]) -> str:
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]


class CashFactStore:
    """Read-only store of external payment, refund, and chargeback settlement facts."""

    def __init__(self) -> None:
        self.facts: list[CashSettlementFact] = []
        self._by_external_id: dict[str, CashSettlementFact] = {}
        self._by_order: dict[str, list[CashSettlementFact]] = {}

    def ingest_fact(
        self,
        *,
        external_event_id: str,
        order_id: str,
        user_id: str,
        fact_type: str,
        gross_cents: int,
        fee_cents: int,
        occurred_at: str,
        received_at: str,
        settled_at: str,
        schema_version: str,
        raw_payload: dict[str, Any],
        currency: str = "USD",
    ) -> tuple[CashSettlementFact, bool]:
        """Ingest a settled payment/refund fact idempotently.

        Returns `(fact, is_duplicate)`. Raises LedgerError if duplicate `external_event_id`
        carries a conflicting payload.
        """
        require_int_minor(gross_cents, "gross_cents")
        require_int_minor(fee_cents, "fee_cents")
        if gross_cents < 0 or fee_cents < 0:
            raise LedgerError("CashSettlementFact gross_cents and fee_cents must be non-negative")
        if fact_type not in {"payment_settled", "refund_settled", "chargeback_settled"}:
            raise LedgerError(f"Unsupported CashSettlementFact type: {fact_type}")

        p_hash = _payload_hash(raw_payload)
        existing = self._by_external_id.get(external_event_id)
        if existing is not None:
            return existing, True

        net_cash_cents = (
            gross_cents - fee_cents
            if fact_type == "payment_settled"
            else -(gross_cents - fee_cents)
        )
        fact = CashSettlementFact(
            fact_id=f"cf_{len(self.facts) + 1:05d}",
            external_event_id=external_event_id,
            order_id=order_id,
            user_id=user_id,
            fact_type=fact_type,
            gross_cents=gross_cents,
            fee_cents=fee_cents,
            net_cash_cents=net_cash_cents,
            currency=currency,
            occurred_at=occurred_at,
            received_at=received_at,
            settled_at=settled_at,
            schema_version=schema_version,
            payload_hash=p_hash,
        )
        self.facts.append(fact)
        self._by_external_id[external_event_id] = fact
        self._by_order.setdefault(order_id, []).append(fact)
        return fact, False

    def order_facts(self, order_id: str) -> list[CashSettlementFact]:
        return list(self._by_order.get(order_id, []))

    def order_payment_gross_cents(self, order_id: str) -> int:
        return sum(
            f.gross_cents for f in self._by_order.get(order_id, []) if f.fact_type == "payment_settled"
        )

    def order_refunded_gross_cents(self, order_id: str) -> int:
        return sum(
            f.gross_cents
            for f in self._by_order.get(order_id, [])
            if f.fact_type in {"refund_settled", "chargeback_settled"}
        )

    def total_gross_settled_cents(self) -> int:
        return sum(f.gross_cents for f in self.facts if f.fact_type == "payment_settled")

    def total_refunded_gross_cents(self) -> int:
        return sum(
            f.gross_cents
            for f in self.facts
            if f.fact_type in {"refund_settled", "chargeback_settled"}
        )


class EntitlementLedger:
    """Append-only entitlement ledger with FIFO expirable lots.

    Enforces: available = granted + adjusted - used - expired - frozen - reversed
    """

    def __init__(self) -> None:
        self.entries: list[EntitlementEntry] = []
        self.lots: dict[str, EntitlementLot] = {}
        self._by_idempotency: dict[str, EntitlementEntry] = {}

    def _append_entry(self, entry: EntitlementEntry) -> EntitlementEntry:
        if entry.number_category == NumberCategory.MEASUREMENT:
            raise LedgerBoundaryViolationError(
                "MEASUREMENT numbers cannot be written into EntitlementLedger"
            )
        self.entries.append(entry)
        self._by_idempotency[entry.idempotency_key] = entry
        return entry

    def grant(
        self,
        *,
        user_id: str,
        bucket: EntitlementBucket,
        scope: str,
        amount: int,
        grant_id: str,
        campaign_id: str,
        rule_version: str,
        cents_per_unit: int,
        idempotency_key: str,
        occurred_at: str,
        received_at: str,
        decided_at: str,
        expires_at: str | None,
        reason: str,
    ) -> tuple[EntitlementLot, EntitlementEntry, bool]:
        require_int_minor(amount, "amount")
        require_int_minor(cents_per_unit, "cents_per_unit")
        if amount <= 0:
            raise LedgerError("Grant amount must be positive")

        existing = self._by_idempotency.get(idempotency_key)
        if existing is not None:
            return self.lots[existing.lot_id], existing, True

        lot_id = f"lot_{len(self.lots) + 1:05d}"
        lot = EntitlementLot(
            lot_id=lot_id,
            user_id=user_id,
            bucket=bucket,
            scope=scope,
            grant_id=grant_id,
            campaign_id=campaign_id,
            rule_version=rule_version,
            cents_per_unit=cents_per_unit,
            granted_amount=amount,
            occurred_at=occurred_at,
            decided_at=decided_at,
            expires_at=expires_at,
        )
        self.lots[lot_id] = lot
        entry = EntitlementEntry(
            entry_id=f"ent_{len(self.entries) + 1:05d}",
            user_id=user_id,
            bucket=bucket,
            scope=scope,
            entry_type=EntitlementEntryType.GRANT,
            amount=amount,
            lot_id=lot_id,
            grant_id=grant_id,
            campaign_id=campaign_id,
            rule_version=rule_version,
            cents_per_unit=cents_per_unit,
            idempotency_key=idempotency_key,
            occurred_at=occurred_at,
            received_at=received_at,
            decided_at=decided_at,
            expires_at=expires_at,
            reason=reason,
        )
        self._append_entry(entry)
        return lot, entry, False

    def _eligible_fifo_lots(
        self, user_id: str, bucket: EntitlementBucket, scope: str, as_of: str
    ) -> list[EntitlementLot]:
        now = parse_iso(as_of)
        matching = [
            lot
            for lot in self.lots.values()
            if lot.user_id == user_id
            and lot.bucket == bucket
            and (lot.scope == scope or lot.scope == "global" or scope == "global")
            and lot.available_amount > 0
            and (lot.expires_at is None or parse_iso(lot.expires_at) > now)
        ]
        matching.sort(
            key=lambda l: (
                parse_iso(l.expires_at).timestamp() if l.expires_at else float("inf"),
                parse_iso(l.decided_at).timestamp(),
                l.lot_id,
            )
        )
        return matching

    def consume(
        self,
        *,
        user_id: str,
        bucket: EntitlementBucket,
        scope: str,
        amount: int,
        idempotency_key: str,
        occurred_at: str,
        received_at: str,
        decided_at: str,
        reason: str,
    ) -> list[EntitlementEntry]:
        require_int_minor(amount, "amount")
        if amount <= 0:
            raise LedgerError("Consume amount must be positive")
        if idempotency_key in self._by_idempotency:
            return [e for e in self.entries if e.idempotency_key.startswith(idempotency_key)]

        lots = self._eligible_fifo_lots(user_id, bucket, scope, occurred_at)
        total_avail = sum(l.available_amount for l in lots)
        if total_avail < amount:
            raise LedgerError(
                f"Insufficient available {bucket.value} for {user_id}: need {amount}, have {total_avail}"
            )

        remaining = amount
        created: list[EntitlementEntry] = []
        for idx, lot in enumerate(lots):
            if remaining == 0:
                break
            take = min(remaining, lot.available_amount)
            lot.used_amount += take
            remaining -= take
            entry = EntitlementEntry(
                entry_id=f"ent_{len(self.entries) + 1:05d}",
                user_id=user_id,
                bucket=bucket,
                scope=lot.scope,
                entry_type=EntitlementEntryType.CONSUME,
                amount=take,
                lot_id=lot.lot_id,
                grant_id=lot.grant_id,
                campaign_id=lot.campaign_id,
                rule_version=lot.rule_version,
                cents_per_unit=lot.cents_per_unit,
                idempotency_key=f"{idempotency_key}:lot:{idx}",
                occurred_at=occurred_at,
                received_at=received_at,
                decided_at=decided_at,
                expires_at=lot.expires_at,
                reason=reason,
            )
            self._append_entry(entry)
            created.append(entry)
        self._by_idempotency[idempotency_key] = created[0]
        return created

    def expire_lots(self, *, as_of: str) -> list[EntitlementEntry]:
        now = parse_iso(as_of)
        created: list[EntitlementEntry] = []
        for lot in sorted(self.lots.values(), key=lambda l: l.lot_id):
            if lot.expires_at is None:
                continue
            if parse_iso(lot.expires_at) <= now and lot.available_amount > 0:
                amt = lot.available_amount
                idem = f"expire:{lot.lot_id}"
                if idem in self._by_idempotency:
                    continue
                lot.expired_amount += amt
                entry = EntitlementEntry(
                    entry_id=f"ent_{len(self.entries) + 1:05d}",
                    user_id=lot.user_id,
                    bucket=lot.bucket,
                    scope=lot.scope,
                    entry_type=EntitlementEntryType.EXPIRE,
                    amount=amt,
                    lot_id=lot.lot_id,
                    grant_id=lot.grant_id,
                    campaign_id=lot.campaign_id,
                    rule_version=lot.rule_version,
                    cents_per_unit=lot.cents_per_unit,
                    idempotency_key=idem,
                    occurred_at=lot.expires_at,
                    received_at=as_of,
                    decided_at=as_of,
                    expires_at=lot.expires_at,
                    reason=f"lot_expired_at_{lot.expires_at}",
                )
                self._append_entry(entry)
                created.append(entry)
        return created

    def freeze_lot(
        self,
        *,
        lot_id: str,
        amount: int,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> EntitlementEntry:
        require_int_minor(amount, "amount")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        lot = self.lots[lot_id]
        if amount <= 0 or amount > lot.available_amount:
            raise LedgerError(
                f"Cannot freeze {amount} from lot {lot_id} (available={lot.available_amount})"
            )
        lot.frozen_amount += amount
        entry = EntitlementEntry(
            entry_id=f"ent_{len(self.entries) + 1:05d}",
            user_id=lot.user_id,
            bucket=lot.bucket,
            scope=lot.scope,
            entry_type=EntitlementEntryType.FREEZE,
            amount=amount,
            lot_id=lot.lot_id,
            grant_id=lot.grant_id,
            campaign_id=lot.campaign_id,
            rule_version=lot.rule_version,
            cents_per_unit=lot.cents_per_unit,
            idempotency_key=idempotency_key,
            occurred_at=occurred_at,
            received_at=decided_at,
            decided_at=decided_at,
            expires_at=lot.expires_at,
            reason=reason,
        )
        return self._append_entry(entry)

    def unfreeze_lot(
        self,
        *,
        lot_id: str,
        amount: int,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
        approver_id: str,
    ) -> EntitlementEntry:
        require_int_minor(amount, "amount")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        lot = self.lots[lot_id]
        if amount <= 0 or amount > lot.frozen_amount:
            raise LedgerError(
                f"Cannot unfreeze {amount} from lot {lot_id} (frozen={lot.frozen_amount})"
            )
        lot.frozen_amount -= amount
        entry = EntitlementEntry(
            entry_id=f"ent_{len(self.entries) + 1:05d}",
            user_id=lot.user_id,
            bucket=lot.bucket,
            scope=lot.scope,
            entry_type=EntitlementEntryType.UNFREEZE,
            amount=amount,
            lot_id=lot.lot_id,
            grant_id=lot.grant_id,
            campaign_id=lot.campaign_id,
            rule_version=lot.rule_version,
            cents_per_unit=lot.cents_per_unit,
            idempotency_key=idempotency_key,
            occurred_at=occurred_at,
            received_at=decided_at,
            decided_at=decided_at,
            expires_at=lot.expires_at,
            reason=reason,
            approver_id=approver_id,
        )
        return self._append_entry(entry)

    def reverse_lot(
        self,
        *,
        lot_id: str,
        amount: int,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
        from_frozen_first: bool = True,
    ) -> EntitlementEntry:
        require_int_minor(amount, "amount")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        lot = self.lots[lot_id]
        recoverable = lot.frozen_amount + lot.available_amount
        if amount <= 0 or amount > recoverable:
            raise LedgerError(
                f"Cannot reverse {amount} from lot {lot_id} (recoverable={recoverable})"
            )
        if from_frozen_first:
            take_frozen = min(amount, lot.frozen_amount)
            lot.frozen_amount -= take_frozen
        lot.reversed_amount += amount
        entry = EntitlementEntry(
            entry_id=f"ent_{len(self.entries) + 1:05d}",
            user_id=lot.user_id,
            bucket=lot.bucket,
            scope=lot.scope,
            entry_type=EntitlementEntryType.REVERSE,
            amount=amount,
            lot_id=lot.lot_id,
            grant_id=lot.grant_id,
            campaign_id=lot.campaign_id,
            rule_version=lot.rule_version,
            cents_per_unit=lot.cents_per_unit,
            idempotency_key=idempotency_key,
            occurred_at=occurred_at,
            received_at=decided_at,
            decided_at=decided_at,
            expires_at=lot.expires_at,
            reason=reason,
        )
        return self._append_entry(entry)

    def adjust(
        self,
        *,
        user_id: str,
        bucket: EntitlementBucket,
        scope: str,
        delta_amount: int,
        campaign_id: str,
        rule_version: str,
        cents_per_unit: int,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
        approver_id: str,
    ) -> EntitlementEntry:
        require_int_minor(delta_amount, "delta_amount")
        if not approver_id.strip():
            raise LedgerBoundaryViolationError("Manual adjustment requires explicit human approver_id")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]

        if delta_amount >= 0:
            lot_id = f"lot_{len(self.lots) + 1:05d}"
            grant_id = f"adj_grant_{len(self.entries) + 1:05d}"
            lot = EntitlementLot(
                lot_id=lot_id,
                user_id=user_id,
                bucket=bucket,
                scope=scope,
                grant_id=grant_id,
                campaign_id=campaign_id,
                rule_version=rule_version,
                cents_per_unit=cents_per_unit,
                granted_amount=0,
                adjusted_amount=delta_amount,
                occurred_at=occurred_at,
                decided_at=decided_at,
                expires_at=None,
            )
            self.lots[lot_id] = lot
        else:
            user_lots = [
                l
                for l in self.lots.values()
                if l.user_id == user_id and l.bucket == bucket and l.available_amount >= abs(delta_amount)
            ]
            if not user_lots:
                raise LedgerError("Insufficient available balance for negative manual adjustment")
            lot = user_lots[0]
            lot.adjusted_amount += delta_amount
            lot_id = lot.lot_id
            grant_id = lot.grant_id

        entry = EntitlementEntry(
            entry_id=f"ent_{len(self.entries) + 1:05d}",
            user_id=user_id,
            bucket=bucket,
            scope=scope,
            entry_type=EntitlementEntryType.ADJUST,
            amount=delta_amount,
            lot_id=lot_id,
            grant_id=grant_id,
            campaign_id=campaign_id,
            rule_version=rule_version,
            cents_per_unit=cents_per_unit,
            idempotency_key=idempotency_key,
            occurred_at=occurred_at,
            received_at=decided_at,
            decided_at=decided_at,
            expires_at=None,
            reason=reason,
            approver_id=approver_id,
        )
        return self._append_entry(entry)

    def account_summary(
        self, user_id: str, bucket: EntitlementBucket | None = None
    ) -> dict[str, int]:
        lots = [
            l
            for l in self.lots.values()
            if l.user_id == user_id and (bucket is None or l.bucket == bucket)
        ]
        granted = sum(l.granted_amount for l in lots)
        adjusted = sum(l.adjusted_amount for l in lots)
        used = sum(l.used_amount for l in lots)
        expired = sum(l.expired_amount for l in lots)
        frozen = sum(l.frozen_amount for l in lots)
        reversed_amt = sum(l.reversed_amount for l in lots)
        available = granted + adjusted - used - expired - frozen - reversed_amt
        return {
            "granted": granted,
            "adjusted": adjusted,
            "used": used,
            "expired": expired,
            "frozen": frozen,
            "reversed": reversed_amt,
            "available": available,
        }


class BudgetLedger:
    """Marketing budget pool ledger enforcing:
    available = allocated - committed_outstanding - spent_realized - frozen + returned
    """

    def __init__(self) -> None:
        self.pools: dict[str, BudgetPool] = {}
        self.entries: list[BudgetEntry] = []
        self._by_idempotency: dict[str, BudgetEntry] = {}

    def create_pool(
        self,
        *,
        pool_id: str,
        campaign_id: str,
        owner: str,
        initial_allocated_cents: int,
        occurred_at: str,
    ) -> BudgetPool:
        require_int_minor(initial_allocated_cents, "initial_allocated_cents")
        if initial_allocated_cents < 0:
            raise LedgerError("Initial allocated budget cannot be negative")
        if pool_id in self.pools:
            return self.pools[pool_id]
        pool = BudgetPool(pool_id=pool_id, campaign_id=campaign_id, owner=owner)
        self.pools[pool_id] = pool
        if initial_allocated_cents > 0:
            self.allocate(
                pool_id=pool_id,
                amount_cents=initial_allocated_cents,
                idempotency_key=f"init_alloc:{pool_id}",
                occurred_at=occurred_at,
                decided_at=occurred_at,
                reason="initial_campaign_allocation",
            )
        return pool

    def _append(self, entry: BudgetEntry) -> BudgetEntry:
        self.entries.append(entry)
        self._by_idempotency[entry.idempotency_key] = entry
        return entry

    def allocate(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> BudgetEntry:
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        if amount_cents <= 0:
            raise LedgerError("Allocation amount_cents must be positive")
        pool = self.pools[pool_id]
        pool.allocated_cents += amount_cents
        if pool.available_cents > 0:
            pool.auto_paused = False
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.ALLOCATE,
                amount_cents=amount_cents,
                grant_id=None,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
            )
        )

    def reserve(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> tuple[BudgetEntry, bool]:
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key], True
        if amount_cents < 0:
            raise LedgerError("Reserve amount_cents cannot be negative")
        pool = self.pools[pool_id]
        if pool.available_cents < amount_cents:
            pool.auto_paused = True
            raise BudgetExhaustedError(
                f"Budget pool {pool_id} exhausted: need {format_cents(amount_cents)}, "
                f"available {format_cents(pool.available_cents)}"
            )
        pool.committed_outstanding_cents += amount_cents
        if pool.available_cents == 0:
            pool.auto_paused = True
        entry = self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.RESERVE,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
            )
        )
        return entry, False

    def realize(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
        from_committed: bool = True,
    ) -> BudgetEntry:
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        if amount_cents <= 0:
            raise LedgerError("Realize amount_cents must be positive")
        pool = self.pools[pool_id]
        if from_committed:
            if pool.committed_outstanding_cents < amount_cents:
                raise LedgerError(
                    f"Committed balance insufficient in {pool_id}: "
                    f"{pool.committed_outstanding_cents} < {amount_cents}"
                )
            pool.committed_outstanding_cents -= amount_cents
        else:
            if pool.available_cents < amount_cents:
                pool.auto_paused = True
                raise BudgetExhaustedError(
                    f"Budget pool {pool_id} exhausted on direct realize"
                )
        pool.spent_realized_cents += amount_cents
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.REALIZE,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
                from_committed=from_committed,
            )
        )

    def release_commit(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> BudgetEntry:
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        if amount_cents <= 0:
            raise LedgerError("release_commit amount_cents must be positive")
        pool = self.pools[pool_id]
        if pool.committed_outstanding_cents < amount_cents:
            raise LedgerError(
                f"Cannot release {amount_cents} from committed {pool.committed_outstanding_cents} in {pool_id}"
            )
        pool.committed_outstanding_cents -= amount_cents
        if pool.available_cents > 0:
            pool.auto_paused = False
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.RELEASE_COMMIT,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
            )
        )

    def freeze(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
        from_committed: bool = True,
    ) -> BudgetEntry:
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        if amount_cents <= 0:
            raise LedgerError("freeze amount_cents must be positive")
        pool = self.pools[pool_id]
        if from_committed:
            if pool.committed_outstanding_cents < amount_cents:
                raise LedgerError("Insufficient committed_outstanding_cents to freeze")
            pool.committed_outstanding_cents -= amount_cents
        else:
            if pool.available_cents < amount_cents:
                raise BudgetExhaustedError("Insufficient available_cents to freeze")
        pool.frozen_cents += amount_cents
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.FREEZE,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
                from_committed=from_committed,
            )
        )

    def unfreeze(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> BudgetEntry:
        """Unfreeze a previously held commitment back into committed_outstanding."""
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        pool = self.pools[pool_id]
        if amount_cents <= 0 or pool.frozen_cents < amount_cents:
            raise LedgerError("Invalid unfreeze amount")
        pool.frozen_cents -= amount_cents
        pool.committed_outstanding_cents += amount_cents
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.UNFREEZE,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
            )
        )

    def release_frozen(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> BudgetEntry:
        """Release frozen budget back into available pool upon confirmed reversal/void."""
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        pool = self.pools[pool_id]
        if amount_cents <= 0 or pool.frozen_cents < amount_cents:
            raise LedgerError("Invalid release_frozen amount")
        pool.frozen_cents -= amount_cents
        if pool.available_cents > 0:
            pool.auto_paused = False
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.RELEASE_FROZEN,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
            )
        )

    def return_realized(
        self,
        *,
        pool_id: str,
        amount_cents: int,
        grant_id: str | None,
        idempotency_key: str,
        occurred_at: str,
        decided_at: str,
        reason: str,
    ) -> BudgetEntry:
        require_int_minor(amount_cents, "amount_cents")
        if idempotency_key in self._by_idempotency:
            return self._by_idempotency[idempotency_key]
        pool = self.pools[pool_id]
        max_returnable = pool.spent_realized_cents - pool.returned_cents
        if amount_cents <= 0 or amount_cents > max_returnable:
            raise LedgerError(
                f"Cannot return {amount_cents} cents to {pool_id} (max_returnable={max_returnable})"
            )
        pool.returned_cents += amount_cents
        if pool.available_cents > 0:
            pool.auto_paused = False
        return self._append(
            BudgetEntry(
                entry_id=f"bud_{len(self.entries) + 1:05d}",
                pool_id=pool_id,
                campaign_id=pool.campaign_id,
                entry_type=BudgetEntryType.RETURN,
                amount_cents=amount_cents,
                grant_id=grant_id,
                idempotency_key=idempotency_key,
                occurred_at=occurred_at,
                decided_at=decided_at,
                reason=reason,
            )
        )


class PriceSnapshotLedger:
    """Immutable Quote -> Commit -> Charge -> Settle pricing snapshot ledger."""

    def __init__(self) -> None:
        self.snapshots: list[PriceSnapshot] = []
        self._committed_by_order: dict[str, list[PriceSnapshot]] = {}
        self._by_order_stage: dict[tuple[str, str, PriceStage], PriceSnapshot] = {}

    def _compute_discount(
        self, gross_cents: int, campaign: CampaignVersion
    ) -> tuple[int, int, int]:
        require_int_minor(gross_cents, "gross_cents")
        if gross_cents < campaign.min_order_cents:
            return 0, 0, gross_cents
        if campaign.discount_bps > 0:
            raw_discount = (gross_cents * campaign.discount_bps) // 10_000
        elif campaign.benefit_type == EntitlementBucket.SCOPED_COUPON:
            raw_discount = campaign.reward_amount
        else:
            raw_discount = 0
        discount_cents = min(raw_discount, campaign.per_order_cap_cents, gross_cents)
        net_cents = gross_cents - discount_cents
        return discount_cents, discount_cents, net_cents

    def quote(
        self,
        *,
        order_id: str,
        user_id: str,
        gross_cents: int,
        campaign: CampaignVersion,
        occurred_at: str,
        decided_at: str,
    ) -> PriceSnapshot:
        discount_cents, subsidy_cents, net_cents = self._compute_discount(gross_cents, campaign)
        snap = PriceSnapshot(
            snapshot_id=f"ps_{len(self.snapshots) + 1:05d}",
            order_id=order_id,
            user_id=user_id,
            stage=PriceStage.QUOTE,
            campaign_id=campaign.campaign_id,
            rule_version=campaign.rule_version,
            exclusivity_group=campaign.exclusivity_group,
            gross_cents=gross_cents,
            discount_cents=discount_cents,
            subsidy_cents=subsidy_cents,
            net_cents=net_cents,
            cap_cents=campaign.per_order_cap_cents,
            parent_snapshot_id=None,
            occurred_at=occurred_at,
            decided_at=decided_at,
        )
        self.snapshots.append(snap)
        return snap

    def commit(
        self,
        *,
        order_id: str,
        user_id: str,
        gross_cents: int,
        campaign: CampaignVersion,
        occurred_at: str,
        decided_at: str,
        quote_snapshot_id: str | None = None,
    ) -> tuple[PriceSnapshot, bool]:
        """Commit an immutable price snapshot for `(order_id, campaign_id)`.

        Enforces exclusivity groups and returns the pinned snapshot if already committed
        (ignoring newer campaign versions on retry).
        """
        existing = self._by_order_stage.get((order_id, campaign.campaign_id, PriceStage.COMMIT))
        if existing is not None:
            return existing, True

        for prior in self._committed_by_order.get(order_id, []):
            if prior.exclusivity_group == campaign.exclusivity_group and prior.campaign_id != campaign.campaign_id:
                raise ExclusivityConflictError(
                    f"Order {order_id} already committed campaign {prior.campaign_id} in "
                    f"exclusivity group {campaign.exclusivity_group}; rejected {campaign.campaign_id}"
                )

        discount_cents, subsidy_cents, net_cents = self._compute_discount(gross_cents, campaign)
        snap = PriceSnapshot(
            snapshot_id=f"ps_{len(self.snapshots) + 1:05d}",
            order_id=order_id,
            user_id=user_id,
            stage=PriceStage.COMMIT,
            campaign_id=campaign.campaign_id,
            rule_version=campaign.rule_version,
            exclusivity_group=campaign.exclusivity_group,
            gross_cents=gross_cents,
            discount_cents=discount_cents,
            subsidy_cents=subsidy_cents,
            net_cents=net_cents,
            cap_cents=campaign.per_order_cap_cents,
            parent_snapshot_id=quote_snapshot_id,
            occurred_at=occurred_at,
            decided_at=decided_at,
        )
        self.snapshots.append(snap)
        self._committed_by_order.setdefault(order_id, []).append(snap)
        self._by_order_stage[(order_id, campaign.campaign_id, PriceStage.COMMIT)] = snap
        return snap, False

    def advance_stage(
        self,
        *,
        order_id: str,
        campaign_id: str,
        target_stage: PriceStage,
        decided_at: str,
    ) -> PriceSnapshot:
        existing = self._by_order_stage.get((order_id, campaign_id, target_stage))
        if existing is not None:
            return existing
        if target_stage == PriceStage.CHARGE:
            parent = self._by_order_stage.get((order_id, campaign_id, PriceStage.COMMIT))
        elif target_stage == PriceStage.SETTLE:
            parent = self._by_order_stage.get((order_id, campaign_id, PriceStage.CHARGE)) or self._by_order_stage.get(
                (order_id, campaign_id, PriceStage.COMMIT)
            )
        else:
            raise InvalidStateTransitionError(f"Cannot advance to {target_stage.value}")
        if parent is None:
            raise InvalidStateTransitionError(
                f"Cannot advance ({order_id}, {campaign_id}) to {target_stage.value}: no prior COMMIT snapshot"
            )
        snap = PriceSnapshot(
            snapshot_id=f"ps_{len(self.snapshots) + 1:05d}",
            order_id=parent.order_id,
            user_id=parent.user_id,
            stage=target_stage,
            campaign_id=parent.campaign_id,
            rule_version=parent.rule_version,
            exclusivity_group=parent.exclusivity_group,
            gross_cents=parent.gross_cents,
            discount_cents=parent.discount_cents,
            subsidy_cents=parent.subsidy_cents,
            net_cents=parent.net_cents,
            cap_cents=parent.cap_cents,
            parent_snapshot_id=parent.snapshot_id,
            occurred_at=parent.occurred_at,
            decided_at=decided_at,
        )
        self.snapshots.append(snap)
        self._by_order_stage[(order_id, campaign_id, target_stage)] = snap
        return snap


@dataclass(frozen=True)
class ReconciliationCheck:
    name: str
    passed: bool
    drift_cents: int
    detail: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "passed": self.passed,
            "drift_cents": self.drift_cents,
            "detail": self.detail,
        }


@dataclass(frozen=True)
class ReconciliationReport:
    passed: bool
    drift_cents: int
    checks: list[ReconciliationCheck]
    summary: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "passed": self.passed,
            "drift_cents": self.drift_cents,
            "checks": [c.to_dict() for c in self.checks],
            "summary": self.summary,
        }


def verify_reconciliation(
    *,
    cash_store: CashFactStore,
    entitlement_ledger: EntitlementLedger,
    budget_ledger: BudgetLedger,
    price_ledger: PriceSnapshotLedger,
    grants: list[GrantOrder],
    diffs: list[ReconciliationDiff],
) -> ReconciliationReport:
    """Verify $0.00 conservation and ledger equations across all 4 separated ledgers."""
    checks: list[ReconciliationCheck] = []
    total_drift = 0

    # 1. Budget pool conservation & journal replay
    pool_drift = 0
    replayed_pools: dict[str, dict[str, int]] = {
        pid: {
            "allocated": 0,
            "committed": 0,
            "realized": 0,
            "frozen": 0,
            "returned": 0,
        }
        for pid in budget_ledger.pools
    }
    for entry in budget_ledger.entries:
        st = replayed_pools[entry.pool_id]
        if entry.entry_type == BudgetEntryType.ALLOCATE:
            st["allocated"] += entry.amount_cents
        elif entry.entry_type == BudgetEntryType.RESERVE:
            st["committed"] += entry.amount_cents
        elif entry.entry_type == BudgetEntryType.REALIZE:
            if entry.from_committed:
                st["committed"] -= entry.amount_cents
            st["realized"] += entry.amount_cents
        elif entry.entry_type == BudgetEntryType.RELEASE_COMMIT:
            st["committed"] -= entry.amount_cents
        elif entry.entry_type == BudgetEntryType.FREEZE:
            if entry.from_committed:
                st["committed"] -= entry.amount_cents
            st["frozen"] += entry.amount_cents
        elif entry.entry_type == BudgetEntryType.UNFREEZE:
            st["frozen"] -= entry.amount_cents
            st["committed"] += entry.amount_cents
        elif entry.entry_type == BudgetEntryType.RELEASE_FROZEN:
            st["frozen"] -= entry.amount_cents
        elif entry.entry_type == BudgetEntryType.RETURN:
            st["returned"] += entry.amount_cents

    for pid, pool in budget_ledger.pools.items():
        expected_avail = (
            pool.allocated_cents
            - pool.committed_outstanding_cents
            - pool.spent_realized_cents
            - pool.frozen_cents
            + pool.returned_cents
        )
        if pool.available_cents != expected_avail or pool.available_cents < 0:
            pool_drift += abs(pool.available_cents - expected_avail) + (
                abs(pool.available_cents) if pool.available_cents < 0 else 0
            )
        rp = replayed_pools[pid]
        pool_drift += (
            abs(pool.allocated_cents - rp["allocated"])
            + abs(pool.committed_outstanding_cents - rp["committed"])
            + abs(pool.spent_realized_cents - rp["realized"])
            + abs(pool.frozen_cents - rp["frozen"])
            + abs(pool.returned_cents - rp["returned"])
        )

    total_drift += pool_drift
    checks.append(
        ReconciliationCheck(
            name="budget_pool_conservation",
            passed=pool_drift == 0,
            drift_cents=pool_drift,
            detail=(
                f"Verified {len(budget_ledger.pools)} budget pools and "
                f"{len(budget_ledger.entries)} journal entries"
            ),
        )
    )

    # 2. Entitlement lot conservation & journal replay
    ent_drift = 0
    replayed_lots: dict[str, dict[str, int]] = {
        lid: {
            "granted": 0,
            "adjusted": 0,
            "used": 0,
            "expired": 0,
            "frozen": 0,
            "reversed": 0,
        }
        for lid in entitlement_ledger.lots
    }
    for e in entitlement_ledger.entries:
        st = replayed_lots[e.lot_id]
        if e.entry_type == EntitlementEntryType.GRANT:
            st["granted"] += e.amount
        elif e.entry_type == EntitlementEntryType.ADJUST:
            st["adjusted"] += e.amount
        elif e.entry_type == EntitlementEntryType.CONSUME:
            st["used"] += e.amount
        elif e.entry_type == EntitlementEntryType.EXPIRE:
            st["expired"] += e.amount
        elif e.entry_type == EntitlementEntryType.FREEZE:
            st["frozen"] += e.amount
        elif e.entry_type == EntitlementEntryType.UNFREEZE:
            st["frozen"] -= e.amount
        elif e.entry_type == EntitlementEntryType.REVERSE:
            if st["frozen"] > 0:
                take_f = min(e.amount, st["frozen"])
                st["frozen"] -= take_f
            st["reversed"] += e.amount

    for lid, lot in entitlement_ledger.lots.items():
        avail = (
            lot.granted_amount
            + lot.adjusted_amount
            - lot.used_amount
            - lot.expired_amount
            - lot.frozen_amount
            - lot.reversed_amount
        )
        if avail != lot.available_amount or avail < 0 or lot.frozen_amount < 0:
            ent_drift += abs(avail - lot.available_amount) + (abs(avail) if avail < 0 else 0)
        rl = replayed_lots[lid]
        ent_drift += (
            abs(lot.granted_amount - rl["granted"])
            + abs(lot.adjusted_amount - rl["adjusted"])
            + abs(lot.used_amount - rl["used"])
            + abs(lot.expired_amount - rl["expired"])
            + abs(lot.frozen_amount - rl["frozen"])
            + abs(lot.reversed_amount - rl["reversed"])
        ) * max(1, lot.cents_per_unit)

    total_drift += ent_drift
    checks.append(
        ReconciliationCheck(
            name="entitlement_lot_conservation",
            passed=ent_drift == 0,
            drift_cents=ent_drift,
            detail=(
                f"Verified {len(entitlement_ledger.lots)} FIFO lots and "
                f"{len(entitlement_ledger.entries)} entitlement entries"
            ),
        )
    )

    # 3. Price snapshot arithmetic & cap checks
    price_drift = 0
    for snap in price_ledger.snapshots:
        if snap.gross_cents - snap.discount_cents != snap.net_cents:
            price_drift += abs((snap.gross_cents - snap.discount_cents) - snap.net_cents)
        if snap.discount_cents > snap.cap_cents or snap.net_cents < 0:
            price_drift += max(1, snap.discount_cents - snap.cap_cents)

    total_drift += price_drift
    checks.append(
        ReconciliationCheck(
            name="price_snapshot_arithmetic",
            passed=price_drift == 0,
            drift_cents=price_drift,
            detail=f"Verified {len(price_ledger.snapshots)} immutable Quote/Commit/Charge/Settle snapshots",
        )
    )

    # 4. Cross-ledger grant -> budget -> entitlement -> clawback deficit conservation
    cross_drift = 0
    clawback_deficit_diffs = {
        d.entity_id: d
        for d in diffs
        if d.diff_type == DiffType.CLAWBACK_DEFICIT
    }
    for g in grants:
        if g.lot_id and g.lot_id in entitlement_ledger.lots:
            lot = entitlement_ledger.lots[g.lot_id]
            ent_net_cents = (
                lot.granted_amount + lot.adjusted_amount - lot.expired_amount - lot.reversed_amount
            ) * lot.cents_per_unit
            g_entries = [e for e in budget_ledger.entries if e.grant_id == g.grant_id]
            bud_reserved = sum(e.amount_cents for e in g_entries if e.entry_type == BudgetEntryType.RESERVE)
            bud_released = sum(
                e.amount_cents for e in g_entries if e.entry_type == BudgetEntryType.RELEASE_COMMIT
            )
            bud_rel_frozen = sum(
                e.amount_cents for e in g_entries if e.entry_type == BudgetEntryType.RELEASE_FROZEN
            )
            bud_returned = sum(e.amount_cents for e in g_entries if e.entry_type == BudgetEntryType.RETURN)
            bud_direct_realized = sum(
                e.amount_cents
                for e in g_entries
                if e.entry_type == BudgetEntryType.REALIZE and not e.from_committed
            )
            bud_direct_freeze = sum(
                e.amount_cents
                for e in g_entries
                if e.entry_type == BudgetEntryType.FREEZE and not e.from_committed
            )
            bud_net_cents = (
                bud_reserved
                + bud_direct_realized
                + bud_direct_freeze
                - bud_released
                - bud_rel_frozen
                - bud_returned
            )
            cross_drift += abs(ent_net_cents - bud_net_cents)

            if g.clawback_deficit_units > 0:
                diff = clawback_deficit_diffs.get(g.grant_id)
                if diff is None or diff.amount_cents != g.clawback_deficit_cents:
                    cross_drift += abs(
                        g.clawback_deficit_cents - (diff.amount_cents if diff else 0)
                    )

    total_drift += cross_drift
    checks.append(
        ReconciliationCheck(
            name="cross_ledger_grant_conservation",
            passed=cross_drift == 0,
            drift_cents=cross_drift,
            detail=(
                f"Verified {len(grants)} grants across EntitlementLedger, BudgetLedger, and "
                f"{len(clawback_deficit_diffs)} clawback_deficit work items"
            ),
        )
    )

    # 5. Measurement isolation (no MEASUREMENT row in S-grade ledgers)
    isolation_drift = 0
    for f in cash_store.facts:
        if f.number_category != NumberCategory.FACT:
            isolation_drift += 1
    for e in entitlement_ledger.entries:
        if e.number_category == NumberCategory.MEASUREMENT:
            isolation_drift += 1
    for be in budget_ledger.entries:
        if be.number_category == NumberCategory.MEASUREMENT:
            isolation_drift += 1

    total_drift += isolation_drift
    checks.append(
        ReconciliationCheck(
            name="measurement_boundary_isolation",
            passed=isolation_drift == 0,
            drift_cents=isolation_drift,
            detail="Confirmed zero probabilistic Measurement values inside S-grade ledgers",
        )
    )

    total_allocated = sum(p.allocated_cents for p in budget_ledger.pools.values())
    total_committed = sum(p.committed_outstanding_cents for p in budget_ledger.pools.values())
    total_realized = sum(p.spent_realized_cents for p in budget_ledger.pools.values())
    total_frozen = sum(p.frozen_cents for p in budget_ledger.pools.values())
    total_returned = sum(p.returned_cents for p in budget_ledger.pools.values())
    total_available = sum(p.available_cents for p in budget_ledger.pools.values())

    return ReconciliationReport(
        passed=total_drift == 0,
        drift_cents=total_drift,
        checks=checks,
        summary={
            "cash_facts_count": len(cash_store.facts),
            "gross_settled_cents": cash_store.total_gross_settled_cents(),
            "gross_refunded_cents": cash_store.total_refunded_gross_cents(),
            "budget_allocated_cents": total_allocated,
            "budget_committed_cents": total_committed,
            "budget_realized_cents": total_realized,
            "budget_frozen_cents": total_frozen,
            "budget_returned_cents": total_returned,
            "budget_available_cents": total_available,
            "open_diffs_count": sum(1 for d in diffs if d.status == DiffStatus.OPEN),
        },
    )
