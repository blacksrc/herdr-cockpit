// Austrian days: the birthdays of composers, writers, painters and
// philosophers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const AUSTRIAN: Calendar = {
  id: "austrian",
  label: "Austrian",
  about:
    "Birthdays of Austrian composers, writers, painters and philosophers: Mozart, Ingeborg Bachmann, Ludwig Wittgenstein.",
  searchWord: "Austria",
  dates: [
    { name: "Franz Grillparzer", about: "playwright", born: 1791, when: "01-15", kind: "people" },
    {
      name: "Margarete Schütte-Lihotzky",
      about: "architect",
      born: 1897,
      when: "01-23",
      kind: "people",
    },
    {
      name: "Wolfgang Amadeus Mozart",
      about: "composer",
      born: 1756,
      when: "01-27",
      kind: "people",
    },
    { name: "Franz Schubert", about: "composer", born: 1797, when: "01-31", kind: "people" },
    { name: "Alban Berg", about: "composer", born: 1885, when: "02-09", kind: "people" },
    { name: "Thomas Bernhard", about: "writer", born: 1931, when: "02-09", kind: "people" },
    { name: "Oskar Kokoschka", about: "painter", born: 1886, when: "03-01", kind: "people" },
    { name: "Lucie Rie", about: "potter", born: 1902, when: "03-16", kind: "people" },
    { name: "Joseph Haydn", about: "composer", born: 1732, when: "03-31", kind: "people" },
    { name: "Marlen Haushofer", about: "novelist", born: 1920, when: "04-11", kind: "people" },
    {
      name: "Ludwig Wittgenstein",
      about: "philosopher",
      born: 1889,
      when: "04-26",
      kind: "people",
    },
    {
      name: "Sigmund Freud",
      about: "founder of psychoanalysis",
      born: 1856,
      when: "05-06",
      kind: "people",
    },
    { name: "Arthur Schnitzler", about: "writer", born: 1862, when: "05-15", kind: "people" },
    {
      name: "Bertha von Suttner",
      about: "writer, peace activist",
      born: 1843,
      when: "06-09",
      kind: "people",
    },
    { name: "Egon Schiele", about: "painter", born: 1890, when: "06-12", kind: "people" },
    { name: "Billy Wilder", about: "film director", born: 1906, when: "06-22", kind: "people" },
    { name: "Ingeborg Bachmann", about: "poet", born: 1926, when: "06-25", kind: "people" },
    { name: "Gustav Mahler", about: "composer", born: 1860, when: "07-07", kind: "people" },
    { name: "Otto Wagner", about: "architect", born: 1841, when: "07-13", kind: "people" },
    { name: "Gustav Klimt", about: "painter", born: 1862, when: "07-14", kind: "people" },
    { name: "Karl Popper", about: "philosopher", born: 1902, when: "07-28", kind: "people" },
    { name: "Ernst Jandl", about: "poet", born: 1925, when: "08-01", kind: "people" },
    { name: "Joseph Roth", about: "novelist", born: 1894, when: "09-02", kind: "people" },
    { name: "Anton Bruckner", about: "composer", born: 1824, when: "09-04", kind: "people" },
    { name: "Maria Lassnig", about: "painter", born: 1919, when: "09-08", kind: "people" },
    { name: "Arnold Schönberg", about: "composer", born: 1874, when: "09-13", kind: "people" },
    {
      name: "Marie von Ebner-Eschenbach",
      about: "writer",
      born: 1830,
      when: "09-13",
      kind: "people",
    },
    { name: "Romy Schneider", about: "actor", born: 1938, when: "09-23", kind: "people" },
    { name: "Adalbert Stifter", about: "writer", born: 1805, when: "10-23", kind: "people" },
    {
      name: "Johann Strauss",
      about: "composer, The Blue Danube",
      born: 1825,
      when: "10-25",
      kind: "people",
    },
    { name: "Robert Musil", about: "novelist", born: 1880, when: "11-06", kind: "people" },
    { name: "Hedy Lamarr", about: "actor, inventor", born: 1914, when: "11-09", kind: "people" },
    { name: "Stefan Zweig", about: "writer", born: 1881, when: "11-28", kind: "people" },
    { name: "Rainer Maria Rilke", about: "poet", born: 1875, when: "12-04", kind: "people" },
    { name: "Fritz Lang", about: "film director", born: 1890, when: "12-05", kind: "people" },
    { name: "Johann Nestroy", about: "playwright", born: 1801, when: "12-07", kind: "people" },
    {
      name: "Friedensreich Hundertwasser",
      about: "painter",
      born: 1928,
      when: "12-15",
      kind: "people",
    },
    { name: "Friederike Mayröcker", about: "poet", born: 1924, when: "12-20", kind: "people" },
  ],
};
