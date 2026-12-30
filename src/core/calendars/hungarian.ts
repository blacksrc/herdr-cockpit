// Hungarian days: the birthdays of poets, composers, photographers and film
// makers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   A magyar kultúra napja: since 1989, the day Kölcsey finished the anthem's
//     words. A magyar költészet napja: since 1964, on József Attila's birthday.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const HUNGARIAN: Calendar = {
  id: "hungarian",
  label: "Hungarian",
  about:
    "Birthdays of Hungarian poets, composers, photographers and film makers: Bartók Béla, Szabó Magda, Petőfi Sándor. And the days of culture and poetry.",
  searchWord: "Hungary",
  dates: [
    {
      name: "A magyar kultúra napja",
      about: "day of Hungarian culture",
      when: "01-22",
      kind: "culture",
    },
    { name: "A magyar költészet napja", about: "poetry day", when: "04-11", kind: "culture" },
    { name: "Petőfi Sándor", about: "poet", born: 1823, when: "01-01", kind: "people" },
    { name: "Nemes Nagy Ágnes", about: "poet", born: 1922, when: "01-03", kind: "people" },
    { name: "Molnár Ferenc", about: "playwright", born: 1878, when: "01-12", kind: "people" },
    { name: "Mikszáth Kálmán", about: "novelist", born: 1847, when: "01-16", kind: "people" },
    { name: "Madách Imre", about: "playwright", born: 1823, when: "01-20", kind: "people" },
    { name: "Jókai Mór", about: "novelist", born: 1825, when: "02-18", kind: "people" },
    { name: "Munkácsy Mihály", about: "painter", born: 1844, when: "02-20", kind: "people" },
    { name: "Arany János", about: "poet", born: 1817, when: "03-02", kind: "people" },
    { name: "Bartók Béla", about: "composer", born: 1881, when: "03-25", kind: "people" },
    {
      name: "Kosztolányi Dezső",
      about: "poet, novelist",
      born: 1885,
      when: "03-29",
      kind: "people",
    },
    { name: "Örkény István", about: "writer", born: 1912, when: "04-05", kind: "people" },
    { name: "Victor Vasarely", about: "painter", born: 1906, when: "04-09", kind: "people" },
    { name: "József Attila", about: "poet", born: 1905, when: "04-11", kind: "people" },
    { name: "Márai Sándor", about: "novelist", born: 1900, when: "04-11", kind: "people" },
    { name: "Esterházy Péter", about: "novelist", born: 1950, when: "04-14", kind: "people" },
    { name: "Radnóti Miklós", about: "poet", born: 1909, when: "05-05", kind: "people" },
    { name: "Heller Ágnes", about: "philosopher", born: 1929, when: "05-12", kind: "people" },
    {
      name: "Breuer Marcell",
      about: "architect, designer",
      born: 1902,
      when: "05-21",
      kind: "people",
    },
    { name: "Ligeti György", about: "composer", born: 1923, when: "05-28", kind: "people" },
    { name: "Weöres Sándor", about: "poet", born: 1913, when: "06-22", kind: "people" },
    { name: "André Kertész", about: "photographer", born: 1894, when: "07-02", kind: "people" },
    {
      name: "Csontváry Kosztka Tivadar",
      about: "painter",
      born: 1853,
      when: "07-05",
      kind: "people",
    },
    {
      name: "Moholy-Nagy László",
      about: "artist, Bauhaus",
      born: 1895,
      when: "07-20",
      kind: "people",
    },
    { name: "Tarr Béla", about: "film director", born: 1955, when: "07-21", kind: "people" },
    {
      name: "Kölcsey Ferenc",
      about: "poet, the anthem",
      born: 1790,
      when: "08-08",
      kind: "people",
    },
    { name: "Brassaï", about: "photographer", born: 1899, when: "09-09", kind: "people" },
    { name: "Jancsó Miklós", about: "film director", born: 1921, when: "09-27", kind: "people" },
    { name: "Szabó Magda", about: "novelist", born: 1917, when: "10-05", kind: "people" },
    { name: "Liszt Ferenc", about: "composer", born: 1811, when: "10-22", kind: "people" },
    { name: "Robert Capa", about: "photographer", born: 1913, when: "10-22", kind: "people" },
    { name: "Kertész Imre", about: "novelist", born: 1929, when: "11-09", kind: "people" },
    { name: "Ady Endre", about: "poet", born: 1877, when: "11-22", kind: "people" },
    { name: "Babits Mihály", about: "poet", born: 1883, when: "11-26", kind: "people" },
    { name: "Pilinszky János", about: "poet", born: 1921, when: "11-27", kind: "people" },
    { name: "Kodály Zoltán", about: "composer", born: 1882, when: "12-16", kind: "people" },
  ],
};
