// Swiss days: the birthdays of writers, artists and thinkers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const SWISS: Calendar = {
  id: "swiss",
  label: "Swiss",
  about:
    "Birthdays of Swiss writers, artists and thinkers: Max Frisch, Alberto Giacometti, Johanna Spyri.",
  searchWord: "Switzerland",
  dates: [
    {
      name: "Friedrich Dürrenmatt",
      about: "playwright",
      born: 1921,
      when: "01-05",
      kind: "people",
    },
    {
      name: "Johann Heinrich Pestalozzi",
      about: "educator",
      born: 1746,
      when: "01-12",
      kind: "people",
    },
    { name: "Sophie Taeuber-Arp", about: "artist", born: 1889, when: "01-19", kind: "people" },
    { name: "Friedrich Glauser", about: "writer", born: 1896, when: "02-04", kind: "people" },
    { name: "H. R. Giger", about: "artist, Alien", born: 1940, when: "02-05", kind: "people" },
    { name: "Hans Erni", about: "painter", born: 1909, when: "02-21", kind: "people" },
    { name: "Ferdinand Hodler", about: "painter", born: 1853, when: "03-14", kind: "people" },
    { name: "Leonhard Euler", about: "mathematician", born: 1707, when: "04-15", kind: "people" },
    { name: "Robert Walser", about: "writer", born: 1878, when: "04-15", kind: "people" },
    { name: "Germaine de Staël", about: "writer", born: 1766, when: "04-22", kind: "people" },
    { name: "Max Frisch", about: "writer", born: 1911, when: "05-15", kind: "people" },
    { name: "Jean Tinguely", about: "sculptor", born: 1925, when: "05-22", kind: "people" },
    { name: "Annemarie Schwarzenbach", about: "writer", born: 1908, when: "05-23", kind: "people" },
    { name: "Adrian Frutiger", about: "type designer", born: 1928, when: "05-24", kind: "people" },
    { name: "Jacob Burckhardt", about: "historian", born: 1818, when: "05-25", kind: "people" },
    { name: "Johanna Spyri", about: "writer, Heidi", born: 1827, when: "06-12", kind: "people" },
    {
      name: "Jean-Jacques Rousseau",
      about: "philosopher",
      born: 1712,
      when: "06-28",
      kind: "people",
    },
    { name: "Philippe Jaccottet", about: "poet", born: 1925, when: "06-30", kind: "people" },
    { name: "Gottfried Keller", about: "writer", born: 1819, when: "07-19", kind: "people" },
    { name: "Mani Matter", about: "singer", born: 1936, when: "08-04", kind: "people" },
    { name: "Jean Piaget", about: "psychologist", born: 1896, when: "08-09", kind: "people" },
    { name: "Blaise Cendrars", about: "writer", born: 1887, when: "09-01", kind: "people" },
    { name: "Charles-Ferdinand Ramuz", about: "writer", born: 1878, when: "09-24", kind: "people" },
    { name: "Jeremias Gotthelf", about: "writer", born: 1797, when: "10-04", kind: "people" },
    { name: "Meret Oppenheim", about: "artist", born: 1913, when: "10-06", kind: "people" },
    { name: "Alberto Giacometti", about: "sculptor", born: 1901, when: "10-10", kind: "people" },
    { name: "Conrad Ferdinand Meyer", about: "poet", born: 1825, when: "10-11", kind: "people" },
    { name: "Angelika Kauffmann", about: "painter", born: 1741, when: "10-30", kind: "people" },
    {
      name: "Johannes Itten",
      about: "painter, Bauhaus",
      born: 1888,
      when: "11-11",
      kind: "people",
    },
    {
      name: "Jean Starobinski",
      about: "literary critic",
      born: 1920,
      when: "11-17",
      kind: "people",
    },
    { name: "Ferdinand de Saussure", about: "linguist", born: 1857, when: "11-26", kind: "people" },
    { name: "Jean-Luc Godard", about: "film director", born: 1930, when: "12-03", kind: "people" },
    { name: "Paul Klee", about: "painter", born: 1879, when: "12-18", kind: "people" },
    { name: "Max Bill", about: "artist, designer", born: 1908, when: "12-22", kind: "people" },
    { name: "Félix Vallotton", about: "painter", born: 1865, when: "12-28", kind: "people" },
  ],
};
