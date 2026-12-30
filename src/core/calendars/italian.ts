// Italian days: the birthdays of writers, painters, composers and film makers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Dantedì: 25 March, set in January 2020.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const ITALIAN: Calendar = {
  id: "italian",
  label: "Italian",
  about:
    "Birthdays of Italian writers, painters, composers and film makers: Leonardo da Vinci, Natalia Ginzburg, Federico Fellini. And Dante's day.",
  searchWord: "Italy",
  dates: [
    { name: "Dantedì", about: "Dante's day", when: "03-25", kind: "people" },
    { name: "Sergio Leone", about: "film director", born: 1929, when: "01-03", kind: "people" },
    {
      name: "Umberto Eco",
      about: "writer, philosopher",
      born: 1932,
      when: "01-05",
      kind: "people",
    },
    { name: "Federico Fellini", about: "film director", born: 1920, when: "01-20", kind: "people" },
    { name: "Ugo Foscolo", about: "poet", born: 1778, when: "02-06", kind: "people" },
    { name: "Galileo Galilei", about: "astronomer", born: 1564, when: "02-15", kind: "people" },
    { name: "Gioachino Rossini", about: "composer", born: 1792, when: "02-29", kind: "people" },
    { name: "Antonio Vivaldi", about: "composer", born: 1678, when: "03-04", kind: "people" },
    {
      name: "Pier Paolo Pasolini",
      about: "writer, film director",
      born: 1922,
      when: "03-05",
      kind: "people",
    },
    { name: "Carla Lonzi", about: "art critic", born: 1931, when: "03-06", kind: "people" },
    { name: "Michelangelo", about: "sculptor, painter", born: 1475, when: "03-06", kind: "people" },
    { name: "Alessandro Manzoni", about: "novelist", born: 1785, when: "03-07", kind: "people" },
    { name: "Anna Magnani", about: "actor", born: 1908, when: "03-07", kind: "people" },
    { name: "Torquato Tasso", about: "poet", born: 1544, when: "03-11", kind: "people" },
    { name: "Alda Merini", about: "poet", born: 1931, when: "03-21", kind: "people" },
    {
      name: "Raffaello",
      about: "painter, known as Raphael",
      born: 1483,
      when: "04-06",
      kind: "people",
    },
    {
      name: "Leonardo da Vinci",
      about: "painter, inventor",
      born: 1452,
      when: "04-15",
      kind: "people",
    },
    { name: "Claudio Monteverdi", about: "composer", born: 1567, when: "05-15", kind: "people" },
    { name: "Giambattista Vico", about: "philosopher", born: 1668, when: "06-23", kind: "people" },
    { name: "Giacomo Leopardi", about: "poet", born: 1798, when: "06-29", kind: "people" },
    { name: "Artemisia Gentileschi", about: "painter", born: 1593, when: "07-08", kind: "people" },
    { name: "Amedeo Modigliani", about: "painter", born: 1884, when: "07-12", kind: "people" },
    { name: "Natalia Ginzburg", about: "writer", born: 1916, when: "07-14", kind: "people" },
    {
      name: "Francesco Petrarca",
      about: "poet, known as Petrarch",
      born: 1304,
      when: "07-20",
      kind: "people",
    },
    { name: "Giorgio Morandi", about: "painter", born: 1890, when: "07-20", kind: "people" },
    { name: "Primo Levi", about: "writer", born: 1919, when: "07-31", kind: "people" },
    { name: "Elsa Morante", about: "novelist", born: 1912, when: "08-18", kind: "people" },
    { name: "Ludovico Ariosto", about: "poet", born: 1474, when: "09-08", kind: "people" },
    { name: "Cesare Pavese", about: "writer", born: 1908, when: "09-09", kind: "people" },
    { name: "Grazia Deledda", about: "novelist", born: 1871, when: "09-27", kind: "people" },
    { name: "Caravaggio", about: "painter", born: 1571, when: "09-29", kind: "people" },
    {
      name: "Michelangelo Antonioni",
      about: "film director",
      born: 1912,
      when: "09-29",
      kind: "people",
    },
    { name: "Giuseppe Verdi", about: "composer", born: 1813, when: "10-10", kind: "people" },
    { name: "Eugenio Montale", about: "poet", born: 1896, when: "10-12", kind: "people" },
    { name: "Luciano Pavarotti", about: "tenor", born: 1935, when: "10-12", kind: "people" },
    { name: "Italo Calvino", about: "writer", born: 1923, when: "10-15", kind: "people" },
    {
      name: "Gianni Rodari",
      about: "children's writer",
      born: 1920,
      when: "10-23",
      kind: "people",
    },
    { name: "Ennio Morricone", about: "composer", born: 1928, when: "11-10", kind: "people" },
    { name: "Andrea Palladio", about: "architect", born: 1508, when: "11-30", kind: "people" },
    { name: "Gae Aulenti", about: "architect", born: 1927, when: "12-04", kind: "people" },
    {
      name: "Gian Lorenzo Bernini",
      about: "sculptor, architect",
      born: 1598,
      when: "12-07",
      kind: "people",
    },
    { name: "Italo Svevo", about: "novelist", born: 1861, when: "12-19", kind: "people" },
    { name: "Giacomo Puccini", about: "composer", born: 1858, when: "12-22", kind: "people" },
  ],
};
