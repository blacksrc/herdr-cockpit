// Japanese days: the birthdays of writers, film makers, artists and manga
// artists.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const JAPANESE: Calendar = {
  id: "japanese",
  label: "Japanese",
  about:
    "Birthdays of Japanese writers, film makers, artists and manga artists: Natsume Sōseki, Akira Kurosawa, Hokusai. And Culture Day and Tanabata.",
  searchWord: "Japan",
  dates: [
    { name: "Tanabata", about: "star festival", when: "07-07", kind: "tradition" },
    {
      name: "Bunka no Hi",
      about: "Culture Day",
      when: "11-03",
      kind: "culture",
      search: "Bunka no Hi Culture Day",
    },
    { name: "Ryuichi Sakamoto", about: "composer", born: 1952, when: "01-17", kind: "people" },
    { name: "Machiko Hasegawa", about: "manga artist", born: 1920, when: "01-30", kind: "people" },
    { name: "Kenzaburō Ōe", about: "novelist", born: 1935, when: "01-31", kind: "people" },
    { name: "Natsume Sōseki", about: "novelist", born: 1867, when: "02-09", kind: "people" },
    {
      name: "Okakura Kakuzō",
      about: "writer, The Book of Tea",
      born: 1863,
      when: "02-14",
      kind: "people",
    },
    { name: "Mori Ōgai", about: "writer", born: 1862, when: "02-17", kind: "people" },
    { name: "Tarō Okamoto", about: "artist", born: 1911, when: "02-26", kind: "people" },
    { name: "Ryūnosuke Akutagawa", about: "writer", born: 1892, when: "03-01", kind: "people" },
    { name: "Kōbō Abe", about: "novelist", born: 1924, when: "03-07", kind: "people" },
    { name: "Akira Kurosawa", about: "film director", born: 1910, when: "03-23", kind: "people" },
    { name: "Shūsaku Endō", about: "novelist", born: 1923, when: "03-27", kind: "people" },
    { name: "Toshiro Mifune", about: "actor", born: 1920, when: "04-01", kind: "people" },
    { name: "Akira Toriyama", about: "manga artist", born: 1955, when: "04-05", kind: "people" },
    { name: "Misuzu Kaneko", about: "poet", born: 1903, when: "04-11", kind: "people" },
    { name: "Issey Miyake", about: "fashion designer", born: 1938, when: "04-22", kind: "people" },
    { name: "Ichiyō Higuchi", about: "writer", born: 1872, when: "05-02", kind: "people" },
    { name: "Kenji Mizoguchi", about: "film director", born: 1898, when: "05-16", kind: "people" },
    { name: "Yasunari Kawabata", about: "novelist", born: 1899, when: "06-11", kind: "people" },
    { name: "Kobayashi Issa", about: "haiku poet", born: 1763, when: "06-15", kind: "people" },
    { name: "Setsuko Hara", about: "actor", born: 1920, when: "06-17", kind: "people" },
    { name: "Osamu Dazai", about: "novelist", born: 1909, when: "06-19", kind: "people" },
    { name: "Motoori Norinaga", about: "scholar", born: 1730, when: "06-21", kind: "people" },
    { name: "Arata Isozaki", about: "architect", born: 1931, when: "07-23", kind: "people" },
    { name: "Jun'ichirō Tanizaki", about: "novelist", born: 1886, when: "07-24", kind: "people" },
    { name: "Rentarō Taki", about: "composer", born: 1879, when: "08-24", kind: "people" },
    { name: "Kenji Miyazawa", about: "poet, writer", born: 1896, when: "08-27", kind: "people" },
    { name: "Kenzō Tange", about: "architect", born: 1913, when: "09-04", kind: "people" },
    { name: "Fumiko Enchi", about: "novelist", born: 1905, when: "10-02", kind: "people" },
    { name: "Toru Takemitsu", about: "composer", born: 1930, when: "10-08", kind: "people" },
    { name: "Satoshi Kon", about: "film director", born: 1963, when: "10-12", kind: "people" },
    { name: "Masaoka Shiki", about: "haiku poet", born: 1867, when: "10-14", kind: "people" },
    { name: "D. T. Suzuki", about: "philosopher", born: 1870, when: "10-18", kind: "people" },
    { name: "Isao Takahata", about: "film director", born: 1935, when: "10-29", kind: "people" },
    { name: "Hokusai", about: "painter, printmaker", born: 1760, when: "10-31", kind: "people" },
    { name: "Osamu Tezuka", about: "manga artist", born: 1928, when: "11-03", kind: "people" },
    { name: "Kyōka Izumi", about: "writer", born: 1873, when: "11-04", kind: "people" },
    { name: "Isamu Noguchi", about: "sculptor", born: 1904, when: "11-17", kind: "people" },
    { name: "Akiko Yosano", about: "poet", born: 1878, when: "12-07", kind: "people" },
    { name: "Yasujirō Ozu", about: "film director", born: 1903, when: "12-12", kind: "people" },
    { name: "Shuntarō Tanikawa", about: "poet", born: 1931, when: "12-15", kind: "people" },
    { name: "Fumiko Hayashi", about: "novelist", born: 1903, when: "12-31", kind: "people" },
  ],
};
