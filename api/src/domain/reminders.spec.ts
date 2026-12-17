import { deadlineReminder } from './reminders';

// 2027-03-10 is a Wednesday.
const DUE = '2027-03-10';

describe('deadlineReminder (spec RN-PRZ-05)', () => {
  it('reminds two business days ahead, on the day, and every 3 business days after', () => {
    expect(deadlineReminder(DUE, '2027-03-08')).toEqual({
      moment: 'ahead',
      marker: 'T-2',
    });
    expect(deadlineReminder(DUE, DUE)).toEqual({ moment: 'due', marker: 'D0' });
    expect(deadlineReminder(DUE, '2027-03-15')).toEqual({
      moment: 'overdue',
      marker: 'L+3',
    });
    expect(deadlineReminder(DUE, '2027-03-18')).toEqual({
      moment: 'overdue',
      marker: 'L+6',
    });
  });

  it('is quiet on the days in between', () => {
    for (const day of [
      '2027-03-05',
      '2027-03-09',
      '2027-03-11',
      '2027-03-12',
      '2027-03-16',
      '2027-03-17',
    ]) {
      expect(deadlineReminder(DUE, day)).toBeNull();
    }
  });

  it('never reminds on a weekend, even when a count lands there', () => {
    // Saturday 13th and Sunday 14th: business-day counts 2 after the due date.
    expect(deadlineReminder(DUE, '2027-03-13')).toBeNull();
    expect(deadlineReminder(DUE, '2027-03-14')).toBeNull();
    // A deadline on Monday is two business days ahead on the Thursday before.
    expect(deadlineReminder('2027-03-15', '2027-03-11')?.marker).toBe('T-2');
    expect(deadlineReminder('2027-03-15', '2027-03-13')).toBeNull();
  });

  it('takes another lead for the alerts to Limeira', () => {
    expect(deadlineReminder(DUE, '2027-03-09', 1)?.marker).toBe('T-1');
    expect(deadlineReminder(DUE, '2027-03-08', 1)).toBeNull();
  });
});
