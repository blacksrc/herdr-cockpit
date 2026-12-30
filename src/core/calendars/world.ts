// Culture days all over the world: books, art, music, theatre and languages.
//
// Sources
//   Wikipedia's article on each. Most are UNESCO's or the UN's; World Storytelling
//     Day is the March equinox, by custom 20 March, World Photography Day the day
//     France gave the daguerreotype away in 1839, and World Architecture Day the
//     first Monday of October (International Union of Architects).

import type { Calendar } from "../dates.ts";

export const WORLD: Calendar = {
  id: "world",
  label: "World",
  about:
    "Days for books, art, music, theatre and languages all over the world: World Poetry Day, International Museum Day, World Philosophy Day.",
  searchWord: "",
  dates: [
    { name: "World Logic Day", when: "01-14", kind: "culture" },
    {
      name: "World Day for African Culture",
      when: "01-24",
      kind: "culture",
      search: "World Day for African and Afrodescendant Culture",
    },
    { name: "International Mother Language Day", when: "02-21", kind: "culture" },
    { name: "World Storytelling Day", when: "03-20", kind: "culture" },
    { name: "World Poetry Day", when: "03-21", kind: "culture" },
    { name: "World Puppetry Day", when: "03-21", kind: "culture" },
    { name: "World Theatre Day", when: "03-27", kind: "culture" },
    {
      name: "International Children's Book Day",
      about: "H. C. Andersen's birthday",
      when: "04-02",
      kind: "culture",
    },
    {
      name: "World Art Day",
      about: "Leonardo da Vinci's birthday",
      when: "04-15",
      kind: "culture",
    },
    { name: "World Heritage Day", about: "monuments and sites", when: "04-18", kind: "culture" },
    { name: "World Book Day", when: "04-23", kind: "culture" },
    { name: "International Dance Day", when: "04-29", kind: "culture" },
    { name: "International Jazz Day", when: "04-30", kind: "culture" },
    { name: "International Museum Day", when: "05-18", kind: "culture" },
    { name: "World Day for Cultural Diversity", when: "05-21", kind: "culture" },
    { name: "World Music Day", about: "Fête de la musique", when: "06-21", kind: "culture" },
    { name: "World Photography Day", when: "08-19", kind: "culture" },
    { name: "International Literacy Day", when: "09-08", kind: "culture" },
    { name: "International Translation Day", when: "09-30", kind: "culture" },
    { name: "World Architecture Day", when: "1-mon:10", kind: "culture" },
    { name: "International Animation Day", when: "10-28", kind: "culture" },
    { name: "World Philosophy Day", when: "3-thu:11", kind: "culture" },
    { name: "World Arabic Language Day", when: "12-18", kind: "culture" },
  ],
};
