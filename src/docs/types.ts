export interface DocEntry {
  category: string;
  name: string;
  /** Native signature or API name for the selected target. */
  signature: string;
  summary: string;
  /** A ready-to-read snippet; may be several lines. */
  example: string;
  /** Edge cases, pitfalls and deeper teaching notes, shown as bullets. */
  notes?: string[];
}
