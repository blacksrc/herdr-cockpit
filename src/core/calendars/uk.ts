// UK days: bank holidays in England and Wales, the designated days for flying
// the Union Flag, and traditions.
//
// Sources
//   Bank holidays: gov.uk/bank-holidays (England and Wales), under the Banking
//     and Financial Dealings Act 1971. One that falls on a weekend moves to the
//     next weekday that isn't one already. One-off bank holidays (a coronation,
//     a jubilee) are proclaimed each time and can't be worked out.
//   Flag days: "Union Flag flying guidance for UK government buildings",
//     gov.uk/guidance/designated-days-for-union-flag-flying (updated 28 January
//     2026). The King's Official Birthday and the Parliament days change every
//     year, so they're left out.
//   Traditions: Mothering Sunday is three weeks before Easter Sunday, Pancake
//     Day (Shrove Tuesday) 47 days before it, and Father's Day is the third
//     Sunday in June.

import type { Calendar } from "../dates.ts";

export const UK: Calendar = {
  id: "uk",
  label: "UK",
  about: "Bank holidays in England and Wales, the Union Flag's designated days, and traditions.",
  searchWord: "UK",
  dates: [
    { name: "New Year's Day", when: "01-01", kind: "dayOff", substitute: true },
    { name: "Burns Night", about: "Robert Burns's birthday", when: "01-25", kind: "people" },
    { name: "Valentine's Day", when: "02-14", kind: "tradition" },
    { name: "Pancake Day", about: "Shrove Tuesday", when: "easter-47", kind: "tradition" },
    { name: "St David's Day", about: "Wales", when: "03-01", kind: "flag" },
    { name: "Commonwealth Day", when: "2-mon:03", kind: "flag" },
    { name: "St Patrick's Day", about: "Northern Ireland", when: "03-17", kind: "flag" },
    { name: "Mother's Day", about: "Mothering Sunday", when: "easter-21", kind: "tradition" },
    { name: "Good Friday", when: "easter-2", kind: "dayOff" },
    { name: "Easter Monday", when: "easter+1", kind: "dayOff" },
    { name: "The King's wedding anniversary", when: "04-09", kind: "flag" },
    { name: "St George's Day", about: "England", when: "04-23", kind: "flag" },
    {
      name: "Shakespeare Day",
      about: "his birthday, by tradition",
      when: "04-23",
      kind: "people",
      search: "Shakespeare's birthday",
    },
    { name: "Early May bank holiday", when: "1-mon:05", kind: "dayOff" },
    { name: "Coronation Day", about: "King Charles III, 2023", when: "05-06", kind: "flag" },
    { name: "Spring bank holiday", when: "last-mon:05", kind: "dayOff" },
    { name: "Father's Day", when: "3-sun:06", kind: "tradition" },
    { name: "The Prince of Wales's birthday", when: "06-21", kind: "people" },
    { name: "The Queen's birthday", when: "07-17", kind: "people" },
    { name: "Summer bank holiday", when: "last-mon:08", kind: "dayOff" },
    { name: "The King's accession", about: "2022", when: "09-08", kind: "flag" },
    { name: "Halloween", when: "10-31", kind: "tradition" },
    { name: "Bonfire Night", about: "Guy Fawkes Night", when: "11-05", kind: "tradition" },
    { name: "Armistice Day", about: "two minutes' silence at 11am", when: "11-11", kind: "flag" },
    { name: "Remembrance Sunday", when: "2-sun:11", kind: "flag" },
    { name: "The King's birthday", when: "11-14", kind: "people" },
    { name: "St Andrew's Day", about: "Scotland", when: "11-30", kind: "flag" },
    { name: "Christmas Eve", when: "12-24", kind: "tradition" },
    { name: "Christmas Day", when: "12-25", kind: "dayOff", substitute: true },
    { name: "Boxing Day", when: "12-26", kind: "dayOff", substitute: true },
    { name: "New Year's Eve", when: "12-31", kind: "tradition" },
  ],
};
