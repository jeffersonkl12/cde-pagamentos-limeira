export class ConversionResponse {
  /** `pending`, `running`, `done` or `failed`. */
  status!: string;
  attempts!: number;
  /** Size of the `.frag`, once it is ready. */
  size!: number | null;
  /** Why the last try failed; never more than a short message. */
  error!: string | null;
  finishedAt!: string | null;
}
