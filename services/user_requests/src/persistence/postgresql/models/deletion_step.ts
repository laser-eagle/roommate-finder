
/**
 * One owning service's progress within an account deletion request.
 * The stable operation key supports retries; attempts, acknowledgments, and retention reasons record the outcome.
 */
export interface DeletionStep {
  /** Identifier of the deletion request whose progress is being tracked. */
  deletion_id: string;
  /** Service responsible for carrying out this deletion step. */
  owner_service: string;
  /** Stable idempotency key used to avoid processing the same deletion operation twice. */
  operation_key: string;
  /** Current lifecycle state used to determine whether this record is active or usable. */
  status: string;
  /** Number of processing attempts made for this deletion step. */
  attempt_count: number;
  /** Reason some data must be retained; null when no retention exception is recorded. */
  retention_reason: string | null;
  /** Time the responsible service acknowledged the deletion step; null until acknowledged. */
  acknowledged_at: Date | null;
}
/**
 * Insert values for a {@link DeletionStep}; acknowledgment and retention details can remain unset until the owner responds.
 */
export type NewDeletionStep = Omit<DeletionStep, 'retention_reason' | 'acknowledged_at'> & Partial<Pick<DeletionStep, 'retention_reason' | 'acknowledged_at'>>;
