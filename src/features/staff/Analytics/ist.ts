// Cached IST formatters shared by the Analytics charts and tables (the page reads in IST, not the browser zone).
const IST = { timeZone: 'Asia/Kolkata' } as const;
const stamp = new Intl.DateTimeFormat('en-IN', { ...IST, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const time = new Intl.DateTimeFormat('en-IN', { ...IST, hour: '2-digit', minute: '2-digit', hour12: false });
const date = new Intl.DateTimeFormat('en-IN', { ...IST, day: '2-digit', month: 'short' });

export const fmtStamp = (iso: string) => stamp.format(new Date(iso));
export const fmtTimeIst = (iso: string) => time.format(new Date(iso));
export const fmtDateIst = (iso: string) => date.format(new Date(iso));
