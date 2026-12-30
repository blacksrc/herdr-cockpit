// Greek days: the birthdays of poets, composers, painters and film makers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   World Greek Language Day: 9 February, when Dionysios Solomos died.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const GREEK: Calendar = {
  id: "greek",
  label: "Greek",
  about:
    "Birthdays of Greek poets, composers, painters and film makers: C. P. Cavafy, Maria Callas, Nikos Kazantzakis. And Greek Language Day.",
  searchWord: "Greece",
  dates: [
    {
      name: "World Greek Language Day",
      about: "the day the poet Solomos died",
      when: "02-09",
      kind: "culture",
    },
    { name: "Kostis Palamas", about: "poet", born: 1859, when: "01-13", kind: "people" },
    { name: "Yannis Tsarouchis", about: "painter", born: 1910, when: "01-13", kind: "people" },
    { name: "Dido Sotiriou", about: "novelist", born: 1909, when: "02-18", kind: "people" },
    {
      name: "Nikos Hadjikyriakos-Ghika",
      about: "painter",
      born: 1906,
      when: "02-26",
      kind: "people",
    },
    { name: "Nikos Kazantzakis", about: "novelist", born: 1883, when: "03-02", kind: "people" },
    {
      name: "Alexandros Papadiamantis",
      about: "writer",
      born: 1851,
      when: "03-04",
      kind: "people",
    },
    { name: "Georgios Vizyinos", about: "writer", born: 1849, when: "03-08", kind: "people" },
    {
      name: "Cornelius Castoriadis",
      about: "philosopher",
      born: 1922,
      when: "03-11",
      kind: "people",
    },
    { name: "Giorgos Seferis", about: "poet", born: 1900, when: "03-13", kind: "people" },
    { name: "Vangelis", about: "composer", born: 1943, when: "03-29", kind: "people" },
    { name: "Dionysios Solomos", about: "poet", born: 1798, when: "04-08", kind: "people" },
    { name: "Yannis Moralis", about: "painter", born: 1916, when: "04-23", kind: "people" },
    {
      name: "Theo Angelopoulos",
      about: "film director",
      born: 1935,
      when: "04-27",
      kind: "people",
    },
    { name: "C. P. Cavafy", about: "poet", born: 1863, when: "04-29", kind: "people" },
    { name: "Yiannis Ritsos", about: "poet", born: 1909, when: "05-01", kind: "people" },
    {
      name: "Markos Vamvakaris",
      about: "rebetiko musician",
      born: 1905,
      when: "05-10",
      kind: "people",
    },
    { name: "Iannis Xenakis", about: "composer", born: 1922, when: "05-29", kind: "people" },
    { name: "Kiki Dimoula", about: "poet", born: 1931, when: "06-06", kind: "people" },
    { name: "Stratis Myrivilis", about: "novelist", born: 1890, when: "06-30", kind: "people" },
    { name: "Mikis Theodorakis", about: "composer", born: 1925, when: "07-29", kind: "people" },
    { name: "Sotiria Bellou", about: "rebetiko singer", born: 1921, when: "08-22", kind: "people" },
    { name: "Andreas Embirikos", about: "poet", born: 1901, when: "09-02", kind: "people" },
    { name: "Irene Papas", about: "actor", born: 1929, when: "09-03", kind: "people" },
    { name: "El Greco", about: "painter", born: 1541, when: "10-01", kind: "people" },
    { name: "Melina Mercouri", about: "actor", born: 1920, when: "10-18", kind: "people" },
    {
      name: "Nikos Engonopoulos",
      about: "painter, poet",
      born: 1907,
      when: "10-21",
      kind: "people",
    },
    {
      name: "Manolis Andronikos",
      about: "archaeologist",
      born: 1919,
      when: "10-23",
      kind: "people",
    },
    { name: "Manos Hatzidakis", about: "composer", born: 1925, when: "10-23", kind: "people" },
    { name: "Kostas Karyotakis", about: "poet", born: 1896, when: "10-30", kind: "people" },
    { name: "Odysseas Elytis", about: "poet", born: 1911, when: "11-02", kind: "people" },
    { name: "Maria Callas", about: "soprano", born: 1923, when: "12-02", kind: "people" },
    { name: "Nikos Gatsos", about: "poet", born: 1911, when: "12-08", kind: "people" },
    { name: "Alki Zei", about: "novelist", born: 1923, when: "12-15", kind: "people" },
  ],
};
