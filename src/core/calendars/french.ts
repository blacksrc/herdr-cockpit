// French days: the birthdays of writers, painters, composers and philosophers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Fête de la musique: 21 June since 1982. Journées du patrimoine: the third
//     weekend of September.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const FRENCH: Calendar = {
  id: "french",
  label: "French",
  about:
    "Birthdays of French writers, painters, composers and philosophers: Simone de Beauvoir, Claude Monet, Victor Hugo. And the days of music and heritage.",
  searchWord: "France",
  dates: [
    { name: "Fête de la musique", about: "music in every street", when: "06-21", kind: "culture" },
    {
      name: "Journées du patrimoine",
      about: "heritage weekend",
      when: "3-sat:09",
      kind: "culture",
      search: "Journées européennes du patrimoine",
    },
    {
      name: "Simone de Beauvoir",
      about: "philosopher, writer",
      born: 1908,
      when: "01-09",
      kind: "people",
    },
    { name: "Berthe Morisot", about: "painter", born: 1841, when: "01-14", kind: "people" },
    { name: "Molière", about: "playwright", born: 1622, when: "01-15", kind: "people" },
    { name: "Paul Cézanne", about: "painter", born: 1839, when: "01-19", kind: "people" },
    { name: "Édouard Manet", about: "painter", born: 1832, when: "01-23", kind: "people" },
    { name: "Colette", about: "writer", born: 1873, when: "01-28", kind: "people" },
    { name: "Simone Weil", about: "philosopher", born: 1909, when: "02-03", kind: "people" },
    {
      name: "François Truffaut",
      about: "film director",
      born: 1932,
      when: "02-06",
      kind: "people",
    },
    { name: "Jules Verne", about: "novelist", born: 1828, when: "02-08", kind: "people" },
    { name: "Auguste Renoir", about: "painter", born: 1841, when: "02-25", kind: "people" },
    { name: "Victor Hugo", about: "novelist, poet", born: 1802, when: "02-26", kind: "people" },
    {
      name: "Michel de Montaigne",
      about: "philosopher",
      born: 1533,
      when: "02-28",
      kind: "people",
    },
    { name: "Maurice Ravel", about: "composer", born: 1875, when: "03-07", kind: "people" },
    { name: "Paul Verlaine", about: "poet", born: 1844, when: "03-30", kind: "people" },
    { name: "René Descartes", about: "philosopher", born: 1596, when: "03-31", kind: "people" },
    { name: "Émile Zola", about: "novelist", born: 1840, when: "04-02", kind: "people" },
    { name: "Marguerite Duras", about: "novelist", born: 1914, when: "04-04", kind: "people" },
    { name: "Charles Baudelaire", about: "poet", born: 1821, when: "04-09", kind: "people" },
    { name: "Olympe de Gouges", about: "writer", born: 1748, when: "05-07", kind: "people" },
    { name: "Erik Satie", about: "composer", born: 1866, when: "05-17", kind: "people" },
    { name: "Honoré de Balzac", about: "novelist", born: 1799, when: "05-20", kind: "people" },
    { name: "Agnès Varda", about: "film director", born: 1928, when: "05-30", kind: "people" },
    { name: "Marguerite Yourcenar", about: "novelist", born: 1903, when: "06-08", kind: "people" },
    { name: "Blaise Pascal", about: "philosopher", born: 1623, when: "06-19", kind: "people" },
    { name: "Jean-Paul Sartre", about: "philosopher", born: 1905, when: "06-21", kind: "people" },
    {
      name: "Antoine de Saint-Exupéry",
      about: "writer, The Little Prince",
      born: 1900,
      when: "06-29",
      kind: "people",
    },
    { name: "George Sand", about: "novelist", born: 1804, when: "07-01", kind: "people" },
    { name: "Marcel Proust", about: "novelist", born: 1871, when: "07-10", kind: "people" },
    { name: "Alexandre Dumas", about: "novelist", born: 1802, when: "07-24", kind: "people" },
    { name: "Lili Boulanger", about: "composer", born: 1893, when: "08-21", kind: "people" },
    { name: "Claude Debussy", about: "composer", born: 1862, when: "08-22", kind: "people" },
    { name: "Denis Diderot", about: "philosopher", born: 1713, when: "10-05", kind: "people" },
    { name: "Arthur Rimbaud", about: "poet", born: 1854, when: "10-20", kind: "people" },
    {
      name: "Albert Camus",
      about: "writer, philosopher",
      born: 1913,
      when: "11-07",
      kind: "people",
    },
    { name: "Auguste Rodin", about: "sculptor", born: 1840, when: "11-12", kind: "people" },
    { name: "Roland Barthes", about: "philosopher", born: 1915, when: "11-12", kind: "people" },
    { name: "Claude Monet", about: "painter", born: 1840, when: "11-14", kind: "people" },
    { name: "Voltaire", about: "philosopher, writer", born: 1694, when: "11-21", kind: "people" },
    { name: "Camille Claudel", about: "sculptor", born: 1864, when: "12-08", kind: "people" },
    { name: "Hector Berlioz", about: "composer", born: 1803, when: "12-11", kind: "people" },
    { name: "Gustave Flaubert", about: "novelist", born: 1821, when: "12-12", kind: "people" },
    { name: "Édith Piaf", about: "singer", born: 1915, when: "12-19", kind: "people" },
    { name: "Henri Matisse", about: "painter", born: 1869, when: "12-31", kind: "people" },
  ],
};
