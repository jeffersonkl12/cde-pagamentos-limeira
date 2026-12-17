import { IsIn, IsOptional } from 'class-validator';
import { PageQuery } from '@common';

export class NoticesQuery extends PageQuery {
  /** `true` lists only what the person has not read yet. */
  @IsOptional()
  @IsIn(['true', 'false'])
  unread?: string;
}
