export const peso = (n) =>
  '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TZ = 'Asia/Manila';

/** "2026-11-28T05:17:00+00:00" -> "Nov 28, 1:17 PM" in Philippine time */
export const fmtTime = (iso) =>
  iso
    ? new Intl.DateTimeFormat('en-PH', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
    : '';

export const fmtDay = (ymd) =>
  new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(ymd + 'T00:00:00Z'));

/** Today as YYYY-MM-DD in Philippine time (for date inputs). */
export const todayYmd = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
