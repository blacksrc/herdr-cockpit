// Norwegian days: the birthdays of writers, painters, composers and thinkers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const NORWEGIAN: Calendar = {
  id: "norwegian",
  label: "Norwegian",
  about:
    "Birthdays of Norwegian writers, painters, composers and thinkers: Henrik Ibsen, Edvard Munch, Sigrid Undset.",
  searchWord: "Norway",
  dates: [
    {
      name: "Peter Christen Asbjørnsen",
      about: "collector of folk tales",
      born: 1812,
      when: "01-15",
      kind: "people",
    },
    { name: "Harriet Backer", about: "painter", born: 1845, when: "01-21", kind: "people" },
    { name: "Camilla Collett", about: "writer", born: 1813, when: "01-23", kind: "people" },
    { name: "Arne Næss", about: "philosopher", born: 1912, when: "01-27", kind: "people" },
    { name: "Ole Bull", about: "violinist", born: 1810, when: "02-05", kind: "people" },
    { name: "Alexander Kielland", about: "novelist", born: 1849, when: "02-18", kind: "people" },
    { name: "J. C. Dahl", about: "painter", born: 1788, when: "02-24", kind: "people" },
    { name: "Henrik Ibsen", about: "playwright", born: 1828, when: "03-20", kind: "people" },
    { name: "Hannah Ryggen", about: "textile artist", born: 1894, when: "03-21", kind: "people" },
    { name: "Inger Hagerup", about: "poet", born: 1905, when: "04-12", kind: "people" },
    {
      name: "Jørgen Moe",
      about: "collector of folk tales",
      born: 1813,
      when: "04-22",
      kind: "people",
    },
    { name: "Arnulf Øverland", about: "poet", born: 1889, when: "04-27", kind: "people" },
    { name: "Theodor Kittelsen", about: "painter", born: 1857, when: "04-27", kind: "people" },
    { name: "Sigrid Undset", about: "novelist", born: 1882, when: "05-20", kind: "people" },
    { name: "Edvard Grieg", about: "composer", born: 1843, when: "06-15", kind: "people" },
    { name: "Henrik Wergeland", about: "poet", born: 1808, when: "06-17", kind: "people" },
    { name: "Alf Prøysen", about: "writer, singer", born: 1914, when: "07-23", kind: "people" },
    { name: "Ivar Aasen", about: "linguist", born: 1813, when: "08-05", kind: "people" },
    { name: "Christian Krohg", about: "painter", born: 1852, when: "08-13", kind: "people" },
    { name: "Sverre Fehn", about: "architect", born: 1924, when: "08-14", kind: "people" },
    { name: "Olav H. Hauge", about: "poet", born: 1908, when: "08-18", kind: "people" },
    { name: "Tarjei Vesaas", about: "novelist", born: 1897, when: "08-20", kind: "people" },
    { name: "Amalie Skram", about: "novelist", born: 1846, when: "08-22", kind: "people" },
    { name: "Nikolai Astrup", about: "painter", born: 1880, when: "08-30", kind: "people" },
    { name: "Jens Bjørneboe", about: "novelist", born: 1920, when: "10-09", kind: "people" },
    {
      name: "Fridtjof Nansen",
      about: "explorer, humanitarian",
      born: 1861,
      when: "10-10",
      kind: "people",
    },
    { name: "Jonas Lie", about: "novelist", born: 1833, when: "11-06", kind: "people" },
    { name: "Halldis Moren Vesaas", about: "poet", born: 1907, when: "11-18", kind: "people" },
    { name: "Harald Sohlberg", about: "painter", born: 1869, when: "11-29", kind: "people" },
    {
      name: "Agathe Backer Grøndahl",
      about: "pianist, composer",
      born: 1847,
      when: "12-01",
      kind: "people",
    },
    { name: "Bjørnstjerne Bjørnson", about: "writer", born: 1832, when: "12-08", kind: "people" },
    { name: "Edvard Munch", about: "painter", born: 1863, when: "12-12", kind: "people" },
    {
      name: "Thorbjørn Egner",
      about: "children's writer",
      born: 1912,
      when: "12-12",
      kind: "people",
    },
    {
      name: "Peter Wessel Zapffe",
      about: "philosopher",
      born: 1899,
      when: "12-18",
      kind: "people",
    },
    { name: "Cora Sandel", about: "novelist", born: 1880, when: "12-20", kind: "people" },
  ],
};
