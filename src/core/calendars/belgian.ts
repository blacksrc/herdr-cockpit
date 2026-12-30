// Belgian days: the birthdays of painters, writers, musicians and comics
// artists.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Gedichtendag: the last Thursday of January, in Flanders and the
//     Netherlands.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const BELGIAN: Calendar = {
  id: "belgian",
  label: "Belgian",
  about:
    "Birthdays of Belgian painters, writers, musicians and comics artists: René Magritte, Georges Simenon, Jacques Brel. And Flanders' poetry day.",
  searchWord: "Belgium",
  dates: [
    {
      name: "Gedichtendag",
      about: "poetry day",
      when: "last-thu:01",
      kind: "culture",
      search: "Gedichtendag Vlaanderen",
    },
    { name: "André Franquin", about: "comics artist", born: 1924, when: "01-03", kind: "people" },
    { name: "Victor Horta", about: "architect", born: 1861, when: "01-06", kind: "people" },
    { name: "Django Reinhardt", about: "guitarist", born: 1910, when: "01-23", kind: "people" },
    { name: "Marcel Broodthaers", about: "artist", born: 1924, when: "01-28", kind: "people" },
    { name: "Georges Simenon", about: "novelist", born: 1903, when: "02-13", kind: "people" },
    { name: "Paul van Ostaijen", about: "poet", born: 1896, when: "02-22", kind: "people" },
    { name: "Louis Paul Boon", about: "novelist", born: 1912, when: "03-15", kind: "people" },
    { name: "Anthony van Dyck", about: "painter", born: 1599, when: "03-22", kind: "people" },
    { name: "Hugo Claus", about: "writer", born: 1929, when: "04-05", kind: "people" },
    { name: "Jacques Brel", about: "singer", born: 1929, when: "04-08", kind: "people" },
    { name: "James Ensor", about: "painter", born: 1860, when: "04-13", kind: "people" },
    { name: "Pol Bury", about: "sculptor", born: 1922, when: "04-26", kind: "people" },
    { name: "Toots Thielemans", about: "jazz musician", born: 1922, when: "04-29", kind: "people" },
    { name: "Guido Gezelle", about: "poet", born: 1830, when: "05-01", kind: "people" },
    { name: "Audrey Hepburn", about: "actor", born: 1929, when: "05-04", kind: "people" },
    { name: "Suzanne Lilar", about: "writer", born: 1901, when: "05-21", kind: "people" },
    { name: "Émile Verhaeren", about: "poet", born: 1855, when: "05-21", kind: "people" },
    { name: "Henri Michaux", about: "poet, painter", born: 1899, when: "05-24", kind: "people" },
    { name: "Chantal Akerman", about: "film director", born: 1950, when: "06-06", kind: "people" },
    { name: "Peyo", about: "comics artist, the Smurfs", born: 1928, when: "06-25", kind: "people" },
    { name: "Peter Paul Rubens", about: "painter", born: 1577, when: "06-28", kind: "people" },
    { name: "Jacqueline Harpman", about: "novelist", born: 1929, when: "07-05", kind: "people" },
    { name: "Eugène Ysaÿe", about: "violinist", born: 1858, when: "07-16", kind: "people" },
    { name: "Paul Delvaux", about: "painter", born: 1897, when: "09-23", kind: "people" },
    { name: "Maurice Grevisse", about: "grammarian", born: 1895, when: "10-07", kind: "people" },
    {
      name: "Adolphe Sax",
      about: "inventor of the saxophone",
      born: 1814,
      when: "11-06",
      kind: "people",
    },
    { name: "René Magritte", about: "painter", born: 1898, when: "11-21", kind: "people" },
    {
      name: "Morris",
      about: "comics artist, Lucky Luke",
      born: 1923,
      when: "12-01",
      kind: "people",
    },
    { name: "César Franck", about: "composer", born: 1822, when: "12-10", kind: "people" },
    { name: "Andreas Vesalius", about: "anatomist", born: 1514, when: "12-31", kind: "people" },
  ],
};
