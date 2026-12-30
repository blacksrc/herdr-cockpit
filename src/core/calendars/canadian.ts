// Canadian days: the birthdays of writers, painters and musicians.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const CANADIAN: Calendar = {
  id: "canadian",
  label: "Canadian",
  about:
    "Birthdays of Canadian writers, painters and musicians: L. M. Montgomery, Emily Carr, Leonard Cohen.",
  searchWord: "Canada",
  dates: [
    { name: "Bill Reid", about: "sculptor", born: 1920, when: "01-12", kind: "people" },
    { name: "Mordecai Richler", about: "novelist", born: 1931, when: "01-27", kind: "people" },
    { name: "E. Pauline Johnson", about: "poet", born: 1861, when: "03-10", kind: "people" },
    { name: "Claude Jutra", about: "film director", born: 1930, when: "03-11", kind: "people" },
    { name: "Norval Morrisseau", about: "painter", born: 1932, when: "03-14", kind: "people" },
    { name: "Mary Pratt", about: "painter", born: 1935, when: "03-15", kind: "people" },
    { name: "Gabrielle Roy", about: "novelist", born: 1909, when: "03-22", kind: "people" },
    { name: "Norman McLaren", about: "animator", born: 1914, when: "04-11", kind: "people" },
    { name: "Farley Mowat", about: "writer", born: 1921, when: "05-12", kind: "people" },
    { name: "Carol Shields", about: "novelist", born: 1935, when: "06-02", kind: "people" },
    { name: "Arthur Erickson", about: "architect", born: 1924, when: "06-14", kind: "people" },
    { name: "Northrop Frye", about: "literary critic", born: 1912, when: "07-14", kind: "people" },
    { name: "Donald Sutherland", about: "actor", born: 1935, when: "07-17", kind: "people" },
    { name: "Margaret Laurence", about: "novelist", born: 1926, when: "07-18", kind: "people" },
    { name: "Alistair MacLeod", about: "writer", born: 1936, when: "07-20", kind: "people" },
    {
      name: "Marshall McLuhan",
      about: "media philosopher",
      born: 1911,
      when: "07-21",
      kind: "people",
    },
    { name: "Anne Hébert", about: "novelist, poet", born: 1916, when: "08-01", kind: "people" },
    { name: "Tom Thomson", about: "painter", born: 1877, when: "08-05", kind: "people" },
    { name: "Oscar Peterson", about: "jazz pianist", born: 1925, when: "08-15", kind: "people" },
    { name: "Alex Colville", about: "painter", born: 1920, when: "08-24", kind: "people" },
    { name: "Robertson Davies", about: "novelist", born: 1913, when: "08-28", kind: "people" },
    { name: "Oliver Jones", about: "jazz pianist", born: 1934, when: "09-11", kind: "people" },
    { name: "Leonard Cohen", about: "poet, singer", born: 1934, when: "09-21", kind: "people" },
    { name: "Glenn Gould", about: "pianist", born: 1932, when: "09-25", kind: "people" },
    { name: "Marie-Claire Blais", about: "novelist", born: 1939, when: "10-05", kind: "people" },
    { name: "Jean Paul Riopelle", about: "painter", born: 1923, when: "10-07", kind: "people" },
    { name: "Lawren Harris", about: "painter", born: 1885, when: "10-23", kind: "people" },
    { name: "Paul-Émile Borduas", about: "painter", born: 1905, when: "11-01", kind: "people" },
    { name: "Gordon Lightfoot", about: "singer", born: 1938, when: "11-17", kind: "people" },
    {
      name: "L. M. Montgomery",
      about: "writer, Anne of Green Gables",
      born: 1874,
      when: "11-30",
      kind: "people",
    },
    { name: "Christopher Plummer", about: "actor", born: 1929, when: "12-13", kind: "people" },
    { name: "Emily Carr", about: "painter", born: 1871, when: "12-13", kind: "people" },
    { name: "Yousuf Karsh", about: "photographer", born: 1908, when: "12-23", kind: "people" },
    { name: "Émile Nelligan", about: "poet", born: 1879, when: "12-24", kind: "people" },
    { name: "Al Purdy", about: "poet", born: 1918, when: "12-30", kind: "people" },
    { name: "Stephen Leacock", about: "humorist", born: 1869, when: "12-30", kind: "people" },
  ],
};
