import { Controller, Get } from '@nestjs/common';
import { Authorize } from '@common';
import { RULES } from '@domain';
import type { Rules } from '@domain';

/** The deadlines and constants of the business rules, so the front end keeps no copy (spec RN-PRZ-06). */
@Controller('rules')
export class RulesController {
  @Authorize('self.access')
  @Get()
  get(): Rules {
    return RULES;
  }
}
