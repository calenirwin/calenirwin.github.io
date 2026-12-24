// Only the birth month is known. Count whole years at the July boundary in Ontario.
const years = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen', 'twenty'];

export function ageAdjective(birth, now = new Date()) {
  const [year, month] = birth.split('-').map(Number);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: 'numeric',
  }).formatToParts(now);
  const current = kind => Number(parts.find(part => part.type === kind).value);
  const age = current('year') - year - Number(current('month') < month);
  return age > 0 ? (years[age] || age) + '-year-old' : '';
}
