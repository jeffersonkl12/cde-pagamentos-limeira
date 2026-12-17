import {
  effectiveProposalStatus,
  proposalExpiresOn,
  suggestedPlan,
} from './proposal';

describe('proposal rules', () => {
  it('is valid through issue date + validity days, in calendar days, and expired after (RN-PRO-04)', () => {
    expect(proposalExpiresOn('2026-12-01', 15)).toBe('2026-12-16');
    expect(
      effectiveProposalStatus('open', '2026-12-01', 15, '2026-12-16'),
    ).toBe('open');
    expect(
      effectiveProposalStatus('open', '2026-12-01', 15, '2026-12-17'),
    ).toBe('expired');
  });

  it('only an open proposal expires', () => {
    expect(
      effectiveProposalStatus('revision', '2026-01-01', 15, '2026-12-17'),
    ).toBe('revision');
    expect(
      effectiveProposalStatus('approved', '2026-01-01', 15, '2026-12-17'),
    ).toBe('approved');
  });

  it('suggests Lite for architecture and structure only, Full otherwise (RN-PRO-03)', () => {
    expect(suggestedPlan(['ARQ'])).toBe('Lite');
    expect(suggestedPlan(['ARQ', 'EST'])).toBe('Lite');
    expect(suggestedPlan(['EST', 'ARQ'])).toBe('Lite');
    expect(suggestedPlan(['ARQ', 'HID'])).toBe('Full');
    expect(suggestedPlan(['ARQ', 'EST', 'HID', 'ELE'])).toBe('Full');
  });
});
