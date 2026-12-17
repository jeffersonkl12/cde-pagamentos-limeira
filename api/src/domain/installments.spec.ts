import {
  agingBucket,
  daysOverdue,
  installmentStatus,
  milestoneOf,
} from './installments';
import type { InstallmentFacts } from './installments';

const TODAY = '2027-03-10';

function facts(change: Partial<InstallmentFacts>): InstallmentFacts {
  return {
    released: true,
    paid: false,
    dueOn: '2027-03-12',
    latestReceipt: null,
    today: TODAY,
    ...change,
  };
}

describe('installmentStatus', () => {
  it.each([
    ['not released', { released: false, dueOn: null }, 'planned'],
    ['billed, on time', {}, 'charged'],
    ['billed, due today', { dueOn: TODAY }, 'charged'],
    ['past its due date', { dueOn: '2027-03-09' }, 'overdue'],
    ['receipt waiting', { latestReceipt: 'sent' }, 'receipt_sent'],
    [
      'receipt waiting after the due date',
      { dueOn: '2027-03-01', latestReceipt: 'sent' },
      'receipt_sent',
    ],
    [
      'receipt returned in time',
      { latestReceipt: 'returned' },
      'receipt_returned',
    ],
    [
      'receipt returned after the due date',
      { dueOn: '2027-03-01', latestReceipt: 'returned' },
      'overdue',
    ],
    ['paid', { paid: true, latestReceipt: 'confirmed' }, 'paid'],
    ['paid after the due date', { paid: true, dueOn: '2027-03-01' }, 'paid'],
    ['released with no charge yet', { dueOn: null }, 'charged'],
  ] as const)('%s', (_name, change, expected) => {
    expect(installmentStatus(facts(change))).toBe(expected);
  });
});

describe('daysOverdue and agingBucket', () => {
  it('counts calendar days and never goes negative', () => {
    expect(daysOverdue('2027-03-09', TODAY)).toBe(1);
    expect(daysOverdue('2027-02-08', TODAY)).toBe(30);
    expect(daysOverdue(TODAY, TODAY)).toBe(0);
    expect(daysOverdue('2027-03-20', TODAY)).toBe(0);
  });

  it.each([
    [1, '1-7'],
    [7, '1-7'],
    [8, '8-30'],
    [30, '8-30'],
    [31, '31+'],
    [400, '31+'],
  ] as const)('%i days late falls in %s', (days, bucket) => {
    expect(agingBucket(days)).toBe(bucket);
  });
});

describe('milestoneOf', () => {
  it('names the three installments and refuses the others', () => {
    expect(milestoneOf(1)).toBe('contract_signed');
    expect(milestoneOf(2)).toBe('basic_approved');
    expect(milestoneOf(3)).toBe('executive_approved');
    expect(milestoneOf(0)).toBeNull();
    expect(milestoneOf(4)).toBeNull();
  });
});
