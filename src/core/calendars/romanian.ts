// Romanian days: the birthdays of poets, composers, artists and playwrights.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Ziua Culturii Naționale: 15 January, Mihai Eminescu's birthday.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const ROMANIAN: Calendar = {
  id: "romanian",
  label: "Romanian",
  about:
    "Birthdays of Romanian poets, composers, artists and playwrights: Mihai Eminescu, Constantin Brâncuși, George Enescu. And Culture Day, Dragobete and Mărțișor.",
  searchWord: "Romania",
  dates: [
    {
      name: "Ziua Culturii Naționale",
      about: "day of Romanian culture",
      when: "01-15",
      kind: "culture",
    },
    { name: "Dragobete", about: "day of love and spring", when: "02-24", kind: "tradition" },
    { name: "Mărțișor", about: "first day of spring", when: "03-01", kind: "tradition" },
    { name: "Clara Haskil", about: "pianist", born: 1895, when: "01-07", kind: "people" },
    { name: "Mihai Eminescu", about: "poet", born: 1850, when: "01-15", kind: "people" },
    { name: "Ștefan Luchian", about: "painter", born: 1868, when: "02-01", kind: "people" },
    { name: "Ion Luca Caragiale", about: "playwright", born: 1852, when: "02-13", kind: "people" },
    { name: "Constantin Brâncuși", about: "sculptor", born: 1876, when: "02-19", kind: "people" },
    { name: "Marin Sorescu", about: "poet", born: 1936, when: "02-29", kind: "people" },
    { name: "Theodor Aman", about: "painter", born: 1831, when: "03-20", kind: "people" },
    { name: "Nichita Stănescu", about: "poet", born: 1933, when: "03-31", kind: "people" },
    { name: "Dinu Lipatti", about: "pianist", born: 1917, when: "04-01", kind: "people" },
    { name: "Magda Isanos", about: "poet", born: 1916, when: "04-17", kind: "people" },
    { name: "Tristan Tzara", about: "poet, Dada", born: 1896, when: "04-28", kind: "people" },
    { name: "Lucian Blaga", about: "poet, philosopher", born: 1895, when: "05-09", kind: "people" },
    { name: "Nicolae Grigorescu", about: "painter", born: 1838, when: "05-15", kind: "people" },
    {
      name: "Matei Călinescu",
      about: "literary critic",
      born: 1934,
      when: "06-15",
      kind: "people",
    },
    { name: "Victor Brauner", about: "painter", born: 1903, when: "06-15", kind: "people" },
    { name: "Sergiu Celibidache", about: "conductor", born: 1912, when: "07-11", kind: "people" },
    { name: "Gellu Naum", about: "poet", born: 1915, when: "08-01", kind: "people" },
    { name: "Panait Istrati", about: "novelist", born: 1884, when: "08-10", kind: "people" },
    { name: "George Enescu", about: "composer", born: 1881, when: "08-19", kind: "people" },
    { name: "Max Blecher", about: "writer", born: 1909, when: "09-08", kind: "people" },
    { name: "George Bacovia", about: "poet", born: 1881, when: "09-17", kind: "people" },
    { name: "Maria Tănase", about: "singer", born: 1913, when: "09-25", kind: "people" },
    { name: "Ciprian Porumbescu", about: "composer", born: 1853, when: "10-14", kind: "people" },
    {
      name: "Mihail Sebastian",
      about: "playwright, novelist",
      born: 1907,
      when: "10-18",
      kind: "people",
    },
    { name: "Paul Celan", about: "poet", born: 1920, when: "11-23", kind: "people" },
    {
      name: "Eugen Ionescu",
      about: "playwright, known as Ionesco",
      born: 1909,
      when: "11-26",
      kind: "people",
    },
    {
      name: "Hortensia Papadat-Bengescu",
      about: "novelist",
      born: 1876,
      when: "12-08",
      kind: "people",
    },
  ],
};
