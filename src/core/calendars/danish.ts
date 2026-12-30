// Danish days: the birthdays of writers, designers, artists and thinkers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const DANISH: Calendar = {
  id: "danish",
  label: "Danish",
  about:
    "Birthdays of Danish writers, designers, artists and thinkers: H. C. Andersen, Karen Blixen, Søren Kierkegaard. And Sankthansaften, Midsummer's bonfires.",
  searchWord: "Denmark",
  dates: [
    { name: "Sankthansaften", about: "Midsummer bonfires", when: "06-23", kind: "tradition" },
    { name: "Victor Borge", about: "pianist, comedian", born: 1909, when: "01-03", kind: "people" },
    { name: "Inger Christensen", about: "poet", born: 1935, when: "01-16", kind: "people" },
    { name: "Johannes V. Jensen", about: "novelist", born: 1873, when: "01-20", kind: "people" },
    { name: "Halfdan Rasmussen", about: "poet", born: 1915, when: "01-29", kind: "people" },
    { name: "Finn Juhl", about: "furniture designer", born: 1912, when: "01-30", kind: "people" },
    {
      name: "Carl Theodor Dreyer",
      about: "film director",
      born: 1889,
      when: "02-03",
      kind: "people",
    },
    {
      name: "Arne Jacobsen",
      about: "architect, designer",
      born: 1902,
      when: "02-11",
      kind: "people",
    },
    { name: "Verner Panton", about: "designer", born: 1926, when: "02-13", kind: "people" },
    { name: "Asger Jorn", about: "painter", born: 1914, when: "03-03", kind: "people" },
    { name: "H. C. Andersen", about: "writer", born: 1805, when: "04-02", kind: "people" },
    {
      name: "Hans J. Wegner",
      about: "furniture designer",
      born: 1914,
      when: "04-02",
      kind: "people",
    },
    { name: "J. P. Jacobsen", about: "writer", born: 1847, when: "04-07", kind: "people" },
    { name: "Jørn Utzon", about: "architect", born: 1918, when: "04-09", kind: "people" },
    { name: "Karen Blixen", about: "writer", born: 1885, when: "04-17", kind: "people" },
    { name: "Søren Kierkegaard", about: "philosopher", born: 1813, when: "05-05", kind: "people" },
    { name: "Vilhelm Hammershøi", about: "painter", born: 1864, when: "05-15", kind: "people" },
    { name: "Yahya Hassan", about: "poet", born: 1995, when: "05-19", kind: "people" },
    { name: "Carl Nielsen", about: "composer", born: 1865, when: "06-09", kind: "people" },
    { name: "Michael Ancher", about: "painter", born: 1849, when: "06-09", kind: "people" },
    { name: "P. S. Krøyer", about: "painter", born: 1851, when: "07-23", kind: "people" },
    { name: "Henrik Pontoppidan", about: "novelist", born: 1857, when: "07-24", kind: "people" },
    {
      name: "Hans Christian Ørsted",
      about: "physicist",
      born: 1777,
      when: "08-14",
      kind: "people",
    },
    { name: "Anna Ancher", about: "painter", born: 1859, when: "08-18", kind: "people" },
    { name: "Per Kirkeby", about: "painter", born: 1938, when: "09-01", kind: "people" },
    {
      name: "N. F. S. Grundtvig",
      about: "writer, teacher",
      born: 1783,
      when: "09-08",
      kind: "people",
    },
    { name: "Asta Nielsen", about: "actor", born: 1881, when: "09-11", kind: "people" },
    { name: "Nanna Ditzel", about: "designer", born: 1923, when: "10-06", kind: "people" },
    { name: "Niels Bohr", about: "physicist", born: 1885, when: "10-07", kind: "people" },
    { name: "Kim Larsen", about: "singer", born: 1945, when: "10-23", kind: "people" },
    { name: "Benny Andersen", about: "poet", born: 1929, when: "11-07", kind: "people" },
    { name: "Bertel Thorvaldsen", about: "sculptor", born: 1770, when: "11-19", kind: "people" },
    { name: "Ludvig Holberg", about: "playwright", born: 1684, when: "12-03", kind: "people" },
    { name: "Tove Ditlevsen", about: "poet, novelist", born: 1917, when: "12-14", kind: "people" },
    { name: "Tycho Brahe", about: "astronomer", born: 1546, when: "12-14", kind: "people" },
    { name: "Klaus Rifbjerg", about: "writer", born: 1931, when: "12-15", kind: "people" },
  ],
};
