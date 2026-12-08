// NSE Capital Market weekday closures. Only add a year after its official schedule is published.
// 2026 annual circular: https://nsearchives.nseindia.com/content/circulars/CMTR71775.pdf
// January 15 amendment: https://nsearchives.nseindia.com/content/circulars/CMTR72260.pdf
export const NSE_HOLIDAYS = {
  "2026-01-15": "Maharashtra Municipal Corporation Election",
  "2026-01-26": "Republic Day",
  "2026-03-03": "Holi",
  "2026-03-26": "Shri Ram Navami",
  "2026-03-31": "Shri Mahavir Jayanti",
  "2026-04-03": "Good Friday",
  "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
  "2026-05-01": "Maharashtra Day",
  "2026-05-28": "Bakri Id",
  "2026-06-26": "Muharram",
  "2026-09-14": "Ganesh Chaturthi",
  "2026-10-02": "Mahatma Gandhi Jayanti",
  "2026-10-20": "Dussehra",
  "2026-11-10": "Diwali Balipratipada",
  "2026-11-24": "Guru Nanak Jayanti",
  "2026-12-25": "Christmas",
};
export const HOLIDAY_YEARS = [2026];

// NSE Capital Market special sessions, in minutes after midnight IST. These override weekdays
// and holiday closures. This models the exchange-wide normal cash session, not symbol-specific
// auctions or other segments (the Muhurat CAS securities stopped continuous trading at 15:15).
// Budget: https://nsearchives.nseindia.com/content/circulars/CMTR72349.pdf
// Muhurat: https://archives.nseindia.com/content/circulars/CMTR76941.pdf
export const NSE_SPECIAL_SESSIONS = {
  "2026-02-01": [[555, 930]], // 09:15–15:30
  "2026-11-08": [[860, 930]], // 14:20–15:30, non-CAS securities
};
