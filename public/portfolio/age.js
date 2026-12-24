// Birthdays are known to the month. Toronto determines the month boundary.
export function ageInWords(birth, now = new Date()) {
  const [year, month] = birth.split('-').map(Number);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: 'numeric',
  }).formatToParts(now);
  const current = kind => Number(parts.find(part => part.type === kind).value);
  const total = (current('year') - year) * 12 + current('month') - month;
  if (total < 1) return '';
  const unit = (n, word) => n ? n + ' ' + word + (n === 1 ? '' : 's') : '';
  return [unit(Math.floor(total / 12), 'year'), unit(total % 12, 'month')].filter(Boolean).join(', ') + ' old';
}
