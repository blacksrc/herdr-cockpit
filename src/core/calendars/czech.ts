// Czech days: the birthdays of writers, composers, artists and film makers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const CZECH: Calendar = {
  id: "czech",
  label: "Czech",
  about:
    "Birthdays of Czech writers, composers, artists and film makers: Franz Kafka, Antonín Dvořák, Božena Němcová.",
  searchWord: "Czech",
  dates: [
    { name: "Karel Čapek", about: "writer", born: 1890, when: "01-09", kind: "people" },
    { name: "Věra Chytilová", about: "film director", born: 1929, when: "02-02", kind: "people" },
    { name: "Božena Němcová", about: "writer", born: 1820, when: "02-04", kind: "people" },
    { name: "Miloš Forman", about: "film director", born: 1932, when: "02-18", kind: "people" },
    { name: "Jiří Trnka", about: "puppet film maker", born: 1912, when: "02-24", kind: "people" },
    {
      name: "Ema Destinnová",
      about: "soprano, known as Emmy Destinn",
      born: 1878,
      when: "02-26",
      kind: "people",
    },
    { name: "Bedřich Smetana", about: "composer", born: 1824, when: "03-02", kind: "people" },
    { name: "Josef Sudek", about: "photographer", born: 1896, when: "03-17", kind: "people" },
    { name: "Josef Čapek", about: "painter, writer", born: 1887, when: "03-23", kind: "people" },
    { name: "Bohumil Hrabal", about: "writer", born: 1914, when: "03-28", kind: "people" },
    {
      name: "Jan Amos Komenský",
      about: "educator, known as Comenius",
      born: 1592,
      when: "03-28",
      kind: "people",
    },
    { name: "Milan Kundera", about: "novelist", born: 1929, when: "04-01", kind: "people" },
    { name: "Edmund Husserl", about: "philosopher", born: 1859, when: "04-08", kind: "people" },
    { name: "Jan Kaplický", about: "architect", born: 1937, when: "04-18", kind: "people" },
    { name: "Jaroslav Hašek", about: "writer", born: 1883, when: "04-30", kind: "people" },
    { name: "Jan Patočka", about: "philosopher", born: 1907, when: "06-01", kind: "people" },
    { name: "Rafael Kubelík", about: "conductor", born: 1914, when: "06-29", kind: "people" },
    { name: "Franz Kafka", about: "writer", born: 1883, when: "07-03", kind: "people" },
    { name: "Leoš Janáček", about: "composer", born: 1854, when: "07-03", kind: "people" },
    { name: "Jan Neruda", about: "writer", born: 1834, when: "07-09", kind: "people" },
    {
      name: "Václav Hollar",
      about: "etcher, known as Wenceslaus Hollar",
      born: 1607,
      when: "07-13",
      kind: "people",
    },
    { name: "Alfons Mucha", about: "painter", born: 1860, when: "07-24", kind: "people" },
    {
      name: "Milena Jesenská",
      about: "journalist, translator",
      born: 1896,
      when: "08-10",
      kind: "people",
    },
    { name: "Antonín Dvořák", about: "composer", born: 1841, when: "09-08", kind: "people" },
    { name: "Ivan Klíma", about: "novelist", born: 1931, when: "09-14", kind: "people" },
    { name: "Toyen", about: "painter", born: 1902, when: "09-21", kind: "people" },
    { name: "František Kupka", about: "painter", born: 1871, when: "09-23", kind: "people" },
    { name: "Jaroslav Seifert", about: "poet", born: 1901, when: "09-23", kind: "people" },
    { name: "Josef Škvorecký", about: "novelist", born: 1924, when: "09-27", kind: "people" },
    {
      name: "Václav Havel",
      about: "playwright, president",
      born: 1936,
      when: "10-05",
      kind: "people",
    },
    { name: "Karel Hynek Mácha", about: "poet", born: 1810, when: "11-16", kind: "people" },
    { name: "Bohuslav Martinů", about: "composer", born: 1890, when: "12-08", kind: "people" },
    { name: "Arnošt Lustig", about: "writer", born: 1926, when: "12-21", kind: "people" },
  ],
};
