export class FileResponse {
  id!: string;
  name!: string;
  mime!: string;
  size!: number;
  sha256!: string;
  purpose!: string;
  /** `pending` until a command links it, then `linked`. */
  status!: string;
  /** `pending` while ClamAV has not looked at it: the file cannot be downloaded yet. */
  scanStatus!: string;
  /** Counted per name inside the project or proposal; a new upload of a name is a new version. */
  version!: number | null;
  uploadedAt!: string;
}
