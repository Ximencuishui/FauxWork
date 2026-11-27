function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function dateKey(value) {
  const d = value || new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function shiftDate(key, days) {
  const parts = key.split('-');
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

function dayDistance(from, to) {
  const a = from.split('-');
  const b = to.split('-');
  return Math.round(
    (Date.UTC(Number(b[0]), Number(b[1]) - 1, Number(b[2])) -
      Date.UTC(Number(a[0]), Number(a[1]) - 1, Number(a[2]))) /
      86400000,
  );
}

function shortDate(key) {
  const parts = key.split('-');
  return Number(parts[1]) + '/' + Number(parts[2]);
}

function monthKeys(key) {
  const parts = key.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const last = new Date(year, month, 0).getDate();
  const list = [];
  for (let i = 1; i <= last; i += 1) list.push(year + '-' + pad(month) + '-' + pad(i));
  return list;
}

module.exports = {
  dateKey: dateKey,
  shiftDate: shiftDate,
  dayDistance: dayDistance,
  shortDate: shortDate,
  monthKeys: monthKeys,
};
