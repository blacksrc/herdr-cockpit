// Australian days: the birthdays of writers, painters and musicians.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const AUSTRALIAN: Calendar = {
  id: "australian",
  label: "Australian",
  about:
    "Birthdays of Australian writers, painters and musicians: Patrick White, Albert Namatjira, Joan Sutherland.",
  searchWord: "Australia",
  dates: [
    { name: "Archie Roach", about: "singer", born: 1956, when: "01-08", kind: "people" },
    { name: "Fred Williams", about: "painter", born: 1927, when: "01-23", kind: "people" },
    { name: "Banjo Paterson", about: "poet", born: 1864, when: "02-17", kind: "people" },
    { name: "Barry Humphries", about: "comedian", born: 1934, when: "02-17", kind: "people" },
    { name: "Kenneth Slessor", about: "poet", born: 1901, when: "03-27", kind: "people" },
    { name: "Brett Whiteley", about: "painter", born: 1939, when: "04-07", kind: "people" },
    { name: "Arthur Streeton", about: "painter", born: 1867, when: "04-08", kind: "people" },
    { name: "Grace Cossington Smith", about: "painter", born: 1892, when: "04-20", kind: "people" },
    { name: "Max Dupain", about: "photographer", born: 1911, when: "04-22", kind: "people" },
    { name: "Sidney Nolan", about: "painter", born: 1917, when: "04-22", kind: "people" },
    { name: "Margaret Preston", about: "painter", born: 1875, when: "04-29", kind: "people" },
    { name: "Peter Sculthorpe", about: "composer", born: 1929, when: "04-29", kind: "people" },
    { name: "Nellie Melba", about: "soprano", born: 1861, when: "05-19", kind: "people" },
    {
      name: "Dorothy Hewett",
      about: "poet, playwright",
      born: 1923,
      when: "05-21",
      kind: "people",
    },
    { name: "Patrick White", about: "novelist", born: 1912, when: "05-28", kind: "people" },
    { name: "Judith Wright", about: "poet", born: 1915, when: "05-31", kind: "people" },
    { name: "Colleen McCullough", about: "novelist", born: 1937, when: "06-01", kind: "people" },
    { name: "Henry Lawson", about: "writer", born: 1867, when: "06-17", kind: "people" },
    { name: "Margaret Olley", about: "painter", born: 1923, when: "06-24", kind: "people" },
    { name: "Harry Seidler", about: "architect", born: 1923, when: "06-25", kind: "people" },
    { name: "David Gulpilil", about: "actor", born: 1953, when: "07-01", kind: "people" },
    { name: "Percy Grainger", about: "composer", born: 1882, when: "07-08", kind: "people" },
    { name: "Olive Cotton", about: "photographer", born: 1911, when: "07-11", kind: "people" },
    { name: "Christina Stead", about: "novelist", born: 1902, when: "07-17", kind: "people" },
    { name: "Arthur Boyd", about: "painter", born: 1920, when: "07-24", kind: "people" },
    { name: "Albert Namatjira", about: "painter", born: 1902, when: "07-28", kind: "people" },
    {
      name: "P. L. Travers",
      about: "writer, Mary Poppins",
      born: 1899,
      when: "08-09",
      kind: "people",
    },
    { name: "Clive James", about: "writer", born: 1939, when: "10-07", kind: "people" },
    { name: "Miles Franklin", about: "novelist", born: 1879, when: "10-14", kind: "people" },
    { name: "Les Murray", about: "poet", born: 1938, when: "10-17", kind: "people" },
    { name: "Oodgeroo Noonuccal", about: "poet", born: 1920, when: "11-03", kind: "people" },
    { name: "Joan Sutherland", about: "soprano", born: 1926, when: "11-07", kind: "people" },
  ],
};
