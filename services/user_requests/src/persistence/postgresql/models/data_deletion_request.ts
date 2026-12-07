
/**
 * The status and timing of a request to remove an account's data across owning services.
 * DeletionStep records each affected service's cleanup acknowledgment or retention reason.
 */
export interface DataDeletionRequest {
  /** Identifier of the deletion request whose progress is being tracked. */
  deletion_id: string;
  /** Stable identifier used to associate account settings and activity with a person. */
  account_id: string;
  /** Current lifecycle state used to determine whether this record is active or usable. */
  status: string;
  /** Time the account deletion was requested. */
  requested_at: Date;
  /** Time deletion processing finished; null while the request is unfinished. */
  completed_at: Date | null;
}
/**
 * Insert values for a {@link DataDeletionRequest}; the completion timestamp can remain unset.
 */
export type NewDataDeletionRequest = Omit<DataDeletionRequest, 'completed_at'> & Partial<Pick<DataDeletionRequest, 'completed_at'>>;
