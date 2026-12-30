// Dutch days: the birthdays of painters, writers and philosophers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Gedichtendag: the last Thursday of January since 2000. Open Monumentendag:
//     the second weekend of September.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const DUTCH: Calendar = {
  id: "dutch",
  label: "Dutch",
  about:
    "Birthdays of Dutch painters, writers and philosophers: Vincent van Gogh, Baruch Spinoza, Annie M. G. Schmidt. And the days of poetry and heritage.",
  searchWord: "Netherlands",
  dates: [
    { name: "Gedichtendag", about: "poetry day", when: "last-thu:01", kind: "culture" },
    { name: "Open Monumentendag", about: "heritage weekend", when: "2-sat:09", kind: "culture" },
    { name: "Etty Hillesum", about: "diarist", born: 1914, when: "01-15", kind: "people" },
    { name: "Rutger Hauer", about: "actor", born: 1944, when: "01-23", kind: "people" },
    { name: "Hella Haasse", about: "novelist", born: 1918, when: "02-02", kind: "people" },
    { name: "M. Vasalis", about: "poet", born: 1909, when: "02-13", kind: "people" },
    { name: "Multatuli", about: "novelist", born: 1820, when: "03-02", kind: "people" },
    { name: "Bernard Haitink", about: "conductor", born: 1929, when: "03-04", kind: "people" },
    { name: "Piet Mondriaan", about: "painter", born: 1872, when: "03-07", kind: "people" },
    { name: "Ed van der Elsken", about: "photographer", born: 1925, when: "03-10", kind: "people" },
    { name: "Vincent van Gogh", about: "painter", born: 1853, when: "03-30", kind: "people" },
    {
      name: "Johan van der Keuken",
      about: "film director",
      born: 1938,
      when: "04-04",
      kind: "people",
    },
    {
      name: "Hugo de Groot",
      about: "legal philosopher, known as Grotius",
      born: 1583,
      when: "04-10",
      kind: "people",
    },
    { name: "Christiaan Huygens", about: "scientist", born: 1629, when: "04-14", kind: "people" },
    { name: "Karel Appel", about: "painter", born: 1921, when: "04-25", kind: "people" },
    { name: "Ida Gerhardt", about: "poet", born: 1905, when: "05-11", kind: "people" },
    {
      name: "Annie M. G. Schmidt",
      about: "children's writer",
      born: 1911,
      when: "05-20",
      kind: "people",
    },
    { name: "Rachel Ruysch", about: "painter", born: 1664, when: "06-03", kind: "people" },
    { name: "Louis Andriessen", about: "composer", born: 1939, when: "06-06", kind: "people" },
    { name: "Louis Couperus", about: "novelist", born: 1863, when: "06-10", kind: "people" },
    { name: "Anne Frank", about: "diarist", born: 1929, when: "06-12", kind: "people" },
    { name: "M. C. Escher", about: "graphic artist", born: 1898, when: "06-17", kind: "people" },
    {
      name: "Gerrit Rietveld",
      about: "architect, designer",
      born: 1888,
      when: "06-24",
      kind: "people",
    },
    { name: "Rembrandt", about: "painter", born: 1606, when: "07-15", kind: "people" },
    { name: "Judith Leyster", about: "painter", born: 1609, when: "07-28", kind: "people" },
    { name: "Remco Campert", about: "poet", born: 1929, when: "07-28", kind: "people" },
    { name: "Harry Mulisch", about: "novelist", born: 1927, when: "07-29", kind: "people" },
    { name: "Cees Nooteboom", about: "writer", born: 1933, when: "07-31", kind: "people" },
    { name: "Dick Bruna", about: "illustrator, Miffy", born: 1927, when: "08-23", kind: "people" },
    { name: "Theo van Doesburg", about: "painter", born: 1883, when: "08-30", kind: "people" },
    {
      name: "Willem Frederik Hermans",
      about: "novelist",
      born: 1921,
      when: "09-01",
      kind: "people",
    },
    { name: "Constantijn Huygens", about: "poet", born: 1596, when: "09-04", kind: "people" },
    {
      name: "Belle van Zuylen",
      about: "writer, known as Isabelle de Charrière",
      born: 1740,
      when: "10-20",
      kind: "people",
    },
    { name: "Jan Wolkers", about: "writer, sculptor", born: 1925, when: "10-26", kind: "people" },
    { name: "Erasmus", about: "philosopher", born: 1466, when: "10-28", kind: "people" },
    {
      name: "Joost van den Vondel",
      about: "playwright, poet",
      born: 1587,
      when: "11-17",
      kind: "people",
    },
    { name: "Baruch Spinoza", about: "philosopher", born: 1632, when: "11-24", kind: "people" },
    { name: "Johan Huizinga", about: "historian", born: 1872, when: "12-07", kind: "people" },
    { name: "Gerard Reve", about: "novelist", born: 1923, when: "12-14", kind: "people" },
  ],
};
