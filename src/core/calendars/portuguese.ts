// Portuguese days: the birthdays of poets, novelists, painters and musicians.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Dia Mundial da Língua Portuguesa: 5 May since 2009.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const PORTUGUESE: Calendar = {
  id: "portuguese",
  label: "Portuguese",
  about:
    "Birthdays of Portuguese poets, novelists, painters and musicians: Fernando Pessoa, Amália Rodrigues, José Saramago. And the day of the language.",
  searchWord: "Portugal",
  dates: [
    {
      name: "Dia Mundial da Língua Portuguesa",
      about: "Portuguese language day",
      when: "05-05",
      kind: "culture",
    },
    { name: "Eugénio de Andrade", about: "poet", born: 1923, when: "01-19", kind: "people" },
    { name: "Paula Rego", about: "painter", born: 1935, when: "01-26", kind: "people" },
    { name: "Vergílio Ferreira", about: "novelist", born: 1916, when: "01-28", kind: "people" },
    {
      name: "Almeida Garrett",
      about: "poet, playwright",
      born: 1799,
      when: "02-04",
      kind: "people",
    },
    { name: "António Vieira", about: "writer", born: 1608, when: "02-06", kind: "people" },
    { name: "Agostinho da Silva", about: "philosopher", born: 1906, when: "02-13", kind: "people" },
    { name: "Carlos Paredes", about: "guitarist", born: 1925, when: "02-16", kind: "people" },
    { name: "Cesário Verde", about: "poet", born: 1855, when: "02-25", kind: "people" },
    { name: "Camilo Castelo Branco", about: "novelist", born: 1825, when: "03-16", kind: "people" },
    {
      name: "Rafael Bordalo Pinheiro",
      about: "artist, ceramist",
      born: 1846,
      when: "03-21",
      kind: "people",
    },
    { name: "Mário de Sá-Carneiro", about: "poet", born: 1890, when: "05-19", kind: "people" },
    { name: "Maria Teresa Horta", about: "poet", born: 1937, when: "05-20", kind: "people" },
    { name: "Eduardo Lourenço", about: "philosopher", born: 1923, when: "05-23", kind: "people" },
    { name: "Fernando Pessoa", about: "poet", born: 1888, when: "06-13", kind: "people" },
    {
      name: "Maria Helena Vieira da Silva",
      about: "painter",
      born: 1908,
      when: "06-13",
      kind: "people",
    },
    { name: "Maria Velho da Costa", about: "novelist", born: 1938, when: "06-26", kind: "people" },
    { name: "Guilhermina Suggia", about: "cellist", born: 1885, when: "06-27", kind: "people" },
    { name: "Amália Rodrigues", about: "fado singer", born: 1920, when: "07-23", kind: "people" },
    { name: "José Afonso", about: "singer", born: 1929, when: "08-02", kind: "people" },
    { name: "Miguel Torga", about: "poet", born: 1907, when: "08-12", kind: "people" },
    { name: "Fernando Távora", about: "architect", born: 1923, when: "08-25", kind: "people" },
    { name: "António Lobo Antunes", about: "novelist", born: 1942, when: "09-01", kind: "people" },
    { name: "Natália Correia", about: "poet", born: 1923, when: "09-13", kind: "people" },
    { name: "Bocage", about: "poet", born: 1765, when: "09-15", kind: "people" },
    { name: "José Cardoso Pires", about: "novelist", born: 1925, when: "10-02", kind: "people" },
    { name: "Maria Lamas", about: "writer", born: 1893, when: "10-06", kind: "people" },
    { name: "Agustina Bessa-Luís", about: "novelist", born: 1922, when: "10-15", kind: "people" },
    {
      name: "Sophia de Mello Breyner Andresen",
      about: "poet",
      born: 1919,
      when: "11-06",
      kind: "people",
    },
    {
      name: "Amadeo de Souza Cardoso",
      about: "painter",
      born: 1887,
      when: "11-14",
      kind: "people",
    },
    { name: "José Saramago", about: "novelist", born: 1922, when: "11-16", kind: "people" },
    { name: "Herberto Hélder", about: "poet", born: 1930, when: "11-23", kind: "people" },
    { name: "Eça de Queirós", about: "novelist", born: 1845, when: "11-25", kind: "people" },
    { name: "Florbela Espanca", about: "poet", born: 1894, when: "12-08", kind: "people" },
    {
      name: "Manoel de Oliveira",
      about: "film director",
      born: 1908,
      when: "12-11",
      kind: "people",
    },
    { name: "Fernando Lopes-Graça", about: "composer", born: 1906, when: "12-17", kind: "people" },
  ],
};
