// UK days: bank holidays in England and Wales, the designated days for flying
// the Union Flag, traditions and the birthdays of writers, artists, musicians and
// thinkers.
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
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const UK: Calendar = {
  id: "uk",
  label: "UK",
  about:
    "Bank holidays in England and Wales, the Union Flag's designated days, and traditions. And birthdays of writers, artists and thinkers: Jane Austen, Charles Dickens, David Bowie.",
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

    // Birthdays.
    { name: "J. R. R. Tolkien", about: "writer", born: 1892, when: "01-03", kind: "people" },
    { name: "David Bowie", about: "musician", born: 1947, when: "01-08", kind: "people" },
    { name: "Barbara Hepworth", about: "sculptor", born: 1903, when: "01-10", kind: "people" },
    { name: "Lord Byron", about: "poet", born: 1788, when: "01-22", kind: "people" },
    { name: "Virginia Woolf", about: "novelist", born: 1882, when: "01-25", kind: "people" },
    { name: "Lewis Carroll", about: "writer, Alice", born: 1832, when: "01-27", kind: "people" },
    { name: "Charles Dickens", about: "novelist", born: 1812, when: "02-07", kind: "people" },
    { name: "Charles Darwin", about: "naturalist", born: 1809, when: "02-12", kind: "people" },
    { name: "Douglas Adams", about: "writer", born: 1952, when: "03-11", kind: "people" },
    {
      name: "William Morris",
      about: "designer, writer",
      born: 1834,
      when: "03-24",
      kind: "people",
    },
    { name: "William Wordsworth", about: "poet", born: 1770, when: "04-07", kind: "people" },
    { name: "Charlie Chaplin", about: "film maker", born: 1889, when: "04-16", kind: "people" },
    { name: "Charlotte Brontë", about: "novelist", born: 1816, when: "04-21", kind: "people" },
    { name: "J. M. W. Turner", about: "painter", born: 1775, when: "04-23", kind: "people" },
    {
      name: "Mary Wollstonecraft",
      about: "philosopher",
      born: 1759,
      when: "04-27",
      kind: "people",
    },
    { name: "Terry Pratchett", about: "writer", born: 1948, when: "04-28", kind: "people" },
    { name: "David Hume", about: "philosopher", born: 1711, when: "05-07", kind: "people" },
    { name: "Bertrand Russell", about: "philosopher", born: 1872, when: "05-18", kind: "people" },
    { name: "John Stuart Mill", about: "philosopher", born: 1806, when: "05-20", kind: "people" },
    {
      name: "Arthur Conan Doyle",
      about: "writer, Sherlock Holmes",
      born: 1859,
      when: "05-22",
      kind: "people",
    },
    { name: "Edward Elgar", about: "composer", born: 1857, when: "06-02", kind: "people" },
    { name: "Thomas Hardy", about: "novelist", born: 1840, when: "06-02", kind: "people" },
    { name: "John Constable", about: "painter", born: 1776, when: "06-11", kind: "people" },
    { name: "Alan Turing", about: "mathematician", born: 1912, when: "06-23", kind: "people" },
    { name: "George Orwell", about: "writer", born: 1903, when: "06-25", kind: "people" },
    {
      name: "Beatrix Potter",
      about: "writer, illustrator",
      born: 1866,
      when: "07-28",
      kind: "people",
    },
    { name: "Emily Brontë", about: "novelist", born: 1818, when: "07-30", kind: "people" },
    { name: "Henry Moore", about: "sculptor", born: 1898, when: "07-30", kind: "people" },
    { name: "Alfred Hitchcock", about: "film director", born: 1899, when: "08-13", kind: "people" },
    { name: "Walter Scott", about: "novelist", born: 1771, when: "08-15", kind: "people" },
    { name: "John Locke", about: "philosopher", born: 1632, when: "08-29", kind: "people" },
    {
      name: "Mary Shelley",
      about: "novelist, Frankenstein",
      born: 1797,
      when: "08-30",
      kind: "people",
    },
    { name: "Agatha Christie", about: "novelist", born: 1890, when: "09-15", kind: "people" },
    { name: "Gustav Holst", about: "composer", born: 1874, when: "09-21", kind: "people" },
    { name: "John Lennon", about: "musician", born: 1940, when: "10-09", kind: "people" },
    { name: "Doris Lessing", about: "novelist", born: 1919, when: "10-22", kind: "people" },
    { name: "Dylan Thomas", about: "poet", born: 1914, when: "10-27", kind: "people" },
    { name: "John Keats", about: "poet", born: 1795, when: "10-31", kind: "people" },
    {
      name: "Robert Louis Stevenson",
      about: "novelist",
      born: 1850,
      when: "11-13",
      kind: "people",
    },
    { name: "Benjamin Britten", about: "composer", born: 1913, when: "11-22", kind: "people" },
    { name: "George Eliot", about: "novelist", born: 1819, when: "11-22", kind: "people" },
    { name: "William Blake", about: "poet, painter", born: 1757, when: "11-28", kind: "people" },
    { name: "John Milton", about: "poet", born: 1608, when: "12-09", kind: "people" },
    { name: "Ada Lovelace", about: "mathematician", born: 1815, when: "12-10", kind: "people" },
    { name: "Jane Austen", about: "novelist", born: 1775, when: "12-16", kind: "people" },
    { name: "Isaac Newton", about: "physicist", born: 1642, when: "12-25", kind: "people" },
  ],
};
