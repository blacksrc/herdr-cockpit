// Russian days: the birthdays of writers, composers, painters and film makers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const RUSSIAN: Calendar = {
  id: "russian",
  label: "Russian",
  about:
    "Birthdays of Russian writers, composers, painters and film makers: Leo Tolstoy, Anna Akhmatova, Andrei Tarkovsky.",
  searchWord: "Russia",
  dates: [
    { name: "Osip Mandelstam", about: "poet", born: 1891, when: "01-14", kind: "people" },
    {
      name: "Konstantin Stanislavski",
      about: "theatre director",
      born: 1863,
      when: "01-17",
      kind: "people",
    },
    { name: "Vladimir Vysotsky", about: "singer, poet", born: 1938, when: "01-25", kind: "people" },
    { name: "Anton Chekhov", about: "writer", born: 1860, when: "01-29", kind: "people" },
    { name: "Boris Pasternak", about: "poet, novelist", born: 1890, when: "02-10", kind: "people" },
    { name: "Anna Pavlova", about: "dancer", born: 1881, when: "02-12", kind: "people" },
    { name: "Vaslav Nijinsky", about: "dancer", born: 1889, when: "03-12", kind: "people" },
    { name: "Nikolai Berdyaev", about: "philosopher", born: 1874, when: "03-18", kind: "people" },
    {
      name: "Nikolai Rimsky-Korsakov",
      about: "composer",
      born: 1844,
      when: "03-18",
      kind: "people",
    },
    { name: "Modest Mussorgsky", about: "composer", born: 1839, when: "03-21", kind: "people" },
    { name: "Sergei Rachmaninoff", about: "composer", born: 1873, when: "04-01", kind: "people" },
    { name: "Andrei Tarkovsky", about: "film director", born: 1932, when: "04-04", kind: "people" },
    { name: "Alexander Herzen", about: "writer", born: 1812, when: "04-06", kind: "people" },
    { name: "Bella Akhmadulina", about: "poet", born: 1937, when: "04-10", kind: "people" },
    { name: "Vladimir Nabokov", about: "novelist", born: 1899, when: "04-22", kind: "people" },
    {
      name: "Pyotr Ilyich Tchaikovsky",
      about: "composer",
      born: 1840,
      when: "05-07",
      kind: "people",
    },
    { name: "Bulat Okudzhava", about: "singer, poet", born: 1924, when: "05-09", kind: "people" },
    { name: "Mikhail Bulgakov", about: "writer", born: 1891, when: "05-15", kind: "people" },
    { name: "Joseph Brodsky", about: "poet", born: 1940, when: "05-24", kind: "people" },
    { name: "Alexander Pushkin", about: "poet", born: 1799, when: "06-06", kind: "people" },
    { name: "Igor Stravinsky", about: "composer", born: 1882, when: "06-17", kind: "people" },
    { name: "Varlam Shalamov", about: "writer", born: 1907, when: "06-18", kind: "people" },
    { name: "Anna Akhmatova", about: "poet", born: 1889, when: "06-23", kind: "people" },
    { name: "Natalia Goncharova", about: "painter", born: 1881, when: "07-03", kind: "people" },
    { name: "Marc Chagall", about: "painter", born: 1887, when: "07-06", kind: "people" },
    { name: "Andrei Platonov", about: "writer", born: 1899, when: "08-28", kind: "people" },
    { name: "Leo Tolstoy", about: "novelist", born: 1828, when: "09-09", kind: "people" },
    { name: "Dmitri Shostakovich", about: "composer", born: 1906, when: "09-25", kind: "people" },
    { name: "Marina Tsvetaeva", about: "poet", born: 1892, when: "10-08", kind: "people" },
    { name: "Mikhail Lermontov", about: "poet", born: 1814, when: "10-15", kind: "people" },
    { name: "Ivan Bunin", about: "writer", born: 1870, when: "10-22", kind: "people" },
    { name: "Sofia Gubaidulina", about: "composer", born: 1931, when: "10-24", kind: "people" },
    { name: "Ivan Turgenev", about: "novelist", born: 1818, when: "11-09", kind: "people" },
    { name: "Fyodor Dostoevsky", about: "novelist", born: 1821, when: "11-11", kind: "people" },
    { name: "Mikhail Bakhtin", about: "philosopher", born: 1895, when: "11-17", kind: "people" },
    { name: "Alexander Blok", about: "poet", born: 1880, when: "11-28", kind: "people" },
    { name: "Zinaida Serebriakova", about: "painter", born: 1884, when: "12-10", kind: "people" },
    { name: "Vasily Grossman", about: "novelist", born: 1905, when: "12-12", kind: "people" },
    { name: "Wassily Kandinsky", about: "painter", born: 1866, when: "12-16", kind: "people" },
    { name: "Daniil Kharms", about: "writer", born: 1905, when: "12-30", kind: "people" },
  ],
};
