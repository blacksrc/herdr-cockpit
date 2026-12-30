// Brazilian days: the birthdays of writers, musicians, artists and architects.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Dia Nacional do Choro: by law since 2000, on Pixinguinha's birthday.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const BRAZILIAN: Calendar = {
  id: "brazilian",
  label: "Brazilian",
  about:
    "Birthdays of Brazilian writers, musicians, artists and architects: Clarice Lispector, Tom Jobim, Machado de Assis. And the days of choro and samba.",
  searchWord: "Brazil",
  dates: [
    { name: "Dia Nacional do Choro", about: "choro music day", when: "04-23", kind: "culture" },
    { name: "Dia Nacional do Samba", about: "samba day", when: "12-02", kind: "culture" },
    { name: "João Cabral de Melo Neto", about: "poet", born: 1920, when: "01-09", kind: "people" },
    { name: "Oswald de Andrade", about: "poet", born: 1890, when: "01-11", kind: "people" },
    { name: "Tom Jobim", about: "composer", born: 1927, when: "01-25", kind: "people" },
    { name: "Nise da Silveira", about: "psychiatrist", born: 1905, when: "02-15", kind: "people" },
    { name: "Heitor Villa-Lobos", about: "composer", born: 1887, when: "03-05", kind: "people" },
    { name: "Carolina Maria de Jesus", about: "writer", born: 1914, when: "03-14", kind: "people" },
    { name: "Castro Alves", about: "poet", born: 1847, when: "03-14", kind: "people" },
    { name: "Glauber Rocha", about: "film director", born: 1939, when: "03-14", kind: "people" },
    { name: "Elis Regina", about: "singer", born: 1945, when: "03-17", kind: "people" },
    { name: "Lygia Fagundes Telles", about: "novelist", born: 1918, when: "04-19", kind: "people" },
    { name: "Manuel Bandeira", about: "poet", born: 1886, when: "04-19", kind: "people" },
    { name: "Hilda Hilst", about: "poet", born: 1930, when: "04-21", kind: "people" },
    {
      name: "João Gilberto",
      about: "singer, bossa nova",
      born: 1931,
      when: "06-10",
      kind: "people",
    },
    { name: "Ariano Suassuna", about: "playwright", born: 1927, when: "06-16", kind: "people" },
    { name: "Machado de Assis", about: "novelist", born: 1839, when: "06-21", kind: "people" },
    { name: "João Guimarães Rosa", about: "novelist", born: 1908, when: "06-27", kind: "people" },
    { name: "Hélio Oiticica", about: "artist", born: 1937, when: "07-26", kind: "people" },
    { name: "Mário Quintana", about: "poet", born: 1906, when: "07-30", kind: "people" },
    { name: "Jorge Amado", about: "novelist", born: 1912, when: "08-10", kind: "people" },
    { name: "Cora Coralina", about: "poet", born: 1889, when: "08-20", kind: "people" },
    { name: "Nelson Rodrigues", about: "playwright", born: 1912, when: "08-23", kind: "people" },
    { name: "Tarsila do Amaral", about: "painter", born: 1886, when: "09-01", kind: "people" },
    {
      name: "Paulo Freire",
      about: "philosopher of education",
      born: 1921,
      when: "09-19",
      kind: "people",
    },
    { name: "Gal Costa", about: "singer", born: 1945, when: "09-26", kind: "people" },
    { name: "Mário de Andrade", about: "writer", born: 1893, when: "10-09", kind: "people" },
    { name: "Cartola", about: "composer, samba", born: 1908, when: "10-11", kind: "people" },
    { name: "Vinicius de Moraes", about: "poet", born: 1913, when: "10-19", kind: "people" },
    { name: "Lygia Clark", about: "artist", born: 1920, when: "10-23", kind: "people" },
    { name: "Graciliano Ramos", about: "novelist", born: 1892, when: "10-27", kind: "people" },
    {
      name: "Carlos Drummond de Andrade",
      about: "poet",
      born: 1902,
      when: "10-31",
      kind: "people",
    },
    { name: "Cecília Meireles", about: "poet", born: 1901, when: "11-07", kind: "people" },
    { name: "Rachel de Queiroz", about: "novelist", born: 1910, when: "11-17", kind: "people" },
    { name: "Anita Malfatti", about: "painter", born: 1889, when: "12-02", kind: "people" },
    { name: "Lina Bo Bardi", about: "architect", born: 1914, when: "12-05", kind: "people" },
    { name: "Clarice Lispector", about: "novelist", born: 1920, when: "12-10", kind: "people" },
    { name: "Oscar Niemeyer", about: "architect", born: 1907, when: "12-15", kind: "people" },
    { name: "Candido Portinari", about: "painter", born: 1903, when: "12-29", kind: "people" },
    { name: "Rita Lee", about: "singer", born: 1947, when: "12-31", kind: "people" },
  ],
};
