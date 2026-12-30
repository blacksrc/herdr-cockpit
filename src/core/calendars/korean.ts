// Korean days: the birthdays of poets, novelists, painters and film makers.
//
// Sources
//   Birthdays: Wikipedia and Wikidata, checked as ./index.ts says.
//   Birthdays that Koreans count by the moon are given in today's calendar.
//   Days: Wikipedia's article on each.

import type { Calendar } from "../dates.ts";

export const KOREAN: Calendar = {
  id: "korean",
  label: "Korean",
  about:
    "Birthdays of Korean poets, novelists, painters and film makers: Yun Dong-ju, Park Kyung-ni, Nam June Paik. And Hangeul Day.",
  searchWord: "Korea",
  dates: [
    { name: "Hangeul Day", about: "the Korean alphabet", when: "10-09", kind: "culture" },
    { name: "Kim Kwang-seok", about: "singer", born: 1964, when: "01-22", kind: "people" },
    { name: "Cheon Sang-byeong", about: "poet", born: 1930, when: "01-29", kind: "people" },
    { name: "Park Soo-keun", about: "painter", born: 1914, when: "02-21", kind: "people" },
    { name: "Ki Hyung-do", about: "poet", born: 1960, when: "03-13", kind: "people" },
    { name: "Hwang Sun-won", about: "writer", born: 1915, when: "03-26", kind: "people" },
    { name: "Kim Whanki", about: "painter", born: 1913, when: "04-03", kind: "people" },
    { name: "Shin Kyeong-nim", about: "poet", born: 1936, when: "04-06", kind: "people" },
    { name: "Lee Jung-seob", about: "painter", born: 1916, when: "04-10", kind: "people" },
    { name: "Kim Jeong-hui", about: "calligrapher", born: 1786, when: "06-03", kind: "people" },
    { name: "Jeong Ji-yong", about: "poet", born: 1902, when: "06-20", kind: "people" },
    { name: "Baek Seok", about: "poet", born: 1912, when: "07-01", kind: "people" },
    { name: "Nam June Paik", about: "video artist", born: 1932, when: "07-20", kind: "people" },
    { name: "Jeong Yak-yong", about: "philosopher", born: 1762, when: "08-05", kind: "people" },
    { name: "Yi Cheong-jun", about: "novelist", born: 1939, when: "08-09", kind: "people" },
    { name: "Shin Dong-yup", about: "poet", born: 1930, when: "08-18", kind: "people" },
    { name: "Cho Se-hui", about: "novelist", born: 1942, when: "08-20", kind: "people" },
    { name: "Han Yong-un", about: "poet", born: 1879, when: "08-29", kind: "people" },
    { name: "Kim Sowol", about: "poet", born: 1902, when: "09-07", kind: "people" },
    { name: "Yi Sang", about: "poet", born: 1910, when: "09-23", kind: "people" },
    { name: "Kim Ki-young", about: "film director", born: 1919, when: "10-10", kind: "people" },
    { name: "Park Wan-suh", about: "novelist", born: 1931, when: "10-20", kind: "people" },
    { name: "Chun Kyung-ja", about: "painter", born: 1924, when: "11-11", kind: "people" },
    { name: "Chang Ucchin", about: "painter", born: 1917, when: "11-26", kind: "people" },
    { name: "Kim Su-young", about: "poet", born: 1921, when: "11-27", kind: "people" },
    { name: "Park Kyung-ni", about: "novelist", born: 1926, when: "12-02", kind: "people" },
    { name: "Shin Saimdang", about: "painter, poet", born: 1504, when: "12-05", kind: "people" },
    {
      name: "Kim Tschang-yeul",
      about: "painter of water drops",
      born: 1929,
      when: "12-24",
      kind: "people",
    },
    { name: "Yun Dong-ju", about: "poet", born: 1917, when: "12-30", kind: "people" },
  ],
};
