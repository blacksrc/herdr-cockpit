// Irish days: the birthdays of writers, painters and musicians.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Bloomsday: 16 June 1904 is the day of Joyce's Ulysses.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const IRISH: Calendar = {
  id: "irish",
  label: "Irish",
  about:
    "Birthdays of Irish writers, painters and musicians: James Joyce, Oscar Wilde, Sinéad O'Connor. And Bloomsday.",
  searchWord: "Ireland",
  dates: [
    { name: "Bloomsday", about: "the day of Joyce's Ulysses", when: "06-16", kind: "culture" },
    { name: "Maria Edgeworth", about: "novelist", born: 1768, when: "01-01", kind: "people" },
    { name: "Brian Friel", about: "playwright", born: 1929, when: "01-09", kind: "people" },
    { name: "James Joyce", about: "novelist", born: 1882, when: "02-02", kind: "people" },
    { name: "Brendan Behan", about: "playwright", born: 1923, when: "02-09", kind: "people" },
    { name: "George Berkeley", about: "philosopher", born: 1685, when: "03-12", kind: "people" },
    { name: "Lady Gregory", about: "playwright", born: 1852, when: "03-15", kind: "people" },
    {
      name: "Harry Clarke",
      about: "stained glass artist",
      born: 1889,
      when: "03-17",
      kind: "people",
    },
    { name: "Peig Sayers", about: "storyteller", born: 1873, when: "03-29", kind: "people" },
    { name: "Samuel Beckett", about: "playwright", born: 1906, when: "04-13", kind: "people" },
    { name: "Seamus Heaney", about: "poet", born: 1939, when: "04-13", kind: "people" },
    { name: "J. M. Synge", about: "playwright", born: 1871, when: "04-16", kind: "people" },
    { name: "Mainie Jellett", about: "painter", born: 1897, when: "04-29", kind: "people" },
    { name: "William Trevor", about: "writer", born: 1928, when: "05-24", kind: "people" },
    { name: "Maeve Binchy", about: "novelist", born: 1939, when: "05-28", kind: "people" },
    { name: "Elizabeth Bowen", about: "novelist", born: 1899, when: "06-07", kind: "people" },
    { name: "W. B. Yeats", about: "poet", born: 1865, when: "06-13", kind: "people" },
    {
      name: "Iris Murdoch",
      about: "novelist, philosopher",
      born: 1919,
      when: "07-15",
      kind: "people",
    },
    { name: "John Field", about: "composer", born: 1782, when: "07-26", kind: "people" },
    {
      name: "Eileen Gray",
      about: "designer, architect",
      born: 1878,
      when: "08-09",
      kind: "people",
    },
    { name: "Maureen O'Hara", about: "actor", born: 1920, when: "08-17", kind: "people" },
    { name: "Jack B. Yeats", about: "painter", born: 1871, when: "08-29", kind: "people" },
    { name: "Dolores O'Riordan", about: "singer", born: 1971, when: "09-06", kind: "people" },
    { name: "Louis MacNeice", about: "poet", born: 1907, when: "09-12", kind: "people" },
    { name: "Eavan Boland", about: "poet", born: 1944, when: "09-24", kind: "people" },
    { name: "Flann O'Brien", about: "novelist", born: 1911, when: "10-05", kind: "people" },
    { name: "Oscar Wilde", about: "writer", born: 1854, when: "10-16", kind: "people" },
    { name: "Patrick Kavanagh", about: "poet", born: 1904, when: "10-21", kind: "people" },
    { name: "Francis Bacon", about: "painter", born: 1909, when: "10-28", kind: "people" },
    { name: "Bram Stoker", about: "novelist", born: 1847, when: "11-08", kind: "people" },
    { name: "Oliver Goldsmith", about: "writer", born: 1728, when: "11-10", kind: "people" },
    { name: "John McGahern", about: "novelist", born: 1934, when: "11-12", kind: "people" },
    { name: "Luke Kelly", about: "singer", born: 1940, when: "11-17", kind: "people" },
    { name: "Laurence Sterne", about: "novelist", born: 1713, when: "11-24", kind: "people" },
    { name: "C. S. Lewis", about: "writer", born: 1898, when: "11-29", kind: "people" },
    { name: "Jonathan Swift", about: "writer", born: 1667, when: "11-30", kind: "people" },
    { name: "Sinéad O'Connor", about: "singer", born: 1966, when: "12-08", kind: "people" },
    { name: "Edna O'Brien", about: "novelist", born: 1930, when: "12-15", kind: "people" },
    { name: "Shane MacGowan", about: "singer", born: 1957, when: "12-25", kind: "people" },
  ],
};
