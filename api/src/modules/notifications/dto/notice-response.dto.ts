import type { JsonValue } from '@common';

export class NoticeResponse {
  id!: number;
  event!: string;
  projectId!: string | null;
  params!: { readonly [key: string]: JsonValue };
  createdAt!: string;
  read!: boolean;
}

export class UnreadCountResponse {
  unread!: number;
}
