import type { QueryRunner } from 'typeorm';

/** Current constraints and seed data beyond EntitySchema metadata. */
export default async function bootstrap(queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL deferred constraint triggers have no TypeORM schema API.
    await queryRunner.query(`-- Financial child inserts write parent guards before deferred checks.
-- This prevents concurrent transactions from allocating the same available balance.
CREATE FUNCTION rentals.lock_ledger_parents() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, rentals AS $$
BEGIN
    UPDATE rentals.payment_record SET ledger_revision = ledger_revision + 1 WHERE payment_id = NEW.payment_id;
    IF TG_TABLE_NAME = 'payment_allocation' THEN
        UPDATE rentals.charge SET ledger_revision = ledger_revision + 1 WHERE charge_id = NEW.charge_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER allocation_parent_lock BEFORE INSERT ON rentals.payment_allocation
FOR EACH ROW EXECUTE FUNCTION rentals.lock_ledger_parents();
CREATE TRIGGER adjustment_parent_lock BEFORE INSERT ON rentals.payment_adjustment
FOR EACH ROW EXECUTE FUNCTION rentals.lock_ledger_parents();

CREATE FUNCTION rentals.check_payment_balance(payment uuid) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, rentals AS $$
DECLARE original bigint; adjusted numeric; allocated numeric;
BEGIN
    SELECT amount_minor INTO original FROM rentals.payment_record WHERE payment_id = payment;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT coalesce(sum(amount_minor), 0) INTO adjusted FROM rentals.payment_adjustment WHERE payment_id = payment;
    SELECT coalesce(sum(amount_minor), 0) INTO allocated FROM rentals.payment_allocation WHERE payment_id = payment;
    IF adjusted > original OR allocated < 0 OR allocated > original - adjusted THEN
        RAISE EXCEPTION 'Payment adjustments or allocations exceed the available balance' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM rentals.payment_allocation reversal
        JOIN rentals.payment_allocation original_row ON original_row.allocation_id = reversal.reverses_allocation_id
        WHERE reversal.payment_id = payment AND original_row.amount_minor <= 0
    ) THEN
        RAISE EXCEPTION 'A reversal must reference a positive original allocation' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM rentals.payment_allocation original_row
        JOIN rentals.payment_allocation reversal ON reversal.reverses_allocation_id = original_row.allocation_id
        WHERE original_row.payment_id = payment
        GROUP BY original_row.allocation_id, original_row.amount_minor
        HAVING -sum(reversal.amount_minor::numeric) > original_row.amount_minor
    ) THEN
        RAISE EXCEPTION 'Reversals exceed the original allocation' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
        SELECT 1 FROM rentals.payment_adjustment adjustment
        JOIN rentals.payment_allocation allocation ON allocation.adjustment_id = adjustment.adjustment_id
        WHERE adjustment.payment_id = payment
        GROUP BY adjustment.adjustment_id, adjustment.amount_minor
        HAVING -sum(allocation.amount_minor::numeric) > adjustment.amount_minor
    ) THEN
        RAISE EXCEPTION 'Allocation reversals exceed their adjustment amount' USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE FUNCTION rentals.check_charge_balance(target_charge_id uuid) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, rentals AS $$
DECLARE owed bigint; allocated numeric;
BEGIN
    SELECT amount_minor INTO owed FROM rentals.charge WHERE charge_id = target_charge_id;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT coalesce(sum(amount_minor), 0) INTO allocated FROM rentals.payment_allocation WHERE charge_id = target_charge_id;
    IF allocated < 0 OR allocated > owed THEN
        RAISE EXCEPTION 'Allocation would overpay or over-reverse a charge' USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE FUNCTION rentals.assert_ledger_balance() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, rentals AS $$
BEGIN
    IF TG_TABLE_NAME <> 'charge' THEN PERFORM rentals.check_payment_balance(NEW.payment_id); END IF;
    IF TG_TABLE_NAME IN ('charge','payment_allocation') THEN PERFORM rentals.check_charge_balance(NEW.charge_id); END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER payment_balance AFTER INSERT OR UPDATE ON rentals.payment_record
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION rentals.assert_ledger_balance();
CREATE CONSTRAINT TRIGGER charge_balance AFTER INSERT OR UPDATE ON rentals.charge
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION rentals.assert_ledger_balance();
CREATE CONSTRAINT TRIGGER allocation_balance AFTER INSERT ON rentals.payment_allocation
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION rentals.assert_ledger_balance();
CREATE CONSTRAINT TRIGGER adjustment_balance AFTER INSERT ON rentals.payment_adjustment
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION rentals.assert_ledger_balance();

CREATE FUNCTION rentals.preserve_ledger_history() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, rentals AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Ledger deletion requires an explicit retention policy' USING ERRCODE = '23514';
    END IF;
    IF TG_TABLE_NAME IN ('payment_allocation','payment_adjustment') OR
       (to_jsonb(NEW) - ARRAY['status','ledger_revision']) IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['status','ledger_revision']) THEN
        RAISE EXCEPTION 'Posted financial facts are immutable; record a payment adjustment' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER preserve_payment BEFORE UPDATE OR DELETE ON rentals.payment_record
FOR EACH ROW EXECUTE FUNCTION rentals.preserve_ledger_history();
CREATE TRIGGER preserve_charge BEFORE UPDATE OR DELETE ON rentals.charge
FOR EACH ROW EXECUTE FUNCTION rentals.preserve_ledger_history();
CREATE TRIGGER preserve_allocation BEFORE UPDATE OR DELETE ON rentals.payment_allocation
FOR EACH ROW EXECUTE FUNCTION rentals.preserve_ledger_history();
CREATE TRIGGER preserve_adjustment BEFORE UPDATE OR DELETE ON rentals.payment_adjustment
FOR EACH ROW EXECUTE FUNCTION rentals.preserve_ledger_history();`);
}
