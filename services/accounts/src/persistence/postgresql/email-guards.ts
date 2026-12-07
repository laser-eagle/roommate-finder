// Enforce immutable email assignments and a current primary email.
export default `
CREATE FUNCTION accounts.guard_email_history() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, accounts AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Email history requires an explicit retention operation' USING ERRCODE='23514';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    (NEW.id,NEW.uuid,NEW.account_id,NEW.normalized_email,NEW.added_at) IS DISTINCT FROM
    (OLD.id,OLD.uuid,OLD.account_id,OLD.normalized_email,OLD.added_at) OR
    (OLD.deleted_at IS NOT NULL AND NEW IS DISTINCT FROM OLD)
  ) THEN
    RAISE EXCEPTION 'Email assignments and removed records are immutable' USING ERRCODE='23514';
  END IF;
  -- Serialize email mutations with primary selection on the owning account.
  UPDATE accounts.account SET version=version WHERE id=NEW.account_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER account_email_history BEFORE INSERT OR UPDATE OR DELETE ON accounts.account_email
FOR EACH ROW EXECUTE FUNCTION accounts.guard_email_history();

CREATE FUNCTION accounts.assert_primary_email() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, accounts AS $$
BEGIN
  IF EXISTS (
    SELECT FROM accounts.account a JOIN accounts.account_email e ON e.id=a.primary_email_id AND e.account_id=a.id
    WHERE a.id=NEW.id AND a.status <> 'deleted' AND e.deleted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Select a current primary email before removing the previous primary' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER account_primary_email_current AFTER INSERT OR UPDATE ON accounts.account
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounts.assert_primary_email();
`;
