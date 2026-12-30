// Ukrainian days: the birthdays of writers, artists and composers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const UKRAINIAN: Calendar = {
  id: "ukrainian",
  label: "Ukrainian",
  about:
    "Birthdays of Ukrainian writers, artists and composers: Lesya Ukrainka, Taras Shevchenko, Maria Prymachenko. And the days of the language and of the vyshyvanka.",
  searchWord: "Ukraine",
  dates: [
    { name: "Vyshyvanka Day", about: "embroidered shirts", when: "3-thu:05", kind: "culture" },
    { name: "Day of Ukrainian Writing and Language", when: "10-27", kind: "culture" },
    { name: "Victoria Amelina", about: "writer", born: 1986, when: "01-01", kind: "people" },
    { name: "Vasyl Stus", about: "poet", born: 1938, when: "01-06", kind: "people" },
    { name: "Vasyl Symonenko", about: "poet", born: 1935, when: "01-08", kind: "people" },
    {
      name: "Serhii Paradzhanov",
      about: "film director, known as Parajanov",
      born: 1924,
      when: "01-09",
      kind: "people",
    },
    { name: "Maria Prymachenko", about: "painter", born: 1909, when: "01-12", kind: "people" },
    { name: "Valerian Pidmohylny", about: "novelist", born: 1901, when: "02-02", kind: "people" },
    { name: "Kazimir Malevich", about: "painter", born: 1879, when: "02-23", kind: "people" },
    { name: "Les Kurbas", about: "theatre director", born: 1887, when: "02-25", kind: "people" },
    { name: "Lesya Ukrainka", about: "poet", born: 1871, when: "02-25", kind: "people" },
    { name: "Volodymyr Ivasiuk", about: "composer", born: 1949, when: "03-04", kind: "people" },
    { name: "Heorhiy Narbut", about: "graphic artist", born: 1886, when: "03-09", kind: "people" },
    { name: "Taras Shevchenko", about: "poet, painter", born: 1814, when: "03-09", kind: "people" },
    { name: "Mykola Lysenko", about: "composer", born: 1842, when: "03-22", kind: "people" },
    {
      name: "Mykola Hohol",
      about: "writer, known as Gogol",
      born: 1809,
      when: "04-01",
      kind: "people",
    },
    { name: "Kvitka Cisyk", about: "singer", born: 1953, when: "04-04", kind: "people" },
    { name: "Mykola Zerov", about: "poet", born: 1890, when: "04-26", kind: "people" },
    {
      name: "Oleksandr Arkhypenko",
      about: "sculptor, known as Archipenko",
      born: 1887,
      when: "05-30",
      kind: "people",
    },
    { name: "Myroslav Skoryk", about: "composer", born: 1938, when: "07-13", kind: "people" },
    { name: "Ivan Franko", about: "writer", born: 1856, when: "08-27", kind: "people" },
    { name: "Ivan Kotliarevsky", about: "writer", born: 1769, when: "09-09", kind: "people" },
    { name: "Mykhailo Kotsiubynsky", about: "writer", born: 1864, when: "09-17", kind: "people" },
    { name: "Alla Horska", about: "painter", born: 1929, when: "09-18", kind: "people" },
    { name: "Solomiya Krushelnytska", about: "soprano", born: 1872, when: "09-23", kind: "people" },
    { name: "Ivan Bahrianyi", about: "novelist", born: 1906, when: "10-02", kind: "people" },
    { name: "Bohdan-Ihor Antonych", about: "poet", born: 1909, when: "10-05", kind: "people" },
    { name: "Sonia Delaunay", about: "painter", born: 1885, when: "11-14", kind: "people" },
    { name: "Olha Kobylianska", about: "novelist", born: 1863, when: "11-27", kind: "people" },
    { name: "Hryhorii Skovoroda", about: "philosopher", born: 1722, when: "12-03", kind: "people" },
    { name: "Kateryna Bilokur", about: "painter", born: 1900, when: "12-07", kind: "people" },
    { name: "Mykola Khvylovy", about: "writer", born: 1893, when: "12-13", kind: "people" },
    {
      name: "Mykola Leontovych",
      about: "composer, Carol of the Bells",
      born: 1877,
      when: "12-13",
      kind: "people",
    },
    { name: "Marko Vovchok", about: "writer", born: 1833, when: "12-22", kind: "people" },
  ],
};
