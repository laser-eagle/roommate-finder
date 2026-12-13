import type { QueryRunner } from 'typeorm';

/** Current constraints and seed data beyond EntitySchema metadata. */
export default async function bootstrap(queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL deferred constraint triggers have no TypeORM schema API.
    await queryRunner.query(`-- Shares and the expense header must commit together. Parent writes serialize concurrent share inserts.
CREATE FUNCTION households.guard_expense_share() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, households AS $$
BEGIN
    UPDATE households.shared_expense SET ledger_revision = ledger_revision + 1
    WHERE expense_id = NEW.expense_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER expense_share_parent_lock BEFORE INSERT ON households.expense_share
FOR EACH ROW EXECUTE FUNCTION households.guard_expense_share();

CREATE FUNCTION households.assert_expense_balance() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, households AS $$
DECLARE expected bigint; actual numeric;
BEGIN
    SELECT amount_minor INTO expected FROM households.shared_expense WHERE expense_id = NEW.expense_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT coalesce(sum(share_minor), 0) INTO actual FROM households.expense_share WHERE expense_id = NEW.expense_id;
    IF actual <> expected THEN
        RAISE EXCEPTION 'Expense shares must sum to the expense amount' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER expense_header_balance AFTER INSERT OR UPDATE ON households.shared_expense
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION households.assert_expense_balance();
CREATE CONSTRAINT TRIGGER expense_shares_balance AFTER INSERT ON households.expense_share
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION households.assert_expense_balance();

CREATE FUNCTION households.preserve_ledger_history() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, households AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Ledger deletion requires an explicit retention policy' USING ERRCODE = '23514';
    END IF;
    IF TG_TABLE_NAME = 'expense_share' OR
       (to_jsonb(NEW) - ARRAY['status','ledger_revision']) IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['status','ledger_revision']) THEN
        RAISE EXCEPTION 'Ledger facts are immutable; use an attributed correction workflow' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER preserve_expense BEFORE UPDATE OR DELETE ON households.shared_expense
FOR EACH ROW EXECUTE FUNCTION households.preserve_ledger_history();
CREATE TRIGGER preserve_share BEFORE UPDATE OR DELETE ON households.expense_share
FOR EACH ROW EXECUTE FUNCTION households.preserve_ledger_history();
CREATE TRIGGER preserve_reimbursement BEFORE UPDATE OR DELETE ON households.reimbursement
FOR EACH ROW EXECUTE FUNCTION households.preserve_ledger_history();`);
}
