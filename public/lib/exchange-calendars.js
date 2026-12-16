// Exchange calendars: weekday closures and special sessions, by EXCHANGES key (public/lib/markets.js).
// An exchange without an entry keeps its regular weekday hours. Only add a year after the exchange
// has published its official schedule for it. Special sessions are in minutes after local midnight
// and override weekends and closures; they model the exchange-wide normal session, not
// symbol-specific auctions. `extended` gives a special day's sessions with extended hours shown,
// for exchanges that have them (public/lib/markets.js EXTENDED).

// NSE and BSE publish the same equity-segment holiday list.
// 2026 annual circular: https://nsearchives.nseindia.com/content/circulars/CMTR71775.pdf
// January 15 amendment: https://nsearchives.nseindia.com/content/circulars/CMTR72260.pdf
// Budget session: https://nsearchives.nseindia.com/content/circulars/CMTR72349.pdf
// Muhurat session: https://archives.nseindia.com/content/circulars/CMTR76941.pdf
const INDIA = {
  years: [2026],
  holidays: {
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
  },
  special: {
    "2026-02-01": [[555, 930]], // Union Budget, 09:15–15:30
    "2026-11-08": [[860, 930]], // Muhurat trading, 14:20–15:30
  },
};

// NYSE core equity session, including observed holidays and 13:00 early closes.
// https://www.nyse.com/trade/hours-calendars
const US_EARLY_EXTENDED = [[240, 570], [570, 780], [780, 1020]];
const US = {
  years: [2026, 2027],
  holidays: {
    "2026-01-01": "New Year's Day",
    "2026-01-19": "Martin Luther King Jr. Day",
    "2026-02-16": "Washington's Birthday",
    "2026-04-03": "Good Friday",
    "2026-05-25": "Memorial Day",
    "2026-06-19": "Juneteenth",
    "2026-07-03": "Independence Day",
    "2026-09-07": "Labor Day",
    "2026-11-26": "Thanksgiving Day",
    "2026-12-25": "Christmas",
    "2027-01-01": "New Year's Day",
    "2027-01-18": "Martin Luther King Jr. Day",
    "2027-02-15": "Washington's Birthday",
    "2027-03-26": "Good Friday",
    "2027-05-31": "Memorial Day",
    "2027-06-18": "Juneteenth",
    "2027-07-05": "Independence Day",
    "2027-09-06": "Labor Day",
    "2027-11-25": "Thanksgiving Day",
    "2027-12-24": "Christmas",
  },
  special: {
    "2026-11-27": [[570, 780]],
    "2026-12-24": [[570, 780]],
    "2027-11-26": [[570, 780]],
  },
  // On early-close days the after-hours session runs 13:00–17:00.
  extended: {
    "2026-11-27": US_EARLY_EXTENDED,
    "2026-12-24": US_EARLY_EXTENDED,
    "2027-11-26": US_EARLY_EXTENDED,
  },
};

// LSE cash equities. On half days the closing process begins at 12:30 London time;
// this marks the end of continuous trading, not the final auction print.
// https://www.londonstockexchange.com/en/resources/markets-products/business-days
// Full 2026 schedule (London Stock Exchange column, pages 1–2):
// https://docs.londonstockexchange.com/sites/default/files/documents/turquoise-calendar-2026_0.pdf
const LSE = {
  years: [2026, 2027],
  holidays: {
    "2026-01-01": "New Year's Day",
    "2026-04-03": "Good Friday",
    "2026-04-06": "Easter Monday",
    "2026-05-04": "Early May Bank Holiday",
    "2026-05-25": "Spring Bank Holiday",
    "2026-08-31": "Summer Bank Holiday",
    "2026-12-25": "Christmas Day",
    "2026-12-28": "Boxing Day (substitute)",
    "2027-01-01": "New Year's Day",
    "2027-03-26": "Good Friday",
    "2027-03-29": "Easter Monday",
    "2027-05-03": "Early May Bank Holiday",
    "2027-05-31": "Spring Bank Holiday",
    "2027-08-30": "Summer Bank Holiday",
    "2027-12-27": "Christmas Day (substitute)",
    "2027-12-28": "Boxing Day (substitute)",
  },
  special: {
    "2026-12-24": [[480, 750]],
    "2026-12-31": [[480, 750]],
    "2027-12-24": [[480, 750]],
    "2027-12-31": [[480, 750]],
  },
};

export const CALENDARS = { NSE: INDIA, BSE: INDIA, US, LSE };
