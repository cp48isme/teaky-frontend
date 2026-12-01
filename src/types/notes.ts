/** A note is one audit row (backend #339): `note_added`, the text in
 * `details.text`, the author by name on the order's trail. */
export interface NoteRequest {
  text: string;
}

export interface AuditTrailEntry {
  id: string;
  timestamp: string;
  action: string;
  user_id: string | null;
  author_name: string;
  resource_type: string | null;
  resource_id: string | null;
  details: Record<string, unknown> | null;
}

export interface OrderAuditTrail {
  order_id: string;
  entries: AuditTrailEntry[];
}
