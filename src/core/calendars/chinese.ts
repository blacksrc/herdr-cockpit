// Chinese days: the birthdays of writers, painters, film makers and
// philosophers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.

import type { Calendar } from "../dates.ts";

export const CHINESE: Calendar = {
  id: "chinese",
  label: "Chinese",
  about:
    "Birthdays of Chinese writers, painters, film makers and philosophers: Lu Xun, Su Shi, Eileen Chang.",
  searchWord: "China",
  dates: [
    { name: "Qi Baishi", about: "painter", born: 1864, when: "01-01", kind: "people" },
    { name: "Su Shi", about: "poet", born: 1037, when: "01-08", kind: "people" },
    { name: "Cai Yuanpei", about: "philosopher", born: 1868, when: "01-11", kind: "people" },
    { name: "Xu Zhimo", about: "poet", born: 1897, when: "01-15", kind: "people" },
    { name: "Teresa Teng", about: "singer", born: 1953, when: "01-29", kind: "people" },
    { name: "Zao Wou-Ki", about: "painter", born: 1920, when: "02-01", kind: "people" },
    { name: "Lao She", about: "novelist", born: 1899, when: "02-03", kind: "people" },
    { name: "Jin Yong", about: "novelist", born: 1924, when: "02-06", kind: "people" },
    { name: "Liang Qichao", about: "scholar", born: 1873, when: "02-23", kind: "people" },
    { name: "Hai Zi", about: "poet", born: 1964, when: "03-24", kind: "people" },
    { name: "Sanmao", about: "writer", born: 1943, when: "03-26", kind: "people" },
    { name: "Liang Sicheng", about: "architect", born: 1901, when: "04-20", kind: "people" },
    { name: "I. M. Pei", about: "architect", born: 1917, when: "04-26", kind: "people" },
    { name: "King Hu", about: "film director", born: 1932, when: "04-29", kind: "people" },
    { name: "Zhang Daqian", about: "painter", born: 1899, when: "05-10", kind: "people" },
    { name: "Chien-Shiung Wu", about: "physicist", born: 1912, when: "05-31", kind: "people" },
    { name: "Xiao Hong", about: "novelist", born: 1911, when: "06-01", kind: "people" },
    { name: "Lin Huiyin", about: "architect, poet", born: 1904, when: "06-10", kind: "people" },
    { name: "Pan Yuliang", about: "painter", born: 1895, when: "06-14", kind: "people" },
    {
      name: "Yang Jiang",
      about: "playwright, translator",
      born: 1911,
      when: "07-17",
      kind: "people",
    },
    { name: "Xu Beihong", about: "painter", born: 1895, when: "07-19", kind: "people" },
    { name: "Wu Guanzhong", about: "painter", born: 1919, when: "08-29", kind: "people" },
    { name: "Leslie Cheung", about: "actor, singer", born: 1956, when: "09-12", kind: "people" },
    { name: "Cao Yu", about: "playwright", born: 1910, when: "09-24", kind: "people" },
    { name: "Lu Xun", about: "writer", born: 1881, when: "09-25", kind: "people" },
    { name: "Eileen Chang", about: "novelist", born: 1920, when: "09-30", kind: "people" },
    { name: "Bing Xin", about: "writer", born: 1900, when: "10-05", kind: "people" },
    { name: "Zhu Xi", about: "philosopher", born: 1130, when: "10-18", kind: "people" },
    {
      name: "Mei Lanfang",
      about: "Peking opera singer",
      born: 1894,
      when: "10-22",
      kind: "people",
    },
    { name: "Edward Yang", about: "film director", born: 1947, when: "11-06", kind: "people" },
    {
      name: "Qian Zhongshu",
      about: "novelist, scholar",
      born: 1910,
      when: "11-21",
      kind: "people",
    },
    { name: "Ba Jin", about: "novelist", born: 1904, when: "11-25", kind: "people" },
    {
      name: "Bruce Lee",
      about: "actor, martial artist",
      born: 1940,
      when: "11-27",
      kind: "people",
    },
    { name: "Hu Shih", about: "philosopher", born: 1891, when: "12-17", kind: "people" },
    { name: "Shen Congwen", about: "writer", born: 1902, when: "12-28", kind: "people" },
  ],
};
