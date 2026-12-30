// Finnish days: the birthdays of writers, architects, designers and composers,
// and the country's own days for a few of them.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   The country's own days: Luettelo Suomen liputuspäivistä, the flag days, in
//     the Finnish Wikipedia.

import type { Calendar } from "../dates.ts";

export const FINNISH: Calendar = {
  id: "finnish",
  label: "Finnish",
  about:
    "Birthdays of Finnish writers, architects, designers and composers, and the country's own days for some: Tove Jansson, Alvar Aalto, Kalevala Day.",
  searchWord: "Finland",
  dates: [
    {
      name: "Runebergin päivä",
      about: "Runeberg, the national poet",
      when: "02-05",
      kind: "people",
    },
    { name: "Kalevalan päivä", about: "the national epic", when: "02-28", kind: "culture" },
    {
      name: "Minna Canthin päivä",
      about: "writer, and the day of equality",
      when: "03-19",
      kind: "people",
    },
    {
      name: "Mikael Agricolan päivä",
      about: "father of written Finnish",
      when: "04-09",
      kind: "people",
    },
    {
      name: "Eino Leinon päivä",
      about: "poet, and the day of poetry",
      when: "07-06",
      kind: "people",
    },
    {
      name: "Aleksis Kiven päivä",
      about: "novelist, and the day of literature",
      when: "10-10",
      kind: "people",
    },
    {
      name: "Jean Sibeliuksen päivä",
      about: "composer, and the day of Finnish music",
      when: "12-08",
      kind: "people",
    },
    { name: "Vesa-Matti Loiri", about: "actor, singer", born: 1945, when: "01-04", kind: "people" },
    { name: "Zachris Topelius", about: "writer", born: 1818, when: "01-14", kind: "people" },
    { name: "Aino Aalto", about: "architect, designer", born: 1894, when: "01-25", kind: "people" },
    { name: "Paavo Haavikko", about: "poet", born: 1931, when: "01-25", kind: "people" },
    {
      name: "Alvar Aalto",
      about: "architect, designer",
      born: 1898,
      when: "02-03",
      kind: "people",
    },
    { name: "Maija Isola", about: "textile designer", born: 1927, when: "03-15", kind: "people" },
    { name: "Fredrik Pacius", about: "composer", born: 1809, when: "03-19", kind: "people" },
    { name: "Edith Södergran", about: "poet", born: 1892, when: "04-04", kind: "people" },
    { name: "Arto Paasilinna", about: "novelist", born: 1942, when: "04-20", kind: "people" },
    { name: "Akseli Gallen-Kallela", about: "painter", born: 1865, when: "04-26", kind: "people" },
    { name: "L. Onerva", about: "poet", born: 1882, when: "04-28", kind: "people" },
    { name: "Tapio Wirkkala", about: "designer", born: 1915, when: "06-02", kind: "people" },
    {
      name: "Georg Henrik von Wright",
      about: "philosopher",
      born: 1916,
      when: "06-14",
      kind: "people",
    },
    { name: "Hugo Simberg", about: "painter", born: 1873, when: "06-24", kind: "people" },
    { name: "Helene Schjerfbeck", about: "painter", born: 1862, when: "07-10", kind: "people" },
    {
      name: "Armi Ratia",
      about: "founder of Marimekko",
      born: 1912,
      when: "07-13",
      kind: "people",
    },
    { name: "Albert Edelfelt", about: "painter", born: 1854, when: "07-21", kind: "people" },
    { name: "Oskar Merikanto", about: "composer", born: 1868, when: "08-05", kind: "people" },
    {
      name: "Tove Jansson",
      about: "writer, painter, the Moomins",
      born: 1914,
      when: "08-09",
      kind: "people",
    },
    {
      name: "Eero Saarinen",
      about: "architect, designer",
      born: 1910,
      when: "08-20",
      kind: "people",
    },
    { name: "Eliel Saarinen", about: "architect", born: 1873, when: "08-20", kind: "people" },
    { name: "F. E. Sillanpää", about: "novelist", born: 1888, when: "09-16", kind: "people" },
    { name: "Mika Waltari", about: "novelist", born: 1908, when: "09-19", kind: "people" },
    { name: "Einojuhani Rautavaara", about: "composer", born: 1928, when: "10-09", kind: "people" },
    { name: "Kaija Saariaho", about: "composer", born: 1952, when: "10-14", kind: "people" },
    { name: "Bo Carpelan", about: "poet", born: 1926, when: "10-25", kind: "people" },
    { name: "Eero Järnefelt", about: "painter", born: 1863, when: "11-08", kind: "people" },
    { name: "Kaj Franck", about: "designer", born: 1911, when: "11-09", kind: "people" },
    { name: "Eila Hiltunen", about: "sculptor", born: 1922, when: "11-22", kind: "people" },
    { name: "Eeva-Liisa Manner", about: "poet", born: 1921, when: "12-05", kind: "people" },
    { name: "Väinö Linna", about: "novelist", born: 1920, when: "12-20", kind: "people" },
    { name: "Larin Paraske", about: "rune singer", born: 1833, when: "12-27", kind: "people" },
  ],
};
