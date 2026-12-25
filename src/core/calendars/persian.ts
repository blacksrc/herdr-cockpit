// Persian days: festivals and commemoration days in the Persian (Solar Hijri)
// calendar, which Cockpit works out itself (nowruz() in ../dates.ts).
//
// Sources
//   Commemoration days: the official Iranian (Solar Hijri) calendar for 1405, as
//     listed at bahesab.ir/time/1405.
//   Festivals that are not in the official calendar use their most common
//     traditional dates: Tirgan 13 Tir (some calendars: 10 Tir), Mehregan 16 Mehr
//     (some: 10 Mehr), Sadeh 10 Bahman, Sepandarmazgan 29 Bahman (Zoroastrian
//     calendar: 5 Esfand). Cyrus the Great Day is unofficial.
//   Religious (lunar-calendar) days and political days are left out, as is any
//   day that celebrates a regime or its ideology.

import type { Calendar } from "../dates.ts";

export const PERSIAN: Calendar = {
  id: "persian",
  label: "Persian",
  about:
    "Persian festivals and commemoration days, in the Persian calendar: Nowruz, Yalda Night, and poets' and scientists' days.",
  searchWord: "Persian",
  dates: [
    {
      name: "Nowruz",
      about: "Persian New Year",
      when: "fa:01-01",
      kind: "dayOff",
      search: "Nowruz",
    },
    {
      name: "Sizdah Bedar",
      about: "Nature Day",
      when: "fa:01-13",
      kind: "dayOff",
      search: "Sizdah Bedar",
    },
    {
      name: "Attar Day",
      about: "poet",
      when: "fa:01-25",
      kind: "people",
      search: "Attar of Nishapur",
    },
    { name: "Saadi Day", about: "poet", when: "fa:02-01", kind: "people", search: "Saadi Shirazi" },
    {
      name: "Sheikh Bahai Day",
      about: "scholar, architect",
      when: "fa:02-03",
      kind: "people",
      search: "Sheikh Baha'i",
    },
    {
      name: "Persian Gulf Day",
      when: "fa:02-10",
      kind: "flag",
      search: "Persian Gulf National Day",
    },
    {
      name: "Ferdowsi Day",
      about: "Shahnameh, Persian language",
      when: "fa:02-25",
      kind: "people",
      search: "Ferdowsi Shahnameh",
    },
    {
      name: "Khayyam Day",
      about: "poet, mathematician",
      when: "fa:02-28",
      kind: "people",
      search: "Omar Khayyam",
    },
    {
      name: "Mulla Sadra Day",
      about: "philosopher",
      when: "fa:03-01",
      kind: "people",
      search: "Mulla Sadra",
    },
    {
      name: "Mohtasham Kashani Day",
      about: "poet",
      when: "fa:03-26",
      kind: "people",
      search: "Mohtasham Kashani",
    },
    {
      name: "Saib Tabrizi Day",
      about: "poet",
      when: "fa:04-10",
      kind: "people",
      search: "Saib Tabrizi",
    },
    {
      name: "Tirgan",
      about: "water festival",
      when: "fa:04-13",
      kind: "tradition",
      search: "Tirgan festival",
    },
    {
      name: "Khwarizmi Day",
      about: "mathematician",
      when: "fa:04-22",
      kind: "people",
      search: "Muhammad ibn Musa al-Khwarizmi",
    },
    {
      name: "Suhrawardi Day",
      about: "philosopher",
      when: "fa:05-08",
      kind: "people",
      search: "Shahab al-Din Suhrawardi",
    },
    {
      name: "Avicenna Day",
      about: "physician",
      when: "fa:06-01",
      kind: "people",
      search: "Avicenna Ibn Sina",
    },
    {
      name: "Razi Day",
      about: "physician, chemist",
      when: "fa:06-05",
      kind: "people",
      search: "Abu Bakr al-Razi",
    },
    {
      name: "Biruni Day",
      about: "scientist",
      when: "fa:06-13",
      kind: "people",
      search: "Al-Biruni",
    },
    {
      name: "Shahriar Day",
      about: "poet",
      when: "fa:06-27",
      kind: "people",
      search: "Shahriar poet",
    },
    {
      name: "Shams Tabrizi Day",
      about: "mystic",
      when: "fa:07-07",
      kind: "people",
      search: "Shams Tabrizi",
    },
    { name: "Rumi Day", about: "poet", when: "fa:07-08", kind: "people", search: "Rumi Molana" },
    {
      name: "Mehregan",
      about: "autumn festival",
      when: "fa:07-16",
      kind: "tradition",
      search: "Mehregan festival",
    },
    { name: "Hafez Day", about: "poet", when: "fa:07-20", kind: "people", search: "Hafez Shirazi" },
    {
      name: "Beyhaqi Day",
      about: "historian",
      when: "fa:08-01",
      kind: "people",
      search: "Abolfazl Beyhaqi",
    },
    {
      name: "Cyrus the Great Day",
      when: "fa:08-07",
      kind: "people",
      search: "Cyrus the Great Day",
    },
    {
      name: "Farabi Day",
      about: "philosopher",
      when: "fa:08-30",
      kind: "people",
      search: "Al-Farabi",
    },
    {
      name: "Yalda Night",
      about: "longest night",
      when: "fa:09-30",
      kind: "tradition",
      search: "Yalda Night",
    },
    { name: "Rudaki Day", about: "poet", when: "fa:10-04", kind: "people", search: "Rudaki" },
    {
      name: "Khwaju Kermani Day",
      about: "poet",
      when: "fa:10-17",
      kind: "people",
      search: "Khwaju Kermani",
    },
    { name: "Khaqani Day", about: "poet", when: "fa:11-01", kind: "people", search: "Khaqani" },
    {
      name: "Safi al-Din Urmavi Day",
      about: "musician",
      when: "fa:11-06",
      kind: "people",
      search: "Safi al-Din al-Urmawi",
    },
    {
      name: "Sadeh",
      about: "fire festival",
      when: "fa:11-10",
      kind: "tradition",
      search: "Sadeh festival",
    },
    {
      name: "Sepandarmazgan",
      about: "Persian day of love",
      when: "fa:11-29",
      kind: "tradition",
      search: "Sepandarmazgan",
    },
    {
      name: "Nasir al-Din Tusi Day",
      about: "scientist",
      when: "fa:12-05",
      kind: "people",
      search: "Nasir al-Din al-Tusi",
    },
    {
      name: "Hadi Sabzavari Day",
      about: "philosopher",
      when: "fa:12-08",
      kind: "people",
      search: "Hadi Sabzavari",
    },
    {
      name: "Nezami Day",
      about: "poet",
      when: "fa:12-21",
      kind: "people",
      search: "Nizami Ganjavi",
    },
    {
      name: "Parvin E'tesami Day",
      about: "poet",
      when: "fa:12-25",
      kind: "people",
      search: "Parvin E'tesami",
    },
    {
      name: "Chaharshanbe Suri",
      about: "fire festival, Tuesday evening",
      when: "chaharshanbe-suri",
      kind: "tradition",
      search: "Chaharshanbe Suri",
    },
  ],
};
