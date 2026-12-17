import { Controller, Get, Post, Type } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Authorize } from './authorize.decorator';
import { Public } from './policy.decorators';
import { PolicyCoverage } from './policy-coverage.service';

@Controller('covered')
class CoveredController {
  @Public()
  @Get('open')
  open(): string {
    return 'open';
  }

  @Authorize('proposal.view')
  @Get('guarded')
  guarded(): string {
    return 'guarded';
  }

  /** Not a route (no HTTP decorator), so it needs no policy. */
  helper(): string {
    return 'helper';
  }
}

@Public()
@Controller('public-class')
class PublicClassController {
  @Get()
  read(): string {
    return 'read';
  }
}

@Controller('rogue')
class RogueController {
  @Post('forgotten')
  forgotten(): string {
    return 'no policy';
  }

  @Authorize('audit.view')
  @Get('fine')
  fine(): string {
    return 'fine';
  }
}

async function coverageFor(
  controllers: Type<unknown>[],
): Promise<PolicyCoverage> {
  const moduleRef = await Test.createTestingModule({
    imports: [DiscoveryModule],
    controllers,
    providers: [PolicyCoverage],
  }).compile();
  return moduleRef.get(PolicyCoverage);
}

describe('PolicyCoverage (deny by default, SEG-07)', () => {
  it('accepts controllers whose routes are public or carry a policy', async () => {
    const coverage = await coverageFor([
      CoveredController,
      PublicClassController,
    ]);

    expect(coverage.routesWithoutPolicy()).toEqual([]);
    expect(() => coverage.onApplicationBootstrap()).not.toThrow();
  });

  it('names every route that has neither @Public() nor @Authorize()', async () => {
    const coverage = await coverageFor([CoveredController, RogueController]);

    expect(coverage.routesWithoutPolicy()).toEqual([
      'RogueController.forgotten',
    ]);
    expect(() => coverage.onApplicationBootstrap()).toThrow(
      /RogueController\.forgotten/,
    );
  });
});
