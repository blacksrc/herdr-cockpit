// Cockpit for Herdr, built from src/ by Rolldown. Edit the TypeScript in src/, not this file.

import { Background, PathBuilder, View, div as div$1, image, svg } from "gpui-kit";
import { agents as agents$2, appHome, checking, closeOverlay, exec, focused, home, layout, layouts, nextCommand, notify, openOverlay, props, readTextFile, run, settings, shared, theme, watchFolder, window as window$1, writeTextFile } from "herdr";
import * as fs from "fs/promises";
import { Button, Checkbox, Radio, ScrollHandle, Scrollbar, h_flex, v_flex } from "gpui-base";

// src/core/paths.ts
/** The folder of a module file, from a URL ("file:///…/main.js?v=3") or a plain path. */
function dirOfModule(url) {
	if (!url) return null;
	let path = url.replace(/[?#].*$/, "");
	if (path.startsWith("file://")) path = path.slice(7);
	if (!path.startsWith("/")) return null;
	try {
		path = decodeURIComponent(path);
	} catch {
		return null;
	}
	const slash = path.lastIndexOf("/");
	return slash > 0 ? path.slice(0, slash) : null;
}
/**
* This module's file from a stack trace. Herdr's QuickJS leaves import.meta.url
* undefined, but its stack frames name the module: "at f (/…/mods/cockpit/main.js?v=3:12:8)".
*/
function moduleFromStack(stack) {
	return /(\/[^\s()]*\/main\.js)(?:\?[^\s:()]*)?:\d+/.exec(stack ?? "")?.[1] ?? null;
}

// src/host/env.ts
let cached = null;
function paths() {
	if (cached) return cached;
	const h = home();
	const app = appHome();
	let url;
	try {
		url = import.meta.url ?? moduleFromStack((/* @__PURE__ */ new Error("where am I")).stack) ?? void 0;
	} catch {
		url = void 0;
	}
	const loadedFrom = dirOfModule(url);
	const modDir = `${app}/mods/${(loadedFrom ? loadedFrom.slice(loadedFrom.lastIndexOf("/") + 1) : "cockpit") || "cockpit"}`;
	cached = {
		home: h,
		modDir,
		tapScript: `${modDir}/bin/cockpit-tap`,
		tapDir: `${h}/.cache/herdr-cockpit/claude`,
		configDir: `${app}/data/cockpit`,
		configFile: `${app}/data/cockpit/config.json`,
		datesFile: `${app}/data/cockpit/dates.json`,
		layoutsDir: `${app}/layouts`
	};
	return cached;
}

// src/core/catalog.ts
/** The families, dearest first: a step down is the next one. Each is an alias /model takes, for its newest version. */
const MODEL_KEYS = [
	"fable",
	"opus",
	"sonnet",
	"haiku"
];
const MODEL_LABELS = {
	fable: "Fable",
	opus: "Opus",
	sonnet: "Sonnet",
	haiku: "Haiku"
};
/** The versions there were when this Cockpit was made. */
const KNOWN = {
	fable: [
		"5.2",
		"5.1",
		"5"
	],
	opus: [
		"5.6",
		"5.5",
		"5",
		"4.8",
		"4.7",
		"4.6"
	],
	sonnet: [
		"5.6",
		"5.5",
		"5",
		"4.6"
	],
	haiku: ["5.5", "4.5"]
};
/** The family of a model id such as claude-opus-5-5. */
function modelKey(id) {
	const lower = id?.toLowerCase() ?? "";
	return MODEL_KEYS.find((k) => lower.includes(k)) ?? null;
}
/** The next family down, for less money; null for the cheapest, and for a model of none. */
function cheaperModel(key) {
	return key === null ? null : MODEL_KEYS[MODEL_KEYS.indexOf(key) + 1] ?? null;
}
/** "5.5" for claude-opus-5-5, whatever a provider or a date adds to it; null without a version. */
function modelVersion(id) {
	const m = /(?:fable|opus|sonnet|haiku)-(\d{1,2})(?:[-.](\d{1,2}))?(?!\d)/.exec(id?.toLowerCase() ?? "");
	if (m === null) return null;
	return m[2] === void 0 ? m[1] ?? null : `${m[1]}.${m[2]}`;
}
/** What /model takes for a version: claude-opus-5-5. */
function idOf$1(key, version) {
	return `claude-${key}-${version.replace(".", "-")}`;
}
/** Newest first. */
function byVersion(a, b) {
	const [a1 = 0, a2 = 0] = a.split(".").map(Number);
	const [b1 = 0, b2 = 0] = b.split(".").map(Number);
	return b1 - a1 || b2 - a2;
}
function isObj$15(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function obj$1(v) {
	return isObj$15(v) ? v : null;
}
/** A name in the catalog's folder that is an account's: <account>-<hash>-cc.json. */
function isCatalogFile(name) {
	return /^[^.]+-cc\.json$/.test(name);
}
/** Reads an account's catalog; null when it has no models in it Cockpit can offer. */
function parseCatalog(text) {
	let root;
	try {
		root = JSON.parse(text ?? "");
	} catch {
		return null;
	}
	const config = obj$1(obj$1(obj$1(root)?.catalog)?.config);
	const versions = /* @__PURE__ */ new Map();
	const credits = /* @__PURE__ */ new Set();
	for (const m of Array.isArray(config?.models) ? config.models.map(obj$1) : []) {
		if (typeof m?.id !== "string" || !/^claude-[a-z0-9.-]+$/.test(m.id)) continue;
		const [key, version] = [modelKey(m.id), modelVersion(m.id)];
		if (m.disabled === true || key === null || version === null) continue;
		const of = versions.get(key) ?? /* @__PURE__ */ new Map();
		versions.set(key, of);
		if (!of.has(version)) of.set(version, m.id);
		if (m.billing === "usage_credits") credits.add(key);
	}
	if (versions.size === 0) return null;
	const newest = /* @__PURE__ */ new Map();
	for (const key of MODEL_KEYS) {
		const id = obj$1(obj$1(config?.provider_alias_targets)?.[key])?.default;
		if (typeof id === "string") newest.set(key, id);
	}
	const at = obj$1(root)?.fetchedAt;
	return {
		at: typeof at === "number" ? at : 0,
		versions,
		newest,
		credits
	};
}
/**
* The model dropdown: each family with the versions there are, and `current`,
* the agent's own model, even when that's not on offer any more.
*/
function modelFamilies(catalog, current) {
	const [currentKey, currentVersion] = [modelKey(current), modelVersion(current)];
	const out = [];
	for (const key of MODEL_KEYS) {
		const ids = catalog?.versions.get(key);
		const labels = new Set(catalog === null ? KNOWN[key] : ids?.keys() ?? []);
		if (key === currentKey && currentVersion !== null) labels.add(currentVersion);
		if (labels.size === 0) continue;
		const versions = [...labels].toSorted(byVersion).map((label) => {
			const id = ids?.get(label) ?? idOf$1(key, label);
			return {
				label,
				value: catalog?.newest.get(key) === id ? key : id,
				current: key === currentKey && label === currentVersion
			};
		});
		out.push({
			key,
			label: MODEL_LABELS[key],
			versions,
			credits: catalog?.credits.has(key) ?? false
		});
	}
	return out;
}

// src/core/calendars/african.ts
const AFRICAN = {
	id: "african",
	label: "African",
	about: "Birthdays of writers, musicians, film makers and thinkers from Senegal to South Africa: Chinua Achebe, Miriam Makeba, Ousmane Sembène. And Kiswahili Language Day.",
	searchWord: "Africa",
	dates: [
		{
			name: "World Kiswahili Language Day",
			about: "Swahili",
			when: "07-07",
			kind: "culture"
		},
		{
			name: "Camara Laye",
			about: "novelist, Guinea",
			born: 1928,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Ousmane Sembène",
			about: "film director, writer, Senegal",
			born: 1923,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Ngũgĩ wa Thiong'o",
			about: "novelist, Kenya",
			born: 1938,
			when: "01-05",
			kind: "people"
		},
		{
			name: "Alan Paton",
			about: "novelist, South Africa",
			born: 1903,
			when: "01-11",
			kind: "people"
		},
		{
			name: "Flora Nwapa",
			about: "novelist, Nigeria",
			born: 1931,
			when: "01-13",
			kind: "people"
		},
		{
			name: "Binyavanga Wainaina",
			about: "writer, Kenya",
			born: 1971,
			when: "01-18",
			kind: "people"
		},
		{
			name: "Djibril Diop Mambéty",
			about: "film director, Senegal",
			born: 1945,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Miriam Makeba",
			about: "singer, South Africa",
			born: 1932,
			when: "03-04",
			kind: "people"
		},
		{
			name: "Ama Ata Aidoo",
			about: "writer, Ghana",
			born: 1942,
			when: "03-23",
			kind: "people"
		},
		{
			name: "Olive Schreiner",
			about: "novelist, South Africa",
			born: 1855,
			when: "03-24",
			kind: "people"
		},
		{
			name: "Hugh Masekela",
			about: "trumpeter, South Africa",
			born: 1939,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Mariama Bâ",
			about: "novelist, Senegal",
			born: 1929,
			when: "04-17",
			kind: "people"
		},
		{
			name: "Grace Ogot",
			about: "writer, Kenya",
			born: 1930,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Dambudzo Marechera",
			about: "writer, Zimbabwe",
			born: 1952,
			when: "06-04",
			kind: "people"
		},
		{
			name: "Okot p'Bitek",
			about: "poet, Uganda",
			born: 1931,
			when: "06-07",
			kind: "people"
		},
		{
			name: "Athol Fugard",
			about: "playwright, South Africa",
			born: 1932,
			when: "06-11",
			kind: "people"
		},
		{
			name: "Mongo Beti",
			about: "novelist, Cameroon",
			born: 1932,
			when: "06-30",
			kind: "people"
		},
		{
			name: "Bessie Head",
			about: "writer, Botswana",
			born: 1937,
			when: "07-06",
			kind: "people"
		},
		{
			name: "Ben Enwonwu",
			about: "painter, sculptor, Nigeria",
			born: 1917,
			when: "07-14",
			kind: "people"
		},
		{
			name: "Tony Allen",
			about: "drummer, Nigeria",
			born: 1940,
			when: "07-20",
			kind: "people"
		},
		{
			name: "Buchi Emecheta",
			about: "novelist, Nigeria",
			born: 1944,
			when: "07-21",
			kind: "people"
		},
		{
			name: "Christopher Okigbo",
			about: "poet, Nigeria",
			born: 1932,
			when: "08-16",
			kind: "people"
		},
		{
			name: "Cesária Évora",
			about: "singer, Cape Verde",
			born: 1941,
			when: "08-27",
			kind: "people"
		},
		{
			name: "Kwasi Wiredu",
			about: "philosopher, Ghana",
			born: 1931,
			when: "10-03",
			kind: "people"
		},
		{
			name: "Fela Kuti",
			about: "musician, Nigeria",
			born: 1938,
			when: "10-15",
			kind: "people"
		},
		{
			name: "Ali Farka Touré",
			about: "musician, Mali",
			born: 1939,
			when: "10-31",
			kind: "people"
		},
		{
			name: "Brenda Fassie",
			about: "singer, South Africa",
			born: 1964,
			when: "11-03",
			kind: "people"
		},
		{
			name: "Chinua Achebe",
			about: "novelist, Nigeria",
			born: 1930,
			when: "11-16",
			kind: "people"
		},
		{
			name: "Nadine Gordimer",
			about: "novelist, South Africa",
			born: 1923,
			when: "11-20",
			kind: "people"
		},
		{
			name: "Safi Faye",
			about: "film director, Senegal",
			born: 1943,
			when: "11-22",
			kind: "people"
		},
		{
			name: "Ahmadou Kourouma",
			about: "novelist, Ivory Coast",
			born: 1927,
			when: "11-24",
			kind: "people"
		},
		{
			name: "V. Y. Mudimbe",
			about: "philosopher, DR Congo",
			born: 1941,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Gerard Sekoto",
			about: "painter, South Africa",
			born: 1913,
			when: "12-09",
			kind: "people"
		},
		{
			name: "Manu Dibango",
			about: "saxophonist, Cameroon",
			born: 1933,
			when: "12-12",
			kind: "people"
		},
		{
			name: "Es'kia Mphahlele",
			about: "writer, South Africa",
			born: 1919,
			when: "12-17",
			kind: "people"
		},
		{
			name: "Cheikh Anta Diop",
			about: "historian, Senegal",
			born: 1923,
			when: "12-29",
			kind: "people"
		}
	]
};

// src/core/calendars/arabic.ts
const ARABIC = {
	id: "arabic",
	label: "Arabic",
	about: "Birthdays of writers, artists and thinkers of the Arabic-speaking world: Mahmoud Darwish, Naguib Mahfouz, Zaha Hadid.",
	searchWord: "Arabic",
	dates: [
		{
			name: "Kahlil Gibran",
			about: "poet, painter, Lebanon",
			born: 1883,
			when: "01-06",
			kind: "people"
		},
		{
			name: "Youssef Chahine",
			about: "film director, Egypt",
			born: 1926,
			when: "01-25",
			kind: "people"
		},
		{
			name: "May Ziadeh",
			about: "writer, Lebanon",
			born: 1886,
			when: "02-11",
			kind: "people"
		},
		{
			name: "Aboul-Qacem Echebbi",
			about: "poet, Tunisia",
			born: 1909,
			when: "02-24",
			kind: "people"
		},
		{
			name: "Etel Adnan",
			about: "poet, painter, Lebanon",
			born: 1925,
			when: "02-24",
			kind: "people"
		},
		{
			name: "Fadwa Tuqan",
			about: "poet, Palestine",
			born: 1917,
			when: "03-01",
			kind: "people"
		},
		{
			name: "Mahmoud Darwish",
			about: "poet, Palestine",
			born: 1941,
			when: "03-13",
			kind: "people"
		},
		{
			name: "Nizar Qabbani",
			about: "poet, Syria",
			born: 1923,
			when: "03-21",
			kind: "people"
		},
		{
			name: "Hassan Fathy",
			about: "architect, Egypt",
			born: 1900,
			when: "03-23",
			kind: "people"
		},
		{
			name: "Omar Sharif",
			about: "actor, Egypt",
			born: 1932,
			when: "04-10",
			kind: "people"
		},
		{
			name: "Ibn Rushd",
			about: "philosopher, known as Averroes",
			born: 1126,
			when: "04-14",
			kind: "people"
		},
		{
			name: "Mahmoud Mokhtar",
			about: "sculptor, Egypt",
			born: 1891,
			when: "05-10",
			kind: "people"
		},
		{
			name: "Yusuf Idris",
			about: "writer, Egypt",
			born: 1927,
			when: "05-19",
			kind: "people"
		},
		{
			name: "Radwa Ashour",
			about: "novelist, Egypt",
			born: 1946,
			when: "05-26",
			kind: "people"
		},
		{
			name: "Faten Hamama",
			about: "actor, Egypt",
			born: 1931,
			when: "05-27",
			kind: "people"
		},
		{
			name: "Ibn Khaldun",
			about: "historian, philosopher, Tunisia",
			born: 1332,
			when: "05-27",
			kind: "people"
		},
		{
			name: "Abdul Rahman Munif",
			about: "novelist, Saudi Arabia",
			born: 1933,
			when: "05-29",
			kind: "people"
		},
		{
			name: "Abdel Halim Hafez",
			about: "singer, Egypt",
			born: 1929,
			when: "06-21",
			kind: "people"
		},
		{
			name: "Saloua Raouda Choucair",
			about: "painter, sculptor, Lebanon",
			born: 1916,
			when: "06-24",
			kind: "people"
		},
		{
			name: "Assia Djebar",
			about: "novelist, Algeria",
			born: 1936,
			when: "06-30",
			kind: "people"
		},
		{
			name: "Tayeb Salih",
			about: "novelist, Sudan",
			born: 1929,
			when: "07-12",
			kind: "people"
		},
		{
			name: "Mohamed Choukri",
			about: "writer, Morocco",
			born: 1935,
			when: "07-15",
			kind: "people"
		},
		{
			name: "Warda Al-Jazairia",
			about: "singer, Algeria",
			born: 1939,
			when: "07-22",
			kind: "people"
		},
		{
			name: "Sonallah Ibrahim",
			about: "novelist, Egypt",
			born: 1937,
			when: "08-03",
			kind: "people"
		},
		{
			name: "Nazik al-Malaika",
			about: "poet, Iraq",
			born: 1923,
			when: "08-23",
			kind: "people"
		},
		{
			name: "Jabra Ibrahim Jabra",
			about: "writer, Palestine",
			born: 1919,
			when: "08-28",
			kind: "people"
		},
		{
			name: "Tawfiq al-Hakim",
			about: "playwright, Egypt",
			born: 1898,
			when: "10-09",
			kind: "people"
		},
		{
			name: "Nawal El Saadawi",
			about: "writer, Egypt",
			born: 1931,
			when: "10-27",
			kind: "people"
		},
		{
			name: "Zaha Hadid",
			about: "architect, Iraq",
			born: 1950,
			when: "10-31",
			kind: "people"
		},
		{
			name: "Edward Said",
			about: "literary critic, Palestine",
			born: 1935,
			when: "11-01",
			kind: "people"
		},
		{
			name: "Taha Hussein",
			about: "writer, Egypt",
			born: 1889,
			when: "11-14",
			kind: "people"
		},
		{
			name: "Asmahan",
			about: "singer, Syria",
			born: 1912,
			when: "11-25",
			kind: "people"
		},
		{
			name: "Naguib Mahfouz",
			about: "novelist, Egypt",
			born: 1911,
			when: "12-11",
			kind: "people"
		},
		{
			name: "Badr Shakir al-Sayyab",
			about: "poet, Iraq",
			born: 1926,
			when: "12-24",
			kind: "people"
		}
	]
};

// src/core/calendars/australian.ts
const AUSTRALIAN = {
	id: "australian",
	label: "Australian",
	about: "Birthdays of Australian writers, painters and musicians: Patrick White, Albert Namatjira, Joan Sutherland.",
	searchWord: "Australia",
	dates: [
		{
			name: "Archie Roach",
			about: "singer",
			born: 1956,
			when: "01-08",
			kind: "people"
		},
		{
			name: "Fred Williams",
			about: "painter",
			born: 1927,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Banjo Paterson",
			about: "poet",
			born: 1864,
			when: "02-17",
			kind: "people"
		},
		{
			name: "Barry Humphries",
			about: "comedian",
			born: 1934,
			when: "02-17",
			kind: "people"
		},
		{
			name: "Kenneth Slessor",
			about: "poet",
			born: 1901,
			when: "03-27",
			kind: "people"
		},
		{
			name: "Brett Whiteley",
			about: "painter",
			born: 1939,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Arthur Streeton",
			about: "painter",
			born: 1867,
			when: "04-08",
			kind: "people"
		},
		{
			name: "Grace Cossington Smith",
			about: "painter",
			born: 1892,
			when: "04-20",
			kind: "people"
		},
		{
			name: "Max Dupain",
			about: "photographer",
			born: 1911,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Sidney Nolan",
			about: "painter",
			born: 1917,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Margaret Preston",
			about: "painter",
			born: 1875,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Peter Sculthorpe",
			about: "composer",
			born: 1929,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Nellie Melba",
			about: "soprano",
			born: 1861,
			when: "05-19",
			kind: "people"
		},
		{
			name: "Dorothy Hewett",
			about: "poet, playwright",
			born: 1923,
			when: "05-21",
			kind: "people"
		},
		{
			name: "Patrick White",
			about: "novelist",
			born: 1912,
			when: "05-28",
			kind: "people"
		},
		{
			name: "Judith Wright",
			about: "poet",
			born: 1915,
			when: "05-31",
			kind: "people"
		},
		{
			name: "Colleen McCullough",
			about: "novelist",
			born: 1937,
			when: "06-01",
			kind: "people"
		},
		{
			name: "Henry Lawson",
			about: "writer",
			born: 1867,
			when: "06-17",
			kind: "people"
		},
		{
			name: "Margaret Olley",
			about: "painter",
			born: 1923,
			when: "06-24",
			kind: "people"
		},
		{
			name: "Harry Seidler",
			about: "architect",
			born: 1923,
			when: "06-25",
			kind: "people"
		},
		{
			name: "David Gulpilil",
			about: "actor",
			born: 1953,
			when: "07-01",
			kind: "people"
		},
		{
			name: "Percy Grainger",
			about: "composer",
			born: 1882,
			when: "07-08",
			kind: "people"
		},
		{
			name: "Olive Cotton",
			about: "photographer",
			born: 1911,
			when: "07-11",
			kind: "people"
		},
		{
			name: "Christina Stead",
			about: "novelist",
			born: 1902,
			when: "07-17",
			kind: "people"
		},
		{
			name: "Arthur Boyd",
			about: "painter",
			born: 1920,
			when: "07-24",
			kind: "people"
		},
		{
			name: "Albert Namatjira",
			about: "painter",
			born: 1902,
			when: "07-28",
			kind: "people"
		},
		{
			name: "P. L. Travers",
			about: "writer, Mary Poppins",
			born: 1899,
			when: "08-09",
			kind: "people"
		},
		{
			name: "Clive James",
			about: "writer",
			born: 1939,
			when: "10-07",
			kind: "people"
		},
		{
			name: "Miles Franklin",
			about: "novelist",
			born: 1879,
			when: "10-14",
			kind: "people"
		},
		{
			name: "Les Murray",
			about: "poet",
			born: 1938,
			when: "10-17",
			kind: "people"
		},
		{
			name: "Oodgeroo Noonuccal",
			about: "poet",
			born: 1920,
			when: "11-03",
			kind: "people"
		},
		{
			name: "Joan Sutherland",
			about: "soprano",
			born: 1926,
			when: "11-07",
			kind: "people"
		}
	]
};

// src/core/calendars/austrian.ts
const AUSTRIAN = {
	id: "austrian",
	label: "Austrian",
	about: "Birthdays of Austrian composers, writers, painters and philosophers: Mozart, Ingeborg Bachmann, Ludwig Wittgenstein.",
	searchWord: "Austria",
	dates: [
		{
			name: "Franz Grillparzer",
			about: "playwright",
			born: 1791,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Margarete Schütte-Lihotzky",
			about: "architect",
			born: 1897,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Wolfgang Amadeus Mozart",
			about: "composer",
			born: 1756,
			when: "01-27",
			kind: "people"
		},
		{
			name: "Franz Schubert",
			about: "composer",
			born: 1797,
			when: "01-31",
			kind: "people"
		},
		{
			name: "Alban Berg",
			about: "composer",
			born: 1885,
			when: "02-09",
			kind: "people"
		},
		{
			name: "Thomas Bernhard",
			about: "writer",
			born: 1931,
			when: "02-09",
			kind: "people"
		},
		{
			name: "Oskar Kokoschka",
			about: "painter",
			born: 1886,
			when: "03-01",
			kind: "people"
		},
		{
			name: "Lucie Rie",
			about: "potter",
			born: 1902,
			when: "03-16",
			kind: "people"
		},
		{
			name: "Joseph Haydn",
			about: "composer",
			born: 1732,
			when: "03-31",
			kind: "people"
		},
		{
			name: "Marlen Haushofer",
			about: "novelist",
			born: 1920,
			when: "04-11",
			kind: "people"
		},
		{
			name: "Ludwig Wittgenstein",
			about: "philosopher",
			born: 1889,
			when: "04-26",
			kind: "people"
		},
		{
			name: "Sigmund Freud",
			about: "founder of psychoanalysis",
			born: 1856,
			when: "05-06",
			kind: "people"
		},
		{
			name: "Arthur Schnitzler",
			about: "writer",
			born: 1862,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Bertha von Suttner",
			about: "writer, peace activist",
			born: 1843,
			when: "06-09",
			kind: "people"
		},
		{
			name: "Egon Schiele",
			about: "painter",
			born: 1890,
			when: "06-12",
			kind: "people"
		},
		{
			name: "Billy Wilder",
			about: "film director",
			born: 1906,
			when: "06-22",
			kind: "people"
		},
		{
			name: "Ingeborg Bachmann",
			about: "poet",
			born: 1926,
			when: "06-25",
			kind: "people"
		},
		{
			name: "Gustav Mahler",
			about: "composer",
			born: 1860,
			when: "07-07",
			kind: "people"
		},
		{
			name: "Otto Wagner",
			about: "architect",
			born: 1841,
			when: "07-13",
			kind: "people"
		},
		{
			name: "Gustav Klimt",
			about: "painter",
			born: 1862,
			when: "07-14",
			kind: "people"
		},
		{
			name: "Karl Popper",
			about: "philosopher",
			born: 1902,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Ernst Jandl",
			about: "poet",
			born: 1925,
			when: "08-01",
			kind: "people"
		},
		{
			name: "Joseph Roth",
			about: "novelist",
			born: 1894,
			when: "09-02",
			kind: "people"
		},
		{
			name: "Anton Bruckner",
			about: "composer",
			born: 1824,
			when: "09-04",
			kind: "people"
		},
		{
			name: "Maria Lassnig",
			about: "painter",
			born: 1919,
			when: "09-08",
			kind: "people"
		},
		{
			name: "Arnold Schönberg",
			about: "composer",
			born: 1874,
			when: "09-13",
			kind: "people"
		},
		{
			name: "Marie von Ebner-Eschenbach",
			about: "writer",
			born: 1830,
			when: "09-13",
			kind: "people"
		},
		{
			name: "Romy Schneider",
			about: "actor",
			born: 1938,
			when: "09-23",
			kind: "people"
		},
		{
			name: "Adalbert Stifter",
			about: "writer",
			born: 1805,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Johann Strauss",
			about: "composer, The Blue Danube",
			born: 1825,
			when: "10-25",
			kind: "people"
		},
		{
			name: "Robert Musil",
			about: "novelist",
			born: 1880,
			when: "11-06",
			kind: "people"
		},
		{
			name: "Hedy Lamarr",
			about: "actor, inventor",
			born: 1914,
			when: "11-09",
			kind: "people"
		},
		{
			name: "Stefan Zweig",
			about: "writer",
			born: 1881,
			when: "11-28",
			kind: "people"
		},
		{
			name: "Rainer Maria Rilke",
			about: "poet",
			born: 1875,
			when: "12-04",
			kind: "people"
		},
		{
			name: "Fritz Lang",
			about: "film director",
			born: 1890,
			when: "12-05",
			kind: "people"
		},
		{
			name: "Johann Nestroy",
			about: "playwright",
			born: 1801,
			when: "12-07",
			kind: "people"
		},
		{
			name: "Friedensreich Hundertwasser",
			about: "painter",
			born: 1928,
			when: "12-15",
			kind: "people"
		},
		{
			name: "Friederike Mayröcker",
			about: "poet",
			born: 1924,
			when: "12-20",
			kind: "people"
		}
	]
};

// src/core/calendars/belgian.ts
const BELGIAN = {
	id: "belgian",
	label: "Belgian",
	about: "Birthdays of Belgian painters, writers, musicians and comics artists: René Magritte, Georges Simenon, Jacques Brel. And Flanders' poetry day.",
	searchWord: "Belgium",
	dates: [
		{
			name: "Gedichtendag",
			about: "poetry day",
			when: "last-thu:01",
			kind: "culture",
			search: "Gedichtendag Vlaanderen"
		},
		{
			name: "André Franquin",
			about: "comics artist",
			born: 1924,
			when: "01-03",
			kind: "people"
		},
		{
			name: "Victor Horta",
			about: "architect",
			born: 1861,
			when: "01-06",
			kind: "people"
		},
		{
			name: "Django Reinhardt",
			about: "guitarist",
			born: 1910,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Marcel Broodthaers",
			about: "artist",
			born: 1924,
			when: "01-28",
			kind: "people"
		},
		{
			name: "Georges Simenon",
			about: "novelist",
			born: 1903,
			when: "02-13",
			kind: "people"
		},
		{
			name: "Paul van Ostaijen",
			about: "poet",
			born: 1896,
			when: "02-22",
			kind: "people"
		},
		{
			name: "Louis Paul Boon",
			about: "novelist",
			born: 1912,
			when: "03-15",
			kind: "people"
		},
		{
			name: "Anthony van Dyck",
			about: "painter",
			born: 1599,
			when: "03-22",
			kind: "people"
		},
		{
			name: "Hugo Claus",
			about: "writer",
			born: 1929,
			when: "04-05",
			kind: "people"
		},
		{
			name: "Jacques Brel",
			about: "singer",
			born: 1929,
			when: "04-08",
			kind: "people"
		},
		{
			name: "James Ensor",
			about: "painter",
			born: 1860,
			when: "04-13",
			kind: "people"
		},
		{
			name: "Pol Bury",
			about: "sculptor",
			born: 1922,
			when: "04-26",
			kind: "people"
		},
		{
			name: "Toots Thielemans",
			about: "jazz musician",
			born: 1922,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Guido Gezelle",
			about: "poet",
			born: 1830,
			when: "05-01",
			kind: "people"
		},
		{
			name: "Audrey Hepburn",
			about: "actor",
			born: 1929,
			when: "05-04",
			kind: "people"
		},
		{
			name: "Suzanne Lilar",
			about: "writer",
			born: 1901,
			when: "05-21",
			kind: "people"
		},
		{
			name: "Émile Verhaeren",
			about: "poet",
			born: 1855,
			when: "05-21",
			kind: "people"
		},
		{
			name: "Henri Michaux",
			about: "poet, painter",
			born: 1899,
			when: "05-24",
			kind: "people"
		},
		{
			name: "Chantal Akerman",
			about: "film director",
			born: 1950,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Peyo",
			about: "comics artist, the Smurfs",
			born: 1928,
			when: "06-25",
			kind: "people"
		},
		{
			name: "Peter Paul Rubens",
			about: "painter",
			born: 1577,
			when: "06-28",
			kind: "people"
		},
		{
			name: "Jacqueline Harpman",
			about: "novelist",
			born: 1929,
			when: "07-05",
			kind: "people"
		},
		{
			name: "Eugène Ysaÿe",
			about: "violinist",
			born: 1858,
			when: "07-16",
			kind: "people"
		},
		{
			name: "Paul Delvaux",
			about: "painter",
			born: 1897,
			when: "09-23",
			kind: "people"
		},
		{
			name: "Maurice Grevisse",
			about: "grammarian",
			born: 1895,
			when: "10-07",
			kind: "people"
		},
		{
			name: "Adolphe Sax",
			about: "inventor of the saxophone",
			born: 1814,
			when: "11-06",
			kind: "people"
		},
		{
			name: "René Magritte",
			about: "painter",
			born: 1898,
			when: "11-21",
			kind: "people"
		},
		{
			name: "Morris",
			about: "comics artist, Lucky Luke",
			born: 1923,
			when: "12-01",
			kind: "people"
		},
		{
			name: "César Franck",
			about: "composer",
			born: 1822,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Andreas Vesalius",
			about: "anatomist",
			born: 1514,
			when: "12-31",
			kind: "people"
		}
	]
};

// src/core/calendars/brazilian.ts
const BRAZILIAN = {
	id: "brazilian",
	label: "Brazilian",
	about: "Birthdays of Brazilian writers, musicians, artists and architects: Clarice Lispector, Tom Jobim, Machado de Assis. And the days of choro and samba.",
	searchWord: "Brazil",
	dates: [
		{
			name: "Dia Nacional do Choro",
			about: "choro music day",
			when: "04-23",
			kind: "culture"
		},
		{
			name: "Dia Nacional do Samba",
			about: "samba day",
			when: "12-02",
			kind: "culture"
		},
		{
			name: "João Cabral de Melo Neto",
			about: "poet",
			born: 1920,
			when: "01-09",
			kind: "people"
		},
		{
			name: "Oswald de Andrade",
			about: "poet",
			born: 1890,
			when: "01-11",
			kind: "people"
		},
		{
			name: "Tom Jobim",
			about: "composer",
			born: 1927,
			when: "01-25",
			kind: "people"
		},
		{
			name: "Nise da Silveira",
			about: "psychiatrist",
			born: 1905,
			when: "02-15",
			kind: "people"
		},
		{
			name: "Heitor Villa-Lobos",
			about: "composer",
			born: 1887,
			when: "03-05",
			kind: "people"
		},
		{
			name: "Carolina Maria de Jesus",
			about: "writer",
			born: 1914,
			when: "03-14",
			kind: "people"
		},
		{
			name: "Castro Alves",
			about: "poet",
			born: 1847,
			when: "03-14",
			kind: "people"
		},
		{
			name: "Glauber Rocha",
			about: "film director",
			born: 1939,
			when: "03-14",
			kind: "people"
		},
		{
			name: "Elis Regina",
			about: "singer",
			born: 1945,
			when: "03-17",
			kind: "people"
		},
		{
			name: "Lygia Fagundes Telles",
			about: "novelist",
			born: 1918,
			when: "04-19",
			kind: "people"
		},
		{
			name: "Manuel Bandeira",
			about: "poet",
			born: 1886,
			when: "04-19",
			kind: "people"
		},
		{
			name: "Hilda Hilst",
			about: "poet",
			born: 1930,
			when: "04-21",
			kind: "people"
		},
		{
			name: "João Gilberto",
			about: "singer, bossa nova",
			born: 1931,
			when: "06-10",
			kind: "people"
		},
		{
			name: "Ariano Suassuna",
			about: "playwright",
			born: 1927,
			when: "06-16",
			kind: "people"
		},
		{
			name: "Machado de Assis",
			about: "novelist",
			born: 1839,
			when: "06-21",
			kind: "people"
		},
		{
			name: "João Guimarães Rosa",
			about: "novelist",
			born: 1908,
			when: "06-27",
			kind: "people"
		},
		{
			name: "Hélio Oiticica",
			about: "artist",
			born: 1937,
			when: "07-26",
			kind: "people"
		},
		{
			name: "Mário Quintana",
			about: "poet",
			born: 1906,
			when: "07-30",
			kind: "people"
		},
		{
			name: "Jorge Amado",
			about: "novelist",
			born: 1912,
			when: "08-10",
			kind: "people"
		},
		{
			name: "Cora Coralina",
			about: "poet",
			born: 1889,
			when: "08-20",
			kind: "people"
		},
		{
			name: "Nelson Rodrigues",
			about: "playwright",
			born: 1912,
			when: "08-23",
			kind: "people"
		},
		{
			name: "Tarsila do Amaral",
			about: "painter",
			born: 1886,
			when: "09-01",
			kind: "people"
		},
		{
			name: "Paulo Freire",
			about: "philosopher of education",
			born: 1921,
			when: "09-19",
			kind: "people"
		},
		{
			name: "Gal Costa",
			about: "singer",
			born: 1945,
			when: "09-26",
			kind: "people"
		},
		{
			name: "Mário de Andrade",
			about: "writer",
			born: 1893,
			when: "10-09",
			kind: "people"
		},
		{
			name: "Cartola",
			about: "composer, samba",
			born: 1908,
			when: "10-11",
			kind: "people"
		},
		{
			name: "Vinicius de Moraes",
			about: "poet",
			born: 1913,
			when: "10-19",
			kind: "people"
		},
		{
			name: "Lygia Clark",
			about: "artist",
			born: 1920,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Graciliano Ramos",
			about: "novelist",
			born: 1892,
			when: "10-27",
			kind: "people"
		},
		{
			name: "Carlos Drummond de Andrade",
			about: "poet",
			born: 1902,
			when: "10-31",
			kind: "people"
		},
		{
			name: "Cecília Meireles",
			about: "poet",
			born: 1901,
			when: "11-07",
			kind: "people"
		},
		{
			name: "Rachel de Queiroz",
			about: "novelist",
			born: 1910,
			when: "11-17",
			kind: "people"
		},
		{
			name: "Anita Malfatti",
			about: "painter",
			born: 1889,
			when: "12-02",
			kind: "people"
		},
		{
			name: "Lina Bo Bardi",
			about: "architect",
			born: 1914,
			when: "12-05",
			kind: "people"
		},
		{
			name: "Clarice Lispector",
			about: "novelist",
			born: 1920,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Oscar Niemeyer",
			about: "architect",
			born: 1907,
			when: "12-15",
			kind: "people"
		},
		{
			name: "Candido Portinari",
			about: "painter",
			born: 1903,
			when: "12-29",
			kind: "people"
		},
		{
			name: "Rita Lee",
			about: "singer",
			born: 1947,
			when: "12-31",
			kind: "people"
		}
	]
};

// src/core/calendars/canadian.ts
const CANADIAN = {
	id: "canadian",
	label: "Canadian",
	about: "Birthdays of Canadian writers, painters and musicians: L. M. Montgomery, Emily Carr, Leonard Cohen.",
	searchWord: "Canada",
	dates: [
		{
			name: "Bill Reid",
			about: "sculptor",
			born: 1920,
			when: "01-12",
			kind: "people"
		},
		{
			name: "Mordecai Richler",
			about: "novelist",
			born: 1931,
			when: "01-27",
			kind: "people"
		},
		{
			name: "E. Pauline Johnson",
			about: "poet",
			born: 1861,
			when: "03-10",
			kind: "people"
		},
		{
			name: "Claude Jutra",
			about: "film director",
			born: 1930,
			when: "03-11",
			kind: "people"
		},
		{
			name: "Norval Morrisseau",
			about: "painter",
			born: 1932,
			when: "03-14",
			kind: "people"
		},
		{
			name: "Mary Pratt",
			about: "painter",
			born: 1935,
			when: "03-15",
			kind: "people"
		},
		{
			name: "Gabrielle Roy",
			about: "novelist",
			born: 1909,
			when: "03-22",
			kind: "people"
		},
		{
			name: "Norman McLaren",
			about: "animator",
			born: 1914,
			when: "04-11",
			kind: "people"
		},
		{
			name: "Farley Mowat",
			about: "writer",
			born: 1921,
			when: "05-12",
			kind: "people"
		},
		{
			name: "Carol Shields",
			about: "novelist",
			born: 1935,
			when: "06-02",
			kind: "people"
		},
		{
			name: "Arthur Erickson",
			about: "architect",
			born: 1924,
			when: "06-14",
			kind: "people"
		},
		{
			name: "Northrop Frye",
			about: "literary critic",
			born: 1912,
			when: "07-14",
			kind: "people"
		},
		{
			name: "Donald Sutherland",
			about: "actor",
			born: 1935,
			when: "07-17",
			kind: "people"
		},
		{
			name: "Margaret Laurence",
			about: "novelist",
			born: 1926,
			when: "07-18",
			kind: "people"
		},
		{
			name: "Alistair MacLeod",
			about: "writer",
			born: 1936,
			when: "07-20",
			kind: "people"
		},
		{
			name: "Marshall McLuhan",
			about: "media philosopher",
			born: 1911,
			when: "07-21",
			kind: "people"
		},
		{
			name: "Anne Hébert",
			about: "novelist, poet",
			born: 1916,
			when: "08-01",
			kind: "people"
		},
		{
			name: "Tom Thomson",
			about: "painter",
			born: 1877,
			when: "08-05",
			kind: "people"
		},
		{
			name: "Oscar Peterson",
			about: "jazz pianist",
			born: 1925,
			when: "08-15",
			kind: "people"
		},
		{
			name: "Alex Colville",
			about: "painter",
			born: 1920,
			when: "08-24",
			kind: "people"
		},
		{
			name: "Robertson Davies",
			about: "novelist",
			born: 1913,
			when: "08-28",
			kind: "people"
		},
		{
			name: "Oliver Jones",
			about: "jazz pianist",
			born: 1934,
			when: "09-11",
			kind: "people"
		},
		{
			name: "Leonard Cohen",
			about: "poet, singer",
			born: 1934,
			when: "09-21",
			kind: "people"
		},
		{
			name: "Glenn Gould",
			about: "pianist",
			born: 1932,
			when: "09-25",
			kind: "people"
		},
		{
			name: "Marie-Claire Blais",
			about: "novelist",
			born: 1939,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Jean Paul Riopelle",
			about: "painter",
			born: 1923,
			when: "10-07",
			kind: "people"
		},
		{
			name: "Lawren Harris",
			about: "painter",
			born: 1885,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Paul-Émile Borduas",
			about: "painter",
			born: 1905,
			when: "11-01",
			kind: "people"
		},
		{
			name: "Gordon Lightfoot",
			about: "singer",
			born: 1938,
			when: "11-17",
			kind: "people"
		},
		{
			name: "L. M. Montgomery",
			about: "writer, Anne of Green Gables",
			born: 1874,
			when: "11-30",
			kind: "people"
		},
		{
			name: "Christopher Plummer",
			about: "actor",
			born: 1929,
			when: "12-13",
			kind: "people"
		},
		{
			name: "Emily Carr",
			about: "painter",
			born: 1871,
			when: "12-13",
			kind: "people"
		},
		{
			name: "Yousuf Karsh",
			about: "photographer",
			born: 1908,
			when: "12-23",
			kind: "people"
		},
		{
			name: "Émile Nelligan",
			about: "poet",
			born: 1879,
			when: "12-24",
			kind: "people"
		},
		{
			name: "Al Purdy",
			about: "poet",
			born: 1918,
			when: "12-30",
			kind: "people"
		},
		{
			name: "Stephen Leacock",
			about: "humorist",
			born: 1869,
			when: "12-30",
			kind: "people"
		}
	]
};

// src/core/calendars/chinese.ts
const CHINESE = {
	id: "chinese",
	label: "Chinese",
	about: "Birthdays of Chinese writers, painters, film makers and philosophers: Lu Xun, Su Shi, Eileen Chang.",
	searchWord: "China",
	dates: [
		{
			name: "Qi Baishi",
			about: "painter",
			born: 1864,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Su Shi",
			about: "poet",
			born: 1037,
			when: "01-08",
			kind: "people"
		},
		{
			name: "Cai Yuanpei",
			about: "philosopher",
			born: 1868,
			when: "01-11",
			kind: "people"
		},
		{
			name: "Xu Zhimo",
			about: "poet",
			born: 1897,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Teresa Teng",
			about: "singer",
			born: 1953,
			when: "01-29",
			kind: "people"
		},
		{
			name: "Zao Wou-Ki",
			about: "painter",
			born: 1920,
			when: "02-01",
			kind: "people"
		},
		{
			name: "Lao She",
			about: "novelist",
			born: 1899,
			when: "02-03",
			kind: "people"
		},
		{
			name: "Jin Yong",
			about: "novelist",
			born: 1924,
			when: "02-06",
			kind: "people"
		},
		{
			name: "Liang Qichao",
			about: "scholar",
			born: 1873,
			when: "02-23",
			kind: "people"
		},
		{
			name: "Hai Zi",
			about: "poet",
			born: 1964,
			when: "03-24",
			kind: "people"
		},
		{
			name: "Sanmao",
			about: "writer",
			born: 1943,
			when: "03-26",
			kind: "people"
		},
		{
			name: "Liang Sicheng",
			about: "architect",
			born: 1901,
			when: "04-20",
			kind: "people"
		},
		{
			name: "I. M. Pei",
			about: "architect",
			born: 1917,
			when: "04-26",
			kind: "people"
		},
		{
			name: "King Hu",
			about: "film director",
			born: 1932,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Zhang Daqian",
			about: "painter",
			born: 1899,
			when: "05-10",
			kind: "people"
		},
		{
			name: "Chien-Shiung Wu",
			about: "physicist",
			born: 1912,
			when: "05-31",
			kind: "people"
		},
		{
			name: "Xiao Hong",
			about: "novelist",
			born: 1911,
			when: "06-01",
			kind: "people"
		},
		{
			name: "Lin Huiyin",
			about: "architect, poet",
			born: 1904,
			when: "06-10",
			kind: "people"
		},
		{
			name: "Pan Yuliang",
			about: "painter",
			born: 1895,
			when: "06-14",
			kind: "people"
		},
		{
			name: "Yang Jiang",
			about: "playwright, translator",
			born: 1911,
			when: "07-17",
			kind: "people"
		},
		{
			name: "Xu Beihong",
			about: "painter",
			born: 1895,
			when: "07-19",
			kind: "people"
		},
		{
			name: "Wu Guanzhong",
			about: "painter",
			born: 1919,
			when: "08-29",
			kind: "people"
		},
		{
			name: "Leslie Cheung",
			about: "actor, singer",
			born: 1956,
			when: "09-12",
			kind: "people"
		},
		{
			name: "Cao Yu",
			about: "playwright",
			born: 1910,
			when: "09-24",
			kind: "people"
		},
		{
			name: "Lu Xun",
			about: "writer",
			born: 1881,
			when: "09-25",
			kind: "people"
		},
		{
			name: "Eileen Chang",
			about: "novelist",
			born: 1920,
			when: "09-30",
			kind: "people"
		},
		{
			name: "Bing Xin",
			about: "writer",
			born: 1900,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Zhu Xi",
			about: "philosopher",
			born: 1130,
			when: "10-18",
			kind: "people"
		},
		{
			name: "Mei Lanfang",
			about: "Peking opera singer",
			born: 1894,
			when: "10-22",
			kind: "people"
		},
		{
			name: "Edward Yang",
			about: "film director",
			born: 1947,
			when: "11-06",
			kind: "people"
		},
		{
			name: "Qian Zhongshu",
			about: "novelist, scholar",
			born: 1910,
			when: "11-21",
			kind: "people"
		},
		{
			name: "Ba Jin",
			about: "novelist",
			born: 1904,
			when: "11-25",
			kind: "people"
		},
		{
			name: "Bruce Lee",
			about: "actor, martial artist",
			born: 1940,
			when: "11-27",
			kind: "people"
		},
		{
			name: "Hu Shih",
			about: "philosopher",
			born: 1891,
			when: "12-17",
			kind: "people"
		},
		{
			name: "Shen Congwen",
			about: "writer",
			born: 1902,
			when: "12-28",
			kind: "people"
		}
	]
};

// src/core/calendars/czech.ts
const CZECH = {
	id: "czech",
	label: "Czech",
	about: "Birthdays of Czech writers, composers, artists and film makers: Franz Kafka, Antonín Dvořák, Božena Němcová.",
	searchWord: "Czech",
	dates: [
		{
			name: "Karel Čapek",
			about: "writer",
			born: 1890,
			when: "01-09",
			kind: "people"
		},
		{
			name: "Věra Chytilová",
			about: "film director",
			born: 1929,
			when: "02-02",
			kind: "people"
		},
		{
			name: "Božena Němcová",
			about: "writer",
			born: 1820,
			when: "02-04",
			kind: "people"
		},
		{
			name: "Miloš Forman",
			about: "film director",
			born: 1932,
			when: "02-18",
			kind: "people"
		},
		{
			name: "Jiří Trnka",
			about: "puppet film maker",
			born: 1912,
			when: "02-24",
			kind: "people"
		},
		{
			name: "Ema Destinnová",
			about: "soprano, known as Emmy Destinn",
			born: 1878,
			when: "02-26",
			kind: "people"
		},
		{
			name: "Bedřich Smetana",
			about: "composer",
			born: 1824,
			when: "03-02",
			kind: "people"
		},
		{
			name: "Josef Sudek",
			about: "photographer",
			born: 1896,
			when: "03-17",
			kind: "people"
		},
		{
			name: "Josef Čapek",
			about: "painter, writer",
			born: 1887,
			when: "03-23",
			kind: "people"
		},
		{
			name: "Bohumil Hrabal",
			about: "writer",
			born: 1914,
			when: "03-28",
			kind: "people"
		},
		{
			name: "Jan Amos Komenský",
			about: "educator, known as Comenius",
			born: 1592,
			when: "03-28",
			kind: "people"
		},
		{
			name: "Milan Kundera",
			about: "novelist",
			born: 1929,
			when: "04-01",
			kind: "people"
		},
		{
			name: "Edmund Husserl",
			about: "philosopher",
			born: 1859,
			when: "04-08",
			kind: "people"
		},
		{
			name: "Jan Kaplický",
			about: "architect",
			born: 1937,
			when: "04-18",
			kind: "people"
		},
		{
			name: "Jaroslav Hašek",
			about: "writer",
			born: 1883,
			when: "04-30",
			kind: "people"
		},
		{
			name: "Jan Patočka",
			about: "philosopher",
			born: 1907,
			when: "06-01",
			kind: "people"
		},
		{
			name: "Rafael Kubelík",
			about: "conductor",
			born: 1914,
			when: "06-29",
			kind: "people"
		},
		{
			name: "Franz Kafka",
			about: "writer",
			born: 1883,
			when: "07-03",
			kind: "people"
		},
		{
			name: "Leoš Janáček",
			about: "composer",
			born: 1854,
			when: "07-03",
			kind: "people"
		},
		{
			name: "Jan Neruda",
			about: "writer",
			born: 1834,
			when: "07-09",
			kind: "people"
		},
		{
			name: "Václav Hollar",
			about: "etcher, known as Wenceslaus Hollar",
			born: 1607,
			when: "07-13",
			kind: "people"
		},
		{
			name: "Alfons Mucha",
			about: "painter",
			born: 1860,
			when: "07-24",
			kind: "people"
		},
		{
			name: "Milena Jesenská",
			about: "journalist, translator",
			born: 1896,
			when: "08-10",
			kind: "people"
		},
		{
			name: "Antonín Dvořák",
			about: "composer",
			born: 1841,
			when: "09-08",
			kind: "people"
		},
		{
			name: "Ivan Klíma",
			about: "novelist",
			born: 1931,
			when: "09-14",
			kind: "people"
		},
		{
			name: "Toyen",
			about: "painter",
			born: 1902,
			when: "09-21",
			kind: "people"
		},
		{
			name: "František Kupka",
			about: "painter",
			born: 1871,
			when: "09-23",
			kind: "people"
		},
		{
			name: "Jaroslav Seifert",
			about: "poet",
			born: 1901,
			when: "09-23",
			kind: "people"
		},
		{
			name: "Josef Škvorecký",
			about: "novelist",
			born: 1924,
			when: "09-27",
			kind: "people"
		},
		{
			name: "Václav Havel",
			about: "playwright, president",
			born: 1936,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Karel Hynek Mácha",
			about: "poet",
			born: 1810,
			when: "11-16",
			kind: "people"
		},
		{
			name: "Bohuslav Martinů",
			about: "composer",
			born: 1890,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Arnošt Lustig",
			about: "writer",
			born: 1926,
			when: "12-21",
			kind: "people"
		}
	]
};

// src/core/calendars/danish.ts
const DANISH = {
	id: "danish",
	label: "Danish",
	about: "Birthdays of Danish writers, designers, artists and thinkers: H. C. Andersen, Karen Blixen, Søren Kierkegaard. And Sankthansaften, Midsummer's bonfires.",
	searchWord: "Denmark",
	dates: [
		{
			name: "Sankthansaften",
			about: "Midsummer bonfires",
			when: "06-23",
			kind: "tradition"
		},
		{
			name: "Victor Borge",
			about: "pianist, comedian",
			born: 1909,
			when: "01-03",
			kind: "people"
		},
		{
			name: "Inger Christensen",
			about: "poet",
			born: 1935,
			when: "01-16",
			kind: "people"
		},
		{
			name: "Johannes V. Jensen",
			about: "novelist",
			born: 1873,
			when: "01-20",
			kind: "people"
		},
		{
			name: "Halfdan Rasmussen",
			about: "poet",
			born: 1915,
			when: "01-29",
			kind: "people"
		},
		{
			name: "Finn Juhl",
			about: "furniture designer",
			born: 1912,
			when: "01-30",
			kind: "people"
		},
		{
			name: "Carl Theodor Dreyer",
			about: "film director",
			born: 1889,
			when: "02-03",
			kind: "people"
		},
		{
			name: "Arne Jacobsen",
			about: "architect, designer",
			born: 1902,
			when: "02-11",
			kind: "people"
		},
		{
			name: "Verner Panton",
			about: "designer",
			born: 1926,
			when: "02-13",
			kind: "people"
		},
		{
			name: "Asger Jorn",
			about: "painter",
			born: 1914,
			when: "03-03",
			kind: "people"
		},
		{
			name: "H. C. Andersen",
			about: "writer",
			born: 1805,
			when: "04-02",
			kind: "people"
		},
		{
			name: "Hans J. Wegner",
			about: "furniture designer",
			born: 1914,
			when: "04-02",
			kind: "people"
		},
		{
			name: "J. P. Jacobsen",
			about: "writer",
			born: 1847,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Jørn Utzon",
			about: "architect",
			born: 1918,
			when: "04-09",
			kind: "people"
		},
		{
			name: "Karen Blixen",
			about: "writer",
			born: 1885,
			when: "04-17",
			kind: "people"
		},
		{
			name: "Søren Kierkegaard",
			about: "philosopher",
			born: 1813,
			when: "05-05",
			kind: "people"
		},
		{
			name: "Vilhelm Hammershøi",
			about: "painter",
			born: 1864,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Yahya Hassan",
			about: "poet",
			born: 1995,
			when: "05-19",
			kind: "people"
		},
		{
			name: "Carl Nielsen",
			about: "composer",
			born: 1865,
			when: "06-09",
			kind: "people"
		},
		{
			name: "Michael Ancher",
			about: "painter",
			born: 1849,
			when: "06-09",
			kind: "people"
		},
		{
			name: "P. S. Krøyer",
			about: "painter",
			born: 1851,
			when: "07-23",
			kind: "people"
		},
		{
			name: "Henrik Pontoppidan",
			about: "novelist",
			born: 1857,
			when: "07-24",
			kind: "people"
		},
		{
			name: "Hans Christian Ørsted",
			about: "physicist",
			born: 1777,
			when: "08-14",
			kind: "people"
		},
		{
			name: "Anna Ancher",
			about: "painter",
			born: 1859,
			when: "08-18",
			kind: "people"
		},
		{
			name: "Per Kirkeby",
			about: "painter",
			born: 1938,
			when: "09-01",
			kind: "people"
		},
		{
			name: "N. F. S. Grundtvig",
			about: "writer, teacher",
			born: 1783,
			when: "09-08",
			kind: "people"
		},
		{
			name: "Asta Nielsen",
			about: "actor",
			born: 1881,
			when: "09-11",
			kind: "people"
		},
		{
			name: "Nanna Ditzel",
			about: "designer",
			born: 1923,
			when: "10-06",
			kind: "people"
		},
		{
			name: "Niels Bohr",
			about: "physicist",
			born: 1885,
			when: "10-07",
			kind: "people"
		},
		{
			name: "Kim Larsen",
			about: "singer",
			born: 1945,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Benny Andersen",
			about: "poet",
			born: 1929,
			when: "11-07",
			kind: "people"
		},
		{
			name: "Bertel Thorvaldsen",
			about: "sculptor",
			born: 1770,
			when: "11-19",
			kind: "people"
		},
		{
			name: "Ludvig Holberg",
			about: "playwright",
			born: 1684,
			when: "12-03",
			kind: "people"
		},
		{
			name: "Tove Ditlevsen",
			about: "poet, novelist",
			born: 1917,
			when: "12-14",
			kind: "people"
		},
		{
			name: "Tycho Brahe",
			about: "astronomer",
			born: 1546,
			when: "12-14",
			kind: "people"
		},
		{
			name: "Klaus Rifbjerg",
			about: "writer",
			born: 1931,
			when: "12-15",
			kind: "people"
		}
	]
};

// src/core/calendars/dutch.ts
const DUTCH = {
	id: "dutch",
	label: "Dutch",
	about: "Birthdays of Dutch painters, writers and philosophers: Vincent van Gogh, Baruch Spinoza, Annie M. G. Schmidt. And the days of poetry and heritage.",
	searchWord: "Netherlands",
	dates: [
		{
			name: "Gedichtendag",
			about: "poetry day",
			when: "last-thu:01",
			kind: "culture"
		},
		{
			name: "Open Monumentendag",
			about: "heritage weekend",
			when: "2-sat:09",
			kind: "culture"
		},
		{
			name: "Etty Hillesum",
			about: "diarist",
			born: 1914,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Rutger Hauer",
			about: "actor",
			born: 1944,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Hella Haasse",
			about: "novelist",
			born: 1918,
			when: "02-02",
			kind: "people"
		},
		{
			name: "M. Vasalis",
			about: "poet",
			born: 1909,
			when: "02-13",
			kind: "people"
		},
		{
			name: "Multatuli",
			about: "novelist",
			born: 1820,
			when: "03-02",
			kind: "people"
		},
		{
			name: "Bernard Haitink",
			about: "conductor",
			born: 1929,
			when: "03-04",
			kind: "people"
		},
		{
			name: "Piet Mondriaan",
			about: "painter",
			born: 1872,
			when: "03-07",
			kind: "people"
		},
		{
			name: "Ed van der Elsken",
			about: "photographer",
			born: 1925,
			when: "03-10",
			kind: "people"
		},
		{
			name: "Vincent van Gogh",
			about: "painter",
			born: 1853,
			when: "03-30",
			kind: "people"
		},
		{
			name: "Johan van der Keuken",
			about: "film director",
			born: 1938,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Hugo de Groot",
			about: "legal philosopher, known as Grotius",
			born: 1583,
			when: "04-10",
			kind: "people"
		},
		{
			name: "Christiaan Huygens",
			about: "scientist",
			born: 1629,
			when: "04-14",
			kind: "people"
		},
		{
			name: "Karel Appel",
			about: "painter",
			born: 1921,
			when: "04-25",
			kind: "people"
		},
		{
			name: "Ida Gerhardt",
			about: "poet",
			born: 1905,
			when: "05-11",
			kind: "people"
		},
		{
			name: "Annie M. G. Schmidt",
			about: "children's writer",
			born: 1911,
			when: "05-20",
			kind: "people"
		},
		{
			name: "Rachel Ruysch",
			about: "painter",
			born: 1664,
			when: "06-03",
			kind: "people"
		},
		{
			name: "Louis Andriessen",
			about: "composer",
			born: 1939,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Louis Couperus",
			about: "novelist",
			born: 1863,
			when: "06-10",
			kind: "people"
		},
		{
			name: "Anne Frank",
			about: "diarist",
			born: 1929,
			when: "06-12",
			kind: "people"
		},
		{
			name: "M. C. Escher",
			about: "graphic artist",
			born: 1898,
			when: "06-17",
			kind: "people"
		},
		{
			name: "Gerrit Rietveld",
			about: "architect, designer",
			born: 1888,
			when: "06-24",
			kind: "people"
		},
		{
			name: "Rembrandt",
			about: "painter",
			born: 1606,
			when: "07-15",
			kind: "people"
		},
		{
			name: "Judith Leyster",
			about: "painter",
			born: 1609,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Remco Campert",
			about: "poet",
			born: 1929,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Harry Mulisch",
			about: "novelist",
			born: 1927,
			when: "07-29",
			kind: "people"
		},
		{
			name: "Cees Nooteboom",
			about: "writer",
			born: 1933,
			when: "07-31",
			kind: "people"
		},
		{
			name: "Dick Bruna",
			about: "illustrator, Miffy",
			born: 1927,
			when: "08-23",
			kind: "people"
		},
		{
			name: "Theo van Doesburg",
			about: "painter",
			born: 1883,
			when: "08-30",
			kind: "people"
		},
		{
			name: "Willem Frederik Hermans",
			about: "novelist",
			born: 1921,
			when: "09-01",
			kind: "people"
		},
		{
			name: "Constantijn Huygens",
			about: "poet",
			born: 1596,
			when: "09-04",
			kind: "people"
		},
		{
			name: "Belle van Zuylen",
			about: "writer, known as Isabelle de Charrière",
			born: 1740,
			when: "10-20",
			kind: "people"
		},
		{
			name: "Jan Wolkers",
			about: "writer, sculptor",
			born: 1925,
			when: "10-26",
			kind: "people"
		},
		{
			name: "Erasmus",
			about: "philosopher",
			born: 1466,
			when: "10-28",
			kind: "people"
		},
		{
			name: "Joost van den Vondel",
			about: "playwright, poet",
			born: 1587,
			when: "11-17",
			kind: "people"
		},
		{
			name: "Baruch Spinoza",
			about: "philosopher",
			born: 1632,
			when: "11-24",
			kind: "people"
		},
		{
			name: "Johan Huizinga",
			about: "historian",
			born: 1872,
			when: "12-07",
			kind: "people"
		},
		{
			name: "Gerard Reve",
			about: "novelist",
			born: 1923,
			when: "12-14",
			kind: "people"
		}
	]
};

// src/core/calendars/finnish.ts
const FINNISH = {
	id: "finnish",
	label: "Finnish",
	about: "Birthdays of Finnish writers, architects, designers and composers, and the country's own days for some: Tove Jansson, Alvar Aalto, Kalevala Day.",
	searchWord: "Finland",
	dates: [
		{
			name: "Runebergin päivä",
			about: "Runeberg, the national poet",
			when: "02-05",
			kind: "people"
		},
		{
			name: "Kalevalan päivä",
			about: "the national epic",
			when: "02-28",
			kind: "culture"
		},
		{
			name: "Minna Canthin päivä",
			about: "writer, and the day of equality",
			when: "03-19",
			kind: "people"
		},
		{
			name: "Mikael Agricolan päivä",
			about: "father of written Finnish",
			when: "04-09",
			kind: "people"
		},
		{
			name: "Eino Leinon päivä",
			about: "poet, and the day of poetry",
			when: "07-06",
			kind: "people"
		},
		{
			name: "Aleksis Kiven päivä",
			about: "novelist, and the day of literature",
			when: "10-10",
			kind: "people"
		},
		{
			name: "Jean Sibeliuksen päivä",
			about: "composer, and the day of Finnish music",
			when: "12-08",
			kind: "people"
		},
		{
			name: "Vesa-Matti Loiri",
			about: "actor, singer",
			born: 1945,
			when: "01-04",
			kind: "people"
		},
		{
			name: "Zachris Topelius",
			about: "writer",
			born: 1818,
			when: "01-14",
			kind: "people"
		},
		{
			name: "Aino Aalto",
			about: "architect, designer",
			born: 1894,
			when: "01-25",
			kind: "people"
		},
		{
			name: "Paavo Haavikko",
			about: "poet",
			born: 1931,
			when: "01-25",
			kind: "people"
		},
		{
			name: "Alvar Aalto",
			about: "architect, designer",
			born: 1898,
			when: "02-03",
			kind: "people"
		},
		{
			name: "Maija Isola",
			about: "textile designer",
			born: 1927,
			when: "03-15",
			kind: "people"
		},
		{
			name: "Fredrik Pacius",
			about: "composer",
			born: 1809,
			when: "03-19",
			kind: "people"
		},
		{
			name: "Edith Södergran",
			about: "poet",
			born: 1892,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Arto Paasilinna",
			about: "novelist",
			born: 1942,
			when: "04-20",
			kind: "people"
		},
		{
			name: "Akseli Gallen-Kallela",
			about: "painter",
			born: 1865,
			when: "04-26",
			kind: "people"
		},
		{
			name: "L. Onerva",
			about: "poet",
			born: 1882,
			when: "04-28",
			kind: "people"
		},
		{
			name: "Tapio Wirkkala",
			about: "designer",
			born: 1915,
			when: "06-02",
			kind: "people"
		},
		{
			name: "Georg Henrik von Wright",
			about: "philosopher",
			born: 1916,
			when: "06-14",
			kind: "people"
		},
		{
			name: "Hugo Simberg",
			about: "painter",
			born: 1873,
			when: "06-24",
			kind: "people"
		},
		{
			name: "Helene Schjerfbeck",
			about: "painter",
			born: 1862,
			when: "07-10",
			kind: "people"
		},
		{
			name: "Armi Ratia",
			about: "founder of Marimekko",
			born: 1912,
			when: "07-13",
			kind: "people"
		},
		{
			name: "Albert Edelfelt",
			about: "painter",
			born: 1854,
			when: "07-21",
			kind: "people"
		},
		{
			name: "Oskar Merikanto",
			about: "composer",
			born: 1868,
			when: "08-05",
			kind: "people"
		},
		{
			name: "Tove Jansson",
			about: "writer, painter, the Moomins",
			born: 1914,
			when: "08-09",
			kind: "people"
		},
		{
			name: "Eero Saarinen",
			about: "architect, designer",
			born: 1910,
			when: "08-20",
			kind: "people"
		},
		{
			name: "Eliel Saarinen",
			about: "architect",
			born: 1873,
			when: "08-20",
			kind: "people"
		},
		{
			name: "F. E. Sillanpää",
			about: "novelist",
			born: 1888,
			when: "09-16",
			kind: "people"
		},
		{
			name: "Mika Waltari",
			about: "novelist",
			born: 1908,
			when: "09-19",
			kind: "people"
		},
		{
			name: "Einojuhani Rautavaara",
			about: "composer",
			born: 1928,
			when: "10-09",
			kind: "people"
		},
		{
			name: "Kaija Saariaho",
			about: "composer",
			born: 1952,
			when: "10-14",
			kind: "people"
		},
		{
			name: "Bo Carpelan",
			about: "poet",
			born: 1926,
			when: "10-25",
			kind: "people"
		},
		{
			name: "Eero Järnefelt",
			about: "painter",
			born: 1863,
			when: "11-08",
			kind: "people"
		},
		{
			name: "Kaj Franck",
			about: "designer",
			born: 1911,
			when: "11-09",
			kind: "people"
		},
		{
			name: "Eila Hiltunen",
			about: "sculptor",
			born: 1922,
			when: "11-22",
			kind: "people"
		},
		{
			name: "Eeva-Liisa Manner",
			about: "poet",
			born: 1921,
			when: "12-05",
			kind: "people"
		},
		{
			name: "Väinö Linna",
			about: "novelist",
			born: 1920,
			when: "12-20",
			kind: "people"
		},
		{
			name: "Larin Paraske",
			about: "rune singer",
			born: 1833,
			when: "12-27",
			kind: "people"
		}
	]
};

// src/core/calendars/french.ts
const FRENCH = {
	id: "french",
	label: "French",
	about: "Birthdays of French writers, painters, composers and philosophers: Simone de Beauvoir, Claude Monet, Victor Hugo. And the days of music and heritage.",
	searchWord: "France",
	dates: [
		{
			name: "Fête de la musique",
			about: "music in every street",
			when: "06-21",
			kind: "culture"
		},
		{
			name: "Journées du patrimoine",
			about: "heritage weekend",
			when: "3-sat:09",
			kind: "culture",
			search: "Journées européennes du patrimoine"
		},
		{
			name: "Simone de Beauvoir",
			about: "philosopher, writer",
			born: 1908,
			when: "01-09",
			kind: "people"
		},
		{
			name: "Berthe Morisot",
			about: "painter",
			born: 1841,
			when: "01-14",
			kind: "people"
		},
		{
			name: "Molière",
			about: "playwright",
			born: 1622,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Paul Cézanne",
			about: "painter",
			born: 1839,
			when: "01-19",
			kind: "people"
		},
		{
			name: "Édouard Manet",
			about: "painter",
			born: 1832,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Colette",
			about: "writer",
			born: 1873,
			when: "01-28",
			kind: "people"
		},
		{
			name: "Simone Weil",
			about: "philosopher",
			born: 1909,
			when: "02-03",
			kind: "people"
		},
		{
			name: "François Truffaut",
			about: "film director",
			born: 1932,
			when: "02-06",
			kind: "people"
		},
		{
			name: "Jules Verne",
			about: "novelist",
			born: 1828,
			when: "02-08",
			kind: "people"
		},
		{
			name: "Auguste Renoir",
			about: "painter",
			born: 1841,
			when: "02-25",
			kind: "people"
		},
		{
			name: "Victor Hugo",
			about: "novelist, poet",
			born: 1802,
			when: "02-26",
			kind: "people"
		},
		{
			name: "Michel de Montaigne",
			about: "philosopher",
			born: 1533,
			when: "02-28",
			kind: "people"
		},
		{
			name: "Maurice Ravel",
			about: "composer",
			born: 1875,
			when: "03-07",
			kind: "people"
		},
		{
			name: "Paul Verlaine",
			about: "poet",
			born: 1844,
			when: "03-30",
			kind: "people"
		},
		{
			name: "René Descartes",
			about: "philosopher",
			born: 1596,
			when: "03-31",
			kind: "people"
		},
		{
			name: "Émile Zola",
			about: "novelist",
			born: 1840,
			when: "04-02",
			kind: "people"
		},
		{
			name: "Marguerite Duras",
			about: "novelist",
			born: 1914,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Charles Baudelaire",
			about: "poet",
			born: 1821,
			when: "04-09",
			kind: "people"
		},
		{
			name: "Olympe de Gouges",
			about: "writer",
			born: 1748,
			when: "05-07",
			kind: "people"
		},
		{
			name: "Erik Satie",
			about: "composer",
			born: 1866,
			when: "05-17",
			kind: "people"
		},
		{
			name: "Honoré de Balzac",
			about: "novelist",
			born: 1799,
			when: "05-20",
			kind: "people"
		},
		{
			name: "Agnès Varda",
			about: "film director",
			born: 1928,
			when: "05-30",
			kind: "people"
		},
		{
			name: "Marguerite Yourcenar",
			about: "novelist",
			born: 1903,
			when: "06-08",
			kind: "people"
		},
		{
			name: "Blaise Pascal",
			about: "philosopher",
			born: 1623,
			when: "06-19",
			kind: "people"
		},
		{
			name: "Jean-Paul Sartre",
			about: "philosopher",
			born: 1905,
			when: "06-21",
			kind: "people"
		},
		{
			name: "Antoine de Saint-Exupéry",
			about: "writer, The Little Prince",
			born: 1900,
			when: "06-29",
			kind: "people"
		},
		{
			name: "George Sand",
			about: "novelist",
			born: 1804,
			when: "07-01",
			kind: "people"
		},
		{
			name: "Marcel Proust",
			about: "novelist",
			born: 1871,
			when: "07-10",
			kind: "people"
		},
		{
			name: "Alexandre Dumas",
			about: "novelist",
			born: 1802,
			when: "07-24",
			kind: "people"
		},
		{
			name: "Lili Boulanger",
			about: "composer",
			born: 1893,
			when: "08-21",
			kind: "people"
		},
		{
			name: "Claude Debussy",
			about: "composer",
			born: 1862,
			when: "08-22",
			kind: "people"
		},
		{
			name: "Denis Diderot",
			about: "philosopher",
			born: 1713,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Arthur Rimbaud",
			about: "poet",
			born: 1854,
			when: "10-20",
			kind: "people"
		},
		{
			name: "Albert Camus",
			about: "writer, philosopher",
			born: 1913,
			when: "11-07",
			kind: "people"
		},
		{
			name: "Auguste Rodin",
			about: "sculptor",
			born: 1840,
			when: "11-12",
			kind: "people"
		},
		{
			name: "Roland Barthes",
			about: "philosopher",
			born: 1915,
			when: "11-12",
			kind: "people"
		},
		{
			name: "Claude Monet",
			about: "painter",
			born: 1840,
			when: "11-14",
			kind: "people"
		},
		{
			name: "Voltaire",
			about: "philosopher, writer",
			born: 1694,
			when: "11-21",
			kind: "people"
		},
		{
			name: "Camille Claudel",
			about: "sculptor",
			born: 1864,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Hector Berlioz",
			about: "composer",
			born: 1803,
			when: "12-11",
			kind: "people"
		},
		{
			name: "Gustave Flaubert",
			about: "novelist",
			born: 1821,
			when: "12-12",
			kind: "people"
		},
		{
			name: "Édith Piaf",
			about: "singer",
			born: 1915,
			when: "12-19",
			kind: "people"
		},
		{
			name: "Henri Matisse",
			about: "painter",
			born: 1869,
			when: "12-31",
			kind: "people"
		}
	]
};

// src/core/calendars/german.ts
const GERMAN = {
	id: "german",
	label: "German",
	about: "Birthdays of German writers, composers, philosophers and artists: Johann Sebastian Bach, Hannah Arendt, Thomas Mann. And the heritage day.",
	searchWord: "Germany",
	dates: [
		{
			name: "Tag des offenen Denkmals",
			about: "heritage day",
			when: "2-sun:09",
			kind: "culture"
		},
		{
			name: "August Macke",
			about: "painter",
			born: 1887,
			when: "01-03",
			kind: "people"
		},
		{
			name: "Jacob Grimm",
			about: "collector of fairy tales",
			born: 1785,
			when: "01-04",
			kind: "people"
		},
		{
			name: "Gotthold Ephraim Lessing",
			about: "playwright",
			born: 1729,
			when: "01-22",
			kind: "people"
		},
		{
			name: "E. T. A. Hoffmann",
			about: "writer",
			born: 1776,
			when: "01-24",
			kind: "people"
		},
		{
			name: "Felix Mendelssohn",
			about: "composer",
			born: 1809,
			when: "02-03",
			kind: "people"
		},
		{
			name: "Franz Marc",
			about: "painter",
			born: 1880,
			when: "02-08",
			kind: "people"
		},
		{
			name: "Paula Modersohn-Becker",
			about: "painter",
			born: 1876,
			when: "02-08",
			kind: "people"
		},
		{
			name: "Bertolt Brecht",
			about: "playwright",
			born: 1898,
			when: "02-10",
			kind: "people"
		},
		{
			name: "Else Lasker-Schüler",
			about: "poet",
			born: 1869,
			when: "02-11",
			kind: "people"
		},
		{
			name: "Arthur Schopenhauer",
			about: "philosopher",
			born: 1788,
			when: "02-22",
			kind: "people"
		},
		{
			name: "Erich Kästner",
			about: "writer",
			born: 1899,
			when: "02-23",
			kind: "people"
		},
		{
			name: "Wilhelm Grimm",
			about: "collector of fairy tales",
			born: 1786,
			when: "02-24",
			kind: "people"
		},
		{
			name: "Georg Friedrich Händel",
			about: "composer",
			born: 1685,
			when: "03-05",
			kind: "people"
		},
		{
			name: "Albert Einstein",
			about: "physicist",
			born: 1879,
			when: "03-14",
			kind: "people"
		},
		{
			name: "Friedrich Hölderlin",
			about: "poet",
			born: 1770,
			when: "03-20",
			kind: "people"
		},
		{
			name: "Johann Sebastian Bach",
			about: "composer",
			born: 1685,
			when: "03-31",
			kind: "people"
		},
		{
			name: "Max Ernst",
			about: "painter",
			born: 1891,
			when: "04-02",
			kind: "people"
		},
		{
			name: "Immanuel Kant",
			about: "philosopher",
			born: 1724,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Novalis",
			about: "poet",
			born: 1772,
			when: "05-02",
			kind: "people"
		},
		{
			name: "Johannes Brahms",
			about: "composer",
			born: 1833,
			when: "05-07",
			kind: "people"
		},
		{
			name: "Joseph Beuys",
			about: "artist",
			born: 1921,
			when: "05-12",
			kind: "people"
		},
		{
			name: "Walter Gropius",
			about: "architect, Bauhaus",
			born: 1883,
			when: "05-18",
			kind: "people"
		},
		{
			name: "Albrecht Dürer",
			about: "painter",
			born: 1471,
			when: "05-21",
			kind: "people"
		},
		{
			name: "Thomas Mann",
			about: "novelist",
			born: 1875,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Robert Schumann",
			about: "composer",
			born: 1810,
			when: "06-08",
			kind: "people"
		},
		{
			name: "Gottfried Wilhelm Leibniz",
			about: "philosopher",
			born: 1646,
			when: "07-01",
			kind: "people"
		},
		{
			name: "Hermann Hesse",
			about: "novelist",
			born: 1877,
			when: "07-02",
			kind: "people"
		},
		{
			name: "Käthe Kollwitz",
			about: "artist",
			born: 1867,
			when: "07-08",
			kind: "people"
		},
		{
			name: "Walter Benjamin",
			about: "philosopher",
			born: 1892,
			when: "07-15",
			kind: "people"
		},
		{
			name: "Pina Bausch",
			about: "dancer, choreographer",
			born: 1940,
			when: "07-27",
			kind: "people"
		},
		{
			name: "G. W. F. Hegel",
			about: "philosopher",
			born: 1770,
			when: "08-27",
			kind: "people"
		},
		{
			name: "Johann Wolfgang von Goethe",
			about: "writer",
			born: 1749,
			when: "08-28",
			kind: "people"
		},
		{
			name: "Caspar David Friedrich",
			about: "painter",
			born: 1774,
			when: "09-05",
			kind: "people"
		},
		{
			name: "Theodor W. Adorno",
			about: "philosopher",
			born: 1903,
			when: "09-11",
			kind: "people"
		},
		{
			name: "Clara Schumann",
			about: "pianist, composer",
			born: 1819,
			when: "09-13",
			kind: "people"
		},
		{
			name: "Hannah Arendt",
			about: "philosopher",
			born: 1906,
			when: "10-14",
			kind: "people"
		},
		{
			name: "Friedrich Nietzsche",
			about: "philosopher",
			born: 1844,
			when: "10-15",
			kind: "people"
		},
		{
			name: "Heinrich von Kleist",
			about: "writer",
			born: 1777,
			when: "10-18",
			kind: "people"
		},
		{
			name: "Hannah Höch",
			about: "artist",
			born: 1889,
			when: "11-01",
			kind: "people"
		},
		{
			name: "Friedrich Schiller",
			about: "poet, playwright",
			born: 1759,
			when: "11-10",
			kind: "people"
		},
		{
			name: "Michael Ende",
			about: "writer",
			born: 1929,
			when: "11-12",
			kind: "people"
		},
		{
			name: "Nelly Sachs",
			about: "poet",
			born: 1891,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Heinrich Heine",
			about: "poet",
			born: 1797,
			when: "12-13",
			kind: "people"
		},
		{
			name: "Ludwig van Beethoven",
			about: "composer",
			born: 1770,
			when: "12-16",
			kind: "people"
		},
		{
			name: "Heinrich Böll",
			about: "novelist",
			born: 1917,
			when: "12-21",
			kind: "people"
		},
		{
			name: "Marlene Dietrich",
			about: "actor",
			born: 1901,
			when: "12-27",
			kind: "people"
		}
	]
};

// src/core/calendars/greek.ts
const GREEK = {
	id: "greek",
	label: "Greek",
	about: "Birthdays of Greek poets, composers, painters and film makers: C. P. Cavafy, Maria Callas, Nikos Kazantzakis. And Greek Language Day.",
	searchWord: "Greece",
	dates: [
		{
			name: "World Greek Language Day",
			about: "the day the poet Solomos died",
			when: "02-09",
			kind: "culture"
		},
		{
			name: "Kostis Palamas",
			about: "poet",
			born: 1859,
			when: "01-13",
			kind: "people"
		},
		{
			name: "Yannis Tsarouchis",
			about: "painter",
			born: 1910,
			when: "01-13",
			kind: "people"
		},
		{
			name: "Dido Sotiriou",
			about: "novelist",
			born: 1909,
			when: "02-18",
			kind: "people"
		},
		{
			name: "Nikos Hadjikyriakos-Ghika",
			about: "painter",
			born: 1906,
			when: "02-26",
			kind: "people"
		},
		{
			name: "Nikos Kazantzakis",
			about: "novelist",
			born: 1883,
			when: "03-02",
			kind: "people"
		},
		{
			name: "Alexandros Papadiamantis",
			about: "writer",
			born: 1851,
			when: "03-04",
			kind: "people"
		},
		{
			name: "Georgios Vizyinos",
			about: "writer",
			born: 1849,
			when: "03-08",
			kind: "people"
		},
		{
			name: "Cornelius Castoriadis",
			about: "philosopher",
			born: 1922,
			when: "03-11",
			kind: "people"
		},
		{
			name: "Giorgos Seferis",
			about: "poet",
			born: 1900,
			when: "03-13",
			kind: "people"
		},
		{
			name: "Vangelis",
			about: "composer",
			born: 1943,
			when: "03-29",
			kind: "people"
		},
		{
			name: "Dionysios Solomos",
			about: "poet",
			born: 1798,
			when: "04-08",
			kind: "people"
		},
		{
			name: "Yannis Moralis",
			about: "painter",
			born: 1916,
			when: "04-23",
			kind: "people"
		},
		{
			name: "Theo Angelopoulos",
			about: "film director",
			born: 1935,
			when: "04-27",
			kind: "people"
		},
		{
			name: "C. P. Cavafy",
			about: "poet",
			born: 1863,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Yiannis Ritsos",
			about: "poet",
			born: 1909,
			when: "05-01",
			kind: "people"
		},
		{
			name: "Markos Vamvakaris",
			about: "rebetiko musician",
			born: 1905,
			when: "05-10",
			kind: "people"
		},
		{
			name: "Iannis Xenakis",
			about: "composer",
			born: 1922,
			when: "05-29",
			kind: "people"
		},
		{
			name: "Kiki Dimoula",
			about: "poet",
			born: 1931,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Stratis Myrivilis",
			about: "novelist",
			born: 1890,
			when: "06-30",
			kind: "people"
		},
		{
			name: "Mikis Theodorakis",
			about: "composer",
			born: 1925,
			when: "07-29",
			kind: "people"
		},
		{
			name: "Sotiria Bellou",
			about: "rebetiko singer",
			born: 1921,
			when: "08-22",
			kind: "people"
		},
		{
			name: "Andreas Embirikos",
			about: "poet",
			born: 1901,
			when: "09-02",
			kind: "people"
		},
		{
			name: "Irene Papas",
			about: "actor",
			born: 1929,
			when: "09-03",
			kind: "people"
		},
		{
			name: "El Greco",
			about: "painter",
			born: 1541,
			when: "10-01",
			kind: "people"
		},
		{
			name: "Melina Mercouri",
			about: "actor",
			born: 1920,
			when: "10-18",
			kind: "people"
		},
		{
			name: "Nikos Engonopoulos",
			about: "painter, poet",
			born: 1907,
			when: "10-21",
			kind: "people"
		},
		{
			name: "Manolis Andronikos",
			about: "archaeologist",
			born: 1919,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Manos Hatzidakis",
			about: "composer",
			born: 1925,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Kostas Karyotakis",
			about: "poet",
			born: 1896,
			when: "10-30",
			kind: "people"
		},
		{
			name: "Odysseas Elytis",
			about: "poet",
			born: 1911,
			when: "11-02",
			kind: "people"
		},
		{
			name: "Maria Callas",
			about: "soprano",
			born: 1923,
			when: "12-02",
			kind: "people"
		},
		{
			name: "Nikos Gatsos",
			about: "poet",
			born: 1911,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Alki Zei",
			about: "novelist",
			born: 1923,
			when: "12-15",
			kind: "people"
		}
	]
};

// src/core/calendars/hungarian.ts
const HUNGARIAN = {
	id: "hungarian",
	label: "Hungarian",
	about: "Birthdays of Hungarian poets, composers, photographers and film makers: Bartók Béla, Szabó Magda, Petőfi Sándor. And the days of culture and poetry.",
	searchWord: "Hungary",
	dates: [
		{
			name: "A magyar kultúra napja",
			about: "day of Hungarian culture",
			when: "01-22",
			kind: "culture"
		},
		{
			name: "A magyar költészet napja",
			about: "poetry day",
			when: "04-11",
			kind: "culture"
		},
		{
			name: "Petőfi Sándor",
			about: "poet",
			born: 1823,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Nemes Nagy Ágnes",
			about: "poet",
			born: 1922,
			when: "01-03",
			kind: "people"
		},
		{
			name: "Molnár Ferenc",
			about: "playwright",
			born: 1878,
			when: "01-12",
			kind: "people"
		},
		{
			name: "Mikszáth Kálmán",
			about: "novelist",
			born: 1847,
			when: "01-16",
			kind: "people"
		},
		{
			name: "Madách Imre",
			about: "playwright",
			born: 1823,
			when: "01-20",
			kind: "people"
		},
		{
			name: "Jókai Mór",
			about: "novelist",
			born: 1825,
			when: "02-18",
			kind: "people"
		},
		{
			name: "Munkácsy Mihály",
			about: "painter",
			born: 1844,
			when: "02-20",
			kind: "people"
		},
		{
			name: "Arany János",
			about: "poet",
			born: 1817,
			when: "03-02",
			kind: "people"
		},
		{
			name: "Bartók Béla",
			about: "composer",
			born: 1881,
			when: "03-25",
			kind: "people"
		},
		{
			name: "Kosztolányi Dezső",
			about: "poet, novelist",
			born: 1885,
			when: "03-29",
			kind: "people"
		},
		{
			name: "Örkény István",
			about: "writer",
			born: 1912,
			when: "04-05",
			kind: "people"
		},
		{
			name: "Victor Vasarely",
			about: "painter",
			born: 1906,
			when: "04-09",
			kind: "people"
		},
		{
			name: "József Attila",
			about: "poet",
			born: 1905,
			when: "04-11",
			kind: "people"
		},
		{
			name: "Márai Sándor",
			about: "novelist",
			born: 1900,
			when: "04-11",
			kind: "people"
		},
		{
			name: "Esterházy Péter",
			about: "novelist",
			born: 1950,
			when: "04-14",
			kind: "people"
		},
		{
			name: "Radnóti Miklós",
			about: "poet",
			born: 1909,
			when: "05-05",
			kind: "people"
		},
		{
			name: "Heller Ágnes",
			about: "philosopher",
			born: 1929,
			when: "05-12",
			kind: "people"
		},
		{
			name: "Breuer Marcell",
			about: "architect, designer",
			born: 1902,
			when: "05-21",
			kind: "people"
		},
		{
			name: "Ligeti György",
			about: "composer",
			born: 1923,
			when: "05-28",
			kind: "people"
		},
		{
			name: "Weöres Sándor",
			about: "poet",
			born: 1913,
			when: "06-22",
			kind: "people"
		},
		{
			name: "André Kertész",
			about: "photographer",
			born: 1894,
			when: "07-02",
			kind: "people"
		},
		{
			name: "Csontváry Kosztka Tivadar",
			about: "painter",
			born: 1853,
			when: "07-05",
			kind: "people"
		},
		{
			name: "Moholy-Nagy László",
			about: "artist, Bauhaus",
			born: 1895,
			when: "07-20",
			kind: "people"
		},
		{
			name: "Tarr Béla",
			about: "film director",
			born: 1955,
			when: "07-21",
			kind: "people"
		},
		{
			name: "Kölcsey Ferenc",
			about: "poet, the anthem",
			born: 1790,
			when: "08-08",
			kind: "people"
		},
		{
			name: "Brassaï",
			about: "photographer",
			born: 1899,
			when: "09-09",
			kind: "people"
		},
		{
			name: "Jancsó Miklós",
			about: "film director",
			born: 1921,
			when: "09-27",
			kind: "people"
		},
		{
			name: "Szabó Magda",
			about: "novelist",
			born: 1917,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Liszt Ferenc",
			about: "composer",
			born: 1811,
			when: "10-22",
			kind: "people"
		},
		{
			name: "Robert Capa",
			about: "photographer",
			born: 1913,
			when: "10-22",
			kind: "people"
		},
		{
			name: "Kertész Imre",
			about: "novelist",
			born: 1929,
			when: "11-09",
			kind: "people"
		},
		{
			name: "Ady Endre",
			about: "poet",
			born: 1877,
			when: "11-22",
			kind: "people"
		},
		{
			name: "Babits Mihály",
			about: "poet",
			born: 1883,
			when: "11-26",
			kind: "people"
		},
		{
			name: "Pilinszky János",
			about: "poet",
			born: 1921,
			when: "11-27",
			kind: "people"
		},
		{
			name: "Kodály Zoltán",
			about: "composer",
			born: 1882,
			when: "12-16",
			kind: "people"
		}
	]
};

// src/core/calendars/indian.ts
const INDIAN = {
	id: "indian",
	label: "Indian",
	about: "Birthdays of Indian writers, musicians, painters and film makers: Rabindranath Tagore, Satyajit Ray, Amrita Sher-Gil.",
	searchWord: "India",
	dates: [
		{
			name: "Mahasweta Devi",
			about: "writer",
			born: 1926,
			when: "01-14",
			kind: "people"
		},
		{
			name: "Vaikom Muhammad Basheer",
			about: "novelist",
			born: 1908,
			when: "01-21",
			kind: "people"
		},
		{
			name: "Amrita Sher-Gil",
			about: "painter",
			born: 1913,
			when: "01-30",
			kind: "people"
		},
		{
			name: "Sarojini Naidu",
			about: "poet",
			born: 1879,
			when: "02-13",
			kind: "people"
		},
		{
			name: "S. H. Raza",
			about: "painter",
			born: 1922,
			when: "02-22",
			kind: "people"
		},
		{
			name: "Zakir Hussain",
			about: "tabla player",
			born: 1951,
			when: "03-09",
			kind: "people"
		},
		{
			name: "A. K. Ramanujan",
			about: "poet, translator",
			born: 1929,
			when: "03-16",
			kind: "people"
		},
		{
			name: "Bismillah Khan",
			about: "shehnai player",
			born: 1916,
			when: "03-21",
			kind: "people"
		},
		{
			name: "Mahadevi Varma",
			about: "poet",
			born: 1907,
			when: "03-26",
			kind: "people"
		},
		{
			name: "Kamala Das",
			about: "poet",
			born: 1934,
			when: "03-31",
			kind: "people"
		},
		{
			name: "Ravi Shankar",
			about: "sitar player",
			born: 1920,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Jamini Roy",
			about: "painter",
			born: 1887,
			when: "04-11",
			kind: "people"
		},
		{
			name: "Raja Ravi Varma",
			about: "painter",
			born: 1848,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Satyajit Ray",
			about: "film director",
			born: 1921,
			when: "05-02",
			kind: "people"
		},
		{
			name: "Rabindranath Tagore",
			about: "poet, philosopher",
			born: 1861,
			when: "05-07",
			kind: "people"
		},
		{
			name: "Saadat Hasan Manto",
			about: "writer",
			born: 1912,
			when: "05-11",
			kind: "people"
		},
		{
			name: "Girish Karnad",
			about: "playwright",
			born: 1938,
			when: "05-19",
			kind: "people"
		},
		{
			name: "Bankim Chandra Chattopadhyay",
			about: "novelist",
			born: 1838,
			when: "06-26",
			kind: "people"
		},
		{
			name: "Guru Dutt",
			about: "film director",
			born: 1925,
			when: "07-09",
			kind: "people"
		},
		{
			name: "Premchand",
			about: "novelist",
			born: 1880,
			when: "07-31",
			kind: "people"
		},
		{
			name: "Kishore Kumar",
			about: "singer",
			born: 1929,
			when: "08-04",
			kind: "people"
		},
		{
			name: "B. V. Doshi",
			about: "architect",
			born: 1927,
			when: "08-26",
			kind: "people"
		},
		{
			name: "Amrita Pritam",
			about: "poet, novelist",
			born: 1919,
			when: "08-31",
			kind: "people"
		},
		{
			name: "Habib Tanvir",
			about: "playwright",
			born: 1923,
			when: "09-01",
			kind: "people"
		},
		{
			name: "Sarvepalli Radhakrishnan",
			about: "philosopher",
			born: 1888,
			when: "09-05",
			kind: "people"
		},
		{
			name: "Sarat Chandra Chattopadhyay",
			about: "novelist",
			born: 1876,
			when: "09-15",
			kind: "people"
		},
		{
			name: "M. S. Subbulakshmi",
			about: "singer",
			born: 1916,
			when: "09-16",
			kind: "people"
		},
		{
			name: "M. F. Husain",
			about: "painter",
			born: 1915,
			when: "09-17",
			kind: "people"
		},
		{
			name: "Lata Mangeshkar",
			about: "singer",
			born: 1929,
			when: "09-28",
			kind: "people"
		},
		{
			name: "R. K. Narayan",
			about: "novelist",
			born: 1906,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Ritwik Ghatak",
			about: "film director",
			born: 1925,
			when: "11-04",
			kind: "people"
		},
		{
			name: "Harivansh Rai Bachchan",
			about: "poet",
			born: 1907,
			when: "11-27",
			kind: "people"
		},
		{
			name: "Nandalal Bose",
			about: "painter",
			born: 1882,
			when: "12-03",
			kind: "people"
		},
		{
			name: "Subramania Bharati",
			about: "poet",
			born: 1882,
			when: "12-11",
			kind: "people"
		},
		{
			name: "Srinivasa Ramanujan",
			about: "mathematician",
			born: 1887,
			when: "12-22",
			kind: "people"
		},
		{
			name: "Mirza Ghalib",
			about: "poet",
			born: 1797,
			when: "12-27",
			kind: "people"
		},
		{
			name: "Kuvempu",
			about: "poet, novelist",
			born: 1904,
			when: "12-29",
			kind: "people"
		}
	]
};

// src/core/calendars/irish.ts
const IRISH = {
	id: "irish",
	label: "Irish",
	about: "Birthdays of Irish writers, painters and musicians: James Joyce, Oscar Wilde, Sinéad O'Connor. And Bloomsday.",
	searchWord: "Ireland",
	dates: [
		{
			name: "Bloomsday",
			about: "the day of Joyce's Ulysses",
			when: "06-16",
			kind: "culture"
		},
		{
			name: "Maria Edgeworth",
			about: "novelist",
			born: 1768,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Brian Friel",
			about: "playwright",
			born: 1929,
			when: "01-09",
			kind: "people"
		},
		{
			name: "James Joyce",
			about: "novelist",
			born: 1882,
			when: "02-02",
			kind: "people"
		},
		{
			name: "Brendan Behan",
			about: "playwright",
			born: 1923,
			when: "02-09",
			kind: "people"
		},
		{
			name: "George Berkeley",
			about: "philosopher",
			born: 1685,
			when: "03-12",
			kind: "people"
		},
		{
			name: "Lady Gregory",
			about: "playwright",
			born: 1852,
			when: "03-15",
			kind: "people"
		},
		{
			name: "Harry Clarke",
			about: "stained glass artist",
			born: 1889,
			when: "03-17",
			kind: "people"
		},
		{
			name: "Peig Sayers",
			about: "storyteller",
			born: 1873,
			when: "03-29",
			kind: "people"
		},
		{
			name: "Samuel Beckett",
			about: "playwright",
			born: 1906,
			when: "04-13",
			kind: "people"
		},
		{
			name: "Seamus Heaney",
			about: "poet",
			born: 1939,
			when: "04-13",
			kind: "people"
		},
		{
			name: "J. M. Synge",
			about: "playwright",
			born: 1871,
			when: "04-16",
			kind: "people"
		},
		{
			name: "Mainie Jellett",
			about: "painter",
			born: 1897,
			when: "04-29",
			kind: "people"
		},
		{
			name: "William Trevor",
			about: "writer",
			born: 1928,
			when: "05-24",
			kind: "people"
		},
		{
			name: "Maeve Binchy",
			about: "novelist",
			born: 1939,
			when: "05-28",
			kind: "people"
		},
		{
			name: "Elizabeth Bowen",
			about: "novelist",
			born: 1899,
			when: "06-07",
			kind: "people"
		},
		{
			name: "W. B. Yeats",
			about: "poet",
			born: 1865,
			when: "06-13",
			kind: "people"
		},
		{
			name: "Iris Murdoch",
			about: "novelist, philosopher",
			born: 1919,
			when: "07-15",
			kind: "people"
		},
		{
			name: "John Field",
			about: "composer",
			born: 1782,
			when: "07-26",
			kind: "people"
		},
		{
			name: "Eileen Gray",
			about: "designer, architect",
			born: 1878,
			when: "08-09",
			kind: "people"
		},
		{
			name: "Maureen O'Hara",
			about: "actor",
			born: 1920,
			when: "08-17",
			kind: "people"
		},
		{
			name: "Jack B. Yeats",
			about: "painter",
			born: 1871,
			when: "08-29",
			kind: "people"
		},
		{
			name: "Dolores O'Riordan",
			about: "singer",
			born: 1971,
			when: "09-06",
			kind: "people"
		},
		{
			name: "Louis MacNeice",
			about: "poet",
			born: 1907,
			when: "09-12",
			kind: "people"
		},
		{
			name: "Eavan Boland",
			about: "poet",
			born: 1944,
			when: "09-24",
			kind: "people"
		},
		{
			name: "Flann O'Brien",
			about: "novelist",
			born: 1911,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Oscar Wilde",
			about: "writer",
			born: 1854,
			when: "10-16",
			kind: "people"
		},
		{
			name: "Patrick Kavanagh",
			about: "poet",
			born: 1904,
			when: "10-21",
			kind: "people"
		},
		{
			name: "Francis Bacon",
			about: "painter",
			born: 1909,
			when: "10-28",
			kind: "people"
		},
		{
			name: "Bram Stoker",
			about: "novelist",
			born: 1847,
			when: "11-08",
			kind: "people"
		},
		{
			name: "Oliver Goldsmith",
			about: "writer",
			born: 1728,
			when: "11-10",
			kind: "people"
		},
		{
			name: "John McGahern",
			about: "novelist",
			born: 1934,
			when: "11-12",
			kind: "people"
		},
		{
			name: "Luke Kelly",
			about: "singer",
			born: 1940,
			when: "11-17",
			kind: "people"
		},
		{
			name: "Laurence Sterne",
			about: "novelist",
			born: 1713,
			when: "11-24",
			kind: "people"
		},
		{
			name: "C. S. Lewis",
			about: "writer",
			born: 1898,
			when: "11-29",
			kind: "people"
		},
		{
			name: "Jonathan Swift",
			about: "writer",
			born: 1667,
			when: "11-30",
			kind: "people"
		},
		{
			name: "Sinéad O'Connor",
			about: "singer",
			born: 1966,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Edna O'Brien",
			about: "novelist",
			born: 1930,
			when: "12-15",
			kind: "people"
		},
		{
			name: "Shane MacGowan",
			about: "singer",
			born: 1957,
			when: "12-25",
			kind: "people"
		}
	]
};

// src/core/calendars/italian.ts
const ITALIAN = {
	id: "italian",
	label: "Italian",
	about: "Birthdays of Italian writers, painters, composers and film makers: Leonardo da Vinci, Natalia Ginzburg, Federico Fellini. And Dante's day.",
	searchWord: "Italy",
	dates: [
		{
			name: "Dantedì",
			about: "Dante's day",
			when: "03-25",
			kind: "people"
		},
		{
			name: "Sergio Leone",
			about: "film director",
			born: 1929,
			when: "01-03",
			kind: "people"
		},
		{
			name: "Umberto Eco",
			about: "writer, philosopher",
			born: 1932,
			when: "01-05",
			kind: "people"
		},
		{
			name: "Federico Fellini",
			about: "film director",
			born: 1920,
			when: "01-20",
			kind: "people"
		},
		{
			name: "Ugo Foscolo",
			about: "poet",
			born: 1778,
			when: "02-06",
			kind: "people"
		},
		{
			name: "Galileo Galilei",
			about: "astronomer",
			born: 1564,
			when: "02-15",
			kind: "people"
		},
		{
			name: "Gioachino Rossini",
			about: "composer",
			born: 1792,
			when: "02-29",
			kind: "people"
		},
		{
			name: "Antonio Vivaldi",
			about: "composer",
			born: 1678,
			when: "03-04",
			kind: "people"
		},
		{
			name: "Pier Paolo Pasolini",
			about: "writer, film director",
			born: 1922,
			when: "03-05",
			kind: "people"
		},
		{
			name: "Carla Lonzi",
			about: "art critic",
			born: 1931,
			when: "03-06",
			kind: "people"
		},
		{
			name: "Michelangelo",
			about: "sculptor, painter",
			born: 1475,
			when: "03-06",
			kind: "people"
		},
		{
			name: "Alessandro Manzoni",
			about: "novelist",
			born: 1785,
			when: "03-07",
			kind: "people"
		},
		{
			name: "Anna Magnani",
			about: "actor",
			born: 1908,
			when: "03-07",
			kind: "people"
		},
		{
			name: "Torquato Tasso",
			about: "poet",
			born: 1544,
			when: "03-11",
			kind: "people"
		},
		{
			name: "Alda Merini",
			about: "poet",
			born: 1931,
			when: "03-21",
			kind: "people"
		},
		{
			name: "Raffaello",
			about: "painter, known as Raphael",
			born: 1483,
			when: "04-06",
			kind: "people"
		},
		{
			name: "Leonardo da Vinci",
			about: "painter, inventor",
			born: 1452,
			when: "04-15",
			kind: "people"
		},
		{
			name: "Claudio Monteverdi",
			about: "composer",
			born: 1567,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Giambattista Vico",
			about: "philosopher",
			born: 1668,
			when: "06-23",
			kind: "people"
		},
		{
			name: "Giacomo Leopardi",
			about: "poet",
			born: 1798,
			when: "06-29",
			kind: "people"
		},
		{
			name: "Artemisia Gentileschi",
			about: "painter",
			born: 1593,
			when: "07-08",
			kind: "people"
		},
		{
			name: "Amedeo Modigliani",
			about: "painter",
			born: 1884,
			when: "07-12",
			kind: "people"
		},
		{
			name: "Natalia Ginzburg",
			about: "writer",
			born: 1916,
			when: "07-14",
			kind: "people"
		},
		{
			name: "Francesco Petrarca",
			about: "poet, known as Petrarch",
			born: 1304,
			when: "07-20",
			kind: "people"
		},
		{
			name: "Giorgio Morandi",
			about: "painter",
			born: 1890,
			when: "07-20",
			kind: "people"
		},
		{
			name: "Primo Levi",
			about: "writer",
			born: 1919,
			when: "07-31",
			kind: "people"
		},
		{
			name: "Elsa Morante",
			about: "novelist",
			born: 1912,
			when: "08-18",
			kind: "people"
		},
		{
			name: "Ludovico Ariosto",
			about: "poet",
			born: 1474,
			when: "09-08",
			kind: "people"
		},
		{
			name: "Cesare Pavese",
			about: "writer",
			born: 1908,
			when: "09-09",
			kind: "people"
		},
		{
			name: "Grazia Deledda",
			about: "novelist",
			born: 1871,
			when: "09-27",
			kind: "people"
		},
		{
			name: "Caravaggio",
			about: "painter",
			born: 1571,
			when: "09-29",
			kind: "people"
		},
		{
			name: "Michelangelo Antonioni",
			about: "film director",
			born: 1912,
			when: "09-29",
			kind: "people"
		},
		{
			name: "Giuseppe Verdi",
			about: "composer",
			born: 1813,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Eugenio Montale",
			about: "poet",
			born: 1896,
			when: "10-12",
			kind: "people"
		},
		{
			name: "Luciano Pavarotti",
			about: "tenor",
			born: 1935,
			when: "10-12",
			kind: "people"
		},
		{
			name: "Italo Calvino",
			about: "writer",
			born: 1923,
			when: "10-15",
			kind: "people"
		},
		{
			name: "Gianni Rodari",
			about: "children's writer",
			born: 1920,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Ennio Morricone",
			about: "composer",
			born: 1928,
			when: "11-10",
			kind: "people"
		},
		{
			name: "Andrea Palladio",
			about: "architect",
			born: 1508,
			when: "11-30",
			kind: "people"
		},
		{
			name: "Gae Aulenti",
			about: "architect",
			born: 1927,
			when: "12-04",
			kind: "people"
		},
		{
			name: "Gian Lorenzo Bernini",
			about: "sculptor, architect",
			born: 1598,
			when: "12-07",
			kind: "people"
		},
		{
			name: "Italo Svevo",
			about: "novelist",
			born: 1861,
			when: "12-19",
			kind: "people"
		},
		{
			name: "Giacomo Puccini",
			about: "composer",
			born: 1858,
			when: "12-22",
			kind: "people"
		}
	]
};

// src/core/calendars/japanese.ts
const JAPANESE = {
	id: "japanese",
	label: "Japanese",
	about: "Birthdays of Japanese writers, film makers, artists and manga artists: Natsume Sōseki, Akira Kurosawa, Hokusai. And Culture Day and Tanabata.",
	searchWord: "Japan",
	dates: [
		{
			name: "Tanabata",
			about: "star festival",
			when: "07-07",
			kind: "tradition"
		},
		{
			name: "Bunka no Hi",
			about: "Culture Day",
			when: "11-03",
			kind: "culture",
			search: "Bunka no Hi Culture Day"
		},
		{
			name: "Ryuichi Sakamoto",
			about: "composer",
			born: 1952,
			when: "01-17",
			kind: "people"
		},
		{
			name: "Machiko Hasegawa",
			about: "manga artist",
			born: 1920,
			when: "01-30",
			kind: "people"
		},
		{
			name: "Kenzaburō Ōe",
			about: "novelist",
			born: 1935,
			when: "01-31",
			kind: "people"
		},
		{
			name: "Natsume Sōseki",
			about: "novelist",
			born: 1867,
			when: "02-09",
			kind: "people"
		},
		{
			name: "Okakura Kakuzō",
			about: "writer, The Book of Tea",
			born: 1863,
			when: "02-14",
			kind: "people"
		},
		{
			name: "Mori Ōgai",
			about: "writer",
			born: 1862,
			when: "02-17",
			kind: "people"
		},
		{
			name: "Tarō Okamoto",
			about: "artist",
			born: 1911,
			when: "02-26",
			kind: "people"
		},
		{
			name: "Ryūnosuke Akutagawa",
			about: "writer",
			born: 1892,
			when: "03-01",
			kind: "people"
		},
		{
			name: "Kōbō Abe",
			about: "novelist",
			born: 1924,
			when: "03-07",
			kind: "people"
		},
		{
			name: "Akira Kurosawa",
			about: "film director",
			born: 1910,
			when: "03-23",
			kind: "people"
		},
		{
			name: "Shūsaku Endō",
			about: "novelist",
			born: 1923,
			when: "03-27",
			kind: "people"
		},
		{
			name: "Toshiro Mifune",
			about: "actor",
			born: 1920,
			when: "04-01",
			kind: "people"
		},
		{
			name: "Akira Toriyama",
			about: "manga artist",
			born: 1955,
			when: "04-05",
			kind: "people"
		},
		{
			name: "Misuzu Kaneko",
			about: "poet",
			born: 1903,
			when: "04-11",
			kind: "people"
		},
		{
			name: "Issey Miyake",
			about: "fashion designer",
			born: 1938,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Ichiyō Higuchi",
			about: "writer",
			born: 1872,
			when: "05-02",
			kind: "people"
		},
		{
			name: "Kenji Mizoguchi",
			about: "film director",
			born: 1898,
			when: "05-16",
			kind: "people"
		},
		{
			name: "Yasunari Kawabata",
			about: "novelist",
			born: 1899,
			when: "06-11",
			kind: "people"
		},
		{
			name: "Kobayashi Issa",
			about: "haiku poet",
			born: 1763,
			when: "06-15",
			kind: "people"
		},
		{
			name: "Setsuko Hara",
			about: "actor",
			born: 1920,
			when: "06-17",
			kind: "people"
		},
		{
			name: "Osamu Dazai",
			about: "novelist",
			born: 1909,
			when: "06-19",
			kind: "people"
		},
		{
			name: "Motoori Norinaga",
			about: "scholar",
			born: 1730,
			when: "06-21",
			kind: "people"
		},
		{
			name: "Arata Isozaki",
			about: "architect",
			born: 1931,
			when: "07-23",
			kind: "people"
		},
		{
			name: "Jun'ichirō Tanizaki",
			about: "novelist",
			born: 1886,
			when: "07-24",
			kind: "people"
		},
		{
			name: "Rentarō Taki",
			about: "composer",
			born: 1879,
			when: "08-24",
			kind: "people"
		},
		{
			name: "Kenji Miyazawa",
			about: "poet, writer",
			born: 1896,
			when: "08-27",
			kind: "people"
		},
		{
			name: "Kenzō Tange",
			about: "architect",
			born: 1913,
			when: "09-04",
			kind: "people"
		},
		{
			name: "Fumiko Enchi",
			about: "novelist",
			born: 1905,
			when: "10-02",
			kind: "people"
		},
		{
			name: "Toru Takemitsu",
			about: "composer",
			born: 1930,
			when: "10-08",
			kind: "people"
		},
		{
			name: "Satoshi Kon",
			about: "film director",
			born: 1963,
			when: "10-12",
			kind: "people"
		},
		{
			name: "Masaoka Shiki",
			about: "haiku poet",
			born: 1867,
			when: "10-14",
			kind: "people"
		},
		{
			name: "D. T. Suzuki",
			about: "philosopher",
			born: 1870,
			when: "10-18",
			kind: "people"
		},
		{
			name: "Isao Takahata",
			about: "film director",
			born: 1935,
			when: "10-29",
			kind: "people"
		},
		{
			name: "Hokusai",
			about: "painter, printmaker",
			born: 1760,
			when: "10-31",
			kind: "people"
		},
		{
			name: "Osamu Tezuka",
			about: "manga artist",
			born: 1928,
			when: "11-03",
			kind: "people"
		},
		{
			name: "Kyōka Izumi",
			about: "writer",
			born: 1873,
			when: "11-04",
			kind: "people"
		},
		{
			name: "Isamu Noguchi",
			about: "sculptor",
			born: 1904,
			when: "11-17",
			kind: "people"
		},
		{
			name: "Akiko Yosano",
			about: "poet",
			born: 1878,
			when: "12-07",
			kind: "people"
		},
		{
			name: "Yasujirō Ozu",
			about: "film director",
			born: 1903,
			when: "12-12",
			kind: "people"
		},
		{
			name: "Shuntarō Tanikawa",
			about: "poet",
			born: 1931,
			when: "12-15",
			kind: "people"
		},
		{
			name: "Fumiko Hayashi",
			about: "novelist",
			born: 1903,
			when: "12-31",
			kind: "people"
		}
	]
};

// src/core/calendars/korean.ts
const KOREAN = {
	id: "korean",
	label: "Korean",
	about: "Birthdays of Korean poets, novelists, painters and film makers: Yun Dong-ju, Park Kyung-ni, Nam June Paik. And Hangeul Day.",
	searchWord: "Korea",
	dates: [
		{
			name: "Hangeul Day",
			about: "the Korean alphabet",
			when: "10-09",
			kind: "culture"
		},
		{
			name: "Kim Kwang-seok",
			about: "singer",
			born: 1964,
			when: "01-22",
			kind: "people"
		},
		{
			name: "Cheon Sang-byeong",
			about: "poet",
			born: 1930,
			when: "01-29",
			kind: "people"
		},
		{
			name: "Park Soo-keun",
			about: "painter",
			born: 1914,
			when: "02-21",
			kind: "people"
		},
		{
			name: "Ki Hyung-do",
			about: "poet",
			born: 1960,
			when: "03-13",
			kind: "people"
		},
		{
			name: "Hwang Sun-won",
			about: "writer",
			born: 1915,
			when: "03-26",
			kind: "people"
		},
		{
			name: "Kim Whanki",
			about: "painter",
			born: 1913,
			when: "04-03",
			kind: "people"
		},
		{
			name: "Shin Kyeong-nim",
			about: "poet",
			born: 1936,
			when: "04-06",
			kind: "people"
		},
		{
			name: "Lee Jung-seob",
			about: "painter",
			born: 1916,
			when: "04-10",
			kind: "people"
		},
		{
			name: "Kim Jeong-hui",
			about: "calligrapher",
			born: 1786,
			when: "06-03",
			kind: "people"
		},
		{
			name: "Jeong Ji-yong",
			about: "poet",
			born: 1902,
			when: "06-20",
			kind: "people"
		},
		{
			name: "Baek Seok",
			about: "poet",
			born: 1912,
			when: "07-01",
			kind: "people"
		},
		{
			name: "Nam June Paik",
			about: "video artist",
			born: 1932,
			when: "07-20",
			kind: "people"
		},
		{
			name: "Jeong Yak-yong",
			about: "philosopher",
			born: 1762,
			when: "08-05",
			kind: "people"
		},
		{
			name: "Yi Cheong-jun",
			about: "novelist",
			born: 1939,
			when: "08-09",
			kind: "people"
		},
		{
			name: "Shin Dong-yup",
			about: "poet",
			born: 1930,
			when: "08-18",
			kind: "people"
		},
		{
			name: "Cho Se-hui",
			about: "novelist",
			born: 1942,
			when: "08-20",
			kind: "people"
		},
		{
			name: "Han Yong-un",
			about: "poet",
			born: 1879,
			when: "08-29",
			kind: "people"
		},
		{
			name: "Kim Sowol",
			about: "poet",
			born: 1902,
			when: "09-07",
			kind: "people"
		},
		{
			name: "Yi Sang",
			about: "poet",
			born: 1910,
			when: "09-23",
			kind: "people"
		},
		{
			name: "Kim Ki-young",
			about: "film director",
			born: 1919,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Park Wan-suh",
			about: "novelist",
			born: 1931,
			when: "10-20",
			kind: "people"
		},
		{
			name: "Chun Kyung-ja",
			about: "painter",
			born: 1924,
			when: "11-11",
			kind: "people"
		},
		{
			name: "Chang Ucchin",
			about: "painter",
			born: 1917,
			when: "11-26",
			kind: "people"
		},
		{
			name: "Kim Su-young",
			about: "poet",
			born: 1921,
			when: "11-27",
			kind: "people"
		},
		{
			name: "Park Kyung-ni",
			about: "novelist",
			born: 1926,
			when: "12-02",
			kind: "people"
		},
		{
			name: "Shin Saimdang",
			about: "painter, poet",
			born: 1504,
			when: "12-05",
			kind: "people"
		},
		{
			name: "Kim Tschang-yeul",
			about: "painter of water drops",
			born: 1929,
			when: "12-24",
			kind: "people"
		},
		{
			name: "Yun Dong-ju",
			about: "poet",
			born: 1917,
			when: "12-30",
			kind: "people"
		}
	]
};

// src/core/calendars/latin-american.ts
const LATIN_AMERICAN = {
	id: "latinAmerican",
	label: "Latin American",
	about: "Birthdays of writers, painters and musicians from Mexico to Argentina: Frida Kahlo, Jorge Luis Borges, Gabriela Mistral.",
	searchWord: "Latin America",
	dates: [
		{
			name: "José María Arguedas",
			about: "novelist, Peru",
			born: 1911,
			when: "01-18",
			kind: "people"
		},
		{
			name: "Rubén Darío",
			about: "poet, Nicaragua",
			born: 1867,
			when: "01-18",
			kind: "people"
		},
		{
			name: "José Martí",
			about: "poet, Cuba",
			born: 1853,
			when: "01-28",
			kind: "people"
		},
		{
			name: "Gabriel García Márquez",
			about: "novelist, Colombia",
			born: 1927,
			when: "03-06",
			kind: "people"
		},
		{
			name: "Luis Barragán",
			about: "architect, Mexico",
			born: 1902,
			when: "03-09",
			kind: "people"
		},
		{
			name: "Astor Piazzolla",
			about: "composer, Argentina",
			born: 1921,
			when: "03-11",
			kind: "people"
		},
		{
			name: "César Vallejo",
			about: "poet, Peru",
			born: 1892,
			when: "03-16",
			kind: "people"
		},
		{
			name: "Mario Vargas Llosa",
			about: "novelist, Peru",
			born: 1936,
			when: "03-28",
			kind: "people"
		},
		{
			name: "Octavio Paz",
			about: "poet, Mexico",
			born: 1914,
			when: "03-31",
			kind: "people"
		},
		{
			name: "Leonora Carrington",
			about: "painter, Mexico",
			born: 1917,
			when: "04-06",
			kind: "people"
		},
		{
			name: "Gabriela Mistral",
			about: "poet, Chile",
			born: 1889,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Victoria Ocampo",
			about: "writer, Argentina",
			born: 1890,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Fernando Botero",
			about: "painter, Colombia",
			born: 1932,
			when: "04-19",
			kind: "people"
		},
		{
			name: "Roberto Bolaño",
			about: "novelist, Chile",
			born: 1953,
			when: "04-28",
			kind: "people"
		},
		{
			name: "Alejandra Pizarnik",
			about: "poet, Argentina",
			born: 1936,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Juan Rulfo",
			about: "writer, Mexico",
			born: 1917,
			when: "05-16",
			kind: "people"
		},
		{
			name: "Rosario Castellanos",
			about: "poet, novelist, Mexico",
			born: 1925,
			when: "05-25",
			kind: "people"
		},
		{
			name: "Augusto Roa Bastos",
			about: "novelist, Paraguay",
			born: 1917,
			when: "06-13",
			kind: "people"
		},
		{
			name: "Ernesto Sabato",
			about: "novelist, Argentina",
			born: 1911,
			when: "06-24",
			kind: "people"
		},
		{
			name: "Juan Carlos Onetti",
			about: "novelist, Uruguay",
			born: 1909,
			when: "07-01",
			kind: "people"
		},
		{
			name: "Frida Kahlo",
			about: "painter, Mexico",
			born: 1907,
			when: "07-06",
			kind: "people"
		},
		{
			name: "Oswaldo Guayasamín",
			about: "painter, Ecuador",
			born: 1919,
			when: "07-06",
			kind: "people"
		},
		{
			name: "Mercedes Sosa",
			about: "singer, Argentina",
			born: 1935,
			when: "07-09",
			kind: "people"
		},
		{
			name: "Pablo Neruda",
			about: "poet, Chile",
			born: 1904,
			when: "07-12",
			kind: "people"
		},
		{
			name: "Quino",
			about: "cartoonist, Mafalda, Argentina",
			born: 1932,
			when: "07-17",
			kind: "people"
		},
		{
			name: "Joaquín Torres-García",
			about: "painter, Uruguay",
			born: 1874,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Silvina Ocampo",
			about: "writer, Argentina",
			born: 1903,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Blanca Varela",
			about: "poet, Peru",
			born: 1926,
			when: "08-10",
			kind: "people"
		},
		{
			name: "Jorge Luis Borges",
			about: "writer, Argentina",
			born: 1899,
			when: "08-24",
			kind: "people"
		},
		{
			name: "Julio Cortázar",
			about: "writer, Argentina",
			born: 1914,
			when: "08-26",
			kind: "people"
		},
		{
			name: "Eduardo Galeano",
			about: "writer, Uruguay",
			born: 1940,
			when: "09-03",
			kind: "people"
		},
		{
			name: "Nicanor Parra",
			about: "poet, Chile",
			born: 1914,
			when: "09-05",
			kind: "people"
		},
		{
			name: "Mario Benedetti",
			about: "writer, Uruguay",
			born: 1920,
			when: "09-14",
			kind: "people"
		},
		{
			name: "Víctor Jara",
			about: "singer, Chile",
			born: 1932,
			when: "09-28",
			kind: "people"
		},
		{
			name: "Violeta Parra",
			about: "singer, Chile",
			born: 1917,
			when: "10-04",
			kind: "people"
		},
		{
			name: "Miguel Ángel Asturias",
			about: "novelist, Guatemala",
			born: 1899,
			when: "10-19",
			kind: "people"
		},
		{
			name: "Celia Cruz",
			about: "singer, Cuba",
			born: 1925,
			when: "10-21",
			kind: "people"
		},
		{
			name: "Delmira Agustini",
			about: "poet, Uruguay",
			born: 1886,
			when: "10-24",
			kind: "people"
		},
		{
			name: "Carlos Fuentes",
			about: "novelist, Mexico",
			born: 1928,
			when: "11-11",
			kind: "people"
		},
		{
			name: "Sor Juana Inés de la Cruz",
			about: "poet, philosopher, Mexico",
			born: 1648,
			when: "11-12",
			kind: "people"
		},
		{
			name: "José Asunción Silva",
			about: "poet, Colombia",
			born: 1865,
			when: "11-27",
			kind: "people"
		},
		{
			name: "Andrés Bello",
			about: "poet, scholar, Venezuela",
			born: 1781,
			when: "11-29",
			kind: "people"
		},
		{
			name: "Diego Rivera",
			about: "painter, Mexico",
			born: 1886,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Wifredo Lam",
			about: "painter, Cuba",
			born: 1902,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Dulce María Loynaz",
			about: "poet, Cuba",
			born: 1902,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Elena Garro",
			about: "writer, Mexico",
			born: 1916,
			when: "12-11",
			kind: "people"
		},
		{
			name: "Augusto Monterroso",
			about: "writer, Guatemala",
			born: 1921,
			when: "12-21",
			kind: "people"
		},
		{
			name: "Teresa Carreño",
			about: "pianist, Venezuela",
			born: 1853,
			when: "12-22",
			kind: "people"
		}
	]
};

// src/core/calendars/norwegian.ts
const NORWEGIAN = {
	id: "norwegian",
	label: "Norwegian",
	about: "Birthdays of Norwegian writers, painters, composers and thinkers: Henrik Ibsen, Edvard Munch, Sigrid Undset.",
	searchWord: "Norway",
	dates: [
		{
			name: "Peter Christen Asbjørnsen",
			about: "collector of folk tales",
			born: 1812,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Harriet Backer",
			about: "painter",
			born: 1845,
			when: "01-21",
			kind: "people"
		},
		{
			name: "Camilla Collett",
			about: "writer",
			born: 1813,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Arne Næss",
			about: "philosopher",
			born: 1912,
			when: "01-27",
			kind: "people"
		},
		{
			name: "Ole Bull",
			about: "violinist",
			born: 1810,
			when: "02-05",
			kind: "people"
		},
		{
			name: "Alexander Kielland",
			about: "novelist",
			born: 1849,
			when: "02-18",
			kind: "people"
		},
		{
			name: "J. C. Dahl",
			about: "painter",
			born: 1788,
			when: "02-24",
			kind: "people"
		},
		{
			name: "Henrik Ibsen",
			about: "playwright",
			born: 1828,
			when: "03-20",
			kind: "people"
		},
		{
			name: "Hannah Ryggen",
			about: "textile artist",
			born: 1894,
			when: "03-21",
			kind: "people"
		},
		{
			name: "Inger Hagerup",
			about: "poet",
			born: 1905,
			when: "04-12",
			kind: "people"
		},
		{
			name: "Jørgen Moe",
			about: "collector of folk tales",
			born: 1813,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Arnulf Øverland",
			about: "poet",
			born: 1889,
			when: "04-27",
			kind: "people"
		},
		{
			name: "Theodor Kittelsen",
			about: "painter",
			born: 1857,
			when: "04-27",
			kind: "people"
		},
		{
			name: "Sigrid Undset",
			about: "novelist",
			born: 1882,
			when: "05-20",
			kind: "people"
		},
		{
			name: "Edvard Grieg",
			about: "composer",
			born: 1843,
			when: "06-15",
			kind: "people"
		},
		{
			name: "Henrik Wergeland",
			about: "poet",
			born: 1808,
			when: "06-17",
			kind: "people"
		},
		{
			name: "Alf Prøysen",
			about: "writer, singer",
			born: 1914,
			when: "07-23",
			kind: "people"
		},
		{
			name: "Ivar Aasen",
			about: "linguist",
			born: 1813,
			when: "08-05",
			kind: "people"
		},
		{
			name: "Christian Krohg",
			about: "painter",
			born: 1852,
			when: "08-13",
			kind: "people"
		},
		{
			name: "Sverre Fehn",
			about: "architect",
			born: 1924,
			when: "08-14",
			kind: "people"
		},
		{
			name: "Olav H. Hauge",
			about: "poet",
			born: 1908,
			when: "08-18",
			kind: "people"
		},
		{
			name: "Tarjei Vesaas",
			about: "novelist",
			born: 1897,
			when: "08-20",
			kind: "people"
		},
		{
			name: "Amalie Skram",
			about: "novelist",
			born: 1846,
			when: "08-22",
			kind: "people"
		},
		{
			name: "Nikolai Astrup",
			about: "painter",
			born: 1880,
			when: "08-30",
			kind: "people"
		},
		{
			name: "Jens Bjørneboe",
			about: "novelist",
			born: 1920,
			when: "10-09",
			kind: "people"
		},
		{
			name: "Fridtjof Nansen",
			about: "explorer, humanitarian",
			born: 1861,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Jonas Lie",
			about: "novelist",
			born: 1833,
			when: "11-06",
			kind: "people"
		},
		{
			name: "Halldis Moren Vesaas",
			about: "poet",
			born: 1907,
			when: "11-18",
			kind: "people"
		},
		{
			name: "Harald Sohlberg",
			about: "painter",
			born: 1869,
			when: "11-29",
			kind: "people"
		},
		{
			name: "Agathe Backer Grøndahl",
			about: "pianist, composer",
			born: 1847,
			when: "12-01",
			kind: "people"
		},
		{
			name: "Bjørnstjerne Bjørnson",
			about: "writer",
			born: 1832,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Edvard Munch",
			about: "painter",
			born: 1863,
			when: "12-12",
			kind: "people"
		},
		{
			name: "Thorbjørn Egner",
			about: "children's writer",
			born: 1912,
			when: "12-12",
			kind: "people"
		},
		{
			name: "Peter Wessel Zapffe",
			about: "philosopher",
			born: 1899,
			when: "12-18",
			kind: "people"
		},
		{
			name: "Cora Sandel",
			about: "novelist",
			born: 1880,
			when: "12-20",
			kind: "people"
		}
	]
};

// src/core/calendars/persian.ts
const PERSIAN = {
	id: "persian",
	label: "Persian",
	about: "Persian festivals and commemoration days, in the Persian calendar: Nowruz, Yalda Night, and poets' and scientists' days. And birthdays of writers, artists and musicians: Forugh Farrokhzad, Abbas Kiarostami, Simin Daneshvar.",
	searchWord: "Persian",
	dates: [
		{
			name: "Nowruz",
			about: "Persian New Year",
			when: "fa:01-01",
			kind: "dayOff",
			search: "Nowruz"
		},
		{
			name: "Sizdah Bedar",
			about: "Nature Day",
			when: "fa:01-13",
			kind: "dayOff",
			search: "Sizdah Bedar"
		},
		{
			name: "Attar Day",
			about: "poet",
			when: "fa:01-25",
			kind: "people",
			search: "Attar of Nishapur"
		},
		{
			name: "Saadi Day",
			about: "poet",
			when: "fa:02-01",
			kind: "people",
			search: "Saadi Shirazi"
		},
		{
			name: "Sheikh Bahai Day",
			about: "scholar, architect",
			when: "fa:02-03",
			kind: "people",
			search: "Sheikh Baha'i"
		},
		{
			name: "Persian Gulf Day",
			when: "fa:02-10",
			kind: "flag",
			search: "Persian Gulf National Day"
		},
		{
			name: "Ferdowsi Day",
			about: "Shahnameh, Persian language",
			when: "fa:02-25",
			kind: "people",
			search: "Ferdowsi Shahnameh"
		},
		{
			name: "Khayyam Day",
			about: "poet, mathematician",
			when: "fa:02-28",
			kind: "people",
			search: "Omar Khayyam"
		},
		{
			name: "Mulla Sadra Day",
			about: "philosopher",
			when: "fa:03-01",
			kind: "people",
			search: "Mulla Sadra"
		},
		{
			name: "Mohtasham Kashani Day",
			about: "poet",
			when: "fa:03-26",
			kind: "people",
			search: "Mohtasham Kashani"
		},
		{
			name: "Saib Tabrizi Day",
			about: "poet",
			when: "fa:04-10",
			kind: "people",
			search: "Saib Tabrizi"
		},
		{
			name: "Tirgan",
			about: "water festival",
			when: "fa:04-13",
			kind: "tradition",
			search: "Tirgan festival"
		},
		{
			name: "Khwarizmi Day",
			about: "mathematician",
			when: "fa:04-22",
			kind: "people",
			search: "Muhammad ibn Musa al-Khwarizmi"
		},
		{
			name: "Suhrawardi Day",
			about: "philosopher",
			when: "fa:05-08",
			kind: "people",
			search: "Shahab al-Din Suhrawardi"
		},
		{
			name: "Avicenna Day",
			about: "physician",
			when: "fa:06-01",
			kind: "people",
			search: "Avicenna Ibn Sina"
		},
		{
			name: "Razi Day",
			about: "physician, chemist",
			when: "fa:06-05",
			kind: "people",
			search: "Abu Bakr al-Razi"
		},
		{
			name: "Biruni Day",
			about: "scientist",
			when: "fa:06-13",
			kind: "people",
			search: "Al-Biruni"
		},
		{
			name: "Shahriar Day",
			about: "poet",
			when: "fa:06-27",
			kind: "people",
			search: "Shahriar poet"
		},
		{
			name: "Shams Tabrizi Day",
			about: "mystic",
			when: "fa:07-07",
			kind: "people",
			search: "Shams Tabrizi"
		},
		{
			name: "Rumi Day",
			about: "poet",
			when: "fa:07-08",
			kind: "people",
			search: "Rumi Molana"
		},
		{
			name: "Mehregan",
			about: "autumn festival",
			when: "fa:07-16",
			kind: "tradition",
			search: "Mehregan festival"
		},
		{
			name: "Hafez Day",
			about: "poet",
			when: "fa:07-20",
			kind: "people",
			search: "Hafez Shirazi"
		},
		{
			name: "Beyhaqi Day",
			about: "historian",
			when: "fa:08-01",
			kind: "people",
			search: "Abolfazl Beyhaqi"
		},
		{
			name: "Cyrus the Great Day",
			when: "fa:08-07",
			kind: "people",
			search: "Cyrus the Great Day"
		},
		{
			name: "Farabi Day",
			about: "philosopher",
			when: "fa:08-30",
			kind: "people",
			search: "Al-Farabi"
		},
		{
			name: "Yalda Night",
			about: "longest night",
			when: "fa:09-30",
			kind: "tradition",
			search: "Yalda Night"
		},
		{
			name: "Rudaki Day",
			about: "poet",
			when: "fa:10-04",
			kind: "people",
			search: "Rudaki"
		},
		{
			name: "Khwaju Kermani Day",
			about: "poet",
			when: "fa:10-17",
			kind: "people",
			search: "Khwaju Kermani"
		},
		{
			name: "Khaqani Day",
			about: "poet",
			when: "fa:11-01",
			kind: "people",
			search: "Khaqani"
		},
		{
			name: "Safi al-Din Urmavi Day",
			about: "musician",
			when: "fa:11-06",
			kind: "people",
			search: "Safi al-Din al-Urmawi"
		},
		{
			name: "Sadeh",
			about: "fire festival",
			when: "fa:11-10",
			kind: "tradition",
			search: "Sadeh festival"
		},
		{
			name: "Sepandarmazgan",
			about: "Persian day of love",
			when: "fa:11-29",
			kind: "tradition",
			search: "Sepandarmazgan"
		},
		{
			name: "Nasir al-Din Tusi Day",
			about: "scientist",
			when: "fa:12-05",
			kind: "people",
			search: "Nasir al-Din al-Tusi"
		},
		{
			name: "Hadi Sabzavari Day",
			about: "philosopher",
			when: "fa:12-08",
			kind: "people",
			search: "Hadi Sabzavari"
		},
		{
			name: "Nezami Day",
			about: "poet",
			when: "fa:12-21",
			kind: "people",
			search: "Nizami Ganjavi"
		},
		{
			name: "Parvin E'tesami Day",
			about: "poet",
			when: "fa:12-25",
			kind: "people",
			search: "Parvin E'tesami"
		},
		{
			name: "Chaharshanbe Suri",
			about: "fire festival, Tuesday evening",
			when: "chaharshanbe-suri",
			kind: "tradition",
			search: "Chaharshanbe Suri"
		},
		{
			name: "Khosrow Shakibai",
			about: "actor",
			born: 1944,
			when: "fa:01-07",
			kind: "people"
		},
		{
			name: "Ehsan Yarshater",
			about: "scholar, Encyclopaedia Iranica",
			born: 1920,
			when: "fa:01-14",
			kind: "people"
		},
		{
			name: "Nader Ebrahimi",
			about: "writer",
			born: 1936,
			when: "fa:01-14",
			kind: "people"
		},
		{
			name: "Hayedeh",
			about: "singer",
			born: 1942,
			when: "fa:01-21",
			kind: "people"
		},
		{
			name: "Mohammad-Ali Keshavarz",
			about: "actor",
			born: 1930,
			when: "fa:01-26",
			kind: "people"
		},
		{
			name: "Simin Daneshvar",
			about: "novelist",
			born: 1921,
			when: "fa:02-08",
			kind: "people"
		},
		{
			name: "Mohammad Moin",
			about: "scholar, dictionary",
			born: 1918,
			when: "fa:02-09",
			kind: "people"
		},
		{
			name: "Rahi Moayeri",
			about: "poet",
			born: 1909,
			when: "fa:02-10",
			kind: "people"
		},
		{
			name: "Maryam Mirzakhani",
			about: "mathematician",
			born: 1977,
			when: "fa:02-22",
			kind: "people"
		},
		{
			name: "Jalil Shahnaz",
			about: "tar player",
			born: 1921,
			when: "fa:03-01",
			kind: "people"
		},
		{
			name: "Behjat Sadr",
			about: "painter",
			born: 1924,
			when: "fa:03-08",
			kind: "people"
		},
		{
			name: "Ezzatollah Entezami",
			about: "actor",
			born: 1924,
			when: "fa:03-31",
			kind: "people"
		},
		{
			name: "Abbas Kiarostami",
			about: "film director",
			born: 1940,
			when: "fa:04-01",
			kind: "people"
		},
		{
			name: "Maziar",
			about: "singer",
			born: 1952,
			when: "fa:04-01",
			kind: "people"
		},
		{
			name: "Sohrab Shahid-Saless",
			about: "film director",
			born: 1944,
			when: "fa:04-07",
			kind: "people"
		},
		{
			name: "Homayoun Khorram",
			about: "violinist",
			born: 1930,
			when: "fa:04-09",
			kind: "people"
		},
		{
			name: "Simin Behbahani",
			about: "poet",
			born: 1927,
			when: "fa:04-28",
			kind: "people"
		},
		{
			name: "Mohammad Ghazi",
			about: "translator",
			born: 1913,
			when: "fa:05-12",
			kind: "people"
		},
		{
			name: "Najaf Daryabandari",
			about: "translator",
			born: 1929,
			when: "fa:06-01",
			kind: "people"
		},
		{
			name: "Iran Darroudi",
			about: "painter",
			born: 1936,
			when: "fa:06-11",
			kind: "people"
		},
		{
			name: "Fereydoun Moshiri",
			about: "poet",
			born: 1926,
			when: "fa:06-30",
			kind: "people"
		},
		{
			name: "Parviz Yahaghi",
			about: "violinist",
			born: 1935,
			when: "fa:06-31",
			kind: "people"
		},
		{
			name: "Mohammad-Reza Shajarian",
			about: "singer",
			born: 1940,
			when: "fa:07-01",
			kind: "people"
		},
		{
			name: "Manouchehr Atashi",
			about: "poet",
			born: 1931,
			when: "fa:07-02",
			kind: "people"
		},
		{
			name: "Hassan Kassai",
			about: "ney player",
			born: 1928,
			when: "fa:07-03",
			kind: "people"
		},
		{
			name: "Ali-Naqi Vaziri",
			about: "composer",
			born: 1886,
			when: "fa:07-09",
			kind: "people"
		},
		{
			name: "Mehrdad Bahar",
			about: "mythologist",
			born: 1929,
			when: "fa:07-10",
			kind: "people"
		},
		{
			name: "Fereydoun Farrokhzad",
			about: "showman, poet",
			born: 1938,
			when: "fa:07-15",
			kind: "people"
		},
		{
			name: "Sohrab Sepehri",
			about: "poet, painter",
			born: 1928,
			when: "fa:07-15",
			kind: "people"
		},
		{
			name: "Ebrahim Golestan",
			about: "writer, film director",
			born: 1922,
			when: "fa:07-26",
			kind: "people"
		},
		{
			name: "Nima Yushij",
			about: "poet",
			born: 1897,
			when: "fa:08-21",
			kind: "people"
		},
		{
			name: "Mahasti",
			about: "singer",
			born: 1946,
			when: "fa:08-25",
			kind: "people"
		},
		{
			name: "Jamshid Mashayekhi",
			about: "actor",
			born: 1934,
			when: "fa:09-06",
			kind: "people"
		},
		{
			name: "Dariush Mehrjui",
			about: "film director",
			born: 1939,
			when: "fa:09-17",
			kind: "people"
		},
		{
			name: "Mohammad-Taqi Bahar",
			about: "poet",
			born: 1886,
			when: "fa:09-18",
			kind: "people"
		},
		{
			name: "Mirzadeh Eshghi",
			about: "poet",
			born: 1894,
			when: "fa:09-20",
			kind: "people"
		},
		{
			name: "Ahmad Shamlou",
			about: "poet",
			born: 1925,
			when: "fa:09-21",
			kind: "people"
		},
		{
			name: "Javad Tabatabai",
			about: "philosopher",
			born: 1945,
			when: "fa:09-23",
			kind: "people"
		},
		{
			name: "Bahram Beyzai",
			about: "film director, playwright",
			born: 1938,
			when: "fa:10-05",
			kind: "people"
		},
		{
			name: "Forugh Farrokhzad",
			about: "poet",
			born: 1934,
			when: "fa:10-08",
			kind: "people"
		},
		{
			name: "Mohammad-Reza Lotfi",
			about: "tar player",
			born: 1947,
			when: "fa:10-17",
			kind: "people"
		},
		{
			name: "Mohammad-Ali Jamalzadeh",
			about: "writer",
			born: 1892,
			when: "fa:10-23",
			kind: "people"
		},
		{
			name: "Gholam-Hossein Saedi",
			about: "writer",
			born: 1936,
			when: "fa:10-24",
			kind: "people"
		},
		{
			name: "Farhad Mehrad",
			about: "singer",
			born: 1944,
			when: "fa:10-29",
			kind: "people"
		},
		{
			name: "Khosrow Sinai",
			about: "film director",
			born: 1941,
			when: "fa:10-29",
			kind: "people"
		},
		{
			name: "Dariush Shayegan",
			about: "philosopher",
			born: 1935,
			when: "fa:11-04",
			kind: "people"
		},
		{
			name: "Parviz Fannizadeh",
			about: "actor",
			born: 1938,
			when: "fa:11-07",
			kind: "people"
		},
		{
			name: "Ebrahim Pourdavoud",
			about: "scholar of the Avesta",
			born: 1886,
			when: "fa:11-20",
			kind: "people"
		},
		{
			name: "Faramarz Payvar",
			about: "santur player",
			born: 1933,
			when: "fa:11-21",
			kind: "people"
		},
		{
			name: "Sadegh Hedayat",
			about: "writer",
			born: 1903,
			when: "fa:11-28",
			kind: "people"
		},
		{
			name: "Esmail Fassih",
			about: "novelist",
			born: 1935,
			when: "fa:12-02",
			kind: "people"
		},
		{
			name: "Hushang Ebtehaj",
			about: "poet",
			born: 1928,
			when: "fa:12-06",
			kind: "people"
		},
		{
			name: "Bahman Mohassess",
			about: "painter",
			born: 1931,
			when: "fa:12-10",
			kind: "people"
		},
		{
			name: "Mehdi Akhavan-Sales",
			about: "poet",
			born: 1929,
			when: "fa:12-10",
			kind: "people"
		},
		{
			name: "Houshang Golshiri",
			about: "novelist",
			born: 1938,
			when: "fa:12-25",
			kind: "people"
		}
	]
};

// src/core/calendars/polish.ts
const POLISH = {
	id: "polish",
	label: "Polish",
	about: "Birthdays of Polish poets, composers, film makers and artists: Wisława Szymborska, Fryderyk Chopin, Stanisław Lem.",
	searchWord: "Poland",
	dates: [
		{
			name: "Stanisław Wyspiański",
			about: "playwright, painter",
			born: 1869,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Witold Lutosławski",
			about: "composer",
			born: 1913,
			when: "01-25",
			kind: "people"
		},
		{
			name: "Grażyna Bacewicz",
			about: "composer",
			born: 1909,
			when: "02-05",
			kind: "people"
		},
		{
			name: "Mikołaj Kopernik",
			about: "astronomer, known as Copernicus",
			born: 1473,
			when: "02-19",
			kind: "people"
		},
		{
			name: "Zdzisław Beksiński",
			about: "painter",
			born: 1929,
			when: "02-24",
			kind: "people"
		},
		{
			name: "Fryderyk Chopin",
			about: "composer",
			born: 1810,
			when: "03-01",
			kind: "people"
		},
		{
			name: "Ryszard Kapuściński",
			about: "journalist, writer",
			born: 1932,
			when: "03-04",
			kind: "people"
		},
		{
			name: "Andrzej Wajda",
			about: "film director",
			born: 1926,
			when: "03-06",
			kind: "people"
		},
		{
			name: "Tadeusz Kantor",
			about: "theatre director",
			born: 1915,
			when: "04-06",
			kind: "people"
		},
		{
			name: "Olga Boznańska",
			about: "painter",
			born: 1865,
			when: "04-15",
			kind: "people"
		},
		{
			name: "Krzysztof Komeda",
			about: "jazz composer",
			born: 1931,
			when: "04-27",
			kind: "people"
		},
		{
			name: "Henryk Sienkiewicz",
			about: "novelist",
			born: 1846,
			when: "05-05",
			kind: "people"
		},
		{
			name: "Władysław Reymont",
			about: "novelist",
			born: 1867,
			when: "05-07",
			kind: "people"
		},
		{
			name: "Maria Konopnicka",
			about: "poet",
			born: 1842,
			when: "05-23",
			kind: "people"
		},
		{
			name: "Eliza Orzeszkowa",
			about: "novelist",
			born: 1841,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Magdalena Abakanowicz",
			about: "sculptor",
			born: 1930,
			when: "06-20",
			kind: "people"
		},
		{
			name: "Jan Matejko",
			about: "painter",
			born: 1838,
			when: "06-24",
			kind: "people"
		},
		{
			name: "Krzysztof Kieślowski",
			about: "film director",
			born: 1941,
			when: "06-27",
			kind: "people"
		},
		{
			name: "Czesław Miłosz",
			about: "poet",
			born: 1911,
			when: "06-30",
			kind: "people"
		},
		{
			name: "Wisława Szymborska",
			about: "poet",
			born: 1923,
			when: "07-02",
			kind: "people"
		},
		{
			name: "Bruno Schulz",
			about: "writer",
			born: 1892,
			when: "07-12",
			kind: "people"
		},
		{
			name: "Jacek Malczewski",
			about: "painter",
			born: 1854,
			when: "07-15",
			kind: "people"
		},
		{
			name: "Janusz Korczak",
			about: "educator, writer",
			born: 1878,
			when: "07-22",
			kind: "people"
		},
		{
			name: "Witold Gombrowicz",
			about: "writer",
			born: 1904,
			when: "08-04",
			kind: "people"
		},
		{
			name: "Juliusz Słowacki",
			about: "poet",
			born: 1809,
			when: "09-04",
			kind: "people"
		},
		{
			name: "Stanisław Lem",
			about: "writer",
			born: 1921,
			when: "09-12",
			kind: "people"
		},
		{
			name: "Julian Tuwim",
			about: "poet",
			born: 1894,
			when: "09-13",
			kind: "people"
		},
		{
			name: "Cyprian Norwid",
			about: "poet",
			born: 1821,
			when: "09-24",
			kind: "people"
		},
		{
			name: "Karol Szymanowski",
			about: "composer",
			born: 1882,
			when: "10-03",
			kind: "people"
		},
		{
			name: "Tadeusz Różewicz",
			about: "poet",
			born: 1921,
			when: "10-09",
			kind: "people"
		},
		{
			name: "Leszek Kołakowski",
			about: "philosopher",
			born: 1927,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Zbigniew Herbert",
			about: "poet",
			born: 1924,
			when: "10-29",
			kind: "people"
		},
		{
			name: "Maria Skłodowska-Curie",
			about: "physicist, chemist",
			born: 1867,
			when: "11-07",
			kind: "people"
		},
		{
			name: "Krzysztof Penderecki",
			about: "composer",
			born: 1933,
			when: "11-23",
			kind: "people"
		},
		{
			name: "Joseph Conrad",
			about: "novelist",
			born: 1857,
			when: "12-03",
			kind: "people"
		},
		{
			name: "Henryk Mikołaj Górecki",
			about: "composer",
			born: 1933,
			when: "12-06",
			kind: "people"
		},
		{
			name: "Adam Mickiewicz",
			about: "poet",
			born: 1798,
			when: "12-24",
			kind: "people"
		}
	]
};

// src/core/calendars/portuguese.ts
const PORTUGUESE = {
	id: "portuguese",
	label: "Portuguese",
	about: "Birthdays of Portuguese poets, novelists, painters and musicians: Fernando Pessoa, Amália Rodrigues, José Saramago. And the day of the language.",
	searchWord: "Portugal",
	dates: [
		{
			name: "Dia Mundial da Língua Portuguesa",
			about: "Portuguese language day",
			when: "05-05",
			kind: "culture"
		},
		{
			name: "Eugénio de Andrade",
			about: "poet",
			born: 1923,
			when: "01-19",
			kind: "people"
		},
		{
			name: "Paula Rego",
			about: "painter",
			born: 1935,
			when: "01-26",
			kind: "people"
		},
		{
			name: "Vergílio Ferreira",
			about: "novelist",
			born: 1916,
			when: "01-28",
			kind: "people"
		},
		{
			name: "Almeida Garrett",
			about: "poet, playwright",
			born: 1799,
			when: "02-04",
			kind: "people"
		},
		{
			name: "António Vieira",
			about: "writer",
			born: 1608,
			when: "02-06",
			kind: "people"
		},
		{
			name: "Agostinho da Silva",
			about: "philosopher",
			born: 1906,
			when: "02-13",
			kind: "people"
		},
		{
			name: "Carlos Paredes",
			about: "guitarist",
			born: 1925,
			when: "02-16",
			kind: "people"
		},
		{
			name: "Cesário Verde",
			about: "poet",
			born: 1855,
			when: "02-25",
			kind: "people"
		},
		{
			name: "Camilo Castelo Branco",
			about: "novelist",
			born: 1825,
			when: "03-16",
			kind: "people"
		},
		{
			name: "Rafael Bordalo Pinheiro",
			about: "artist, ceramist",
			born: 1846,
			when: "03-21",
			kind: "people"
		},
		{
			name: "Mário de Sá-Carneiro",
			about: "poet",
			born: 1890,
			when: "05-19",
			kind: "people"
		},
		{
			name: "Maria Teresa Horta",
			about: "poet",
			born: 1937,
			when: "05-20",
			kind: "people"
		},
		{
			name: "Eduardo Lourenço",
			about: "philosopher",
			born: 1923,
			when: "05-23",
			kind: "people"
		},
		{
			name: "Fernando Pessoa",
			about: "poet",
			born: 1888,
			when: "06-13",
			kind: "people"
		},
		{
			name: "Maria Helena Vieira da Silva",
			about: "painter",
			born: 1908,
			when: "06-13",
			kind: "people"
		},
		{
			name: "Maria Velho da Costa",
			about: "novelist",
			born: 1938,
			when: "06-26",
			kind: "people"
		},
		{
			name: "Guilhermina Suggia",
			about: "cellist",
			born: 1885,
			when: "06-27",
			kind: "people"
		},
		{
			name: "Amália Rodrigues",
			about: "fado singer",
			born: 1920,
			when: "07-23",
			kind: "people"
		},
		{
			name: "José Afonso",
			about: "singer",
			born: 1929,
			when: "08-02",
			kind: "people"
		},
		{
			name: "Miguel Torga",
			about: "poet",
			born: 1907,
			when: "08-12",
			kind: "people"
		},
		{
			name: "Fernando Távora",
			about: "architect",
			born: 1923,
			when: "08-25",
			kind: "people"
		},
		{
			name: "António Lobo Antunes",
			about: "novelist",
			born: 1942,
			when: "09-01",
			kind: "people"
		},
		{
			name: "Natália Correia",
			about: "poet",
			born: 1923,
			when: "09-13",
			kind: "people"
		},
		{
			name: "Bocage",
			about: "poet",
			born: 1765,
			when: "09-15",
			kind: "people"
		},
		{
			name: "José Cardoso Pires",
			about: "novelist",
			born: 1925,
			when: "10-02",
			kind: "people"
		},
		{
			name: "Maria Lamas",
			about: "writer",
			born: 1893,
			when: "10-06",
			kind: "people"
		},
		{
			name: "Agustina Bessa-Luís",
			about: "novelist",
			born: 1922,
			when: "10-15",
			kind: "people"
		},
		{
			name: "Sophia de Mello Breyner Andresen",
			about: "poet",
			born: 1919,
			when: "11-06",
			kind: "people"
		},
		{
			name: "Amadeo de Souza Cardoso",
			about: "painter",
			born: 1887,
			when: "11-14",
			kind: "people"
		},
		{
			name: "José Saramago",
			about: "novelist",
			born: 1922,
			when: "11-16",
			kind: "people"
		},
		{
			name: "Herberto Hélder",
			about: "poet",
			born: 1930,
			when: "11-23",
			kind: "people"
		},
		{
			name: "Eça de Queirós",
			about: "novelist",
			born: 1845,
			when: "11-25",
			kind: "people"
		},
		{
			name: "Florbela Espanca",
			about: "poet",
			born: 1894,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Manoel de Oliveira",
			about: "film director",
			born: 1908,
			when: "12-11",
			kind: "people"
		},
		{
			name: "Fernando Lopes-Graça",
			about: "composer",
			born: 1906,
			when: "12-17",
			kind: "people"
		}
	]
};

// src/core/calendars/romanian.ts
const ROMANIAN = {
	id: "romanian",
	label: "Romanian",
	about: "Birthdays of Romanian poets, composers, artists and playwrights: Mihai Eminescu, Constantin Brâncuși, George Enescu. And Culture Day, Dragobete and Mărțișor.",
	searchWord: "Romania",
	dates: [
		{
			name: "Ziua Culturii Naționale",
			about: "day of Romanian culture",
			when: "01-15",
			kind: "culture"
		},
		{
			name: "Dragobete",
			about: "day of love and spring",
			when: "02-24",
			kind: "tradition"
		},
		{
			name: "Mărțișor",
			about: "first day of spring",
			when: "03-01",
			kind: "tradition"
		},
		{
			name: "Clara Haskil",
			about: "pianist",
			born: 1895,
			when: "01-07",
			kind: "people"
		},
		{
			name: "Mihai Eminescu",
			about: "poet",
			born: 1850,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Ștefan Luchian",
			about: "painter",
			born: 1868,
			when: "02-01",
			kind: "people"
		},
		{
			name: "Ion Luca Caragiale",
			about: "playwright",
			born: 1852,
			when: "02-13",
			kind: "people"
		},
		{
			name: "Constantin Brâncuși",
			about: "sculptor",
			born: 1876,
			when: "02-19",
			kind: "people"
		},
		{
			name: "Marin Sorescu",
			about: "poet",
			born: 1936,
			when: "02-29",
			kind: "people"
		},
		{
			name: "Theodor Aman",
			about: "painter",
			born: 1831,
			when: "03-20",
			kind: "people"
		},
		{
			name: "Nichita Stănescu",
			about: "poet",
			born: 1933,
			when: "03-31",
			kind: "people"
		},
		{
			name: "Dinu Lipatti",
			about: "pianist",
			born: 1917,
			when: "04-01",
			kind: "people"
		},
		{
			name: "Magda Isanos",
			about: "poet",
			born: 1916,
			when: "04-17",
			kind: "people"
		},
		{
			name: "Tristan Tzara",
			about: "poet, Dada",
			born: 1896,
			when: "04-28",
			kind: "people"
		},
		{
			name: "Lucian Blaga",
			about: "poet, philosopher",
			born: 1895,
			when: "05-09",
			kind: "people"
		},
		{
			name: "Nicolae Grigorescu",
			about: "painter",
			born: 1838,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Matei Călinescu",
			about: "literary critic",
			born: 1934,
			when: "06-15",
			kind: "people"
		},
		{
			name: "Victor Brauner",
			about: "painter",
			born: 1903,
			when: "06-15",
			kind: "people"
		},
		{
			name: "Sergiu Celibidache",
			about: "conductor",
			born: 1912,
			when: "07-11",
			kind: "people"
		},
		{
			name: "Gellu Naum",
			about: "poet",
			born: 1915,
			when: "08-01",
			kind: "people"
		},
		{
			name: "Panait Istrati",
			about: "novelist",
			born: 1884,
			when: "08-10",
			kind: "people"
		},
		{
			name: "George Enescu",
			about: "composer",
			born: 1881,
			when: "08-19",
			kind: "people"
		},
		{
			name: "Max Blecher",
			about: "writer",
			born: 1909,
			when: "09-08",
			kind: "people"
		},
		{
			name: "George Bacovia",
			about: "poet",
			born: 1881,
			when: "09-17",
			kind: "people"
		},
		{
			name: "Maria Tănase",
			about: "singer",
			born: 1913,
			when: "09-25",
			kind: "people"
		},
		{
			name: "Ciprian Porumbescu",
			about: "composer",
			born: 1853,
			when: "10-14",
			kind: "people"
		},
		{
			name: "Mihail Sebastian",
			about: "playwright, novelist",
			born: 1907,
			when: "10-18",
			kind: "people"
		},
		{
			name: "Paul Celan",
			about: "poet",
			born: 1920,
			when: "11-23",
			kind: "people"
		},
		{
			name: "Eugen Ionescu",
			about: "playwright, known as Ionesco",
			born: 1909,
			when: "11-26",
			kind: "people"
		},
		{
			name: "Hortensia Papadat-Bengescu",
			about: "novelist",
			born: 1876,
			when: "12-08",
			kind: "people"
		}
	]
};

// src/core/calendars/russian.ts
const RUSSIAN = {
	id: "russian",
	label: "Russian",
	about: "Birthdays of Russian writers, composers, painters and film makers: Leo Tolstoy, Anna Akhmatova, Andrei Tarkovsky.",
	searchWord: "Russia",
	dates: [
		{
			name: "Osip Mandelstam",
			about: "poet",
			born: 1891,
			when: "01-14",
			kind: "people"
		},
		{
			name: "Konstantin Stanislavski",
			about: "theatre director",
			born: 1863,
			when: "01-17",
			kind: "people"
		},
		{
			name: "Vladimir Vysotsky",
			about: "singer, poet",
			born: 1938,
			when: "01-25",
			kind: "people"
		},
		{
			name: "Anton Chekhov",
			about: "writer",
			born: 1860,
			when: "01-29",
			kind: "people"
		},
		{
			name: "Boris Pasternak",
			about: "poet, novelist",
			born: 1890,
			when: "02-10",
			kind: "people"
		},
		{
			name: "Anna Pavlova",
			about: "dancer",
			born: 1881,
			when: "02-12",
			kind: "people"
		},
		{
			name: "Vaslav Nijinsky",
			about: "dancer",
			born: 1889,
			when: "03-12",
			kind: "people"
		},
		{
			name: "Nikolai Berdyaev",
			about: "philosopher",
			born: 1874,
			when: "03-18",
			kind: "people"
		},
		{
			name: "Nikolai Rimsky-Korsakov",
			about: "composer",
			born: 1844,
			when: "03-18",
			kind: "people"
		},
		{
			name: "Modest Mussorgsky",
			about: "composer",
			born: 1839,
			when: "03-21",
			kind: "people"
		},
		{
			name: "Sergei Rachmaninoff",
			about: "composer",
			born: 1873,
			when: "04-01",
			kind: "people"
		},
		{
			name: "Andrei Tarkovsky",
			about: "film director",
			born: 1932,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Alexander Herzen",
			about: "writer",
			born: 1812,
			when: "04-06",
			kind: "people"
		},
		{
			name: "Bella Akhmadulina",
			about: "poet",
			born: 1937,
			when: "04-10",
			kind: "people"
		},
		{
			name: "Vladimir Nabokov",
			about: "novelist",
			born: 1899,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Pyotr Ilyich Tchaikovsky",
			about: "composer",
			born: 1840,
			when: "05-07",
			kind: "people"
		},
		{
			name: "Bulat Okudzhava",
			about: "singer, poet",
			born: 1924,
			when: "05-09",
			kind: "people"
		},
		{
			name: "Mikhail Bulgakov",
			about: "writer",
			born: 1891,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Joseph Brodsky",
			about: "poet",
			born: 1940,
			when: "05-24",
			kind: "people"
		},
		{
			name: "Alexander Pushkin",
			about: "poet",
			born: 1799,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Igor Stravinsky",
			about: "composer",
			born: 1882,
			when: "06-17",
			kind: "people"
		},
		{
			name: "Varlam Shalamov",
			about: "writer",
			born: 1907,
			when: "06-18",
			kind: "people"
		},
		{
			name: "Anna Akhmatova",
			about: "poet",
			born: 1889,
			when: "06-23",
			kind: "people"
		},
		{
			name: "Natalia Goncharova",
			about: "painter",
			born: 1881,
			when: "07-03",
			kind: "people"
		},
		{
			name: "Marc Chagall",
			about: "painter",
			born: 1887,
			when: "07-06",
			kind: "people"
		},
		{
			name: "Andrei Platonov",
			about: "writer",
			born: 1899,
			when: "08-28",
			kind: "people"
		},
		{
			name: "Leo Tolstoy",
			about: "novelist",
			born: 1828,
			when: "09-09",
			kind: "people"
		},
		{
			name: "Dmitri Shostakovich",
			about: "composer",
			born: 1906,
			when: "09-25",
			kind: "people"
		},
		{
			name: "Marina Tsvetaeva",
			about: "poet",
			born: 1892,
			when: "10-08",
			kind: "people"
		},
		{
			name: "Mikhail Lermontov",
			about: "poet",
			born: 1814,
			when: "10-15",
			kind: "people"
		},
		{
			name: "Ivan Bunin",
			about: "writer",
			born: 1870,
			when: "10-22",
			kind: "people"
		},
		{
			name: "Sofia Gubaidulina",
			about: "composer",
			born: 1931,
			when: "10-24",
			kind: "people"
		},
		{
			name: "Ivan Turgenev",
			about: "novelist",
			born: 1818,
			when: "11-09",
			kind: "people"
		},
		{
			name: "Fyodor Dostoevsky",
			about: "novelist",
			born: 1821,
			when: "11-11",
			kind: "people"
		},
		{
			name: "Mikhail Bakhtin",
			about: "philosopher",
			born: 1895,
			when: "11-17",
			kind: "people"
		},
		{
			name: "Alexander Blok",
			about: "poet",
			born: 1880,
			when: "11-28",
			kind: "people"
		},
		{
			name: "Zinaida Serebriakova",
			about: "painter",
			born: 1884,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Vasily Grossman",
			about: "novelist",
			born: 1905,
			when: "12-12",
			kind: "people"
		},
		{
			name: "Wassily Kandinsky",
			about: "painter",
			born: 1866,
			when: "12-16",
			kind: "people"
		},
		{
			name: "Daniil Kharms",
			about: "writer",
			born: 1905,
			when: "12-30",
			kind: "people"
		}
	]
};

// src/core/calendars/spanish.ts
const SPANISH = {
	id: "spanish",
	label: "Spanish",
	about: "Birthdays of Spanish writers, painters, composers and philosophers: Miguel de Cervantes, Joan Miró, María Zambrano. And Sant Jordi, the day of books and roses.",
	searchWord: "Spain",
	dates: [
		{
			name: "Sant Jordi",
			about: "books and roses in Catalonia",
			when: "04-23",
			kind: "culture",
			search: "Diada de Sant Jordi"
		},
		{
			name: "Maruja Mallo",
			about: "painter",
			born: 1902,
			when: "01-05",
			kind: "people"
		},
		{
			name: "Eduardo Chillida",
			about: "sculptor",
			born: 1924,
			when: "01-10",
			kind: "people"
		},
		{
			name: "Calderón de la Barca",
			about: "playwright",
			born: 1600,
			when: "01-17",
			kind: "people"
		},
		{
			name: "Concepción Arenal",
			about: "writer",
			born: 1820,
			when: "01-31",
			kind: "people"
		},
		{
			name: "Clara Campoamor",
			about: "lawyer, writer",
			born: 1888,
			when: "02-12",
			kind: "people"
		},
		{
			name: "Gustavo Adolfo Bécquer",
			about: "poet",
			born: 1836,
			when: "02-17",
			kind: "people"
		},
		{
			name: "Luis Buñuel",
			about: "film director",
			born: 1900,
			when: "02-22",
			kind: "people"
		},
		{
			name: "Rosalía de Castro",
			about: "poet",
			born: 1837,
			when: "02-23",
			kind: "people"
		},
		{
			name: "Joaquín Sorolla",
			about: "painter",
			born: 1863,
			when: "02-27",
			kind: "people"
		},
		{
			name: "Juan Gris",
			about: "painter",
			born: 1887,
			when: "03-23",
			kind: "people"
		},
		{
			name: "Teresa de Ávila",
			about: "writer, mystic",
			born: 1515,
			when: "03-28",
			kind: "people"
		},
		{
			name: "Francisco Goya",
			about: "painter",
			born: 1746,
			when: "03-30",
			kind: "people"
		},
		{
			name: "Joan Miró",
			about: "painter",
			born: 1893,
			when: "04-20",
			kind: "people"
		},
		{
			name: "María Zambrano",
			about: "philosopher",
			born: 1904,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Leopoldo Alas",
			about: "novelist, known as Clarín",
			born: 1852,
			when: "04-25",
			kind: "people"
		},
		{
			name: "Almudena Grandes",
			about: "novelist",
			born: 1960,
			when: "05-07",
			kind: "people"
		},
		{
			name: "José Ortega y Gasset",
			about: "philosopher",
			born: 1883,
			when: "05-09",
			kind: "people"
		},
		{
			name: "Benito Pérez Galdós",
			about: "novelist",
			born: 1843,
			when: "05-10",
			kind: "people"
		},
		{
			name: "Isaac Albéniz",
			about: "composer",
			born: 1860,
			when: "05-29",
			kind: "people"
		},
		{
			name: "Federico García Lorca",
			about: "poet, playwright",
			born: 1898,
			when: "06-05",
			kind: "people"
		},
		{
			name: "Diego Velázquez",
			about: "painter",
			born: 1599,
			when: "06-06",
			kind: "people"
		},
		{
			name: "Luis García Berlanga",
			about: "film director",
			born: 1921,
			when: "06-12",
			kind: "people"
		},
		{
			name: "Antoni Gaudí",
			about: "architect",
			born: 1852,
			when: "06-25",
			kind: "people"
		},
		{
			name: "Salvador Espriu",
			about: "poet",
			born: 1913,
			when: "07-10",
			kind: "people"
		},
		{
			name: "Luis de Góngora",
			about: "poet",
			born: 1561,
			when: "07-11",
			kind: "people"
		},
		{
			name: "Ana María Matute",
			about: "novelist",
			born: 1925,
			when: "07-26",
			kind: "people"
		},
		{
			name: "Antonio Machado",
			about: "poet",
			born: 1875,
			when: "07-26",
			kind: "people"
		},
		{
			name: "Enrique Granados",
			about: "composer",
			born: 1867,
			when: "07-27",
			kind: "people"
		},
		{
			name: "Gloria Fuertes",
			about: "poet",
			born: 1917,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Carmen Laforet",
			about: "novelist",
			born: 1921,
			when: "09-06",
			kind: "people"
		},
		{
			name: "Emilia Pardo Bazán",
			about: "novelist",
			born: 1851,
			when: "09-16",
			kind: "people"
		},
		{
			name: "Miguel de Cervantes",
			about: "novelist",
			born: 1547,
			when: "09-29",
			kind: "people"
		},
		{
			name: "Miguel de Unamuno",
			about: "writer, philosopher",
			born: 1864,
			when: "09-29",
			kind: "people"
		},
		{
			name: "Mercè Rodoreda",
			about: "novelist",
			born: 1908,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Miguel Delibes",
			about: "novelist",
			born: 1920,
			when: "10-17",
			kind: "people"
		},
		{
			name: "Pablo Picasso",
			about: "painter",
			born: 1881,
			when: "10-25",
			kind: "people"
		},
		{
			name: "Miguel Hernández",
			about: "poet",
			born: 1910,
			when: "10-30",
			kind: "people"
		},
		{
			name: "Manuel de Falla",
			about: "composer",
			born: 1876,
			when: "11-23",
			kind: "people"
		},
		{
			name: "Lope de Vega",
			about: "playwright",
			born: 1562,
			when: "11-25",
			kind: "people"
		},
		{
			name: "Carmen Martín Gaite",
			about: "novelist",
			born: 1925,
			when: "12-08",
			kind: "people"
		},
		{
			name: "Antoni Tàpies",
			about: "painter",
			born: 1923,
			when: "12-13",
			kind: "people"
		},
		{
			name: "Rafael Alberti",
			about: "poet",
			born: 1902,
			when: "12-16",
			kind: "people"
		},
		{
			name: "Remedios Varo",
			about: "painter",
			born: 1908,
			when: "12-16",
			kind: "people"
		},
		{
			name: "Paco de Lucía",
			about: "guitarist",
			born: 1947,
			when: "12-21",
			kind: "people"
		},
		{
			name: "Juan Ramón Jiménez",
			about: "poet",
			born: 1881,
			when: "12-23",
			kind: "people"
		},
		{
			name: "Pau Casals",
			about: "cellist",
			born: 1876,
			when: "12-29",
			kind: "people"
		}
	]
};

// src/core/calendars/swedish.ts
const SWEDISH = {
	id: "swedish",
	label: "Swedish",
	about: "Swedish public holidays, flag days, traditions and food days. And birthdays of writers, artists and musicians: Astrid Lindgren, Ingmar Bergman, Hilma af Klint.",
	searchWord: "Sweden",
	dates: [
		{
			name: "Nyårsdagen",
			about: "New Year's Day",
			when: "01-01",
			kind: "dayOff",
			search: "Nyårsdagen Sverige"
		},
		{
			name: "Trettondedag jul",
			about: "Epiphany",
			when: "01-06",
			kind: "dayOff",
			search: "Trettondedag jul"
		},
		{
			name: "Tjugondedag Knut",
			about: "end of Christmas",
			when: "01-13",
			kind: "tradition",
			search: "Tjugondedag Knut"
		},
		{
			name: "Kungens namnsdag",
			about: "the King's name day",
			when: "01-28",
			kind: "people",
			search: "Konungens namnsdag 28 januari"
		},
		{
			name: "Samernas nationaldag",
			about: "Sami National Day",
			when: "02-06",
			kind: "flag",
			search: "Sami National Day"
		},
		{
			name: "Alla hjärtans dag",
			about: "Valentine's Day",
			when: "02-14",
			kind: "tradition",
			search: "Alla hjärtans dag Sverige"
		},
		{
			name: "Fettisdagen",
			about: "Semla Day",
			when: "easter-47",
			kind: "tradition",
			search: "Fettisdagen semla"
		},
		{
			name: "Kronprinsessans namnsdag",
			about: "Crown Princess's name day",
			when: "03-12",
			kind: "people",
			search: "Kronprinsessan Victoria namnsdag"
		},
		{
			name: "Våffeldagen",
			about: "Waffle Day",
			when: "03-25",
			kind: "tradition",
			search: "Våffeldagen"
		},
		{
			name: "Långfredagen",
			about: "Good Friday",
			when: "easter-2",
			kind: "dayOff",
			search: "Långfredagen Sverige"
		},
		{
			name: "Påskafton",
			about: "Easter Eve",
			when: "easter-1",
			kind: "tradition",
			search: "Påskafton Sverige"
		},
		{
			name: "Påskdagen",
			about: "Easter Sunday",
			when: "easter+0",
			kind: "dayOff",
			search: "Påskdagen Sverige"
		},
		{
			name: "Annandag påsk",
			about: "Easter Monday",
			when: "easter+1",
			kind: "dayOff",
			search: "Annandag påsk"
		},
		{
			name: "Valborgsmässoafton",
			about: "Walpurgis Night",
			when: "04-30",
			kind: "tradition",
			search: "Valborgsmässoafton"
		},
		{
			name: "Kungens födelsedag",
			about: "the King's birthday",
			when: "04-30",
			kind: "people",
			search: "Kung Carl XVI Gustaf födelsedag"
		},
		{
			name: "Första maj",
			about: "May Day",
			when: "05-01",
			kind: "dayOff",
			search: "Första maj Sverige"
		},
		{
			name: "Chokladbollens dag",
			about: "Chocolate Ball Day",
			when: "05-11",
			kind: "tradition",
			search: "Chokladbollens dag"
		},
		{
			name: "Kristi himmelsfärdsdag",
			about: "Ascension Day",
			when: "easter+39",
			kind: "dayOff",
			search: "Kristi himmelsfärdsdag"
		},
		{
			name: "Mors dag",
			about: "Mother's Day",
			when: "last-sun:05",
			kind: "tradition",
			search: "Mors dag Sverige"
		},
		{
			name: "Veterandagen",
			about: "Veterans' Day",
			when: "05-29",
			kind: "flag",
			search: "Veterandagen Sverige"
		},
		{
			name: "Pingstdagen",
			about: "Whit Sunday",
			when: "easter+49",
			kind: "dayOff",
			search: "Pingstdagen Sverige"
		},
		{
			name: "Sveriges nationaldag",
			about: "National Day",
			when: "06-06",
			kind: "dayOff",
			search: "Sveriges nationaldag"
		},
		{
			name: "Midsommarafton",
			about: "Midsummer Eve",
			when: "fri:06-19",
			kind: "dayOff",
			search: "Midsommarafton"
		},
		{
			name: "Midsommardagen",
			about: "Midsummer Day",
			when: "sat:06-20",
			kind: "dayOff",
			search: "Midsommardagen"
		},
		{
			name: "Kronprinsessans födelsedag",
			about: "Crown Princess's birthday",
			when: "07-14",
			kind: "people",
			search: "Kronprinsessan Victoria födelsedag"
		},
		{
			name: "Drottningens namnsdag",
			about: "the Queen's name day",
			when: "08-08",
			kind: "people",
			search: "Drottning Silvia namnsdag"
		},
		{
			name: "Surströmmingspremiären",
			about: "fermented herring season",
			when: "3-thu:08",
			kind: "tradition",
			search: "Surströmmingspremiären"
		},
		{
			name: "Valdagen",
			about: "general election day",
			when: "2-sun:09@2026/4",
			kind: "flag",
			search: "Riksdagsval Sverige"
		},
		{
			name: "Kanelbullens dag",
			about: "Cinnamon Bun Day",
			when: "10-04",
			kind: "tradition",
			search: "Kanelbullens dag"
		},
		{
			name: "FN-dagen",
			about: "UN Day",
			when: "10-24",
			kind: "flag",
			search: "FN-dagen"
		},
		{
			name: "Alla helgons dag",
			about: "All Saints' Day",
			when: "sat:10-31",
			kind: "dayOff",
			search: "Alla helgons dag"
		},
		{
			name: "Gustav Adolfsdagen",
			about: "Gustavus Adolphus Day",
			when: "11-06",
			kind: "people",
			search: "Gustav Adolfsdagen"
		},
		{
			name: "Kladdkakans dag",
			about: "Kladdkaka Day",
			when: "11-07",
			kind: "tradition",
			search: "Kladdkakans dag"
		},
		{
			name: "Mårtensafton",
			about: "St Martin's Eve",
			when: "11-10",
			kind: "tradition",
			search: "Mårtensafton"
		},
		{
			name: "Fars dag",
			about: "Father's Day",
			when: "2-sun:11",
			kind: "tradition",
			search: "Fars dag Sverige"
		},
		{
			name: "Första advent",
			about: "First Sunday of Advent",
			when: "sun:11-27",
			kind: "tradition",
			search: "Första advent"
		},
		{
			name: "Pepparkakans dag",
			about: "Gingerbread Day",
			when: "12-09",
			kind: "tradition",
			search: "Pepparkakans dag"
		},
		{
			name: "Nobeldagen",
			about: "Nobel Day",
			when: "12-10",
			kind: "people",
			search: "Nobeldagen"
		},
		{
			name: "Lucia",
			when: "12-13",
			kind: "tradition",
			search: "Lucia Sverige"
		},
		{
			name: "Drottningens födelsedag",
			about: "the Queen's birthday",
			when: "12-23",
			kind: "people",
			search: "Drottning Silvia födelsedag"
		},
		{
			name: "Julafton",
			about: "Christmas Eve",
			when: "12-24",
			kind: "dayOff",
			search: "Julafton Sverige"
		},
		{
			name: "Juldagen",
			about: "Christmas Day",
			when: "12-25",
			kind: "dayOff",
			search: "Juldagen Sverige"
		},
		{
			name: "Annandag jul",
			about: "Boxing Day",
			when: "12-26",
			kind: "dayOff",
			search: "Annandag jul"
		},
		{
			name: "Nyårsafton",
			about: "New Year's Eve",
			when: "12-31",
			kind: "dayOff",
			search: "Nyårsafton Sverige"
		},
		{
			name: "August Strindberg",
			about: "playwright, writer",
			born: 1849,
			when: "01-22",
			kind: "people"
		},
		{
			name: "Emanuel Swedenborg",
			about: "philosopher",
			born: 1688,
			when: "01-29",
			kind: "people"
		},
		{
			name: "Carl Michael Bellman",
			about: "poet, composer",
			born: 1740,
			when: "02-04",
			kind: "people"
		},
		{
			name: "Tage Danielsson",
			about: "writer, comedian",
			born: 1928,
			when: "02-05",
			kind: "people"
		},
		{
			name: "Elsa Beskow",
			about: "children's writer",
			born: 1874,
			when: "02-11",
			kind: "people"
		},
		{
			name: "Anders Zorn",
			about: "painter",
			born: 1860,
			when: "02-18",
			kind: "people"
		},
		{
			name: "Evert Taube",
			about: "singer, poet",
			born: 1890,
			when: "03-12",
			kind: "people"
		},
		{
			name: "Edith Södergran",
			about: "poet",
			born: 1892,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Max von Sydow",
			about: "actor",
			born: 1929,
			when: "04-10",
			kind: "people"
		},
		{
			name: "Tomas Tranströmer",
			about: "poet",
			born: 1931,
			when: "04-15",
			kind: "people"
		},
		{
			name: "Harry Martinson",
			about: "writer",
			born: 1904,
			when: "05-06",
			kind: "people"
		},
		{
			name: "Bruno Liljefors",
			about: "painter",
			born: 1860,
			when: "05-14",
			kind: "people"
		},
		{
			name: "Birgit Nilsson",
			about: "soprano",
			born: 1918,
			when: "05-17",
			kind: "people"
		},
		{
			name: "Carl von Linné",
			about: "botanist, known as Linnaeus",
			born: 1707,
			when: "05-23",
			kind: "people"
		},
		{
			name: "Pär Lagerkvist",
			about: "writer",
			born: 1891,
			when: "05-23",
			kind: "people"
		},
		{
			name: "Carl Larsson",
			about: "painter",
			born: 1853,
			when: "05-28",
			kind: "people"
		},
		{
			name: "Povel Ramel",
			about: "entertainer",
			born: 1922,
			when: "06-01",
			kind: "people"
		},
		{
			name: "Hjalmar Söderberg",
			about: "novelist",
			born: 1869,
			when: "07-02",
			kind: "people"
		},
		{
			name: "Ingmar Bergman",
			about: "film director",
			born: 1918,
			when: "07-14",
			kind: "people"
		},
		{
			name: "Josef Frank",
			about: "designer, architect",
			born: 1885,
			when: "07-15",
			kind: "people"
		},
		{
			name: "Sigurd Lewerentz",
			about: "architect",
			born: 1885,
			when: "07-29",
			kind: "people"
		},
		{
			name: "Cornelis Vreeswijk",
			about: "singer, poet",
			born: 1937,
			when: "08-08",
			kind: "people"
		},
		{
			name: "Fredrika Bremer",
			about: "writer",
			born: 1801,
			when: "08-17",
			kind: "people"
		},
		{
			name: "Vilhelm Moberg",
			about: "novelist",
			born: 1898,
			when: "08-20",
			kind: "people"
		},
		{
			name: "Gustaf Fröding",
			about: "poet",
			born: 1860,
			when: "08-22",
			kind: "people"
		},
		{
			name: "Ingrid Bergman",
			about: "actor",
			born: 1915,
			when: "08-29",
			kind: "people"
		},
		{
			name: "Avicii",
			about: "musician",
			born: 1989,
			when: "09-08",
			kind: "people"
		},
		{
			name: "Gunnar Ekelöf",
			about: "poet",
			born: 1907,
			when: "09-15",
			kind: "people"
		},
		{
			name: "Greta Garbo",
			about: "actor",
			born: 1905,
			when: "09-18",
			kind: "people"
		},
		{
			name: "Monica Zetterlund",
			about: "singer",
			born: 1937,
			when: "09-20",
			kind: "people"
		},
		{
			name: "Gunnar Asplund",
			about: "architect",
			born: 1885,
			when: "09-22",
			kind: "people"
		},
		{
			name: "Karin Larsson",
			about: "designer",
			born: 1859,
			when: "10-03",
			kind: "people"
		},
		{
			name: "Stig Dagerman",
			about: "writer",
			born: 1923,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Jenny Lind",
			about: "soprano",
			born: 1820,
			when: "10-06",
			kind: "people"
		},
		{
			name: "Hilma af Klint",
			about: "painter",
			born: 1862,
			when: "10-26",
			kind: "people"
		},
		{
			name: "Karin Boye",
			about: "poet",
			born: 1900,
			when: "10-26",
			kind: "people"
		},
		{
			name: "Sigrid Hjertén",
			about: "painter",
			born: 1885,
			when: "10-27",
			kind: "people"
		},
		{
			name: "Moa Martinson",
			about: "novelist",
			born: 1890,
			when: "11-02",
			kind: "people"
		},
		{
			name: "Esaias Tegnér",
			about: "poet",
			born: 1782,
			when: "11-13",
			kind: "people"
		},
		{
			name: "Astrid Lindgren",
			about: "children's writer",
			born: 1907,
			when: "11-14",
			kind: "people"
		},
		{
			name: "Selma Lagerlöf",
			about: "novelist",
			born: 1858,
			when: "11-20",
			kind: "people"
		},
		{
			name: "Sven Nykvist",
			about: "cinematographer",
			born: 1922,
			when: "12-03",
			kind: "people"
		},
		{
			name: "Ellen Key",
			about: "writer",
			born: 1849,
			when: "12-11",
			kind: "people"
		},
		{
			name: "Nils Ferlin",
			about: "poet",
			born: 1898,
			when: "12-11",
			kind: "people"
		}
	]
};

// src/core/calendars/swiss.ts
const SWISS = {
	id: "swiss",
	label: "Swiss",
	about: "Birthdays of Swiss writers, artists and thinkers: Max Frisch, Alberto Giacometti, Johanna Spyri.",
	searchWord: "Switzerland",
	dates: [
		{
			name: "Friedrich Dürrenmatt",
			about: "playwright",
			born: 1921,
			when: "01-05",
			kind: "people"
		},
		{
			name: "Johann Heinrich Pestalozzi",
			about: "educator",
			born: 1746,
			when: "01-12",
			kind: "people"
		},
		{
			name: "Sophie Taeuber-Arp",
			about: "artist",
			born: 1889,
			when: "01-19",
			kind: "people"
		},
		{
			name: "Friedrich Glauser",
			about: "writer",
			born: 1896,
			when: "02-04",
			kind: "people"
		},
		{
			name: "H. R. Giger",
			about: "artist, Alien",
			born: 1940,
			when: "02-05",
			kind: "people"
		},
		{
			name: "Hans Erni",
			about: "painter",
			born: 1909,
			when: "02-21",
			kind: "people"
		},
		{
			name: "Ferdinand Hodler",
			about: "painter",
			born: 1853,
			when: "03-14",
			kind: "people"
		},
		{
			name: "Leonhard Euler",
			about: "mathematician",
			born: 1707,
			when: "04-15",
			kind: "people"
		},
		{
			name: "Robert Walser",
			about: "writer",
			born: 1878,
			when: "04-15",
			kind: "people"
		},
		{
			name: "Germaine de Staël",
			about: "writer",
			born: 1766,
			when: "04-22",
			kind: "people"
		},
		{
			name: "Max Frisch",
			about: "writer",
			born: 1911,
			when: "05-15",
			kind: "people"
		},
		{
			name: "Jean Tinguely",
			about: "sculptor",
			born: 1925,
			when: "05-22",
			kind: "people"
		},
		{
			name: "Annemarie Schwarzenbach",
			about: "writer",
			born: 1908,
			when: "05-23",
			kind: "people"
		},
		{
			name: "Adrian Frutiger",
			about: "type designer",
			born: 1928,
			when: "05-24",
			kind: "people"
		},
		{
			name: "Jacob Burckhardt",
			about: "historian",
			born: 1818,
			when: "05-25",
			kind: "people"
		},
		{
			name: "Johanna Spyri",
			about: "writer, Heidi",
			born: 1827,
			when: "06-12",
			kind: "people"
		},
		{
			name: "Jean-Jacques Rousseau",
			about: "philosopher",
			born: 1712,
			when: "06-28",
			kind: "people"
		},
		{
			name: "Philippe Jaccottet",
			about: "poet",
			born: 1925,
			when: "06-30",
			kind: "people"
		},
		{
			name: "Gottfried Keller",
			about: "writer",
			born: 1819,
			when: "07-19",
			kind: "people"
		},
		{
			name: "Mani Matter",
			about: "singer",
			born: 1936,
			when: "08-04",
			kind: "people"
		},
		{
			name: "Jean Piaget",
			about: "psychologist",
			born: 1896,
			when: "08-09",
			kind: "people"
		},
		{
			name: "Blaise Cendrars",
			about: "writer",
			born: 1887,
			when: "09-01",
			kind: "people"
		},
		{
			name: "Charles-Ferdinand Ramuz",
			about: "writer",
			born: 1878,
			when: "09-24",
			kind: "people"
		},
		{
			name: "Jeremias Gotthelf",
			about: "writer",
			born: 1797,
			when: "10-04",
			kind: "people"
		},
		{
			name: "Meret Oppenheim",
			about: "artist",
			born: 1913,
			when: "10-06",
			kind: "people"
		},
		{
			name: "Alberto Giacometti",
			about: "sculptor",
			born: 1901,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Conrad Ferdinand Meyer",
			about: "poet",
			born: 1825,
			when: "10-11",
			kind: "people"
		},
		{
			name: "Angelika Kauffmann",
			about: "painter",
			born: 1741,
			when: "10-30",
			kind: "people"
		},
		{
			name: "Johannes Itten",
			about: "painter, Bauhaus",
			born: 1888,
			when: "11-11",
			kind: "people"
		},
		{
			name: "Jean Starobinski",
			about: "literary critic",
			born: 1920,
			when: "11-17",
			kind: "people"
		},
		{
			name: "Ferdinand de Saussure",
			about: "linguist",
			born: 1857,
			when: "11-26",
			kind: "people"
		},
		{
			name: "Jean-Luc Godard",
			about: "film director",
			born: 1930,
			when: "12-03",
			kind: "people"
		},
		{
			name: "Paul Klee",
			about: "painter",
			born: 1879,
			when: "12-18",
			kind: "people"
		},
		{
			name: "Max Bill",
			about: "artist, designer",
			born: 1908,
			when: "12-22",
			kind: "people"
		},
		{
			name: "Félix Vallotton",
			about: "painter",
			born: 1865,
			when: "12-28",
			kind: "people"
		}
	]
};

// src/core/calendars/turkish.ts
const TURKISH = {
	id: "turkish",
	label: "Turkish",
	about: "Birthdays of Turkish poets, novelists, musicians and film makers: Yaşar Kemal, Tezer Özlü, Barış Manço.",
	searchWord: "Turkey",
	dates: [
		{
			name: "Metin Erksan",
			about: "film director",
			born: 1929,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Barış Manço",
			about: "singer",
			born: 1943,
			when: "01-02",
			kind: "people"
		},
		{
			name: "Zeki Müren",
			about: "singer",
			born: 1931,
			when: "01-02",
			kind: "people"
		},
		{
			name: "Leylâ Erbil",
			about: "writer",
			born: 1931,
			when: "01-12",
			kind: "people"
		},
		{
			name: "Nâzım Hikmet",
			about: "poet",
			born: 1902,
			when: "01-15",
			kind: "people"
		},
		{
			name: "Gülten Akın",
			about: "poet",
			born: 1933,
			when: "01-23",
			kind: "people"
		},
		{
			name: "Sabahattin Ali",
			about: "writer",
			born: 1907,
			when: "02-25",
			kind: "people"
		},
		{
			name: "Abidin Dino",
			about: "painter",
			born: 1913,
			when: "03-23",
			kind: "people"
		},
		{
			name: "Cem Karaca",
			about: "singer",
			born: 1945,
			when: "04-05",
			kind: "people"
		},
		{
			name: "Orhan Veli Kanık",
			about: "poet",
			born: 1914,
			when: "04-13",
			kind: "people"
		},
		{
			name: "Behçet Necatigil",
			about: "poet",
			born: 1916,
			when: "04-16",
			kind: "people"
		},
		{
			name: "Ahmed Arif",
			about: "poet",
			born: 1927,
			when: "04-21",
			kind: "people"
		},
		{
			name: "Attilâ İlhan",
			about: "poet",
			born: 1925,
			when: "06-15",
			kind: "people"
		},
		{
			name: "Ahmet Hamdi Tanpınar",
			about: "novelist",
			born: 1901,
			when: "06-23",
			kind: "people"
		},
		{
			name: "Yusuf Atılgan",
			about: "novelist",
			born: 1921,
			when: "06-27",
			kind: "people"
		},
		{
			name: "Turgut Uyar",
			about: "poet",
			born: 1927,
			when: "08-04",
			kind: "people"
		},
		{
			name: "Edip Cansever",
			about: "poet",
			born: 1928,
			when: "08-08",
			kind: "people"
		},
		{
			name: "Ara Güler",
			about: "photographer",
			born: 1928,
			when: "08-16",
			kind: "people"
		},
		{
			name: "Can Yücel",
			about: "poet",
			born: 1926,
			when: "08-21",
			kind: "people"
		},
		{
			name: "Ahmet Adnan Saygun",
			about: "composer",
			born: 1907,
			when: "09-07",
			kind: "people"
		},
		{
			name: "Tezer Özlü",
			about: "writer",
			born: 1943,
			when: "09-10",
			kind: "people"
		},
		{
			name: "Orhan Kemal",
			about: "novelist",
			born: 1914,
			when: "09-15",
			kind: "people"
		},
		{
			name: "Sevgi Soysal",
			about: "writer",
			born: 1936,
			when: "09-30",
			kind: "people"
		},
		{
			name: "Cahit Sıtkı Tarancı",
			about: "poet",
			born: 1910,
			when: "10-04",
			kind: "people"
		},
		{
			name: "Yaşar Kemal",
			about: "novelist",
			born: 1923,
			when: "10-06",
			kind: "people"
		},
		{
			name: "Leyla Gencer",
			about: "soprano",
			born: 1928,
			when: "10-10",
			kind: "people"
		},
		{
			name: "Oğuz Atay",
			about: "novelist",
			born: 1934,
			when: "10-12",
			kind: "people"
		},
		{
			name: "Adalet Ağaoğlu",
			about: "novelist",
			born: 1929,
			when: "10-23",
			kind: "people"
		},
		{
			name: "Âşık Veysel",
			about: "folk poet, singer",
			born: 1894,
			when: "10-25",
			kind: "people"
		},
		{
			name: "Füruzan",
			about: "writer",
			born: 1932,
			when: "10-29",
			kind: "people"
		},
		{
			name: "Sait Faik Abasıyanık",
			about: "writer",
			born: 1906,
			when: "11-18",
			kind: "people"
		},
		{
			name: "Reşat Nuri Güntekin",
			about: "novelist",
			born: 1889,
			when: "11-25",
			kind: "people"
		},
		{
			name: "Aziz Nesin",
			about: "writer",
			born: 1915,
			when: "12-20",
			kind: "people"
		},
		{
			name: "Osman Hamdi Bey",
			about: "painter",
			born: 1842,
			when: "12-30",
			kind: "people"
		}
	]
};

// src/core/calendars/uk.ts
const UK = {
	id: "uk",
	label: "UK",
	about: "Bank holidays in England and Wales, the Union Flag's designated days, and traditions. And birthdays of writers, artists and thinkers: Jane Austen, Charles Dickens, David Bowie.",
	searchWord: "UK",
	dates: [
		{
			name: "New Year's Day",
			when: "01-01",
			kind: "dayOff",
			substitute: true
		},
		{
			name: "Burns Night",
			about: "Robert Burns's birthday",
			when: "01-25",
			kind: "people"
		},
		{
			name: "Valentine's Day",
			when: "02-14",
			kind: "tradition"
		},
		{
			name: "Pancake Day",
			about: "Shrove Tuesday",
			when: "easter-47",
			kind: "tradition"
		},
		{
			name: "St David's Day",
			about: "Wales",
			when: "03-01",
			kind: "flag"
		},
		{
			name: "Commonwealth Day",
			when: "2-mon:03",
			kind: "flag"
		},
		{
			name: "St Patrick's Day",
			about: "Northern Ireland",
			when: "03-17",
			kind: "flag"
		},
		{
			name: "Mother's Day",
			about: "Mothering Sunday",
			when: "easter-21",
			kind: "tradition"
		},
		{
			name: "Good Friday",
			when: "easter-2",
			kind: "dayOff"
		},
		{
			name: "Easter Monday",
			when: "easter+1",
			kind: "dayOff"
		},
		{
			name: "The King's wedding anniversary",
			when: "04-09",
			kind: "flag"
		},
		{
			name: "St George's Day",
			about: "England",
			when: "04-23",
			kind: "flag"
		},
		{
			name: "Shakespeare Day",
			about: "his birthday, by tradition",
			when: "04-23",
			kind: "people",
			search: "Shakespeare's birthday"
		},
		{
			name: "Early May bank holiday",
			when: "1-mon:05",
			kind: "dayOff"
		},
		{
			name: "Coronation Day",
			about: "King Charles III, 2023",
			when: "05-06",
			kind: "flag"
		},
		{
			name: "Spring bank holiday",
			when: "last-mon:05",
			kind: "dayOff"
		},
		{
			name: "Father's Day",
			when: "3-sun:06",
			kind: "tradition"
		},
		{
			name: "The Prince of Wales's birthday",
			when: "06-21",
			kind: "people"
		},
		{
			name: "The Queen's birthday",
			when: "07-17",
			kind: "people"
		},
		{
			name: "Summer bank holiday",
			when: "last-mon:08",
			kind: "dayOff"
		},
		{
			name: "The King's accession",
			about: "2022",
			when: "09-08",
			kind: "flag"
		},
		{
			name: "Halloween",
			when: "10-31",
			kind: "tradition"
		},
		{
			name: "Bonfire Night",
			about: "Guy Fawkes Night",
			when: "11-05",
			kind: "tradition"
		},
		{
			name: "Armistice Day",
			about: "two minutes' silence at 11am",
			when: "11-11",
			kind: "flag"
		},
		{
			name: "Remembrance Sunday",
			when: "2-sun:11",
			kind: "flag"
		},
		{
			name: "The King's birthday",
			when: "11-14",
			kind: "people"
		},
		{
			name: "St Andrew's Day",
			about: "Scotland",
			when: "11-30",
			kind: "flag"
		},
		{
			name: "Christmas Eve",
			when: "12-24",
			kind: "tradition"
		},
		{
			name: "Christmas Day",
			when: "12-25",
			kind: "dayOff",
			substitute: true
		},
		{
			name: "Boxing Day",
			when: "12-26",
			kind: "dayOff",
			substitute: true
		},
		{
			name: "New Year's Eve",
			when: "12-31",
			kind: "tradition"
		},
		{
			name: "J. R. R. Tolkien",
			about: "writer",
			born: 1892,
			when: "01-03",
			kind: "people"
		},
		{
			name: "David Bowie",
			about: "musician",
			born: 1947,
			when: "01-08",
			kind: "people"
		},
		{
			name: "Barbara Hepworth",
			about: "sculptor",
			born: 1903,
			when: "01-10",
			kind: "people"
		},
		{
			name: "Lord Byron",
			about: "poet",
			born: 1788,
			when: "01-22",
			kind: "people"
		},
		{
			name: "Virginia Woolf",
			about: "novelist",
			born: 1882,
			when: "01-25",
			kind: "people"
		},
		{
			name: "Lewis Carroll",
			about: "writer, Alice",
			born: 1832,
			when: "01-27",
			kind: "people"
		},
		{
			name: "Charles Dickens",
			about: "novelist",
			born: 1812,
			when: "02-07",
			kind: "people"
		},
		{
			name: "Charles Darwin",
			about: "naturalist",
			born: 1809,
			when: "02-12",
			kind: "people"
		},
		{
			name: "Douglas Adams",
			about: "writer",
			born: 1952,
			when: "03-11",
			kind: "people"
		},
		{
			name: "William Morris",
			about: "designer, writer",
			born: 1834,
			when: "03-24",
			kind: "people"
		},
		{
			name: "William Wordsworth",
			about: "poet",
			born: 1770,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Charlie Chaplin",
			about: "film maker",
			born: 1889,
			when: "04-16",
			kind: "people"
		},
		{
			name: "Charlotte Brontë",
			about: "novelist",
			born: 1816,
			when: "04-21",
			kind: "people"
		},
		{
			name: "J. M. W. Turner",
			about: "painter",
			born: 1775,
			when: "04-23",
			kind: "people"
		},
		{
			name: "Mary Wollstonecraft",
			about: "philosopher",
			born: 1759,
			when: "04-27",
			kind: "people"
		},
		{
			name: "Terry Pratchett",
			about: "writer",
			born: 1948,
			when: "04-28",
			kind: "people"
		},
		{
			name: "David Hume",
			about: "philosopher",
			born: 1711,
			when: "05-07",
			kind: "people"
		},
		{
			name: "Bertrand Russell",
			about: "philosopher",
			born: 1872,
			when: "05-18",
			kind: "people"
		},
		{
			name: "John Stuart Mill",
			about: "philosopher",
			born: 1806,
			when: "05-20",
			kind: "people"
		},
		{
			name: "Arthur Conan Doyle",
			about: "writer, Sherlock Holmes",
			born: 1859,
			when: "05-22",
			kind: "people"
		},
		{
			name: "Edward Elgar",
			about: "composer",
			born: 1857,
			when: "06-02",
			kind: "people"
		},
		{
			name: "Thomas Hardy",
			about: "novelist",
			born: 1840,
			when: "06-02",
			kind: "people"
		},
		{
			name: "John Constable",
			about: "painter",
			born: 1776,
			when: "06-11",
			kind: "people"
		},
		{
			name: "Alan Turing",
			about: "mathematician",
			born: 1912,
			when: "06-23",
			kind: "people"
		},
		{
			name: "George Orwell",
			about: "writer",
			born: 1903,
			when: "06-25",
			kind: "people"
		},
		{
			name: "Beatrix Potter",
			about: "writer, illustrator",
			born: 1866,
			when: "07-28",
			kind: "people"
		},
		{
			name: "Emily Brontë",
			about: "novelist",
			born: 1818,
			when: "07-30",
			kind: "people"
		},
		{
			name: "Henry Moore",
			about: "sculptor",
			born: 1898,
			when: "07-30",
			kind: "people"
		},
		{
			name: "Alfred Hitchcock",
			about: "film director",
			born: 1899,
			when: "08-13",
			kind: "people"
		},
		{
			name: "Walter Scott",
			about: "novelist",
			born: 1771,
			when: "08-15",
			kind: "people"
		},
		{
			name: "John Locke",
			about: "philosopher",
			born: 1632,
			when: "08-29",
			kind: "people"
		},
		{
			name: "Mary Shelley",
			about: "novelist, Frankenstein",
			born: 1797,
			when: "08-30",
			kind: "people"
		},
		{
			name: "Agatha Christie",
			about: "novelist",
			born: 1890,
			when: "09-15",
			kind: "people"
		},
		{
			name: "Gustav Holst",
			about: "composer",
			born: 1874,
			when: "09-21",
			kind: "people"
		},
		{
			name: "John Lennon",
			about: "musician",
			born: 1940,
			when: "10-09",
			kind: "people"
		},
		{
			name: "Doris Lessing",
			about: "novelist",
			born: 1919,
			when: "10-22",
			kind: "people"
		},
		{
			name: "Dylan Thomas",
			about: "poet",
			born: 1914,
			when: "10-27",
			kind: "people"
		},
		{
			name: "John Keats",
			about: "poet",
			born: 1795,
			when: "10-31",
			kind: "people"
		},
		{
			name: "Robert Louis Stevenson",
			about: "novelist",
			born: 1850,
			when: "11-13",
			kind: "people"
		},
		{
			name: "Benjamin Britten",
			about: "composer",
			born: 1913,
			when: "11-22",
			kind: "people"
		},
		{
			name: "George Eliot",
			about: "novelist",
			born: 1819,
			when: "11-22",
			kind: "people"
		},
		{
			name: "William Blake",
			about: "poet, painter",
			born: 1757,
			when: "11-28",
			kind: "people"
		},
		{
			name: "John Milton",
			about: "poet",
			born: 1608,
			when: "12-09",
			kind: "people"
		},
		{
			name: "Ada Lovelace",
			about: "mathematician",
			born: 1815,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Jane Austen",
			about: "novelist",
			born: 1775,
			when: "12-16",
			kind: "people"
		},
		{
			name: "Isaac Newton",
			about: "physicist",
			born: 1642,
			when: "12-25",
			kind: "people"
		}
	]
};

// src/core/calendars/ukrainian.ts
const UKRAINIAN = {
	id: "ukrainian",
	label: "Ukrainian",
	about: "Birthdays of Ukrainian writers, artists and composers: Lesya Ukrainka, Taras Shevchenko, Maria Prymachenko. And the days of the language and of the vyshyvanka.",
	searchWord: "Ukraine",
	dates: [
		{
			name: "Vyshyvanka Day",
			about: "embroidered shirts",
			when: "3-thu:05",
			kind: "culture"
		},
		{
			name: "Day of Ukrainian Writing and Language",
			when: "10-27",
			kind: "culture"
		},
		{
			name: "Victoria Amelina",
			about: "writer",
			born: 1986,
			when: "01-01",
			kind: "people"
		},
		{
			name: "Vasyl Stus",
			about: "poet",
			born: 1938,
			when: "01-06",
			kind: "people"
		},
		{
			name: "Vasyl Symonenko",
			about: "poet",
			born: 1935,
			when: "01-08",
			kind: "people"
		},
		{
			name: "Serhii Paradzhanov",
			about: "film director, known as Parajanov",
			born: 1924,
			when: "01-09",
			kind: "people"
		},
		{
			name: "Maria Prymachenko",
			about: "painter",
			born: 1909,
			when: "01-12",
			kind: "people"
		},
		{
			name: "Valerian Pidmohylny",
			about: "novelist",
			born: 1901,
			when: "02-02",
			kind: "people"
		},
		{
			name: "Kazimir Malevich",
			about: "painter",
			born: 1879,
			when: "02-23",
			kind: "people"
		},
		{
			name: "Les Kurbas",
			about: "theatre director",
			born: 1887,
			when: "02-25",
			kind: "people"
		},
		{
			name: "Lesya Ukrainka",
			about: "poet",
			born: 1871,
			when: "02-25",
			kind: "people"
		},
		{
			name: "Volodymyr Ivasiuk",
			about: "composer",
			born: 1949,
			when: "03-04",
			kind: "people"
		},
		{
			name: "Heorhiy Narbut",
			about: "graphic artist",
			born: 1886,
			when: "03-09",
			kind: "people"
		},
		{
			name: "Taras Shevchenko",
			about: "poet, painter",
			born: 1814,
			when: "03-09",
			kind: "people"
		},
		{
			name: "Mykola Lysenko",
			about: "composer",
			born: 1842,
			when: "03-22",
			kind: "people"
		},
		{
			name: "Mykola Hohol",
			about: "writer, known as Gogol",
			born: 1809,
			when: "04-01",
			kind: "people"
		},
		{
			name: "Kvitka Cisyk",
			about: "singer",
			born: 1953,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Mykola Zerov",
			about: "poet",
			born: 1890,
			when: "04-26",
			kind: "people"
		},
		{
			name: "Oleksandr Arkhypenko",
			about: "sculptor, known as Archipenko",
			born: 1887,
			when: "05-30",
			kind: "people"
		},
		{
			name: "Myroslav Skoryk",
			about: "composer",
			born: 1938,
			when: "07-13",
			kind: "people"
		},
		{
			name: "Ivan Franko",
			about: "writer",
			born: 1856,
			when: "08-27",
			kind: "people"
		},
		{
			name: "Ivan Kotliarevsky",
			about: "writer",
			born: 1769,
			when: "09-09",
			kind: "people"
		},
		{
			name: "Mykhailo Kotsiubynsky",
			about: "writer",
			born: 1864,
			when: "09-17",
			kind: "people"
		},
		{
			name: "Alla Horska",
			about: "painter",
			born: 1929,
			when: "09-18",
			kind: "people"
		},
		{
			name: "Solomiya Krushelnytska",
			about: "soprano",
			born: 1872,
			when: "09-23",
			kind: "people"
		},
		{
			name: "Ivan Bahrianyi",
			about: "novelist",
			born: 1906,
			when: "10-02",
			kind: "people"
		},
		{
			name: "Bohdan-Ihor Antonych",
			about: "poet",
			born: 1909,
			when: "10-05",
			kind: "people"
		},
		{
			name: "Sonia Delaunay",
			about: "painter",
			born: 1885,
			when: "11-14",
			kind: "people"
		},
		{
			name: "Olha Kobylianska",
			about: "novelist",
			born: 1863,
			when: "11-27",
			kind: "people"
		},
		{
			name: "Hryhorii Skovoroda",
			about: "philosopher",
			born: 1722,
			when: "12-03",
			kind: "people"
		},
		{
			name: "Kateryna Bilokur",
			about: "painter",
			born: 1900,
			when: "12-07",
			kind: "people"
		},
		{
			name: "Mykola Khvylovy",
			about: "writer",
			born: 1893,
			when: "12-13",
			kind: "people"
		},
		{
			name: "Mykola Leontovych",
			about: "composer, Carol of the Bells",
			born: 1877,
			when: "12-13",
			kind: "people"
		},
		{
			name: "Marko Vovchok",
			about: "writer",
			born: 1833,
			when: "12-22",
			kind: "people"
		}
	]
};

// src/core/calendars/us.ts
const US = {
	id: "us",
	label: "US",
	about: "Birthdays of American writers, musicians, artists and film makers: Toni Morrison, Duke Ellington, Georgia O'Keeffe.",
	searchWord: "US",
	dates: [
		{
			name: "Isaac Asimov",
			about: "writer",
			born: 1920,
			when: "01-02",
			kind: "people"
		},
		{
			name: "Zora Neale Hurston",
			about: "writer",
			born: 1891,
			when: "01-07",
			kind: "people"
		},
		{
			name: "William James",
			about: "philosopher",
			born: 1842,
			when: "01-11",
			kind: "people"
		},
		{
			name: "Susan Sontag",
			about: "writer",
			born: 1933,
			when: "01-16",
			kind: "people"
		},
		{
			name: "Edgar Allan Poe",
			about: "writer",
			born: 1809,
			when: "01-19",
			kind: "people"
		},
		{
			name: "Edith Wharton",
			about: "novelist",
			born: 1862,
			when: "01-24",
			kind: "people"
		},
		{
			name: "Jackson Pollock",
			about: "painter",
			born: 1912,
			when: "01-28",
			kind: "people"
		},
		{
			name: "Langston Hughes",
			about: "poet",
			born: 1901,
			when: "02-01",
			kind: "people"
		},
		{
			name: "Toni Morrison",
			about: "novelist",
			born: 1931,
			when: "02-18",
			kind: "people"
		},
		{
			name: "Ansel Adams",
			about: "photographer",
			born: 1902,
			when: "02-20",
			kind: "people"
		},
		{
			name: "John Rawls",
			about: "philosopher",
			born: 1921,
			when: "02-21",
			kind: "people"
		},
		{
			name: "Nina Simone",
			about: "singer, pianist",
			born: 1933,
			when: "02-21",
			kind: "people"
		},
		{
			name: "John Steinbeck",
			about: "novelist",
			born: 1902,
			when: "02-27",
			kind: "people"
		},
		{
			name: "Dr. Seuss",
			about: "children's writer",
			born: 1904,
			when: "03-02",
			kind: "people"
		},
		{
			name: "Flannery O'Connor",
			about: "writer",
			born: 1925,
			when: "03-25",
			kind: "people"
		},
		{
			name: "Maya Angelou",
			about: "poet",
			born: 1928,
			when: "04-04",
			kind: "people"
		},
		{
			name: "Billie Holiday",
			about: "singer",
			born: 1915,
			when: "04-07",
			kind: "people"
		},
		{
			name: "Ella Fitzgerald",
			about: "singer",
			born: 1917,
			when: "04-25",
			kind: "people"
		},
		{
			name: "Harper Lee",
			about: "novelist",
			born: 1926,
			when: "04-28",
			kind: "people"
		},
		{
			name: "Duke Ellington",
			about: "jazz composer",
			born: 1899,
			when: "04-29",
			kind: "people"
		},
		{
			name: "Martha Graham",
			about: "dancer, choreographer",
			born: 1894,
			when: "05-11",
			kind: "people"
		},
		{
			name: "Mary Cassatt",
			about: "painter",
			born: 1844,
			when: "05-22",
			kind: "people"
		},
		{
			name: "Ralph Waldo Emerson",
			about: "philosopher",
			born: 1803,
			when: "05-25",
			kind: "people"
		},
		{
			name: "Dorothea Lange",
			about: "photographer",
			born: 1895,
			when: "05-26",
			kind: "people"
		},
		{
			name: "Miles Davis",
			about: "jazz musician",
			born: 1926,
			when: "05-26",
			kind: "people"
		},
		{
			name: "Walt Whitman",
			about: "poet",
			born: 1819,
			when: "05-31",
			kind: "people"
		},
		{
			name: "Frank Lloyd Wright",
			about: "architect",
			born: 1867,
			when: "06-08",
			kind: "people"
		},
		{
			name: "Nathaniel Hawthorne",
			about: "novelist",
			born: 1804,
			when: "07-04",
			kind: "people"
		},
		{
			name: "Henry David Thoreau",
			about: "writer, philosopher",
			born: 1817,
			when: "07-12",
			kind: "people"
		},
		{
			name: "Ernest Hemingway",
			about: "novelist",
			born: 1899,
			when: "07-21",
			kind: "people"
		},
		{
			name: "Edward Hopper",
			about: "painter",
			born: 1882,
			when: "07-22",
			kind: "people"
		},
		{
			name: "Stanley Kubrick",
			about: "film director",
			born: 1928,
			when: "07-26",
			kind: "people"
		},
		{
			name: "Herman Melville",
			about: "novelist",
			born: 1819,
			when: "08-01",
			kind: "people"
		},
		{
			name: "James Baldwin",
			about: "writer",
			born: 1924,
			when: "08-02",
			kind: "people"
		},
		{
			name: "Louis Armstrong",
			about: "jazz musician",
			born: 1901,
			when: "08-04",
			kind: "people"
		},
		{
			name: "Andy Warhol",
			about: "artist",
			born: 1928,
			when: "08-06",
			kind: "people"
		},
		{
			name: "Ray Bradbury",
			about: "writer",
			born: 1920,
			when: "08-22",
			kind: "people"
		},
		{
			name: "Leonard Bernstein",
			about: "composer",
			born: 1918,
			when: "08-25",
			kind: "people"
		},
		{
			name: "John Coltrane",
			about: "jazz musician",
			born: 1926,
			when: "09-23",
			kind: "people"
		},
		{
			name: "F. Scott Fitzgerald",
			about: "novelist",
			born: 1896,
			when: "09-24",
			kind: "people"
		},
		{
			name: "Jim Henson",
			about: "puppeteer, the Muppets",
			born: 1936,
			when: "09-24",
			kind: "people"
		},
		{
			name: "Mark Rothko",
			about: "painter",
			born: 1903,
			when: "09-25",
			kind: "people"
		},
		{
			name: "William Faulkner",
			about: "novelist",
			born: 1897,
			when: "09-25",
			kind: "people"
		},
		{
			name: "George Gershwin",
			about: "composer",
			born: 1898,
			when: "09-26",
			kind: "people"
		},
		{
			name: "Buster Keaton",
			about: "film maker",
			born: 1895,
			when: "10-04",
			kind: "people"
		},
		{
			name: "John Dewey",
			about: "philosopher",
			born: 1859,
			when: "10-20",
			kind: "people"
		},
		{
			name: "Ursula K. Le Guin",
			about: "writer",
			born: 1929,
			when: "10-21",
			kind: "people"
		},
		{
			name: "Sylvia Plath",
			about: "poet",
			born: 1932,
			when: "10-27",
			kind: "people"
		},
		{
			name: "Kurt Vonnegut",
			about: "novelist",
			born: 1922,
			when: "11-11",
			kind: "people"
		},
		{
			name: "Georgia O'Keeffe",
			about: "painter",
			born: 1887,
			when: "11-15",
			kind: "people"
		},
		{
			name: "Louisa May Alcott",
			about: "novelist",
			born: 1832,
			when: "11-29",
			kind: "people"
		},
		{
			name: "Mark Twain",
			about: "writer",
			born: 1835,
			when: "11-30",
			kind: "people"
		},
		{
			name: "Emily Dickinson",
			about: "poet",
			born: 1830,
			when: "12-10",
			kind: "people"
		},
		{
			name: "Jean-Michel Basquiat",
			about: "painter",
			born: 1960,
			when: "12-22",
			kind: "people"
		}
	]
};

// src/core/calendars/world.ts
const WORLD = {
	id: "world",
	label: "World",
	about: "Days for books, art, music, theatre and languages all over the world: World Poetry Day, International Museum Day, World Philosophy Day.",
	searchWord: "",
	dates: [
		{
			name: "World Logic Day",
			when: "01-14",
			kind: "culture"
		},
		{
			name: "World Day for African Culture",
			when: "01-24",
			kind: "culture",
			search: "World Day for African and Afrodescendant Culture"
		},
		{
			name: "International Mother Language Day",
			when: "02-21",
			kind: "culture"
		},
		{
			name: "World Storytelling Day",
			when: "03-20",
			kind: "culture"
		},
		{
			name: "World Poetry Day",
			when: "03-21",
			kind: "culture"
		},
		{
			name: "World Puppetry Day",
			when: "03-21",
			kind: "culture"
		},
		{
			name: "World Theatre Day",
			when: "03-27",
			kind: "culture"
		},
		{
			name: "International Children's Book Day",
			about: "H. C. Andersen's birthday",
			when: "04-02",
			kind: "culture"
		},
		{
			name: "World Art Day",
			about: "Leonardo da Vinci's birthday",
			when: "04-15",
			kind: "culture"
		},
		{
			name: "World Heritage Day",
			about: "monuments and sites",
			when: "04-18",
			kind: "culture"
		},
		{
			name: "World Book Day",
			when: "04-23",
			kind: "culture"
		},
		{
			name: "International Dance Day",
			when: "04-29",
			kind: "culture"
		},
		{
			name: "International Jazz Day",
			when: "04-30",
			kind: "culture"
		},
		{
			name: "International Museum Day",
			when: "05-18",
			kind: "culture"
		},
		{
			name: "World Day for Cultural Diversity",
			when: "05-21",
			kind: "culture"
		},
		{
			name: "World Music Day",
			about: "Fête de la musique",
			when: "06-21",
			kind: "culture"
		},
		{
			name: "World Photography Day",
			when: "08-19",
			kind: "culture"
		},
		{
			name: "International Literacy Day",
			when: "09-08",
			kind: "culture"
		},
		{
			name: "International Translation Day",
			when: "09-30",
			kind: "culture"
		},
		{
			name: "World Architecture Day",
			when: "1-mon:10",
			kind: "culture"
		},
		{
			name: "International Animation Day",
			when: "10-28",
			kind: "culture"
		},
		{
			name: "World Philosophy Day",
			when: "3-thu:11",
			kind: "culture"
		},
		{
			name: "World Arabic Language Day",
			when: "12-18",
			kind: "culture"
		}
	]
};

// src/core/calendars/index.ts
const CALENDARS = [
	AFRICAN,
	ARABIC,
	AUSTRALIAN,
	AUSTRIAN,
	BELGIAN,
	BRAZILIAN,
	CANADIAN,
	CHINESE,
	CZECH,
	DANISH,
	DUTCH,
	FINNISH,
	FRENCH,
	GERMAN,
	GREEK,
	HUNGARIAN,
	INDIAN,
	IRISH,
	ITALIAN,
	JAPANESE,
	KOREAN,
	LATIN_AMERICAN,
	NORWEGIAN,
	PERSIAN,
	POLISH,
	PORTUGUESE,
	ROMANIAN,
	RUSSIAN,
	SPANISH,
	SWEDISH,
	SWISS,
	TURKISH,
	UK,
	UKRAINIAN,
	US,
	WORLD
];

// src/core/format.ts
const WEEKDAYS = [
	"Sun",
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat"
];
const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
];
const MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December"
];
function clamp(value, lo, hi) {
	return Math.min(hi, Math.max(lo, value));
}
/** "2" for "2.0". */
function trimZero(s) {
	return s.endsWith(".0") ? s.slice(0, -2) : s;
}
/** 950, 9.5k, 18.4k, 412k, 1.2M, 120M. */
function formatTokens(n) {
	if (!Number.isFinite(n) || n < 0) return "–";
	if (n < 999.5) return String(Math.round(n));
	if (n < 99950) return `${trimZero((n / 1e3).toFixed(1))}k`;
	if (n < 999500) return `${Math.round(n / 1e3)}k`;
	if (n < 9995e4) return `${trimZero((n / 1e6).toFixed(1))}M`;
	return `${Math.round(n / 1e6)}M`;
}
function formatPercent(p) {
	return Number.isFinite(p) ? `${Math.round(p)}%` : "–";
}
/** A part of something, 0–1, as "19%", or "<1%" for very little. */
function formatShare(share) {
	return share > 0 && share < .005 ? "<1%" : formatPercent(share * 100);
}
/** $0.45, $9.40, $123, or "<$0.01" for very little. */
function formatUsd(usd) {
	if (!Number.isFinite(usd)) return "–";
	if (usd > 0 && usd < .01) return "<$0.01";
	return usd < 99.995 ? `$${usd.toFixed(2)}` : `$${Math.round(usd)}`;
}
/** The same in round numbers, for a guess: $0.45, $4.20, $12. */
function aboutUsd(usd) {
	if (usd < 1) return formatUsd(usd);
	return usd < 9.95 ? `$${usd.toFixed(1)}0` : `$${Math.round(usd)}`;
}
/** 42m, 2h12m, 3d4h. `spaced` puts a space between the parts: 2h 12m. */
function formatDuration(sec, spaced = false) {
	if (!Number.isFinite(sec) || sec <= 0) return "0m";
	if (sec < 60) return "<1m";
	const totalMin = Math.round(sec / 60);
	if (totalMin < 60) return `${totalMin}m`;
	const sp = spaced ? " " : "";
	const h = Math.floor(totalMin / 60);
	const m = totalMin % 60;
	if (h < 24) return m === 0 ? `${h}h` : `${h}h${sp}${m}m`;
	const d = Math.floor(h / 24);
	const hh = h % 24;
	return hh === 0 ? `${d}d` : `${d}d${sp}${hh}h`;
}
function pad2(n) {
	return n < 10 ? `0${n}` : String(n);
}
/** The most letters on a line of a hover text: about 400 px. */
const HOVER_LINE = 72;
/** A hover text in lines: Herdr shows it as it comes, and a long one would run off the screen. */
function hoverText(text) {
	const lines = [];
	let rest = text;
	while (rest.length > HOVER_LINE) {
		let end = rest.lastIndexOf(" ", HOVER_LINE);
		if (end <= 0) end = rest.indexOf(" ", HOVER_LINE);
		if (end < 0) break;
		lines.push(rest.slice(0, end));
		rest = rest.slice(end + 1);
	}
	lines.push(rest);
	return lines.join("\n");
}
/** 16:40, or 4:40 PM on a 12-hour clock, in local time. */
function formatClock(epochSec, clock = "24h") {
	const d = /* @__PURE__ */ new Date(epochSec * 1e3);
	const h = d.getHours();
	if (clock === "12h") return `${h % 12 || 12}:${pad2(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
	return `${pad2(h)}:${pad2(d.getMinutes())}`;
}
/** Sun, Mon, …, in local time. */
function formatWeekday(epochSec) {
	return WEEKDAYS[(/* @__PURE__ */ new Date(epochSec * 1e3)).getDay()] ?? "?";
}
/** "Tue 22 Dec", in local time. */
function formatDate(epochSec) {
	const d = /* @__PURE__ */ new Date(epochSec * 1e3);
	return `${formatWeekday(epochSec)} ${d.getDate()} ${MONTHS[d.getMonth()] ?? ""}`;
}
function sameLocalDay(a, b) {
	const x = /* @__PURE__ */ new Date(a * 1e3);
	const y = /* @__PURE__ */ new Date(b * 1e3);
	return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}
/**
* How long until a moment, for reset countdowns: "42m" or "2h12m" within a
* day, then the weekday ("Sun"), or "7d" when that weekday is today's.
*/
function formatUntil(epochSec, now, spaced = false) {
	const delta = epochSec - now;
	if (delta <= 0) return "now";
	if (delta < 86400) return formatDuration(delta, spaced);
	const day = formatWeekday(epochSec);
	return day === formatWeekday(now) ? `${Math.round(delta / 86400)}d` : day;
}
/** When a moment falls, in a word: "16:40" today and in the next half day, "Fri" within a week, else "9d". */
function formatMoment(epochSec, now, clock = "24h") {
	const delta = epochSec - now;
	if (sameLocalDay(epochSec, now) || Math.abs(delta) < 43200) return formatClock(epochSec, clock);
	if (delta > 0 && delta < 561600) return formatWeekday(epochSec);
	return `${Math.round(Math.abs(delta) / 86400)}d`;
}
/** Whether a moment is on the day after `now`'s, in local time. */
function isTomorrow(epochSec, now) {
	const next = /* @__PURE__ */ new Date(now * 1e3);
	next.setDate(next.getDate() + 1);
	return sameLocalDay(epochSec, next.getTime() / 1e3);
}
/**
* When something happens, in a sentence: "at 16:40" today and in the next half
* day, "tomorrow at 07:00", "on Sat at 07:00" within a week, "in 7 days" beyond.
* `about`: a guess says "around 16:40", and only the day when it's further off.
*/
function formatWhen(epochSec, now, clock = "24h", about = false) {
	const delta = epochSec - now;
	const at = `${about ? "around" : "at"} ${formatClock(epochSec, clock)}`;
	if (sameLocalDay(epochSec, now) || Math.abs(delta) < 43200) return at;
	if (isTomorrow(epochSec, now)) return `tomorrow ${at}`;
	if (delta > 0 && delta < 561600) return `on ${formatWeekday(epochSec)}${about ? "" : ` ${at}`}`;
	return `in ${Math.round(delta / 86400)} days`;
}
/** How long something lasts, in a sentence: "49m", "5h 20m", "2 days". */
function formatSpan(sec) {
	if (sec < 86400) return formatDuration(sec, true);
	const days = Math.round(sec / 86400);
	return `${days} ${days === 1 ? "day" : "days"}`;
}
const DEFAULT_TIME = {
	clock: "24h",
	resets: "relative"
};
/**
* A reset, long ("resets in 2h 12m", "resets Thu", "resets at 07:20",
* "resets Thu 07:20") and short for the status bar ("2h12m", "Thu", "07:20").
*/
function formatReset(epochSec, now, style = DEFAULT_TIME) {
	const delta = epochSec - now;
	if (delta <= 0) return {
		long: "resets now",
		short: "now"
	};
	if (style.resets === "clock") {
		const at = formatClock(epochSec, style.clock);
		if (sameLocalDay(epochSec, now)) return {
			long: `resets at ${at}`,
			short: at
		};
		if (delta < 561600) {
			const day = formatWeekday(epochSec);
			return {
				long: `resets ${day} ${at}`,
				short: day
			};
		}
		const days = `${Math.round(delta / 86400)}d`;
		return {
			long: `resets in ${days}`,
			short: days
		};
	}
	const short = formatUntil(epochSec, now);
	return {
		long: delta < 86400 ? `resets in ${formatUntil(epochSec, now, true)}` : `resets ${short}`,
		short
	};
}
function formatAgo(deltaSec) {
	if (!Number.isFinite(deltaSec) || deltaSec < 5) return "just now";
	if (deltaSec < 60) return `${Math.floor(deltaSec)}s ago`;
	if (deltaSec < 3600) return `${Math.floor(deltaSec / 60)}m ago`;
	if (deltaSec < 86400) return `${Math.floor(deltaSec / 3600)}h ago`;
	return `${Math.floor(deltaSec / 86400)}d ago`;
}
/** The smallest of 1, 2, 2.5 and 5 × 10ⁿ that is at least `x`: a round scale end. */
function niceCeil(x) {
	if (!Number.isFinite(x) || x <= 0) return 1;
	const p = 10 ** Math.floor(Math.log10(x));
	for (const m of [
		1,
		2,
		2.5,
		5,
		10
	]) if (m * p >= x * (1 - 1e-9)) return m * p;
	return 10 * p;
}

// src/core/doing.ts
/** Longest a phrase's own words get, before an ellipsis. */
const MAX_WORDS = 60;
function isObj$14(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** One line of text, at most MAX_WORDS characters; null when empty. */
function words$1(v) {
	if (typeof v !== "string") return null;
	const one = v.replace(/\s+/g, " ").trim();
	if (one === "") return null;
	if (one.length <= MAX_WORDS) return one;
	return `${one.slice(0, 59).replace(/[\uD800-\uDBFF]$/, "")}…`;
}
/** A path's last part: "src/host/hub.ts" → "hub.ts". */
function fileName(v) {
	if (typeof v !== "string") return null;
	return words$1(v.split(/[\\/]/).findLast((part) => part !== "") ?? null);
}
/** A URL's host: "https://docs.example.com/a" → "docs.example.com". */
function host(v) {
	if (typeof v !== "string") return null;
	const m = /^[a-z]+:\/\/([^/?#:]+)/i.exec(v.trim());
	return m?.[1] ? words$1(m[1]) : null;
}
/** The part of a shell line worth showing: its first line, past a leading `cd somewhere &&`. */
function shell(v) {
	if (typeof v !== "string") return null;
	return words$1((v.trim().split("\n")[0] ?? "").replace(/^cd\s+[^&;|]+(?:&&|;)\s*/, ""));
}
/** "Run the tests" → "run the tests"; a name with more capitals stays: "SSH into it", "GitHub…". */
function lowerFirst(s) {
	return /^\S+[A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}
/** "editing hub.ts", plainly "editing a file". */
function named(verb, what, thing) {
	return {
		text: `${verb} ${what ?? thing}`,
		plain: `${verb} ${thing}`
	};
}
/** A phrase with no names in it. */
function same(text) {
	return {
		text,
		plain: text
	};
}
/** "editing hub.ts" and "wants to edit hub.ts". */
function call(doing, todo, what, thing) {
	return {
		...named(doing, what, thing),
		ask: named(`wants to ${todo}`, what, thing)
	};
}
/** Claude describes a command as an order ("Run the tests"); rarely as "Running…" or "Checks…". */
function isOrder(why) {
	return !/^\S*(?:ing|ed|[^s]s)(?:\s|$)/i.test(why);
}
/** What a tool call does, as a phrase and its plain twin. */
function toolPhrases(name, input) {
	switch (name) {
		case "Edit":
		case "MultiEdit": return call("editing", "edit", fileName(input.file_path), "a file");
		case "Write": return call("writing", "write", fileName(input.file_path), "a file");
		case "Read": return call("reading", "read", fileName(input.file_path), "a file");
		case "NotebookEdit": return call("editing", "edit", fileName(input.notebook_path), "a notebook");
		case "Bash": {
			const why = words$1(input.description);
			const run = call("running", "run", shell(input.command), "a command");
			if (!why) return run;
			const order = `wants to ${lowerFirst(why)}`;
			return {
				text: lowerFirst(why),
				plain: run.plain,
				ask: isOrder(why) ? {
					text: order,
					plain: "wants to run a command"
				} : run.ask
			};
		}
		case "BashOutput": return {
			...same("checking a background command"),
			ask: null
		};
		case "KillShell":
		case "KillBash": return {
			...same("stopping a background command"),
			ask: null
		};
		case "Grep": {
			const pattern = words$1(input.pattern);
			return {
				text: pattern ? `searching for ${pattern}` : "searching",
				plain: "searching the code",
				ask: named("wants to search", pattern && `for ${pattern}`, "the code")
			};
		}
		case "Glob": return call("finding", "find", words$1(input.pattern), "files");
		case "WebFetch": return call("reading", "read", host(input.url), "a web page");
		case "WebSearch": {
			const query = words$1(input.query);
			return call("searching", "search", query && `the web for ${query}`, "the web");
		}
		case "Task":
		case "Agent": {
			const what = words$1(input.description);
			return {
				text: what ? `delegating: ${lowerFirst(what)}` : "running a subagent",
				plain: "running a subagent",
				ask: same("has a subagent that waits for you")
			};
		}
		case "TodoWrite": return {
			...same("updating its to-do list"),
			ask: null
		};
		case "AskUserQuestion": {
			const [first] = Array.isArray(input.questions) ? input.questions : [];
			const question = words$1(isObj$14(first) ? first.question : null);
			const ask = "asks you a question";
			return {
				...same("asking you a question"),
				ask: {
					text: question ? `asks “${question}”` : ask,
					plain: ask
				}
			};
		}
		case "ExitPlanMode": return {
			...same("proposing a plan"),
			ask: same("wants your yes to its plan")
		};
		case "Skill": {
			const skill = words$1(input.skill);
			return call("using", "use", skill && `the skill ${skill}`, "a skill");
		}
		default: {
			const mcp = name.startsWith("mcp__");
			return call("using", "use", mcp ? (name.split("__").slice(2).join("__") || name).replace(/_/g, " ") : name, mcp ? "a connector" : "a tool");
		}
	}
}
/** The action a transcript entry's last content block starts, or null. */
function actionOf(o, t) {
	if (o.isApiErrorMessage === true) return null;
	const message = isObj$14(o.message) ? o.message : null;
	const blocks = message && Array.isArray(message.content) ? message.content : [];
	for (const block of blocks.toReversed()) {
		if (!isObj$14(block)) continue;
		if (block.type === "tool_use" && typeof block.name === "string") {
			const { text, plain } = toolPhrases(block.name, isObj$14(block.input) ? block.input : {});
			return {
				t,
				text,
				plain
			};
		}
		if (block.type === "text") return {
			t,
			text: "writing a reply",
			plain: "writing a reply"
		};
		if (block.type === "thinking" || block.type === "redacted_thinking") return {
			t,
			text: "thinking",
			plain: "thinking"
		};
	}
	return null;
}

// src/core/asking.ts
/**
* Where you go next, out of the panes whose agents wait for you (the longest
* wait first): to the first, or from one of them to the next, round and round.
* Null when there's no other.
*/
function nextWaiting(panes, at) {
	const next = panes[(panes.indexOf(at ?? "") + 1) % panes.length];
	return next === void 0 || next === at ? null : next;
}
function isObj$13(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
const RARELY = /* @__PURE__ */ new Set([
	"Read",
	"Grep",
	"Glob"
]);
/** The tool call a transcript entry ends with, or null. */
function callOf(o) {
	const message = isObj$13(o.message) ? o.message : null;
	const block = Array.isArray(message?.content) ? message.content.at(-1) : null;
	if (!isObj$13(block) || block.type !== "tool_use") return null;
	const { id, name, input } = block;
	if (typeof id !== "string" || typeof name !== "string") return null;
	return {
		id,
		ask: toolPhrases(name, isObj$13(input) ? input : {}).ask,
		rarely: RARELY.has(name)
	};
}
/** The next line of a message: another call, or only text (`call` null). */
function withCall(latest, line) {
	const { message, t, call } = line;
	if (latest && t < latest.t) return latest;
	const same = latest?.message === message ? latest : null;
	const calls = same?.calls ?? [];
	return {
		message,
		t,
		calls: call === null || calls.some((c) => c.id === call.id) ? calls : [...calls, call],
		done: same?.done ?? /* @__PURE__ */ new Set()
	};
}
/** Results came for these calls. */
function withResults(latest, ids) {
	const own = ids.filter((id) => latest.calls.some((c) => c.id === id));
	return own.length === 0 ? latest : {
		...latest,
		done: /* @__PURE__ */ new Set([...latest.done, ...own])
	};
}
/** What the agent asks for, if it waits for you now; null when the calls don't tell. */
function askedFor(latest) {
	const open = (latest?.calls ?? []).filter((c) => c.ask !== null && !latest?.done.has(c.id));
	return (open.find((c) => !c.rarely) ?? open[0])?.ask ?? null;
}

// src/core/hold.ts
/** What Cockpit types into an agent when its limit resets. */
const RESUME_TEXT = "continue";
/**
* How long after the reset Cockpit waits before typing it. Newer Claude Code
* carries on by itself about a minute and a half after the reset (it looks
* every 30 s): Cockpit only steps in for an agent that hasn't, so it never
* gets "continue" twice.
*/
const RESUME_DELAY_SEC = 300;
/**
* Past this long after the reset, a stop counts as missed (the computer
* slept through it, say) and Cockpit leaves it to you.
*/
const RESUME_WITHIN_SEC = 1800;
/** Another try this long after one that didn't take (too early, or hc failed). */
const RETRY_SEC = 180;
const MAX_TRIES$1 = 2;
function isObj$12(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** Unix seconds from seconds or milliseconds. */
function seconds(v) {
	if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
	return v > 1e12 ? v / 1e3 : v;
}
function text$2(v) {
	return typeof v === "string" && v !== "" ? v : null;
}
/** The usage limit a transcript entry says a request ran into, or null. */
function limitHit(o) {
	if (o.type !== "assistant") return null;
	if (o.apiError === "usage_limit_reached") {
		const params = isObj$12(o.apiErrorParams) ? o.apiErrorParams : {};
		const info = isObj$12(params.rate_limit_info) ? params.rate_limit_info : {};
		const quota = isObj$12(o.quotaLimits) ? o.quotaLimits : {};
		const resetsAt = seconds(info.resetsAt) ?? seconds(quota.resetsAt);
		if (resetsAt === null) return null;
		return {
			resetsAt,
			kind: text$2(info.rateLimitType) ?? text$2(quota.rateLimitType)
		};
	}
	if (o.isApiErrorMessage !== true) return null;
	const message = isObj$12(o.message) ? o.message : {};
	const parts = Array.isArray(message.content) ? message.content : [];
	for (const part of parts) {
		if (!isObj$12(part) || typeof part.text !== "string") continue;
		const old = /usage limit reached\|(\d{9,13})/i.exec(part.text);
		const resetsAt = old ? seconds(Number(old[1])) : null;
		if (resetsAt !== null) return {
			resetsAt,
			kind: null
		};
	}
	return null;
}
/** A limit in words: "5-hour", "weekly", "weekly Opus"; "usage" when unknown. */
function limitName(kind) {
	switch (kind) {
		case "five_hour": return "5-hour";
		case "seven_day": return "weekly";
		case "seven_day_opus": return "weekly Opus";
		case "seven_day_sonnet": return "weekly Sonnet";
		default: return "usage";
	}
}
/**
* The limit an agent waits at: its last turn ran into one and it hasn't
* worked since. Null when it hasn't, or the reset passed long enough ago to
* count as missed.
*/
function heldAt(last, working, now) {
	if (!last?.limit || working) return null;
	if (now > last.limit.resetsAt + 1800) return null;
	return last.limit;
}
/**
* Whether the bottom of an agent's screen (`hc read`) shows a menu. Claude
* Code marks the chosen option "❯ 1.", and at a usage limit it may open one
* whose first option is "Switch to usage credits" or "Upgrade your plan":
* Enter would pick it, so Cockpit never types into a screen with a menu.
*/
function menuShowing(screen) {
	return screen.split("\n").filter((line) => line.trim() !== "").slice(-20).some((line) => /❯\s*\d+\./.test(line));
}
/** Whether to type "continue" into an agent held at `hit` now, given the tries so far. */
function resumeDue(hit, now, tries) {
	if (now < hit.resetsAt + 300 || now > hit.resetsAt + 1800) return false;
	return !tries || tries.count < 2 && now - tries.at >= 180;
}

// src/core/transcript.ts
/**
* POSIX sh. Arguments: file, offset, cap, and an optional end offset to stop
* before (0: the file's end). A negative offset starts that many bytes before
* the end (a first look at a long file). Prints "#SIZE <size> <start> <length>",
* the matching lines ("#DONE <ids>" for the results of tool calls), then
* "#END <offset>", the offset just past the last whole line read.
*/
const TAIL_SCRIPT = `f=$1; o=$2; cap=$3; e=\${4:-0}
s=$(wc -c < "$f") || exit 1
s=\${s##* }
case $o in -*) o=$((s + o)); [ "$o" -lt 0 ] && o=0 ;; esac
[ "$s" -lt "$o" ] && o=0
lim=$s; [ "$e" -gt 0 ] && [ "$e" -lt "$lim" ] && lim=$e
n=$((lim - o)); [ "$n" -gt "$cap" ] && n=$cap; [ "$n" -lt 0 ] && n=0
printf '#SIZE %s %s %s\\n' "$s" "$o" "$n"
[ "$n" -le 0 ] && exit 0
tail -c +$((o + 1)) "$f" | head -c "$n" | LC_ALL=C awk -v o="$o" -v n="$n" '
{ len = length($0) + 1; if (pos + len > n) exit; pos += len
  if (index($0, "\\"usage\\"") && index($0, "\\"assistant\\"")) print
  if (index($0, "\\"tool_use_id\\":\\"")) { ids = ""; rest = $0
    while (match(rest, /"tool_use_id":"[A-Za-z0-9_-]+"/)) {
      ids = ids " " substr(rest, RSTART + 15, RLENGTH - 16); rest = substr(rest, RSTART + RLENGTH) }
    if (ids != "") print "#DONE" ids } }
END { print "#END " (o + pos) }'
`;
function parseTailOutput(stdout) {
	const lines = stdout.split("\n");
	while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
	const head = /^#SIZE (\d+) (\d+) (\d+)$/.exec(lines[0] ?? "");
	if (!head) return null;
	const [size, start, length] = [
		Number(head[1]),
		Number(head[2]),
		Number(head[3])
	];
	if (length === 0) return {
		size,
		start,
		length,
		end: start,
		lines: []
	};
	const tail = /^#END (\d+)$/.exec(lines[lines.length - 1] ?? "");
	if (!tail || lines.length < 2) return null;
	return {
		size,
		start,
		length,
		end: Number(tail[1]),
		lines: lines.slice(1, -1)
	};
}
/** The tool calls a line of it says are done; null for any other line. */
function doneCalls(line) {
	return line.startsWith("#DONE ") ? line.slice(6).split(" ") : null;
}
/** Where the next read starts. A line longer than `cap` is skipped rather than read forever. */
function nextOffset(chunk, cap) {
	if (chunk.end > chunk.start) return chunk.end;
	if (chunk.length >= cap) return chunk.start + chunk.length;
	return chunk.start;
}
function n(v) {
	return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}
function isObj$11(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function parseAssistantLine(line) {
	let o;
	try {
		o = JSON.parse(line);
	} catch {
		return null;
	}
	if (!isObj$11(o) || o.type !== "assistant") return null;
	const t = typeof o.timestamp === "string" ? Date.parse(o.timestamp) : NaN;
	const main = Number.isFinite(t) && o.isSidechain !== true;
	const turn = main ? {
		t: t / 1e3,
		limit: limitHit(o)
	} : null;
	const message = isObj$11(o.message) && typeof o.message.id === "string" ? o.message.id : null;
	return {
		usage: usageOf(o, t),
		turn,
		action: main ? actionOf(o, t / 1e3) : null,
		part: main && message !== null ? {
			message,
			t: t / 1e3,
			call: callOf(o)
		} : null
	};
}
function usageOf(o, t) {
	const m = o.message;
	if (!isObj$11(m) || !isObj$11(m.usage)) return null;
	const u = m.usage;
	if (!Number.isFinite(t)) return null;
	const id = typeof m.id === "string" ? m.id : typeof o.requestId === "string" ? o.requestId : typeof o.uuid === "string" ? o.uuid : null;
	if (!id) return null;
	const hour = isObj$11(u.cache_creation) ? n(u.cache_creation.ephemeral_1h_input_tokens) : 0;
	return {
		id,
		t,
		model: typeof m.model === "string" ? m.model : null,
		sidechain: o.isSidechain === true,
		input: n(u.input_tokens),
		cacheCreate: n(u.cache_creation_input_tokens),
		cacheRead: n(u.cache_read_input_tokens),
		output: n(u.output_tokens),
		cacheHour: hour
	};
}
/** The tokens a message counts for: new ones (no cache reads), all, or output only. */
function countTokens(e, mode) {
	if (mode === "output") return e.output;
	const fresh = e.input + e.cacheCreate + e.output;
	return mode === "all" ? fresh + e.cacheRead : fresh;
}
/**
* Which transcripts to read in one pass, at most `cap`. The hot ones come
* first (new, behind, or a working agent's), up to three quarters of the cap;
* the rest take turns from `turn`, so with more transcripts than a pass
* reads, every one still comes up. Returns where the next turn starts.
*/
function readOrder(files, hot, turn, cap) {
	if (files.length <= cap) return {
		files: [...files],
		next: 0
	};
	const first = files.filter((f) => hot.has(f)).slice(0, cap - Math.ceil(cap / 4));
	const chosen = new Set(first);
	const rest = files.filter((f) => !chosen.has(f));
	const room = cap - first.length;
	const start = rest.length > 0 ? turn % rest.length : 0;
	const turnFiles = [...rest.slice(start), ...rest.slice(0, start)].slice(0, room);
	return {
		files: [...first, ...turnFiles],
		next: rest.length > 0 ? (start + turnFiles.length) % rest.length : 0
	};
}
/**
* The session a transcript belongs to: its own name (<session>.jsonl), or for
* a subagent's, the session folder it sits in (<session>/subagents/…).
*/
function sessionOfTranscript(path) {
	const parts = path.split("/");
	const name = parts[parts.length - 1] ?? "";
	if (!name.endsWith(".jsonl")) return null;
	const sub = parts.lastIndexOf("subagents");
	if (sub > 0) return parts[sub - 1] || null;
	return name.slice(0, -6) || null;
}
/**
* Whether a path a reading names is a transcript Cockpit may read: a .jsonl
* file inside Claude Code's projects folder, with no way out of it. Readings
* are files any program of yours could write, so their paths aren't trusted.
*/
function isTranscriptPath(path, claudeDir) {
	const projects = `${claudeDir.replace(/\/+$/, "")}/projects/`;
	return path.startsWith(projects) && path.endsWith(".jsonl") && !path.split("/").some((part) => part === ".." || part === ".");
}

// src/core/counting.ts
/** Message ids kept per transcript: one message's lines can straddle two reads. */
const LAST_IDS = 4;
/** Transcripts that didn't grow for this many days are forgotten. */
const FORGET_DAYS = 15;
/** Transcripts kept track of, those that grew last: Herdr doesn't read a file over 1 MiB. */
const MOST_MARKS = 3e3;
const DAY_SEC = 86400;
/**
* POSIX sh. Arguments: file, offset, cap, and an optional end offset to stop
* before (0: the file's end). Prints "#SIZE <size> <start> <length>", then one
* line per assistant message line with usage, "<timestamp> <message id> <input>
* <cache writes> <cache reads> <output> <model> <cache writes kept an hour>"
* ("-" with no model); then a "#DIR <JSON string>" for each folder these lines
* name, a "#TITLE <the transcript's line>" for the last title of each kind,
* and "#END <offset>", the offset just past the last whole line read. A file
* shorter than the offset is read from its start.
*
* Only a line whose first "role" is the assistant's counts (a user line can
* carry a subagent's usage in its tool result). The usage is the line's last
* "usage" object, read key by key at its own depth (its "iterations" repeat
* the same keys); the time and the folder are the line's last "timestamp" and
* "cwd" (the top-level ones follow the message); the model is the line's first
* (it comes before what the message says). Checked against Claude Code's
* transcripts with a JSON parser: the same totals, day by day and model by model.
*/
const COUNT_SCRIPT = `f=$1; o=$2; cap=$3; e=\${4:-0}
s=$(wc -c < "$f") || exit 1
s=\${s##* }
[ "$s" -lt "$o" ] && o=0
lim=$s; [ "$e" -gt 0 ] && [ "$e" -lt "$lim" ] && lim=$e
n=$((lim - o)); [ "$n" -gt "$cap" ] && n=$cap; [ "$n" -lt 0 ] && n=0
printf '#SIZE %s %s %s\\n' "$s" "$o" "$n"
[ "$n" -le 0 ] && exit 0
tail -c +$((o + 1)) "$f" | head -c "$n" | LC_ALL=C awk -v o="$o" -v n="$n" '
function lastAt(t,   i, j, rest) {
  i = 0; rest = $0
  while ((j = index(rest, t)) > 0) { i += j; rest = substr(rest, j + 1) }
  return i
}
function valueAt(i, most,   v) { v = substr($0, i, most); return substr(v, 1, index(v, "\\"") - 1) }
function usage(p,   seg, m, i, c, d, str, esc, k0, key, v) {
  seg = substr($0, p, 4000); m = length(seg)
  d = 0; str = 0; esc = 0; key = ""
  ui = uc = ur = uo = -1; uh = 0
  for (i = 1; i <= m; i++) {
    c = substr(seg, i, 1)
    if (str) {
      if (esc) esc = 0
      else if (c == "\\\\") esc = 1
      else if (c == "\\"") { str = 0; if (d == 1 || d == 2) key = substr(seg, k0, i - k0) }
      continue
    }
    if (c == "\\"") { str = 1; k0 = i + 1 }
    else if (c == "{" || c == "[") d++
    else if (c == "}" || c == "]") { d--; if (d == 0) return 1 }
    else if (c == ":" && key != "") {
      v = substr(seg, i + 1, 24); sub(/^ +/, "", v)
      if (match(v, /^[0-9]+/)) {
        v = substr(v, 1, RLENGTH) + 0
        if (d == 2) { if (key == "ephemeral_1h_input_tokens") uh = v }
        else if (key == "input_tokens") ui = v
        else if (key == "cache_creation_input_tokens") uc = v
        else if (key == "cache_read_input_tokens") ur = v
        else if (key == "output_tokens") uo = v
      }
      key = ""
    }
    else if (c == ",") key = ""
  }
  return 0
}
{ len = length($0) + 1; if (pos + len > n) exit; pos += len
  if (len < 4000) {
    kind = substr($0, 1, 60)
    if (index(kind, "\\"type\\":\\"ai-title\\"")) title = $0
    else if (index(kind, "\\"type\\":\\"custom-title\\"")) named = $0
  }
  if (!index($0, "\\"usage\\"") || !index($0, "\\"assistant\\"")) next
  r = index($0, "\\"role\\":\\""); if (!r || substr($0, r + 8, 10) != "assistant\\"") next
  u = lastAt("\\"usage\\":{"); if (!u || !usage(u + 8) || (ui < 0 && uo < 0)) next
  t = lastAt("\\"timestamp\\":\\""); if (!t) next
  ts = valueAt(t + 13, 200)
  i = index($0, "\\"id\\":\\"msg_"); id = i ? valueAt(i + 6, 200) : ""
  if (id == "") { i = index($0, "\\"requestId\\":\\""); if (i) id = valueAt(i + 13, 200) }
  if (id == "") { i = index($0, "\\"uuid\\":\\""); if (i) id = valueAt(i + 8, 200) }
  if (id == "" || ts == "") next
  i = index($0, "\\"model\\":\\""); m = i ? valueAt(i + 9, 200) : ""; gsub(/[^!-~]/, "_", m)
  print ts, id, (ui < 0 ? 0 : ui), (uc < 0 ? 0 : uc), (ur < 0 ? 0 : ur), (uo < 0 ? 0 : uo), (m == "" ? "-" : m), uh
  i = lastAt("\\"cwd\\":\\""); dir = i ? valueAt(i + 7, 2000) : ""
  if (dir != "" && !(dir in had) && dirs < 20) { had[dir] = 1; list[dirs++] = dir }
}
END {
  for (i = 0; i < dirs; i++) print "#DIR \\"" list[i] "\\""
  if (title != "") print "#TITLE " title
  if (named != "") print "#TITLE " named
  print "#END " (o + pos)
}'
`;
function tokensOf(s) {
	const v = Number(s);
	return Number.isFinite(v) && v > 0 ? v : 0;
}
/** A message's line in COUNT_SCRIPT's output. */
function eventOf(line) {
	const f = line.split(" ");
	if (f.length !== 8) return null;
	const [ts = "", id = ""] = f;
	const model = f[6] ?? "-";
	const t = Date.parse(ts);
	if (!Number.isFinite(t) || id === "") return null;
	return {
		id,
		t,
		model: model === "-" ? null : model,
		sidechain: false,
		input: tokensOf(f[2]),
		cacheCreate: tokensOf(f[3]),
		cacheRead: tokensOf(f[4]),
		output: tokensOf(f[5]),
		cacheHour: tokensOf(f[7])
	};
}
function parsed$1(json) {
	try {
		return JSON.parse(json);
	} catch {
		return null;
	}
}
/** The lines COUNT_SCRIPT prints between its first and its last. */
function parseFound(lines) {
	const found = {
		events: [],
		dirs: [],
		title: null,
		named: null
	};
	for (const line of lines) if (line.startsWith("#DIR ")) {
		const dir = parsed$1(line.slice(5));
		if (typeof dir === "string") found.dirs.push(dir);
	} else if (line.startsWith("#TITLE ")) {
		const o = parsed$1(line.slice(7));
		if (!isObj$10(o)) continue;
		if (typeof o.aiTitle === "string") found.title = o.aiTitle;
		if (typeof o.customTitle === "string") found.named = o.customTitle;
	} else {
		const e = eventOf(line);
		if (e !== null) found.events.push(e);
	}
	return found;
}
/** A key for a longer text (cyrb53: 53 bits in base 36, so 11 letters at most). */
function keyOf(text) {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 0x9e3779b1);
		h2 = Math.imul(h2 ^ c, 0x5f356495);
	}
	h1 = Math.imul(h1 ^ h1 >>> 16, 0x85ebca6b) ^ Math.imul(h2 ^ h2 >>> 13, 0xc2b2ae35);
	h2 = Math.imul(h2 ^ h2 >>> 16, 0x85ebca6b) ^ Math.imul(h1 ^ h1 >>> 13, 0xc2b2ae35);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/** How a message's id is kept: a long one by its key, a short one (or a key) as it is. */
const shortId = (id) => id.length > 11 ? keyOf(id) : id;
function transcriptAt(path) {
	const parts = path.split("/");
	const sub = parts.lastIndexOf("subagents");
	return {
		key: keyOf(path),
		session: sessionOfTranscript(path),
		folder: parts[sub > 1 ? sub - 2 : parts.length - 2] ?? "",
		subagent: sub > 1
	};
}
/**
* Moves a transcript's mark to `next`, and picks the messages of that read
* that count: not one counted before (its other lines, or `seen`), nor one
* before the mark's `from`, which is set when the mark is made.
*/
function newEvents(marks, key, events, next, now, from, seen) {
	const mark = marks[key] ?? {
		at: 0,
		last: [],
		from,
		grew: now
	};
	const last = [...mark.last];
	const fresh = [];
	for (const e of events) {
		const id = shortId(e.id);
		if (last.includes(id) || seen?.has(e.id)) continue;
		seen?.add(e.id);
		last.push(id);
		if (last.length > LAST_IDS) last.shift();
		if (e.t / 1e3 >= mark.from) fresh.push(e);
	}
	marks[key] = {
		...mark,
		at: Math.max(mark.at, next),
		last,
		grew: next > mark.at ? now : mark.grew
	};
	return fresh;
}
/** What didn't grow, or wasn't seen, since then is forgotten. */
const forgottenBefore = (now) => now - FORGET_DAYS * DAY_SEC;
/** True when there were too many, and not only the old ones went. */
function pruneMarks(marks, now) {
	const stale = forgottenBefore(now);
	for (const [key, m] of Object.entries(marks)) if (m.grew < stale) delete marks[key];
	const left = Object.entries(marks);
	const over = left.length - MOST_MARKS;
	if (over <= 0) return false;
	const first = left.toSorted(([, a], [, b]) => a.grew - b.grew).slice(0, over);
	for (const [key] of first) delete marks[key];
	return true;
}
function isObj$10(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** A number of something: zero for anything else. */
function num$5(v) {
	return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}
/** An object's entries that are objects themselves. */
function entries(v) {
	return isObj$10(v) ? Object.entries(v).filter((e) => isObj$10(e[1])) : [];
}
function marksOf(v) {
	const marks = {};
	for (const [key, m] of entries(v)) {
		const last = Array.isArray(m.last) ? m.last.filter((x) => typeof x === "string").slice(-4).map(shortId) : [];
		marks[key] = {
			at: num$5(m.at),
			last,
			from: num$5(m.from),
			grew: num$5(m.grew),
			...typeof m.t === "number" ? {
				t: num$5(m.t),
				context: num$5(m.context)
			} : {}
		};
	}
	return marks;
}

// src/core/history.ts
/** Days the charts show, today's included. */
const HISTORY_DAYS = 14;
/** Days kept one by one, today's included: enough for any whole month. */
const KEEP_DAYS = 31;
/** Haiku is small and Sonnet medium; the rest count as large, one Cockpit doesn't know too. */
function sizeOf$1(model) {
	const id = model?.toLowerCase() ?? "";
	return id.includes("haiku") ? "small" : id.includes("sonnet") ? "medium" : "large";
}
const KINDS = [
	"input",
	"cacheCreate",
	"cacheRead",
	"output"
];
const SMALLER = ["medium", "small"];
function noUse() {
	return {
		input: 0,
		cacheCreate: 0,
		cacheRead: 0,
		output: 0
	};
}
function plus$1(to, tokens) {
	for (const kind of KINDS) to[kind] += tokens[kind];
}
/** Adds one message's tokens. */
function addEvent(to, e) {
	plus$1(to, e);
	const size = sizeOf$1(e.model);
	if (size !== "large") plus$1(to[size] ??= noUse(), e);
}
/** Adds all of one to another. */
function addUse(to, more) {
	plus$1(to, more);
	for (const size of SMALLER) {
		const part = more[size];
		if (part) plus$1(to[size] ??= noUse(), part);
	}
}
function emptyHistory(now) {
	return {
		days: {},
		older: noUse(),
		first: null,
		sessions: {
			day: dayKey(now),
			use: {}
		},
		files: {},
		costs: {},
		since: now,
		listedAt: 0,
		scanned: false
	};
}
/** The local date of a moment (unix seconds): "2026-12-24". */
function dayKey(t) {
	const d = /* @__PURE__ */ new Date(t * 1e3);
	return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** The local midnight a date begins with ("2026-12-24"), unix seconds. */
function dayStart(key) {
	const [year = 1970, month = 1, date = 1] = key.split("-").map(Number);
	return new Date(year, month - 1, date).getTime() / 1e3;
}
/** The local midnights of the last `count` days, oldest first, today's last (unix seconds). */
function lastDays(now, count = 14) {
	const d = /* @__PURE__ */ new Date(now * 1e3);
	const out = [];
	for (let back = count - 1; back >= 0; back--) out.push(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime() / 1e3);
	return out;
}
/** The first of the days kept one by one. */
function oldestKey(now) {
	return dayKey(lastDays(now, 31)[0] ?? now);
}
function zero() {
	return {
		...noUse(),
		costUsd: null
	};
}
/**
* Counts what a read of a transcript found and moves its mark to `next` (see
* `newEvents` for the messages left out). One older than the days kept is, too.
*/
function countEvents(h, { key, session }, events, next, now, from, seen) {
	const oldest = oldestKey(now);
	const sessions = todaysSessions(h, now);
	for (const e of newEvents(h.files, key, events, next, now, from, seen)) {
		const day = dayKey(e.t / 1e3);
		if (day < oldest) continue;
		addEvent(h.days[day] ??= zero(), e);
		noteFirst(h, day);
		if (session !== null && day === sessions.day) addEvent(sessions.use[session] ??= noUse(), e);
	}
}
function noteFirst(h, day) {
	if (h.first === null || day < h.first) h.first = day;
}
/** Today's use by session, starting anew at midnight. */
function todaysSessions(h, now) {
	const day = dayKey(now);
	if (h.sessions.day !== day) h.sessions = {
		day,
		use: {}
	};
	return h.sessions;
}
/**
* Notes that a pass listed the transcripts at `now` and read them all. After
* the first one the days an older version counted are done with; where Claude
* Code has deleted transcripts since, what it had counted stays. While it has
* never found one, nothing can be counted twice: those that turn up later
* (Claude Code's folder is set to another one, say) count from their start.
*/
function endPass(h, now) {
	h.scanned = true;
	for (const [key, was] of Object.entries(h.before ?? {})) {
		const day = h.days[key] ??= zero();
		for (const kind of KINDS) day[kind] = Math.max(day[kind], was[kind]);
		noteFirst(h, key);
	}
	delete h.before;
	h.listedAt = h.first === null && Object.keys(h.files).length === 0 ? 0 : now;
}
/**
* Adds what a session spent since it was last seen to the day it was seen.
* A session seen for the first time only sets where it starts from (its
* total may hold days of work); a lower total after a later reading means
* Claude Code started it over, so all of it is new. A reading older than the
* one kept is ignored.
*/
function addCost(h, sessionId, usd, at) {
	if (!Number.isFinite(usd) || usd < 0 || !Number.isFinite(at)) return;
	const before = h.costs[sessionId];
	if (before !== void 0 && at <= before.at) return;
	h.costs[sessionId] = {
		usd,
		at
	};
	if (before === void 0) return;
	const spent = usd < before.usd ? usd : usd - before.usd;
	if (spent <= 0) return;
	const day = dayKey(at);
	if (day < oldestKey(at)) return;
	const totals = h.days[day] ?? zero();
	totals.costUsd = (totals.costUsd ?? 0) + spent;
	h.days[day] = totals;
}
/** Adds up the days older than the ones kept, and drops transcripts and sessions not seen for two weeks. */
function pruneHistory(h, now) {
	const oldest = oldestKey(now);
	for (const [key, day] of Object.entries(h.days)) {
		if (key >= oldest) continue;
		addUse(h.older, day);
		delete h.days[key];
	}
	todaysSessions(h, now);
	if (pruneMarks(h.files, now) && !h.scanned) endPass(h, now);
	const stale = forgottenBefore(now);
	for (const [sid, c] of Object.entries(h.costs)) if (c.at < stale) delete h.costs[sid];
}
/** The chart's days, oldest first: a day with nothing used is all zeros. */
function historyDays(days, now) {
	const all = lastDays(now);
	return all.map((from, i) => ({
		from,
		totals: days[dayKey(from)] ?? zero(),
		today: i === all.length - 1
	}));
}
/** days.json's text. */
function serializeHistory(h) {
	return `${JSON.stringify({
		version: 2,
		...h
	})}\n`;
}
function countsOf(v) {
	return {
		input: num$5(v.input),
		cacheCreate: num$5(v.cacheCreate),
		cacheRead: num$5(v.cacheRead),
		output: num$5(v.output)
	};
}
function useOf(v) {
	if (!isObj$10(v)) return noUse();
	const use = countsOf(v);
	for (const size of SMALLER) {
		const part = v[size];
		if (isObj$10(part)) use[size] = countsOf(part);
	}
	return use;
}
/** "2026-12-24". */
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
function dayEntries(v) {
	return entries(v).filter(([key]) => DAY_KEY.test(key));
}
/**
* What days.json holds; null when it's missing or unreadable (counting starts
* over). Version 1, before 0.7.0, didn't note the models: the transcripts are
* read again for them. Its costs can't be read again, so they stay.
*/
function parseHistory(text) {
	if (text === null) return null;
	let o;
	try {
		o = JSON.parse(text);
	} catch {
		return null;
	}
	if (!isObj$10(o) || typeof o.since !== "number") return null;
	if (o.version !== 1 && o.version !== 2) return null;
	const old = o.version === 1;
	const h = emptyHistory(o.since);
	for (const [key, v] of dayEntries(o.days)) {
		const costUsd = typeof v.costUsd === "number" && Number.isFinite(v.costUsd) ? v.costUsd : null;
		if (!old) h.days[key] = {
			...useOf(v),
			costUsd
		};
		else if (costUsd !== null) h.days[key] = {
			...zero(),
			costUsd
		};
	}
	for (const [key, v] of dayEntries(old ? o.days : o.before)) (h.before ??= {})[key] = countsOf(v);
	for (const [sid, v] of entries(o.costs)) h.costs[sid] = {
		usd: num$5(v.usd),
		at: num$5(v.at)
	};
	if (old) return h;
	h.older = useOf(o.older);
	if (typeof o.first === "string" && DAY_KEY.test(o.first)) h.first = o.first;
	if (isObj$10(o.sessions) && typeof o.sessions.day === "string") h.sessions = {
		day: o.sessions.day,
		use: Object.fromEntries(entries(o.sessions.use).map(([sid, v]) => [sid, useOf(v)]))
	};
	h.files = marksOf(o.files);
	h.listedAt = num$5(o.listedAt);
	h.scanned = o.scanned === true;
	return h;
}

// src/core/co2.ts
/**
* Watt-hours per million tokens on a large model. Watershed (2026) has 0.29 Wh
* per 1,000 tokens of input and 0.87 of output, times 1.1 for the data centre.
* A token read again from the prompt cache counts as a tenth of a new one.
* Researchers assume anything from 1% to 25% (Hausfather, 2026), and nearly
* all the tokens an agent reads are such: that's why the page says it could be
* a third of this, or double.
*/
const WH_PER_MILLION = {
	input: 319,
	cacheCreate: 319,
	cacheRead: 31.9,
	output: 957
};
/** Litres of water per kWh, most of it to make the electricity (Berkeley Lab, 2024). */
const LITRES_PER_KWH = 4.9;
/** The power grids to pick from, in grams of CO₂ (and other gases, as CO₂) per kWh: eGRID 2024; Ember, 2025. */
const GRIDS = [
	{
		grams: 341,
		label: "US",
		name: "the average US power grid"
	},
	{
		grams: 210,
		label: "EU",
		name: "the average EU power grid"
	},
	{
		grams: 458,
		label: "World",
		name: "the world's average power grid"
	}
];
/** Charging a phone once (US EPA). */
const KWH_PER_CHARGE = .019;
/** An hour of video streaming, the servers, network and screen (IEA, 2020). */
const KWH_PER_STREAMED_HOUR = .077;
/** An average petrol car (UK government, 2026). */
const GRAMS_PER_CAR_KM = 162;
function whOf(t) {
	return (t.input * WH_PER_MILLION.input + t.cacheCreate * WH_PER_MILLION.cacheCreate + t.cacheRead * WH_PER_MILLION.cacheRead + t.output * WH_PER_MILLION.output) / 1e6;
}
/** The electricity some use took, in watt-hours. */
function wattHours(use) {
	let wh = whOf(use);
	if (use.medium) wh -= whOf(use.medium) * .4;
	if (use.small) wh -= whOf(use.small) * .8;
	return Math.max(0, wh);
}
/** "1.1", "12.4", "120": one decimal, and none from 100 on. */
function decimal(v) {
	return v < 99.95 ? trimZero(v.toFixed(1)) : String(Math.round(v));
}
/** "41 g", "1.1 kg"; below a gram "0.4 g". */
function formatGrams(g) {
	if (!(g > 0)) return "0 g";
	if (g < .05) return "<0.1 g";
	if (g < .95) return `${g.toFixed(1)} g`;
	return g < 999.5 ? `${Math.round(g)} g` : `${decimal(g / 1e3)} kg`;
}
/** "85 Wh", "0.12 kWh", "1.2 kWh". */
function formatEnergy(wh) {
	if (!(wh > 0)) return "0 Wh";
	if (wh < .05) return "<0.1 Wh";
	if (wh < .95) return `${wh.toFixed(1)} Wh`;
	if (wh < 99.5) return `${Math.round(wh)} Wh`;
	return `${wh < 995 ? (wh / 1e3).toFixed(2) : decimal(wh / 1e3)} kWh`;
}
/** "0.6 litres", "1 litre", "60 ml". */
function formatWater(litres) {
	if (!(litres > 0)) return "0 ml";
	if (litres < .001) return "<1 ml";
	if (litres < .0995) return `${Math.round(litres * 1e3)} ml`;
	const n = decimal(litres);
	return `${n} ${n === "1" ? "litre" : "litres"}`;
}
/** "1.6 hours", "38 minutes". */
function formatHours(hours) {
	const minutes = hours * 60;
	if (minutes < .5) return "<1 minute";
	if (minutes < 1.5) return "1 minute";
	if (minutes < 59.5) return `${Math.round(minutes)} minutes`;
	const n = decimal(hours);
	return `${n} ${n === "1" ? "hour" : "hours"}`;
}
/** "260 m", "1.4 km". */
function formatDistance(km) {
	const m = km * 1e3;
	if (m < .5) return m > 0 ? "<1 m" : "0 m";
	if (m < 99.5) return `${Math.round(m)} m`;
	return m < 995 ? `${Math.round(m / 10) * 10} m` : `${decimal(km)} km`;
}
/** "6", "0.4", "1.2k". */
function formatCount(n) {
	if (n < .05) return "<0.1";
	return n < .95 ? n.toFixed(1) : formatTokens(Math.round(n));
}
/** "0.12 kWh · 2.7M tokens", cache reads included. */
function usedWords(use) {
	return `${formatEnergy(wattHours(use))} · ${formatTokens(countTokens(use, "all"))} tokens`;
}
/** "Since 25 Nov", with the year when it's not this one. */
function since(first, today) {
	const [y = "", m = "", d = ""] = first.split("-");
	const year = today.startsWith(y) ? "" : ` ${y}`;
	return `Since ${Number(d)} ${MONTHS[Number(m) - 1] ?? ""}${year}`;
}
function comparisons(wh, grams) {
	const kwh = wh / 1e3;
	const charges = formatCount(kwh / KWH_PER_CHARGE);
	return [
		{
			value: charges,
			label: charges === "1" ? "phone charge" : "phone charges",
			tip: `A charge takes about ${KWH_PER_CHARGE} kWh (US EPA).`
		},
		{
			value: formatHours(kwh / KWH_PER_STREAMED_HOUR),
			label: "of video streaming",
			tip: `An hour takes about ${KWH_PER_STREAMED_HOUR} kWh, the screen included (IEA).`
		},
		{
			value: formatDistance(grams / GRAMS_PER_CAR_KM),
			label: "by petrol car",
			tip: `An average petrol car puts out about ${GRAMS_PER_CAR_KM} g a kilometre (UK government, 2026).`
		}
	];
}
function byAgent(agents, today, gramsOf) {
	const open = agents.map((a) => ({
		...a,
		grams: gramsOf(a.use)
	})).filter((a) => a.grams > 0).toSorted((a, b) => b.grams - a.grams);
	if (open.length === 0) return [];
	const rest = Math.max(0, gramsOf(today) - open.reduce((sum, a) => sum + a.grams, 0));
	const top = Math.max(rest, open[0]?.grams ?? 0);
	const lines = open.map((a) => ({
		address: a.address,
		pane: a.pane,
		name: a.name,
		value: formatGrams(a.grams),
		fraction: a.grams / top,
		tip: `${a.name}: ${formatGrams(a.grams)} · ${usedWords(a.use)} today`
	}));
	if (rest >= .05) lines.push({
		address: null,
		pane: null,
		name: "Closed, or outside Herdr",
		value: formatGrams(rest),
		fraction: rest / top,
		tip: "Sessions whose agent is closed, and Claude Code outside Herdr."
	});
	return lines;
}
/**
* The CO₂ page from what days.json counted, on a power grid of `grid` grams
* per kWh; `agents` are the ones open in Herdr, with what each used today.
*/
function co2Model(h, agents, grid, now) {
	if (!h.scanned) return {
		state: "counting",
		view: null
	};
	if (h.first === null) return {
		state: "nothing",
		view: null
	};
	const gramsOf = (use) => wattHours(use) * grid / 1e3;
	const key = dayKey(now);
	const today = h.days[key] ?? noUse();
	const wh = wattHours(today);
	const grams = gramsOf(today);
	const bars = historyDays(h.days, now).map(({ from, totals, today: isToday }) => {
		const day = gramsOf(totals);
		const used = wattHours(totals) > 0 ? `${formatGrams(day)} · ${usedWords(totals)}` : "nothing used";
		return {
			label: String((/* @__PURE__ */ new Date(from * 1e3)).getDate()),
			grams: day,
			today: isToday,
			tip: `${formatDate(from)}${isToday ? ", today" : ""}: ${used}`
		};
	});
	const usedBars = bars.filter((b) => b.grams > 0);
	const average = usedBars.reduce((sum, b) => sum + b.grams, 0) / Math.max(1, usedBars.length);
	const month = noUse();
	const all = noUse();
	addUse(all, h.older);
	for (const [day, use] of Object.entries(h.days)) {
		addUse(all, use);
		if (day.slice(0, 7) === key.slice(0, 7)) addUse(month, use);
	}
	const gridName = GRIDS.find((g) => g.grams === grid)?.name ?? `a power grid of ${grid} g per kWh`;
	return {
		state: "ready",
		view: {
			today: formatGrams(grams),
			todayTip: `${usedWords(today)} so far today, at ${grid} g of CO₂ per kWh.`,
			bars,
			max: Math.max(Number.MIN_VALUE, ...bars.map((b) => b.grams)),
			average: usedBars.length === 0 ? null : {
				text: `avg ${formatGrams(average)} a day`,
				tip: `The average of the ${usedBars.length === 1 ? "one day" : `${usedBars.length} days`} with any use in the last ${14}.`
			},
			totals: [
				...h.first.slice(0, 7) === key.slice(0, 7) ? [] : [{
					value: formatGrams(gramsOf(month)),
					label: MONTH_NAMES[Number(key.slice(5, 7)) - 1] ?? "",
					tip: `${usedWords(month)} this month so far.`
				}],
				{
					value: formatGrams(gramsOf(all)),
					label: since(h.first, key),
					tip: `${usedWords(all)}: everything Cockpit has counted.`
				},
				{
					value: formatEnergy(wh),
					label: "Electricity today",
					tip: "In the data centre, its cooling included."
				},
				{
					value: formatWater(wh / 1e3 * LITRES_PER_KWH),
					label: "Water today",
					tip: `About ${LITRES_PER_KWH} litres per kWh, most of it to make the electricity (Berkeley Lab, for the US).`
				}
			],
			comparisons: wh > 0 ? comparisons(wh, grams) : [],
			agents: byAgent(agents, today, gramsOf),
			note: `An estimate from Watershed's 2026 numbers and ${gridName}. It could be a third of this, or double. Anthropic publishes no figures.`
		}
	};
}

// src/core/dates.ts
/** In the order Settings lists them. */
const DATE_KINDS = [
	"dayOff",
	"flag",
	"tradition",
	"people",
	"culture"
];
/** One of a kind, in a sentence: "Swedish · day off". */
const KIND_WORDS = {
	dayOff: "day off",
	flag: "flag or national day",
	tradition: "tradition",
	people: "people's day",
	culture: "culture day"
};
const DAY_MS = 864e5;
/** The day number of a calendar date (month 1–12; days past the month's end roll over). */
function dayOf(year, month, day) {
	return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}
/** [year, month 1–12, day of the month] of a day number. */
function civil(day) {
	const d = /* @__PURE__ */ new Date(day * DAY_MS);
	return [
		d.getUTCFullYear(),
		d.getUTCMonth() + 1,
		d.getUTCDate()
	];
}
/** 0 for Sunday to 6 for Saturday (1 January 1970 was a Thursday). */
function weekday(day) {
	return mod(day + 4, 7);
}
/** The calendar day it is (or was) at that moment, where this computer is. */
function localDay(epochSec) {
	const d = /* @__PURE__ */ new Date(epochSec * 1e3);
	return dayOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
function mod(a, b) {
	return (a % b + b) % b;
}
/** Easter Sunday of a year (the anonymous Gregorian algorithm). */
function easter(year) {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const n = h + l - 7 * m + 114;
	return dayOf(year, Math.floor(n / 31), n % 31 + 1);
}
const FIRST_BREAK = -61;
const BREAKS = [
	9,
	38,
	199,
	426,
	686,
	756,
	818,
	1111,
	1181,
	1210,
	1635,
	2060,
	2097,
	2192,
	2262,
	2324,
	2394,
	2456,
	3178
];
/** Division and remainder that round towards zero, as in the reference code. */
function div(a, b) {
	return Math.trunc(a / b);
}
function rem(a, b) {
	return a - div(a, b) * b;
}
/** Nowruz, 1 Farvardin, of a Persian year. */
function nowruz(jy) {
	let leapJ = -14;
	let jp = FIRST_BREAK;
	let jump = 0;
	for (const jm of BREAKS) {
		jump = jm - jp;
		if (jy < jm) break;
		leapJ += div(jump, 33) * 8 + div(rem(jump, 33), 4);
		jp = jm;
	}
	const n = jy - jp;
	leapJ += div(n, 33) * 8 + div(rem(n, 33) + 3, 4);
	if (rem(jump, 33) === 4 && jump - n === 4) leapJ += 1;
	const gy = jy + 621;
	const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
	return dayOf(gy, 3, 20 + leapJ - leapG);
}
/** Day jd of month jm of a Persian year: months 1–6 have 31 days, 7–11 have 30, 12 has 29 or 30. */
function persianDay(jy, jm, jd) {
	return nowruz(jy) + (jm - 1) * 31 - Math.floor(jm / 7) * (jm - 7) + jd - 1;
}
/** As rules spell them, 0 for Sunday. */
const RULE_WEEKDAYS = [
	"sun",
	"mon",
	"tue",
	"wed",
	"thu",
	"fri",
	"sat"
];
const MONTH_DAYS = [
	31,
	29,
	31,
	30,
	31,
	30,
	31,
	31,
	30,
	31,
	30,
	31
];
function leap$1(year) {
	return year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
}
function gregorian(month, day) {
	return month >= 1 && month <= 12 && day >= 1 && day <= (MONTH_DAYS[month - 1] ?? 0);
}
function parseRule(text) {
	if (text === "chaharshanbe-suri") return { type: "suri" };
	let m = /^easter(?:([+-])(\d{1,3}))?$/.exec(text);
	if (m) {
		const offset = Number(m[2] ?? 0) * (m[1] === "-" ? -1 : 1);
		return Math.abs(offset) <= 300 ? {
			type: "easter",
			offset
		} : null;
	}
	m = /^(\d\d)-(\d\d)$/.exec(text);
	if (m) {
		const month = Number(m[1]);
		const day = Number(m[2]);
		return gregorian(month, day) ? {
			type: "date",
			month,
			day
		} : null;
	}
	m = /^fa:(\d\d)-(\d\d)$/.exec(text);
	if (m) {
		const month = Number(m[1]);
		const day = Number(m[2]);
		return month >= 1 && month <= 12 && day >= 1 && day <= (month <= 6 ? 31 : 30) ? {
			type: "persian",
			month,
			day
		} : null;
	}
	m = /^([a-z]{3}):(\d\d)-(\d\d)$/.exec(text);
	if (m) {
		const wd = RULE_WEEKDAYS.indexOf(m[1] ?? "");
		const month = Number(m[2]);
		const day = Number(m[3]);
		return wd >= 0 && gregorian(month, day) ? {
			type: "onOrAfter",
			weekday: wd,
			month,
			day
		} : null;
	}
	m = /^([1-5]|last)-([a-z]{3}):(\d\d)$/.exec(text);
	if (m) {
		const wd = RULE_WEEKDAYS.indexOf(m[2] ?? "");
		const month = Number(m[3]);
		const nth = m[1] === "last" ? 0 : Number(m[1]);
		return wd >= 0 && month >= 1 && month <= 12 ? {
			type: "nth",
			weekday: wd,
			month,
			nth
		} : null;
	}
	return null;
}
/** A rule read from its text, or null if it can't be. */
function parseWhen(text) {
	const [ruleText = "", everyText, ...more] = text.trim().split("@");
	if (more.length > 0) return null;
	const rule = parseRule(ruleText);
	if (!rule) return null;
	if (everyText === void 0) return {
		rule,
		every: null
	};
	const m = /^(\d{4})\/(\d{1,3})$/.exec(everyText);
	const step = Number(m?.[2] ?? 0);
	return m && step >= 1 ? {
		rule,
		every: {
			from: Number(m[1]),
			step
		}
	} : null;
}
const parsed = /* @__PURE__ */ new Map();
function whenOf(text) {
	let w = parsed.get(text);
	if (w === void 0) {
		w = parseWhen(text);
		parsed.set(text, w);
	}
	return w;
}
/**
* The day a rule falls on for a year, or null when it doesn't that year (29
* February, a fifth Monday, an off year). For a Persian rule, the year is the
* one that starts with Nowruz in its March; Chaharshanbe Suri is in that March.
*/
function dayFor(when, year) {
	if (when.every && mod(year - when.every.from, when.every.step) !== 0) return null;
	const r = when.rule;
	switch (r.type) {
		case "date": return r.day === 29 && r.month === 2 && !leap$1(year) ? null : dayOf(year, r.month, r.day);
		case "easter": return easter(year) + r.offset;
		case "persian": {
			const jy = year - 621;
			const d = persianDay(jy, r.month, r.day);
			return d < nowruz(jy + 1) ? d : null;
		}
		case "onOrAfter": {
			const d = dayOf(year, r.month, r.day);
			return d + mod(r.weekday - weekday(d), 7);
		}
		case "nth": {
			if (r.nth === 0) {
				const last = dayOf(year, r.month + 1, 1) - 1;
				return last - mod(weekday(last) - r.weekday, 7);
			}
			const first = dayOf(year, r.month, 1);
			const d = first + mod(r.weekday - weekday(first), 7) + 7 * (r.nth - 1);
			return civil(d)[1] === r.month ? d : null;
		}
	}
	let d = nowruz(year - 621) - 1;
	while (weekday(d) !== 3) d -= 1;
	return d - 1;
}
/** Every date of these calendars from day `from` to day `to`, both included: soonest first, then in calendar order. */
function datesBetween(calendars, from, to) {
	const lo = from - 7;
	const hi = to + 7;
	const [firstYear] = civil(lo);
	const [lastYear] = civil(hi);
	const out = [];
	calendars.forEach((calendar, c) => {
		const own = [];
		calendar.dates.forEach((entry, e) => {
			const when = whenOf(entry.when);
			if (!when) return;
			const beside = when.rule.type === "date" ? 0 : 1;
			for (let y = firstYear - beside; y <= lastYear + beside; y++) {
				const day = dayFor(when, y);
				if (day !== null && day >= lo && day <= hi) own.push({
					hit: {
						day,
						calendar,
						entry,
						substitute: false
					},
					order: c * 1e4 + e
				});
			}
		});
		const off = new Set(own.filter((x) => x.hit.entry.kind === "dayOff").map((x) => x.hit.day));
		const moved = own.filter((x) => x.hit.entry.substitute && x.hit.entry.kind === "dayOff").filter((x) => weekday(x.hit.day) === 0 || weekday(x.hit.day) === 6).toSorted((a, b) => a.hit.day - b.hit.day || a.order - b.order);
		for (const x of moved) {
			let day = x.hit.day + 1;
			while (weekday(day) === 0 || weekday(day) === 6 || off.has(day)) day += 1;
			off.add(day);
			own.push({
				hit: {
					...x.hit,
					day,
					substitute: true
				},
				order: x.order + 5e3
			});
		}
		out.push(...own.filter((x) => x.hit.day >= from && x.hit.day <= to));
	});
	return out.toSorted((a, b) => a.hit.day - b.hit.day || a.order - b.order).map((x) => x.hit);
}
/**
* A web search for a date: its own search words, or its name with its
* calendar's search word, a birthday's with what the person did.
*/
function searchUrl({ calendar, entry }) {
	if (calendar.own === true && entry.search === void 0) return null;
	const more = entry.born === void 0 ? calendar.searchWord : entry.about;
	const words = entry.search ?? [entry.name, more].filter(Boolean).join(" ");
	return `https://www.google.com/search?q=${encodeURIComponent(words).replace(/%20/g, "+")}`;
}
/** How many days the chart shows, from today. */
const CHART_DAYS = 28;
/** How many dates the list under the chart shows. */
const LIST_ROWS = 8;
/** How far ahead the list looks, today included: a year, so each date turns up once. */
const LIST_DAYS = 364;
/** "Fri 25 Dec". */
function dateLabel(day) {
	const [, m, d] = civil(day);
	return `${WEEKDAYS[weekday(day)] ?? ""} ${d} ${MONTHS[m - 1] ?? ""}`;
}
/** "today", "tomorrow", "in 6 days", "in 3 weeks", "in 4 months". */
function untilLabel(days) {
	if (days <= 0) return "today";
	if (days === 1) return "tomorrow";
	if (days < 14) return `in ${days} days`;
	if (days < 60) return `in ${Math.round(days / 7)} weeks`;
	return `in ${Math.round(days / 30)} months`;
}
/** Whether a date shows: one of the kinds picked, or one of the person's own. */
function shows(hit, wanted) {
	return hit.calendar.own === true || hit.entry.kind !== void 0 && wanted.has(hit.entry.kind);
}
/** What a date says about itself: a weekday off what it stands in for, a birthday the year too. */
function aboutOf({ entry, substitute }) {
	const { about, born } = entry;
	if (substitute) return "substitute day";
	if (born === void 0) return about ?? null;
	return about === void 0 ? `born ${born}` : `${about}, born ${born}`;
}
/** What sort of day it is, in a sentence; null for one of your own that doesn't say. */
function kindOf$1({ entry }) {
	if (entry.born !== void 0) return "birthday";
	return entry.kind === void 0 ? null : KIND_WORDS[entry.kind];
}
/** "Juldagen (Christmas Day)". */
function titleOf(hit) {
	const about = aboutOf(hit);
	return about ? `${hit.entry.name} (${about})` : hit.entry.name;
}
function whenOn(day, today) {
	const n = day - today;
	return n === 0 ? "today" : n === 1 ? "tomorrow" : untilLabel(n);
}
/**
* The Dates page: the next four weeks on a lane per calendar, and the next
* dates in a list, keeping only the kinds picked.
*/
function datesView(calendars, kinds, today) {
	const wanted = new Set(kinds);
	const own = calendars.some((c) => c.own === true);
	const within = (days) => datesBetween(calendars, today, today + days).filter((h) => shows(h, wanted));
	const chart = within(27);
	const soon = chart.length < 8 ? within(LIST_DAYS) : chart;
	const lanes = calendars.map((calendar) => {
		const byDay = /* @__PURE__ */ new Map();
		for (const h of chart) if (h.calendar === calendar) byDay.set(h.day, [...byDay.get(h.day) ?? [], h]);
		const marks = [...byDay].map(([day, hits]) => ({
			index: day - today,
			count: hits.length,
			dayOff: hits.some((h) => h.entry.kind === "dayOff"),
			tip: `${dateLabel(day)}, ${whenOn(day, today)}: ${hits.map(titleOf).join(" · ")}`
		}));
		const n = marks.reduce((sum, m) => sum + m.count, 0);
		const tip = n === 0 ? `${calendar.label}: nothing in the next four weeks` : `${calendar.label}: ${n === 1 ? "one date" : `${n} dates`} in the next four weeks`;
		return {
			id: calendar.id,
			label: calendar.label,
			marks,
			tip
		};
	});
	const list = soon.slice(0, 8).map((h) => {
		const n = h.day - today;
		const when = whenOn(h.day, today);
		const kind = kindOf$1(h);
		const url = searchUrl(h);
		const where = kind === null ? h.calendar.label : `${h.calendar.label} · ${kind}`;
		const look = url === null ? "" : " Click to look it up on the web.";
		return {
			date: n === 0 ? "Today" : n === 1 ? "Tomorrow" : dateLabel(h.day),
			name: h.entry.name,
			about: aboutOf(h),
			aside: n <= 1 ? h.calendar.label : `${h.calendar.label} · ${when}`,
			today: n === 0,
			dayOff: h.entry.kind === "dayOff",
			url,
			tip: `${titleOf(h)}: ${dateLabel(h.day)}, ${when} · ${where}.${look}`
		};
	});
	const ticks = [
		0,
		7,
		14,
		21
	].map((index) => {
		const [, m, d] = civil(today + index);
		return {
			index,
			label: index === 0 ? "today" : `${d} ${MONTHS[m - 1] ?? ""}`
		};
	});
	const weekends = [];
	for (let i = 0; i < 28; i++) {
		const wd = weekday(today + i);
		if (wd === 0 || wd === 6) weekends.push(i);
	}
	return {
		today: dateLabel(today),
		noCalendars: calendars.length === 0,
		noKinds: wanted.size === 0 && !own,
		lanes,
		ticks,
		weekends,
		list
	};
}
/** How many names the dot shows before a count. */
const DOT_NAMES = 2;
/** Days off come first, birthdays last. */
function rank({ entry }) {
	if (entry.kind === "dayOff") return 0;
	return entry.born === void 0 ? 1 : 2;
}
/** The dates of a day, what matters most first, and otherwise in calendar order. */
function ranked(hits, day) {
	return hits.filter((h) => h.day === day).toSorted((a, b) => rank(a) - rank(b));
}
/** "Juldagen (Christmas Day, Swedish), Rudaki Day (poet, Persian)". */
function hitList(hits) {
	return hits.map((h) => {
		const about = aboutOf(h);
		return `${h.entry.name} (${about === null ? "" : `${about}, `}${h.calendar.label})`;
	}).join(", ");
}
/**
* The status bar's dot: the dates of the kinds picked today or, when today
* has none, tomorrow, days off first and birthdays last. Null when neither day
* has one.
*/
function datesDot(calendars, kinds, today) {
	const wanted = new Set(kinds);
	const own = calendars.some((c) => c.own === true);
	if (calendars.length === 0 || wanted.size === 0 && !own) return null;
	const hits = datesBetween(calendars, today, today + 1).filter((h) => shows(h, wanted));
	const now = ranked(hits, today);
	const next = ranked(hits, today + 1);
	const shown = now.length > 0 ? now : next;
	if (shown.length === 0) return null;
	const names = [...new Set(shown.map((h) => h.entry.name))];
	const more = (named) => names.length > named ? ` +${names.length - named}` : "";
	const [first = ""] = names;
	const word = names.length <= DOT_NAMES && shown.every((h) => h.entry.born !== void 0) ? `${names.join(" & ")}'s birthday${names.length > 1 ? "s" : ""}` : `${names.slice(0, DOT_NAMES).join(" & ")}${more(DOT_NAMES)}`;
	const isToday = now.length > 0;
	const when = isToday ? "today" : "tomorrow";
	const tip = [
		now.length > 0 ? `Today: ${hitList(now)}.` : null,
		next.length > 0 ? `Tomorrow: ${hitList(next)}.` : null,
		"Click for the Dates page."
	];
	return {
		word: `${word} ${when}`,
		short: {
			name: names.length === 1 ? word : first,
			rest: `${more(1)} ${when}`.trim()
		},
		today: isToday,
		tip: tip.filter((t) => t !== null).join(" ")
	};
}
/** For so long it's the same one, seconds. */
const READ_SEC = 1800;
/** "the novelist Maria Edgeworth", "Lewis Carroll (writer, Alice)". */
function personOf({ name, about }) {
	if (about === void 0) return name;
	return /,| of /.test(about) ? `${name} (${about})` : `the ${about} ${name}`;
}
/** What there is to read today of the kinds picked: who was born, or else which day it is. */
function toRead(calendars, kinds, today) {
	const wanted = new Set(kinds);
	const hits = datesBetween(calendars, today, today).filter((h) => shows(h, wanted));
	const born = hits.filter((h) => h.entry.born !== void 0);
	const texts = /* @__PURE__ */ new Map();
	for (const hit of born.length > 0 ? born : hits) {
		const { entry } = hit;
		const what = entry.born === void 0 ? `today is ${titleOf(hit)}` : `${personOf(entry)} was born on this day in ${entry.born}`;
		const url = searchUrl(hit);
		if (texts.has(entry.name)) continue;
		texts.set(entry.name, {
			text: `While you wait: ${what}.`,
			url,
			tip: `From your calendars (Settings → Dates).${url === null ? "" : " Click to look it up on the web."}`
		});
	}
	return [...texts.values()];
}
/** The one to read now: another one every half hour, if there are more. */
function readingAt(all, now) {
	return all[Math.floor(now / READ_SEC) % all.length] ?? null;
}
/** The fields a date in dates.json may have. */
const OWN_FIELDS = [
	"name",
	"about",
	"born",
	"when",
	"kind",
	"search",
	"substitute"
];
/** What "Create dates.json" writes: one date to change. */
const OWN_DATES_EXAMPLE = `${JSON.stringify([{
	name: "My birthday",
	about: "an example: change it",
	when: "06-15",
	kind: "people"
}], null, 2)}\n`;
/** The lane for the person's own dates. */
function ownCalendar(dates) {
	return {
		id: "mine",
		label: "Mine",
		about: "Your own dates, from dates.json.",
		searchWord: "",
		own: true,
		dates
	};
}
function isKind(v) {
	return DATE_KINDS.some((k) => k === v);
}
function isYear(v) {
	return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 9999;
}
/** One date from dates.json, or null (and why) when it can't be used. */
function ownEntry(item, n, problems) {
	if (typeof item !== "object" || item === null || Array.isArray(item)) {
		problems.push(`Date ${n}: not a {…} with a name and a when (skipped)`);
		return null;
	}
	const field = (key) => Object.getOwnPropertyDescriptor(item, key)?.value;
	const name = field("name");
	if (typeof name !== "string" || name.trim() === "") {
		problems.push(`Date ${n}: it has no "name" (skipped)`);
		return null;
	}
	const which = `Date ${n} ("${name}")`;
	const when = field("when");
	if (typeof when !== "string") {
		problems.push(`${which}: it has no "when" (skipped)`);
		return null;
	}
	if (!parseWhen(when)) {
		problems.push(`${which}: can't read "when": "${when}" (skipped)`);
		return null;
	}
	const entry = {
		name,
		when
	};
	for (const key of Object.keys(item)) if (!OWN_FIELDS.includes(key)) problems.push(`${which}: "${key}" isn't one of ${OWN_FIELDS.join(", ")} (ignored)`);
	const about = field("about");
	if (typeof about === "string" && about.trim() !== "") entry.about = about;
	const born = field("born");
	if (isYear(born)) entry.born = born;
	else if (born !== void 0) problems.push(`${which}: "born" is a year, such as 1958 (ignored)`);
	const search = field("search");
	if (typeof search === "string" && search.trim() !== "") entry.search = search;
	const kind = field("kind");
	if (isKind(kind)) entry.kind = kind;
	else if (kind !== void 0) problems.push(`${which}: "kind" is one of ${DATE_KINDS.join(", ")}, not ${JSON.stringify(kind)} (ignored)`);
	if (field("substitute") === true) {
		if (entry.kind === "dayOff") entry.substitute = true;
		else problems.push(`${which}: only a "dayOff" can move to a weekday (substitute ignored)`);
	}
	return entry;
}
/**
* Reads dates.json: a list like [{"name": "Mum's birthday", "when": "03-14"}],
* each date with the same fields and rules as a calendar's.
*/
function parseOwnDates(text) {
	if (text === null || text.trim() === "") return {
		calendar: null,
		problems: []
	};
	let data;
	try {
		data = JSON.parse(text);
	} catch (e) {
		return {
			calendar: null,
			problems: [`It isn't JSON that can be read: ${e instanceof Error ? e.message : String(e)}`]
		};
	}
	if (!Array.isArray(data)) return {
		calendar: null,
		problems: ["It should be a list of dates: [{\"name\": \"…\", \"when\": \"MM-DD\"}]"]
	};
	const list = data;
	const problems = [];
	const dates = list.map((item, i) => ownEntry(item, i + 1, problems)).filter((e) => e !== null);
	return {
		calendar: dates.length > 0 ? ownCalendar(dates) : null,
		problems
	};
}

// src/core/dice.ts
/** Numbers from 0 to 1 that look random, the same ones each time. */
function dice(seed) {
	let at = seed;
	return () => {
		at = at * 16807 % 0x7fffffff;
		return at / 0x7fffffff;
	};
}

// src/core/pace.ts
const FIVE_HOURS$1 = 18e3;
const SEVEN_DAYS$1 = 604800;
/** Two reset times this close apart are the same window's. */
const SAME_WINDOW_SEC = 120;
/** The 5-hour percentage over time, one sample per change. */
var LimitHistory = class {
	keepSec;
	samples = [];
	constructor(keepSec = 21600) {
		this.keepSec = keepSec;
	}
	add(s) {
		const last = this.samples[this.samples.length - 1];
		if (last && Math.abs(last.resetsAt - s.resetsAt) <= 120 && last.usedPct === s.usedPct) return;
		let i = this.samples.length;
		while (i > 0 && (this.samples[i - 1]?.t ?? 0) > s.t) i--;
		this.samples.splice(i, 0, s);
	}
	prune(now) {
		const cutoff = now - this.keepSec;
		this.samples = this.samples.filter((s) => s.t >= cutoff);
	}
	/** Samples from the last `windowSec` that belong to the latest window, since the limit last fell in it. */
	recent(now, windowSec) {
		const latest = this.samples[this.samples.length - 1];
		if (!latest) return [];
		const same = this.samples.filter((s) => s.t >= now - windowSec && Math.abs(s.resetsAt - latest.resetsAt) <= 120);
		const fell = same.findLastIndex((s, i) => s.usedPct < (same[i - 1]?.usedPct ?? 0));
		return same.slice(Math.max(0, fell));
	}
	get size() {
		return this.samples.length;
	}
};
/**
* How far the samples moved, when that's at least `minDeltaPct`, and what was
* used meanwhile. `tokensBetween` counts transcript tokens in (from, to], in
* unix seconds.
*/
function movedLately(samples, tokensBetween, minDeltaPct) {
	const first = samples[0];
	const last = samples[samples.length - 1];
	if (!first || !last || last.t <= first.t) return null;
	const pct = last.usedPct - first.usedPct;
	if (pct < minDeltaPct) return null;
	return {
		tokens: tokensBetween(first.t, last.t),
		pct
	};
}
/**
* The same over the whole current window: everything used, and every token
* since it opened. Known as soon as the transcripts have been read back to the
* window's start (`coveredFrom`, unix seconds), which is right after Herdr starts.
*/
function movedInWindow(usedPct, resetsAt, windowSec, coveredFrom, tokensBetween, now) {
	if (resetsAt === null || coveredFrom === null) return null;
	const opened = resetsAt - windowSec;
	if (coveredFrom > opened || opened >= now) return null;
	return {
		tokens: tokensBetween(opened, now),
		pct: usedPct
	};
}
/** From this many points on, what one costs stands on its own. */
const SURE_PCT = 20;
/** With nothing to lean on it takes this many: what the first few cost can be a hundred times off. */
const ALONE_PCT = 5;
/** Use elsewhere moves the limit too, without tokens here: so far from the usual cost at most. */
const MAX_STRAY = 4;
/** What a point costs by `m`, leaning on a `steady` cost for the points it's short of SURE_PCT. */
function lean(m, steady) {
	if (m === null || m.pct <= 0 || m.tokens <= 0) return steady;
	if (steady === null) return m.pct >= ALONE_PCT ? m.tokens / m.pct : null;
	const rest = Math.max(0, SURE_PCT - m.pct);
	return (m.tokens + steady * rest) / (m.pct + rest);
}
/**
* Tokens per percentage point of the 5-hour limit. The last hour (`lately`)
* follows the work best, but it leans on the whole window as long as it has
* few points to go by, and the window on what a point usually costs. Null
* until enough is known.
*/
function pointCost(lately, window, usual) {
	const near = (cost) => cost === null || usual === null ? cost : Math.min(usual * MAX_STRAY, Math.max(usual / MAX_STRAY, cost));
	return near(lean(lately, near(lean(window, usual))));
}
/** From this part of the speed limit on, the speed shows amber. */
const NEAR_LIMIT = .85;
/** Tokens per minute that would use exactly what's left of the window by its reset. */
function speedLimit(tokensPerPct, usedPct, resetsAt, now) {
	if (tokensPerPct === null || resetsAt === null) return null;
	const minutes = (resetsAt - now) / 60;
	if (minutes <= 0) return null;
	return Math.max(0, 100 - usedPct) * tokensPerPct / minutes;
}

// src/core/scenes.ts
const BAR = {
	id: "bar",
	name: "Bar",
	about: "A plain bar. Nothing moves but its length."
};
/** The looks, in the order Settings shows them and a click on the bar goes through them. */
const SPEED_STYLES = [
	BAR,
	{
		id: "tide",
		name: "Tide",
		about: "A sea in small blocks. It rises and rolls faster with your speed. A finished request sends one big wave through."
	},
	{
		id: "flight",
		name: "Flight",
		about: "A small plane flies to your speed over the hills. A finished request gives it a push."
	},
	{
		id: "fire",
		name: "Fire",
		about: "A gas flame: blue while all is well, amber near the speed limit, red past it. A finished request makes it flare up."
	},
	{
		id: "equalizer",
		name: "Equalizer",
		about: "Slim bars that dance as on a music player: green, then amber, then red. A finished request makes them all jump."
	},
	{
		id: "stars",
		name: "Stars",
		about: "You fly through space. The faster you go, the longer the stars stretch. A finished request sends a comet past."
	},
	{
		id: "waves",
		name: "Waves",
		about: "A smooth, calm sea in soft layers that rises with your speed. A finished request sends a swell through."
	},
	{
		id: "heartbeat",
		name: "Heartbeat",
		about: "A beat for every finished request of the last minute; a bigger one beats higher. It shows time instead of your speed's scale."
	},
	{
		id: "snake",
		name: "Snake",
		about: "As long as your speed. A finished request is an apple, and you can watch it go down. Past the speed limit it turns into a dragon."
	},
	{
		id: "hamster",
		name: "Hamster",
		about: "Its wheel powers a string of lights, up to your speed. A finished request sends a flash along it. Past the speed limit the wheel takes the hamster for a ride."
	},
	{
		id: "race",
		name: "Race",
		about: "Snail, turtle, rabbit or cheetah: the faster you work, the faster the animal. It jumps for every finished request. Past the speed limit the snail is back, on a rocket."
	},
	{
		id: "city",
		name: "City",
		about: "The lights go on up to your speed, and every finished request is a firework. Past the speed limit a monster walks through the streets."
	},
	{
		id: "train",
		name: "Train",
		about: "More speed, more wagons. A finished request makes them hop, one after the other. Past the speed limit the engine does a wheelie."
	},
	{
		id: "aquarium",
		name: "Aquarium",
		about: "More speed, more fish. A finished request drops food, and they all dash for it. Near the speed limit you see a shadow. Past it comes the shark."
	},
	{
		id: "popcorn",
		name: "Popcorn",
		about: "The heap grows with your speed, and every finished request is a big pop. Near the speed limit it is caramel. Past it hot chili, and it jumps out of the pan."
	},
	{
		id: "storm",
		name: "Storm",
		about: "It rains up to your speed, and a finished request is a flash of lightning. Past the speed limit a tornado comes, and the cow flies."
	}
];
/** Not a look of its own: with it picked, the speed bar has another one every day. */
const SURPRISE = {
	id: "surprise",
	name: "Surprise me",
	about: "Another moving look every day, and they all get a turn before one comes again. Can't wait? A click on the bar goes to the next one."
};
function styleInfo(style) {
	return SPEED_STYLES.find((s) => s.id === style) ?? BAR;
}
/** The look a click goes to: the next one in the list, and after the last the first. */
function nextStyle(style) {
	const at = SPEED_STYLES.findIndex((s) => s.id === style);
	return (SPEED_STYLES[(at + 1) % SPEED_STYLES.length] ?? BAR).id;
}
/** What a surprise can be: every look that moves. */
const MOVING = SPEED_STYLES.filter((s) => s !== BAR);
/**
* How far on in the list the next surprise is. It has no divisor in common with
* how many there are, so all of them come before one comes again.
*/
const STRIDE = 7;
/** The surprise of a day, by its number (see `localDay` in dates.ts). */
function surpriseOf(day) {
	return (MOVING[day * STRIDE % MOVING.length] ?? BAR).id;
}
/** At the speed limit a picture is at 1; past it, it goes a little further. */
const MOST$2 = 1.25;
/** 0 to 1.25: the speed against the speed limit, or against the scale while there's no limit. */
function energyOf(t) {
	if (t.perMin === null || t.perMin <= 0) return 0;
	if (t.limitPerMin === null) return clamp(t.fraction, 0, MOST$2);
	return t.limitPerMin > 0 ? Math.min(MOST$2, t.perMin / t.limitPerMin) : MOST$2;
}
const BRISK = .4;
/** Fast and amber come together. */
const FAST = NEAR_LIMIT;
/** How far under its step the speed has to fall, so one that hovers there doesn't go back and forth. */
const SLACK = .04;
function paceOf(energy, was) {
	if (energy >= (was === 2 ? FAST - SLACK : FAST)) return 2;
	if (energy >= (was !== null && was > 0 ? .36000000000000004 : BRISK)) return 1;
	return 0;
}
/** Who runs in the Race look: from the slowest to the fastest, and past the speed limit. */
const RUNNERS = [
	"snail",
	"turtle",
	"rabbit",
	"cheetah"
];
/** From how much of the limit on each but the first one runs. */
const RUNS_FROM = [
	.25,
	.55,
	NEAR_LIMIT
];
/** Who runs at this energy, when `was` did until now. */
function runnerOf(energy, level, was) {
	if (level === "crit") return "rocket";
	const now = RUNNERS.findIndex((r) => r === was);
	const steps = RUNS_FROM.filter((from, i) => energy >= from - (now > i ? SLACK : 0)).length;
	return RUNNERS[steps] ?? "cheetah";
}
/** How long a finished request counts as recent: what the Heartbeat look shows, and a scene remembers. */
const RECENT_MS = 6e4;
/** The powers of ten that make the smallest and the biggest accent, by what counts as speed. */
const SIZES$1 = {
	new: [.8, 5],
	all: [3.3, 6],
	output: [.8, 4.2]
};
/** How big a request shows, 0.25 to 1: each ten times the tokens is a step up. */
function requestSize(tokens, count) {
	const [least, most] = SIZES$1[count];
	return clamp((Math.log10(Math.max(1, tokens)) - least) / (most - least), .25, 1);
}
/** Looks an accent gives a kick, which needs a moment to get to its strongest. In the others it travels. */
const KICKED = /* @__PURE__ */ new Set([
	"flight",
	"fire",
	"equalizer"
]);
/**
* How long an accent's first moment lasts, ms. Herdr glides from what was drawn
* before: something that travels is drawn where it starts, and then goes; a
* kick glides to its strongest, and then back.
*/
function holdMs(style) {
	return KICKED.has(style) ? 170 : 90;
}
/** How long one layer takes to fade into the other. */
const FADE_MS = 450;
/** A glide back from a higher speed is over after this long. */
const BACK_MS = 2600;
/** An accent is over after this long. */
const ACCENT_MS = 2600;
/** This many at a time are enough to look at, and to draw. */
const ACCENTS = 4;
/** A request that finished longer ago than this gets no accent: it was only read late. */
const LATE_MS = 3e4;
/** Between two redraws: which layer is in front, and the accents on their way. One per open panel. */
var SceneMemory = class {
	layers = [null, null];
	front = 0;
	turnedAt = 0;
	fraction = 0;
	from = 0;
	/** Speeds the picture may still be gliding back from, and when each one ended. */
	past = [];
	accents = [];
	/** The requests of the last minute at the last look, and what counts of them; null before the first. */
	seen = null;
	/** Looks for requests that finished since the last look: together they start one accent. */
	see(recent, count, now) {
		const known = this.seen && new Set(this.seen.recent.map((r) => r.t));
		this.seen = {
			recent,
			count
		};
		if (known === null) return false;
		const fresh = recent.filter((r) => !known.has(r.t) && now - r.t < LATE_MS);
		if (fresh.length === 0) return false;
		if (this.accents.length === ACCENTS) this.accents.shift();
		const taken = new Set(this.accents.map((a) => a.slot));
		let slot = 0;
		while (taken.has(slot)) slot += 1;
		this.accents.push({
			id: Math.max(...fresh.map((r) => r.t)),
			size: requestSize(fresh.reduce((sum, r) => sum + r.tokens, 0), count),
			since: now,
			first: true,
			fraction: this.fraction,
			slot
		});
		return true;
	}
	/** The new accents' first moment is over. */
	start() {
		this.accents = this.accents.map((a) => ({
			...a,
			first: false
		}));
	}
	/** What to draw now in this look, at this energy, this far along the scale. */
	show(speed, moves, now, style = "tide") {
		const { energy, fraction, level } = speed;
		if (fraction < this.fraction) this.past.push({
			fraction: this.fraction,
			at: now
		});
		this.past = this.past.filter((s) => now - s.at <= BACK_MS);
		if (fraction !== this.fraction) this.from = this.fraction;
		this.fraction = fraction;
		const reach = Math.max(fraction, ...this.past.map((s) => s.fraction));
		const was = this.layers[this.front];
		const runner = style === "race" ? runnerOf(energy, level, was?.runner ?? null) : null;
		const next = {
			pace: paceOf(energy, was?.pace ?? null),
			level,
			moves,
			runner
		};
		if (was === null || was.runner === null !== (runner === null)) {
			this.layers[this.front] = next;
			this.layers[this.front === 0 ? 1 : 0] = null;
		} else if (was.pace !== next.pace || was.level !== level || was.moves !== moves || was.runner !== runner) {
			this.front = this.front === 0 ? 1 : 0;
			this.layers[this.front] = next;
			this.turnedAt = now;
		} else if (now - this.turnedAt > 450) this.layers[this.front === 0 ? 1 : 0] = null;
		this.accents = moves ? this.accents.filter((a) => now - a.since < ACCENT_MS) : [];
		for (const a of this.accents) if (a.first) a.fraction = fraction;
		const { front, from, accents, seen } = this;
		const beats = seen === null ? [] : beatsOf(seen.recent, seen.count, now);
		return {
			layers: [...this.layers],
			front,
			reach,
			from,
			accents,
			beats
		};
	}
};
/** One layer and no accents: for a picture that only shows what a look is like. */
function sampleState(moves) {
	const beats = [
		51,
		40,
		28,
		17,
		7
	].map((s, i) => ({
		ago: s * 1e3,
		size: .4 + .15 * (i % 4)
	}));
	return {
		layers: [{
			pace: 1,
			level: "ok",
			moves,
			runner: "rabbit"
		}, null],
		front: 0,
		reach: 0,
		from: 0,
		accents: [],
		beats
	};
}
/**
* The part of a glide that's spent between two places; null when it doesn't get
* there. It's the spring of `follow` in src/ui/parts.ts, that never swings over:
* after a time of `a · response / 2π`, `(1 + a) · e^-a` of the way is left.
*/
function passing(places, { from, to, response }) {
	if (from === to) return null;
	const parts = places.map((at) => (at - from) / (to - from));
	const [first, last] = [Math.min(...parts), Math.max(...parts)];
	if (last <= 0 || first >= 1) return null;
	const after = (part) => {
		const left = 1 - clamp(part, 0, .98);
		let [low, high] = [0, 6];
		for (let i = 0; i < 12; i++) {
			const a = (low + high) / 2;
			if ((1 + a) * Math.exp(-a) > left) low = a;
			else high = a;
		}
		return Math.round(low * response / (2 * Math.PI));
	};
	return {
		delay: after(first),
		duration: after(last) - after(first)
	};
}
/** Where on the last wave its crest is, 0 at its back to 1 at its end. */
const CREST = .4;
/**
* Where the last wave of water that reaches `fraction` of `length` is, `long`
* at most. It ends a little past the speed, where next to nothing is left of
* it. At no speed it's gone, and at the scale's end the water fills the bar.
*/
function lastWave(fraction, length, long) {
	const over = Math.min(long, .35 * length);
	const to = fraction <= 0 ? 0 : fraction >= 1 ? length + over : fraction * length + over / 6;
	return {
		from: to - over,
		crest: to - .6 * over,
		to
	};
}
/** How high the last wave is, 0 to 1, `u` of the way from its back to its end. */
function lastWaveAt(u) {
	const x = clamp(u < CREST ? 1 - u / CREST : (u - CREST) / .6, 0, 1);
	return 1 - x * x * (3 - 2 * x);
}
/** Nothing, then an eighth of a line to a whole one, from Geist Mono, which Herdr brings along. */
const BLOCKS = " ▁▂▃▄▅▆▇█";
/** The same for two lines on top of each other, 0 to 16: the lower one, the upper one, and its foam. */
const LOW = `${BLOCKS}████████`;
const HIGH = `        ${BLOCKS}`;
const FOAM = `          ${BLOCKS.slice(2)}`;
const text$1 = (levels, blocks) => levels.map((l) => blocks.charAt(l)).join("");
const TAU$2 = Math.PI * 2;
const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
/** A ring of levels that rolls to the left, `by` columns every `every` frames, seen `columns` wide. */
function roll$2(ring, by, every, columns) {
	const line = text$1(ring, BLOCKS).repeat(Math.ceil(columns / ring.length) + 1);
	const round = ring.length * every;
	return Array.from({ length: round / gcd(round, by) }, (_, k) => {
		const from = Math.floor(k * by / every) % ring.length;
		return line.slice(from, from + columns);
	});
}
/** A ring of levels, 0 to 8, by how far round it they are. */
function ringOf(length, height) {
	return Array.from({ length }, (_, i) => clamp(Math.round(height(TAU$2 * i / length)), 0, 8));
}
/** Makes a list of frames once for each width and pace, and keeps it. */
function kept(make) {
	const made = /* @__PURE__ */ new Map();
	return (columns, pace = 0) => {
		const key = `${columns} ${pace}`;
		let frames = made.get(key);
		if (frames === void 0) {
			frames = make(columns, pace);
			made.set(key, frames);
		}
		return frames;
	};
}
/** How many frames a swell takes to come round again, at each pace. */
const SEA_ROUND = [
	60,
	40,
	24
];
/** The energy each pace's sea is made for; the picture glides up and down for what's between. */
const SEA_ENERGY = [
	.2,
	.62,
	1
];
/** The sea's middle, in steps of a block. */
function seaMiddle(energy) {
	return 4.4 + 4.6 * energy;
}
/** How far to raise a pace's sea for `energy`, in steps of a block. */
function seaLift(energy, pace) {
	return seaMiddle(energy) - seaMiddle(SEA_ENERGY[pace]);
}
/**
* Three swells on top of each other: a long one and a short, twice as fast one
* that go right, and a low one that comes back. Each is split into what depends
* on the column and what depends on the time, sin(a − b) = sin a · cos b − cos a · sin b,
* so that a column of a frame takes four products and no sine.
*/
function rollingSea(columns, round, middle, height) {
	const [a, b, c, d] = [
		[],
		[],
		[],
		[]
	];
	for (let x = 0; x < columns; x++) {
		const u = TAU$2 * x / 51;
		const [long, short, back] = [
			u * 1.4,
			u * 3.2 + 1.3,
			u * .9 + .4
		];
		a.push(height * (.95 * Math.sin(long) + .35 * Math.sin(back)));
		b.push(height * (.35 * Math.cos(back) - .95 * Math.cos(long)));
		c.push(height * .5 * Math.sin(short));
		d.push(height * -.5 * Math.cos(short));
	}
	const out = {
		low: [],
		high: [],
		foam: []
	};
	for (let k = 0; k < round; k++) {
		const t = TAU$2 * k / round;
		const [c1, s1, c2, s2] = [
			Math.cos(t),
			Math.sin(t),
			Math.cos(2 * t),
			Math.sin(2 * t)
		];
		let [low, high, foam] = [
			"",
			"",
			""
		];
		for (let x = 0; x < columns; x++) {
			const at = middle + (a[x] ?? 0) * c1 + (b[x] ?? 0) * s1 + (c[x] ?? 0) * c2 + (d[x] ?? 0) * s2;
			const level = at < 1 ? 1 : at > 16 ? 16 : Math.round(at);
			low += LOW.charAt(level);
			high += HIGH.charAt(level);
			foam += FOAM.charAt(level);
		}
		out.low.push(low);
		out.high.push(high);
		out.foam.push(foam);
	}
	return out;
}
/** The sea at a pace, `columns` wide. */
const seaFrames = kept((columns, pace) => {
	const energy = SEA_ENERGY[pace];
	return rollingSea(columns, SEA_ROUND[pace], seaMiddle(energy), 1 + 2 * energy);
});
/** Frames of columns, 0 to 16 steps high, in blocks. */
const inBlocks = (frames) => ({
	low: frames.map((f) => text$1(f, LOW)),
	high: frames.map((f) => text$1(f, HIGH)),
	foam: frames.map((f) => text$1(f, FOAM))
});
/** The sea's last wave at a pace: as high as its highest waves, and it swells a little by itself. */
const seaEnd = kept((columns, pace) => {
	const round = SEA_ROUND[pace];
	const top = seaMiddle(SEA_ENERGY[pace]) + 1.6 * (1 + 2 * SEA_ENERGY[pace]);
	const frames = [];
	for (let k = 0; k < round; k++) {
		const t = TAU$2 * k / round;
		const high = top * (1 + .05 * Math.cos(t));
		const at = (x) => high * lastWaveAt((x + .5 - .5 * Math.sin(t)) / columns);
		frames.push(Array.from({ length: columns }, (_, x) => clamp(Math.round(at(x)), 0, 16)));
	}
	return inBlocks(frames);
});
const LOW_SEA = ringOf(60, (a) => 2.4 + .6 * Math.sin(2 * a) + .4 * Math.sin(5 * a + 1.3));
/** The low sea beyond the speed, that rolls to the right like the rest of it. */
const lowSea = kept((columns) => roll$2(LOW_SEA, 1, 2, columns).toReversed());
/** How many columns the big wave takes. */
const CREST_COLUMNS = 17;
/**
* The big wave a finished request sends through: one still picture that travels
* over the sea. Its sides go down under the surface, so no edge shows.
*/
function seaCrest(size, pace) {
	const foot = seaMiddle(SEA_ENERGY[pace]) - 5;
	const rise = 5 + 9 * size;
	const mid = 8;
	const levels = Array.from({ length: 17 }, (_, x) => clamp(Math.round(foot + rise * Math.exp(-(((x - mid) / 4.2) ** 2))), 0, 16));
	return inBlocks([levels]);
}
/** How long each of the landscape's frames shows, at each pace. */
const FLIGHT_MS = [
	185,
	93,
	55
];
/** Columns until the landscape comes round again. */
const LAND = 60;
const NEAR = ringOf(LAND, (a) => 2.4 + 1.5 * Math.sin(3 * a) + Math.sin(7 * a + 1));
const FAR = ringOf(LAND, (a) => 4.8 + 1.8 * Math.sin(2 * a + 1) + 1.2 * Math.sin(5 * a));
const CLOUD = [
	0,
	0,
	2,
	3,
	4,
	3,
	2
];
const CLOUDS = Array.from({ length: LAND }, (_, i) => CLOUD[i % 23] ?? 0);
/** What the plane flies over, `columns` wide. */
const landscape = kept((columns) => ({
	near: roll$2(NEAR, 1, 1, columns),
	far: roll$2(FAR, 1, 2, columns),
	clouds: roll$2(CLOUDS, 1, 3, columns)
}));
/** How each flame (and each bar) dances: its period in ms, and how high it gets, 0–1. The same ones each time. */
const DANCE = (() => {
	const random = dice(11);
	return Array.from({ length: 120 }, () => ({
		period: Math.round(450 + 900 * random()),
		reach: .35 + .65 * random()
	}));
})();
/** The three rows of flames, the tallest at the back; px in a picture of the full height. */
const FLAME_ROWS = [
	{
		size: 1,
		offset: 0,
		width: 24
	},
	{
		size: .7,
		offset: 6.3,
		width: 19
	},
	{
		size: .42,
		offset: 2.5,
		width: 14
	}
];
/** From one flame to the next in a row, and from one burner hole to the next. */
const FLAME_STEP = 12.6;
/** How high the flames get at most at each pace, parts of the picture's height. */
const FLAMES_TO = [
	.64,
	.91,
	1
];
/** The `i`th flame of a row, its middle at `x`. */
function flameOf(row, i, x, pace) {
	const { size, width } = FLAME_ROWS[row];
	const { period, reach } = DANCE[(i + row * 37) % DANCE.length] ?? {
		period: 900,
		reach: .7
	};
	const high = size * FLAMES_TO[pace] * (.5 + .5 * reach);
	return {
		x,
		width,
		low: .45 * high,
		high,
		sunk: 0,
		period: Math.round(1.1 * period)
	};
}
/** A fire's last flames in each row: they travel with its end, and get lower towards it. */
const LAST_FLAMES = 3;
/**
* Where a fire that reaches to `width` px ends: on a flame, so that the ones
* that travel with the end stand in line with the others.
*/
function fireEnd(width) {
	return width <= 0 ? -12.6 : FLAME_STEP * Math.max(1, Math.round(width / FLAME_STEP));
}
/** The flames of a row that stay where they are, in a fire that ends at `end` px. */
function flames(row, end, pace) {
	const { offset } = FLAME_ROWS[row];
	const count = Math.max(0, Math.round(end / FLAME_STEP) - LAST_FLAMES);
	return Array.from({ length: count }, (_, i) => flameOf(row, i, i * FLAME_STEP + offset, pace));
}
/** The flames of a row that travel with the end of the fire; `x` is from there. */
function lastFlames(row, pace) {
	const { offset, size } = FLAME_ROWS[row];
	return Array.from({ length: LAST_FLAMES }, (_, i) => {
		const x = (i - LAST_FLAMES) * FLAME_STEP + offset;
		const flame = flameOf(row, 115 + i, x, pace);
		flame.sunk = .42 * clamp(1 + x / 32, 0, 1) * flame.high;
		if (i === 0) {
			flame.high = size * FLAMES_TO[pace];
			flame.low = .7 * flame.high;
		}
		return flame;
	});
}
/** How far a whole row is sunk into the burner, parts of the picture's height: with less speed than its pace has at most. */
function rowSink(row, energy, pace) {
	return .6 * Math.max(0, FLAMES_TO[pace] - (.4 + .6 * Math.min(1, energy))) * FLAME_ROWS[row].size;
}
/** Sparks a finished request of this size sends up. */
function sparksOf(size) {
	return clamp(Math.ceil(9 * (size + .3)), 3, 9);
}
/** A dancing bar's width, and from one bar to the next; px in a picture 36 px high. */
const SLIM = {
	width: 5,
	step: 8,
	rest: 3
};
/** How high the bars get at each pace, parts of the room there is. */
const BARS_TO = [
	.48,
	.74,
	1
];
/** The bars in a picture of this size, in px, as many as fit, in the middle of it. */
function dancingBars(width, height, pace) {
	const z = height / 36;
	const step = SLIM.step * z;
	const count = Math.floor((width + step - SLIM.width * z) / step);
	const from = (width - (count * step - (step - SLIM.width * z))) / 2;
	const rest = SLIM.rest * z;
	const room = height - 5 * z;
	return Array.from({ length: count }, (_, i) => {
		const { period, reach } = DANCE[i % DANCE.length] ?? {
			period: 900,
			reach: .7
		};
		const x = from + i * step;
		const high = room * BARS_TO[pace] * reach;
		return {
			x,
			width: SLIM.width * z,
			at: (x + SLIM.width * z / 2) / width,
			rest,
			low: rest + .2 * high,
			high: rest + high,
			jump: room * (.8 + .2 * reach),
			period
		};
	});
}
/** How long each frame of the stars shows, at each pace. */
const STAR_MS = [
	50,
	45,
	36
];
/**
* The rows of stars from the top down: how deep in space each is, and after how
* many columns it comes round again. All of those divide by 12, so that few
* frames are enough.
*/
const STAR_ROWS = [
	{
		depth: 2,
		ring: 60
	},
	{
		depth: 0,
		ring: 108
	},
	{
		depth: 1,
		ring: 84
	},
	{
		depth: 2,
		ring: 72
	},
	{
		depth: 1,
		ring: 96
	},
	{
		depth: 0,
		ring: 132
	},
	{
		depth: 2,
		ring: 48
	},
	{
		depth: 1,
		ring: 72
	},
	{
		depth: 0,
		ring: 96
	},
	{
		depth: 2,
		ring: 84
	}
];
/** Stars in a round of a row at each depth, and how thick they are, in eighths of a line. */
const STAR_COUNT = [
	1,
	2,
	3
];
const STAR_THICK = [
	4,
	2,
	2
];
/** How long a star stretches, in columns, and how many quarters of a column it moves a frame: by pace, then depth. */
const STAR_LENGTH = [
	[
		4,
		2,
		1
	],
	[
		8,
		4,
		2
	],
	[
		12,
		7,
		3
	]
];
const STAR_SPEED = [
	[
		4,
		2,
		1
	],
	[
		8,
		4,
		2
	],
	[
		12,
		6,
		3
	]
];
/** The rows of stars, `columns` wide. */
const starRows = kept((columns, pace) => {
	const random = dice(5);
	return STAR_ROWS.map(({ depth, ring }) => {
		const cells = Array.from({ length: ring }, () => 0);
		const count = STAR_COUNT[depth];
		const share = ring / count;
		for (let i = 0; i < count; i++) {
			const from = Math.floor(share * i + random() * (share - STAR_LENGTH[2][depth] - 2));
			for (let k = 0; k < STAR_LENGTH[pace][depth]; k++) cells[from + k] = STAR_THICK[depth];
		}
		return {
			depth,
			list: roll$2(cells, STAR_SPEED[pace][depth], 4, columns)
		};
	});
});
/** The layers from the back to the front: how far each is under the sea's middle, and its waves; px in a picture 36 px high. */
const WAVES = [
	{
		under: -4,
		height: 2.6,
		length: 130,
		sway: 46,
		period: 8400
	},
	{
		under: 1,
		height: 2.9,
		length: 104,
		sway: 52,
		period: 6600
	},
	{
		under: 6,
		height: 2.4,
		length: 82,
		sway: 40,
		period: 5200
	}
];
/** How far a layer sways to each side, in px of a picture 36 px high, and how long there and back takes. */
function waveSway(layer) {
	return WAVES[layer];
}
/** How much higher the waves get with the pace. */
const WAVES_BY = [
	1.24,
	1.74,
	2.2
];
/** How high the sea stands at an energy, parts of the picture's height. */
function seaStand(energy) {
	return .3 + .3 * Math.min(1, energy);
}
/** How far above the sea's middle a layer's highest waves get, in the same px. */
function waveTop(layer, pace) {
	const { under, height } = WAVES[layer];
	return 1.3 * height * WAVES_BY[pace] - under;
}
/**
* A layer's surface, px under the sea's middle, at `x` px of a picture 36 px
* high. `calm` waves are the low ones beyond the speed.
*/
function waveAt(layer, x, pace) {
	const { under, height, length } = WAVES[layer];
	const by = pace === "calm" ? .6 : WAVES_BY[pace];
	const a = TAU$2 * x / length;
	return under * (pace === "calm" ? .6 : 1) + height * by * (Math.sin(a) + .35 * Math.sin(a / .43));
}
/**
* The surface of the swell a finished request sends through, `x` px from its
* middle. Its sides go down under the layer's lowest trough, so no edge shows.
*/
function swellAt(layer, x, pace, size) {
	const { under, height } = WAVES[layer];
	const foot = under + height * WAVES_BY[pace] * 1.35 + 1;
	return foot + (under - 4 - 10 * size - foot) * Math.exp(-((x / 34) ** 2));
}
/** The line's own scale: the last minute. */
const HEART_TICKS = [
	"60 s ago",
	"45",
	"30",
	"15",
	"now"
];
/** Requests that finish this close together, ms, are one beat. */
const ONE_BEAT_MS = 700;
function beatsOf(recent, count, now) {
	const joined = [];
	for (const r of recent) {
		const last = joined.at(-1);
		if (last !== void 0 && r.t - last.t < ONE_BEAT_MS) last.tokens += r.tokens;
		else if (now - r.t < 6e4) joined.push({ ...r });
	}
	return joined.map((r) => ({
		ago: Math.max(0, now - r.t),
		size: requestSize(r.tokens, count)
	}));
}
/** Room right of "now", for its dot; px in a picture 36 px high. */
const HEART_EDGE = 8;
/** A beat: a small bump, the peak, a dip and a bump. How far from its middle, px, and how high. */
const BEAT$1 = [
	[-9, 0],
	[-7, 1.6],
	[-5, 0],
	[-3, -1.5],
	[-.6, "peak"],
	[2, "dip"],
	[3.6, 0],
	[6, 2.4],
	[8.6, 0]
];
/** The heartbeat's line in a picture of this size, from left to right: 60 seconds ago to now. */
function heartLine(beats, width, height) {
	const z = height / 36;
	const base = .7 * height;
	const end = width - 8 * z;
	const line = [[0, base]];
	const middles = beats.map((b) => end * (1 - b.ago / RECENT_MS));
	for (const [i, { size }] of beats.entries()) {
		const x = middles[i] ?? 0;
		const from = Math.max(0, i > 0 ? ((middles[i - 1] ?? 0) + x) / 2 : 0);
		const to = Math.min(end, (x + (middles[i + 1] ?? 1e400)) / 2);
		const peak = .66 * height * size;
		for (const [dx, up] of BEAT$1) {
			const at = x + dx * z;
			if (at <= from || at > to) continue;
			const high = up === "peak" ? peak : up === "dip" ? -.3 * peak : up * z;
			line.push([at, base - high]);
		}
	}
	line.push([end, base]);
	return {
		line,
		now: [end, base]
	};
}

// src/core/warnings.ts
const WARNING_NAMES = {
	pace: "Runs out early",
	context: "Context nearly full",
	cache: "Cache going cold",
	fast: "Fast mode",
	stale: "Not reporting",
	runaway: "Runaway",
	wait: "Waiting for you",
	hold: "Stopped at the limit",
	status: "Trouble at Claude"
};
/** In the status bar, where its name is too long. */
const WARNING_WORDS = {
	context: "context full",
	wait: "needs you"
};

// src/core/config.ts
const SWITCH = { kind: "switch" };
const FILE = { kind: "file" };
function bool(path, def, label, help, hint) {
	return {
		path,
		type: "bool",
		def,
		label,
		help,
		control: SWITCH,
		...hint === void 0 ? {} : { hint }
	};
}
function choice(path, def, label, help, choices, hint) {
	return {
		path,
		type: "enum",
		def,
		values: choices.map(([v]) => v),
		label,
		help,
		control: {
			kind: "choice",
			choices: choices.map(([value, l]) => ({
				value,
				label: l
			}))
		},
		...hint === void 0 ? {} : { hint }
	};
}
function numbers$2(path, def, range, label, help, choices, hint) {
	return {
		path,
		type: "int",
		def,
		min: range[0],
		max: range[1],
		label,
		help,
		control: {
			kind: "choice",
			choices: choices.map(([value, l]) => ({
				value,
				label: l
			}))
		},
		...hint === void 0 ? {} : { hint }
	};
}
/** Every setting, in the order config.json lists them. */
const FIELDS = [
	bool("strip.speed", true, "Speed", "Your token speed, all agents together: a small bar with a red arrow under it at the speed limit, and the number beside it.", "15.1k/min and the small bar"),
	bool("strip.range", true, "When it runs out", "After a limit's percentage: \"out 15:50\" if you go on like this, red in the last 30 minutes, and nothing when it lasts until the reset. Once the limit is used up, when you can go on: \"back 16:40\".", "Only when that's before the reset"),
	bool("strip.fiveHour", true, "5-hour limit", "How much of the 5-hour usage limit is left, or used: Settings → Limits → Show. With an API key there is none: what you spent today stands here then.", "A small bar and a percentage"),
	bool("strip.glide", false, "Pace mark", "After the 5-hour percentage: whether you're above, on or below the line that would use up the limit exactly at its reset.", "▲ too fast, ◆ on pace, ▼ some to spare"),
	bool("strip.sevenDay", true, "7-day limit", "How much of the weekly usage limit is left, or used. It's the first gauge to go when there's no room.", "A small bar and a percentage"),
	bool("strip.context", true, "Context", "How full the agent's context window is: the focused agent's, or the fullest one's (Settings → Agents → Show the context of).", "How full the agent's memory is"),
	bool("strip.lights", true, "Warnings", "Each as a colored dot with a word or two. Settings → Warnings says which ones, and when.", "Only while there is one"),
	bool("strip.resetTimes", false, "Time to the reset", "After each limit, when it starts again. It goes first when there's no room.", "Like ↻3h12m, after each limit"),
	bool("strip.smart", false, "Only what matters most", "The speed normally; the 5-hour limit when it runs low; the context when it's nearly full. Warnings still show.", "One of them, instead of all"),
	bool("strip.quiet", false, "Quiet while idle", "While no agent is working, the status bar shows only Cockpit's icon and the warnings that are on.", "Only warnings while no agent works"),
	choice("panel.place", "side", "Cockpit opens", "At the side is a column next to your terminals, like Files and Changes: it can stay open while you work, and the terminals are narrower for as long. Drag its edge to make it wider or narrower. A window goes over the terminals, just above the status bar, and you can drag it anywhere.", [["side", "At the side"], ["window", "In a window"]], "Where you see its pages"),
	bool("panel.setup", true, "First steps", "On Claude's page, until Cockpit is in your status bar and Claude Code tells it your limits. Without them you see your speed and your agents."),
	bool("panel.speed", true, "Speed tape", "The big speed readout and tape, with its scale and a red arrow at the speed limit."),
	bool("panel.range", true, "When it runs out", "The big line at the top: when your limit runs out if you go on like this, or that it lasts until the reset. It goes by two speeds, half and half: your average since the 5-hour window opened, and your last 30 minutes. The weekly limit goes by your average day. With an API key: what you spent today."),
	bool("panel.fuel", true, "Fuel gauges", "The 5-hour and 7-day limits side by side, with their reset times."),
	bool("panel.saver", true, "Fuel saver", "When a limit runs out before its reset, a line under the fuel gauges offers to step the agent using the most down one model (Opus to Sonnet, say) or one effort level. Nothing changes until you click; it types /model or /effort, as the header's menus do."),
	bool("panel.glide", true, "Glide path chart", "A chart of the 5-hour window, or of the week (the switch beside its title): your real use against the straight line that would empty it exactly at the reset, with where you end up if you go on like this. The week's line is drawn from what Cockpit sees, kept in weeks.json next to config.json (times and percentages only)."),
	bool("panel.ghost", true, "Usual window", "A faint line on the glide path chart: how much of your 5-hour limit you usually use by each point of the window, the median of the last windows Cockpit saw (kept in windows.json next to config.json: times, percentages and token counts only). It shows once Cockpit has seen 3 windows.", "A faint line of your usual 5-hour window"),
	bool("panel.days", true, "Daily use", "A chart of the last 14 days, a bar a day, as the third choice beside the glide paths. The first time, Cockpit reads a month of transcripts in the background; then only what's new, every few minutes. It keeps totals per day in days.json next to config.json (dates and numbers only). Cost shows from the day Cockpit first saw a session: Claude Code's own estimate, from its status line.", "A bar a day for the last 14 days"),
	bool("panel.agents", true, "Agents", "Every Claude Code agent in Herdr, one row each. Click a row to jump to its pane."),
	bool("panel.lights", true, "Warnings", "The warnings that are on, in a row at the bottom of Claude's page. Hover over one for what it means; a click on one about an agent goes there."),
	bool("agents.context", true, "Context", "How full each agent's context window is, as a bar and a percentage."),
	bool("agents.cache", true, "Prompt cache", "How long each agent's prompt cache stays warm, and what your next message costs once it's cold, as a part of the 5-hour limit (or in dollars, with an API key): Claude reads the whole conversation again then."),
	bool("agents.speed", false, "Speed", "Each agent's own tokens per minute, so the one burning the most stands out.", "Each agent's own, in the agent list"),
	bool("agents.share", true, "5-hour share", "Each agent's share of the tokens used in this 5-hour window so far, so you can see which one is using up your limit. Closed sessions and Claude Code outside Herdr count in the total but have no row. With an API key, what each one cost stands here instead.", "Each agent's part of it, in the agent list"),
	bool("agents.cost", false, "Cost", "What each session would cost at API prices, as Claude Code estimates it. On Pro and Max plans you don't pay this; it shows what your plan is worth."),
	bool("agents.lines", false, "Lines changed", "Lines each session added and removed (+1.2k −340), as Claude Code counts them."),
	bool("agents.time", false, "Time", "How long Claude has spent generating in each session (its API time), not counting the time it waited for you."),
	bool("agents.doing", true, "Now doing", "A second line under each agent's name: what it's doing right now (\"editing hub.ts\", \"running pnpm test\"), that it waits for you, or when it finished. Privacy mode leaves out file names and commands (\"editing a file\")."),
	bool("agents.pr", true, "Pull request", "The pull request of the branch an agent is on, at the end of its \"Now doing\" line, and how its review goes: \"PR 42, changes requested\". A click on it opens its page. Claude Code looks it up when GitHub's program \"gh\" is signed in, or GitLab's \"glab\"."),
	choice("agents.sort", "focus", "Sort by", "The agents' order: first who waits for you, then the focused one, those at work and idle ones; or by speed, 5-hour share or context (highest first); or by name.", [
		["focus", "Who needs you"],
		["speed", "Speed"],
		["share", "5-hour share"],
		["context", "Context"],
		["name", "Name"]
	]),
	bool("lights.pace", true, WARNING_NAMES.pace, "A limit runs out before its reset, if you go on like this."),
	bool("lights.context", true, WARNING_NAMES.context, "The agent's context is nearly full: over \"Context amber at\", 80% at first. Claude Code compacts or stops soon after."),
	bool("lights.cache", true, WARNING_NAMES.cache, "The prompt cache of the agent you're at, or of one that waits for you, goes cold within 5 minutes (within one, if it lasts for 5). A message after that costs much more, because Claude reads the whole conversation again. Cockpit says about how much of your 5-hour limit that takes, and stays quiet when it's less than 1%."),
	bool("lights.fast", true, WARNING_NAMES.fast, "An agent runs in fast mode, which costs more per token."),
	bool("lights.stale", true, WARNING_NAMES.stale, "An agent has worked for 10 minutes without reporting to Cockpit. A project's own statusLine setting can bypass Cockpit's tap."),
	bool("lights.runaway", true, WARNING_NAMES.runaway, "One agent, by itself, has burned faster than the speed limit (or the rate set below) for a stretch of non-stop work, without once stopping to wait for you. Click it to jump to that agent."),
	bool("lights.wait", true, WARNING_NAMES.wait, "An agent has been waiting for you (a question or a permission) for longer than the time set below. Click it to jump to that agent."),
	bool("lights.hold", true, WARNING_NAMES.hold, "A usage limit stopped an agent, or it landed before one (Soft landing, below), and it waits for the limit to reset. With Resume at reset on, it goes on by itself after that. Click it to jump to that agent."),
	bool("lights.status", false, WARNING_NAMES.status, "Claude's status page reports a problem. Cockpit reads status.claude.com every 5 minutes for this, and sends nothing about you. Off until you turn it on. Click the warning to open the page.", "Reads status.claude.com every 5 minutes"),
	choice("runaway.over", "limit", "Runaway above", "How fast one agent must burn to count as a runaway: faster than the speed limit (20k tokens per minute until the limit is learned), or a fixed rate.", [
		["limit", "Speed limit"],
		["10k", "10k/min"],
		["20k", "20k/min"],
		["50k", "50k/min"]
	]),
	numbers$2("runaway.minutes", 15, [5, 120], "Runaway after", "For how long an agent must keep that pace, working without a stop, before the warning comes on. Its speed is averaged over this time.", [
		[10, "10 min"],
		[15, "15 min"],
		[30, "30 min"]
	]),
	numbers$2("wait.minutes", 2, [1, 60], "Waiting after", "How long an agent may wait for you before the warning comes on.", [
		[1, "1 min"],
		[2, "2 min"],
		[5, "5 min"]
	]),
	bool("resume.auto", true, "Resume at reset", "When a usage limit stops an agent, its work goes on without you after the reset. Newer Claude Code carries on by itself; if an agent hasn't 5 minutes after the reset, Cockpit types \"continue\" into it. Only agents the limit stopped, only within half an hour of the reset, and never one that's asking you something or showing a menu. Type into it yourself any time.", "Types \"continue\" when the limit resets"),
	bool("landing.auto", false, "Soft landing", "Shortly before a limit runs out, Cockpit types a message into each agent at work: finish the step you're on, leave the files working, and stop with a note on what comes next. So the limit stops nothing half-way. Each agent is asked once, never while it's asking you something, and only when the limit won't last until its reset. With Resume at reset on, Cockpit tells it to go on after the reset, unless you talked to it since. For the weekly limit it asks when 1% is left. Off until you turn it on.", "Asks agents to finish before a limit"),
	numbers$2("landing.left", 5, [1, 50], "Land with this much left", "How much of the 5-hour limit is left when Soft landing asks agents to finish. Several agents at once, or big steps, need more room.", [
		[3, "3%"],
		[5, "5%"],
		[10, "10%"]
	]),
	choice("status.watch", "claude", "Status watches", "Which parts of the status page count: only Claude Code and the Claude API it runs on, or anything on the page (claude.ai, the console, cloud platforms…).", [["claude", "Claude Code + API"], ["all", "Everything"]]),
	{
		path: "speed.style",
		type: "enum",
		def: "tide",
		values: [...SPEED_STYLES, SURPRISE].map((s) => s.id),
		label: "Speed bar",
		hint: "What your speed looks like on Claude's page. A click on it there goes to the next one.",
		help: "Every look shows your speed on the same scale, with a red arrow at the speed limit; only Heartbeat shows the last minute instead. The moving ones stand still when no agent works, or with Bar animation (General) off. Surprise me shows another of those every day.",
		control: {
			kind: "styles",
			choices: [...SPEED_STYLES, SURPRISE].map((s) => ({
				value: s.id,
				label: s.name
			}))
		}
	},
	choice("speed.unit", "tokens", "Speed in", "Tokens per minute, or the share of the 5-hour limit you burn per hour (18%/h against a limit of 9%/h says more than raw tokens). The share needs the speed limit learned first; until then the speed shows in tokens.", [["tokens", "Tokens/min"], ["pctPerHour", "% per hour"]]),
	choice("speed.count", "new", "Count", "Which tokens make up the speed. New leaves out cache reads, which re-send the whole context on every turn and would swamp everything else; All counts them too; Output counts only what Claude writes.", [
		["new", "New tokens"],
		["all", "All tokens"],
		["output", "Output only"]
	]),
	numbers$2("speed.windowSec", 120, [30, 900], "Average over", "The speed is the tokens of this last stretch of time, per minute. Shorter reacts faster; longer is steadier.", [
		[60, "1 min"],
		[120, "2 min"],
		[300, "5 min"]
	]),
	choice("speed.scale", "15m", "Tape scale", "What the tape's end fits: your top speed of the last 15 minutes or hour (with the speed limit always in view), or a fixed number of tokens per minute.", [
		["15m", "15 min"],
		["1h", "1 hour"],
		["25k", "25k"],
		["50k", "50k"],
		["100k", "100k"]
	]),
	bool("speed.limitLine", true, "Speed limit", "The red arrow under the tape: the speed that would use exactly what's left of the 5-hour limit by its reset. Needs a Pro, Max or Ultra plan, whose limits Claude Code reports."),
	choice("fuel.show", "left", "Show", "Whether the fuel gauges count down what's left of each limit, or count up what's used.", [["left", "What's left"], ["used", "What's used"]]),
	numbers$2("fuel.warnBelow", 40, [1, 99], "Amber below", "A fuel gauge turns amber when less than this much of its limit is left.", [
		[30, "30%"],
		[40, "40%"],
		[50, "50%"]
	]),
	numbers$2("fuel.critBelow", 15, [0, 98], "Red below", "A fuel gauge turns red when less than this much of its limit is left.", [
		[5, "5%"],
		[10, "10%"],
		[15, "15%"],
		[20, "20%"]
	]),
	bool("fuel.spare", true, "Spare fuel", "When much of a limit is left close to its reset and you won't use it up, the page says so and the status bar shows \"spare 58%\": what's left doesn't carry over, so it's a good time to start something big. The 5-hour limit within the time below; the 7-day one within a day of its reset.", "Use it or lose it, near a reset"),
	numbers$2("fuel.spareLeft", 40, [10, 90], "Spare at", "How much of a limit must be left, close to its reset, for the spare-fuel nudge.", [
		[25, "25% left"],
		[40, "40% left"],
		[60, "60% left"]
	]),
	numbers$2("fuel.spareWithin", 30, [5, 120], "Spare within", "How close to the 5-hour limit's reset the spare-fuel nudge may start.", [
		[15, "15 min"],
		[30, "30 min"],
		[60, "1 hour"]
	]),
	choice("context.source", "focused", "Show the context of", "Which agent's context the status bar and the warning follow: the one you're focused on (or the latest to report), or whichever is fullest.", [["focused", "Focused agent"], ["highest", "Fullest agent"]]),
	numbers$2("context.warnAt", 80, [1, 100], "Context amber at", "A context turns amber, and the warning comes on, when it's at least this full.", [
		[60, "60%"],
		[70, "70%"],
		[80, "80%"]
	]),
	numbers$2("context.critAt", 90, [1, 100], "Context red at", "A context turns red when it's at least this full.", [
		[85, "85%"],
		[90, "90%"],
		[95, "95%"]
	]),
	choice("display.clock", "24h", "Clock", "How times of day show: 16:40 or 4:40 PM.", [["24h", "24-hour"], ["12h", "12-hour"]]),
	choice("display.resets", "relative", "Reset times", "Whether a reset shows as the time left (in 2h 12m) or the time of day it happens (at 07:20).", [["relative", "In 2h"], ["clock", "At 07:20"]]),
	bool("display.colorBlind", false, "Color-blind palette", "Blue, orange and vermillion instead of green, amber and red, for red-green color blindness."),
	bool("display.privacy", false, "Hide names", "Shows agents as Agent 1, Agent 2… everywhere in Cockpit, without their spaces, and the Logbook's projects and conversations the same way: for screen sharing and screenshots."),
	numbers$2("pollSec", 5, [1, 120], "Refresh every", "How often the speed and bars update while an agent works (every 30 seconds when none does). Limits update the moment Claude Code reports them.", [
		[1, "1 s"],
		[2, "2 s"],
		[5, "5 s"],
		[15, "15 s"],
		[30, "30 s"]
	]),
	choice("animation", "smooth", "Bar animation", "How bars move to a new value: they jump, or glide quickly or smoothly. Off stops everything that moves by itself, the looks of the speed bar too.", [
		["off", "Off"],
		["quick", "Quick"],
		["smooth", "Smooth"]
	]),
	bool("net.ping", true, "Ping chart", "While the Network page is open, pings your router and Cloudflare (1.1.1.1) once a second and charts the last 3 minutes. Spikes on the router's line are your Wi-Fi or cable; on the internet's alone, something past your router."),
	bool("net.light", false, "Internet", "A warning when the internet is down or a sign-in page is in the way, and a note when it's back. It checks with a tiny request to Cloudflare (1.1.1.1), only while this is on.", "A warning when it's down. Checks once a minute"),
	bool("net.hideIp", false, "Hide external IP", "Shows the address the internet sees as dots until you click it, so it doesn't end up in a screen share or a screenshot."),
	...CALENDARS.map((c) => bool(`calendars.${c.id}`, false, c.label, c.about)),
	bool("dates.dayOff", true, "Days off", "Public holidays and the days most people have off: Juldagen, Nowruz, bank holidays."),
	bool("dates.flag", true, "Flag and national days", "National days and official flag days: Sveriges nationaldag, Persian Gulf Day, St George's Day."),
	bool("dates.tradition", false, "Traditions and food days", "Festivals, traditions and food days: Yalda Night, Kanelbullens dag, Pancake Day, Halloween."),
	bool("dates.people", true, "People's days", "Birthdays and days of writers, artists, thinkers, royals and other famous people: Franz Kafka, Frida Kahlo, Hafez Day, the King's birthday."),
	bool("dates.culture", true, "Culture days", "Days for books, art, music and languages: World Poetry Day, Bloomsday, Kalevalan päivä, Hangeul Day."),
	bool("dates.dot", true, "Days", "On the day of a date and the day before: \"● Juldagen & Rudaki Day today\". Hover for every date; click for the Dates page. Settings → Dates picks the calendars.", "Today's and tomorrow's from your calendars"),
	bool("dates.wait", true, "While you wait", "While a limit is used up, one of today's dates to read, under the time you can go on: \"While you wait: the novelist Maria Edgeworth was born on this day in 1768.\" Another one every half hour, if there are more. A click looks it up on the web."),
	bool("co2.strip", false, "CO₂", "Today's estimate: \"CO₂ 41 g\". It goes first when there's no room. Click it for the CO₂ page.", "Today's estimate"),
	numbers$2("co2.grid", GRIDS[0].grams, [0, 2e3], "Power grid", `How clean the electricity is where Claude runs. ${GRIDS.map((g) => `${g.label}: ${g.grams} g of CO₂ per kWh`).join(", ")}. Anthropic doesn't say where its data centres are, so Cockpit starts with the US average. The past days follow your choice too. For another number, set co2.grid in config.json.`, GRIDS.map((g) => [g.grams, g.label]), "Where Claude runs, not your home"),
	bool("updates.check", true, "Check for updates", "Once a day Cockpit asks GitHub (api.github.com) for its newest release: one small request. Off, it only looks when you click Check now."),
	bool("updates.auto", true, "Install updates by themselves", "A newer release is downloaded, checked against its SHA-256 sum and installed as soon as it's found, and a note says so. Off, Settings shows an Update button instead. A developer's copy (a link or a git checkout) never updates itself."),
	{
		path: "pace.windowMin",
		type: "int",
		def: 60,
		min: 10,
		max: 300,
		label: "Learn the speed limit over",
		hint: "Minutes",
		help: "How far back Cockpit matches the 5-hour percentage against transcript tokens to learn what one percent costs.",
		control: FILE
	},
	{
		path: "pace.minDeltaPct",
		type: "int",
		def: 2,
		min: 1,
		max: 50,
		label: "Smallest 5-hour change to learn from",
		hint: "Percentage points",
		help: "The 5-hour percentage must move at least this much before Cockpit learns from it; smaller moves are too coarse.",
		control: FILE
	},
	{
		path: "pace.glideBand",
		type: "int",
		def: 5,
		min: 1,
		max: 50,
		label: "On the glide path within",
		hint: "Percentage points",
		help: "How far from the glide path still counts as on it (◆) rather than above (▲) or below (▼).",
		control: FILE
	},
	{
		path: "claude.configDir",
		type: "path",
		def: "~/.claude",
		label: "Claude Code folder",
		hint: "Where settings.json and projects/ live (CLAUDE_CONFIG_DIR)",
		help: "Claude Code's folder, if you moved it with CLAUDE_CONFIG_DIR. Cockpit reads transcripts from its projects/ and connects through its settings.json.",
		control: FILE
	}
];
const PANEL = "Panel";
const HOW = "How it works";
/**
* Settings' groups, as its first page lists them: the status bar, then one for
* each thing Cockpit shows, with what's in the panel and how it works. A
* setting is in one group; those only config.json has, in none.
*/
const SETTINGS_GROUPS = [
	{
		id: "bar",
		label: "Status bar",
		about: "What shows there, and how much",
		parts: [{
			title: "Shows",
			settings: [
				"strip.speed",
				"strip.fiveHour",
				"strip.range",
				"strip.glide",
				"strip.sevenDay",
				"strip.resetTimes",
				"strip.context",
				"strip.lights",
				"dates.dot",
				"co2.strip",
				"net.light"
			]
		}, {
			title: HOW,
			settings: ["strip.smart", "strip.quiet"]
		}]
	},
	{
		id: "speed",
		label: "Speed",
		about: "How fast you use tokens",
		parts: [{
			title: PANEL,
			settings: [
				"panel.speed",
				"speed.style",
				"agents.speed"
			]
		}, {
			title: HOW,
			settings: [
				"speed.unit",
				"speed.count",
				"speed.windowSec",
				"speed.scale",
				"speed.limitLine"
			]
		}]
	},
	{
		id: "limits",
		label: "Limits",
		about: "Your 5-hour and 7-day use",
		parts: [{
			title: PANEL,
			settings: [
				"panel.range",
				"panel.fuel",
				"panel.saver",
				"panel.glide",
				"panel.ghost",
				"panel.days",
				"agents.share"
			]
		}, {
			title: HOW,
			settings: [
				"fuel.show",
				"fuel.warnBelow",
				"fuel.critBelow",
				"fuel.spare",
				"fuel.spareLeft",
				"fuel.spareWithin"
			]
		}]
	},
	{
		id: "agents",
		label: "Agents",
		about: "The agent list and context",
		parts: [{
			title: PANEL,
			settings: [
				"panel.agents",
				"agents.context",
				"agents.cache",
				"agents.cost",
				"agents.lines",
				"agents.time",
				"agents.doing",
				"agents.pr",
				"agents.sort"
			]
		}, {
			title: HOW,
			settings: [
				"context.source",
				"context.warnAt",
				"context.critAt",
				"display.privacy"
			]
		}]
	},
	{
		id: "lights",
		label: "Warnings",
		about: "Which ones, and when",
		parts: [
			{
				title: PANEL,
				settings: ["panel.lights"]
			},
			{
				title: "Which ones",
				settings: [
					"lights.pace",
					"lights.context",
					"lights.cache",
					"lights.fast",
					"lights.stale",
					"lights.runaway",
					"lights.wait",
					"lights.hold",
					"lights.status"
				]
			},
			{
				title: HOW,
				settings: [
					"runaway.over",
					"runaway.minutes",
					"wait.minutes",
					"resume.auto",
					"landing.auto",
					"landing.left",
					"status.watch"
				]
			}
		]
	},
	{
		id: "network",
		label: "Network",
		about: "Ping chart and IP address",
		parts: [{
			title: PANEL,
			settings: ["net.ping", "net.hideIp"]
		}]
	},
	{
		id: "dates",
		label: "Dates",
		about: "Calendars and kinds of date",
		parts: [
			{
				title: "Calendars",
				settings: CALENDARS.map((c) => `calendars.${c.id}`)
			},
			{
				title: "Kinds of date",
				settings: DATE_KINDS.map((k) => `dates.${k}`)
			},
			{
				title: "On Claude's page",
				settings: ["dates.wait"]
			}
		]
	},
	{
		id: "co2",
		label: "CO₂",
		about: "An estimate of what your use puts out",
		parts: [{
			title: HOW,
			settings: ["co2.grid"]
		}]
	},
	{
		id: "general",
		label: "General",
		about: "Connection, where it opens, updates, clock",
		parts: [
			{
				title: PANEL,
				settings: ["panel.place", "panel.setup"]
			},
			{
				title: "Updates",
				settings: ["updates.check", "updates.auto"]
			},
			{
				title: "Look",
				settings: [
					"display.clock",
					"display.resets",
					"display.colorBlind",
					"animation"
				]
			},
			{
				title: HOW,
				settings: ["pollSec"]
			}
		]
	}
];
/** Tokens per minute for a runaway threshold; null follows the speed limit. */
function runawayRate(over) {
	return over === "limit" ? null : Number.parseInt(over, 10) * 1e3;
}
/** How far back the tape's scale looks for the top speed, ms; or its fixed end in tokens per minute. */
function scaleSetting(scale) {
	if (scale === "15m") return { spanMs: 9e5 };
	if (scale === "1h") return { spanMs: 36e5 };
	return { fixed: Number.parseInt(scale, 10) * 1e3 };
}
/** How long a bar takes to glide to a new value, ms. */
function glideMs(animation) {
	return animation === "off" ? 0 : animation === "quick" ? 200 : 600;
}
const FIELD_BY_PATH = new Map(FIELDS.map((f) => [f.path, f]));
/**
* Settings an earlier version wrote, read once into today's and otherwise
* ignored without a warning: speed.scaleMax (a fixed tape end, or null for
* automatic) became speed.scale; fuel.paceFrom (which speed to judge by) went
* when one forecast took the place of two.
*/
const RETIRED = /* @__PURE__ */ new Set(["speed.scaleMax", "fuel.paceFrom"]);
function migrate(raw, record) {
	const old = getAt(raw, "speed.scaleMax");
	if (typeof old === "number" && Number.isFinite(old) && getAt(raw, "speed.scale") === void 0) setAt(record, "speed.scale", `${[
		25e3,
		5e4,
		1e5
	].reduce((a, b) => Math.abs(b - old) < Math.abs(a - old) ? b : a) / 1e3}k`);
}
const GROUPS = new Set(FIELDS.map((f) => f.path.split(".")[0] ?? ""));
function fieldFor(path) {
	return FIELD_BY_PATH.get(path);
}
function isRecord$1(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function getAt(obj, path) {
	let cur = obj;
	for (const key of path.split(".")) {
		if (!isRecord$1(cur)) return void 0;
		cur = cur[key];
	}
	return cur;
}
function setAt(obj, path, value) {
	const keys = path.split(".");
	let cur = obj;
	for (const key of keys.slice(0, -1)) {
		const next = cur[key];
		if (isRecord$1(next)) cur = next;
		else {
			const created = {};
			cur[key] = created;
			cur = created;
		}
	}
	cur[keys[keys.length - 1] ?? ""] = value;
}
/** Checks one value against its field. Returns the value to keep, or an error. */
function checkValue(field, value) {
	const bad = (why) => ({
		ok: false,
		error: `${field.path}: ${why}`
	});
	switch (field.type) {
		case "bool": return typeof value === "boolean" ? {
			ok: true,
			value
		} : bad("expected true or false");
		case "enum": return typeof value === "string" && field.values.includes(value) ? {
			ok: true,
			value
		} : bad(`expected one of ${field.values.map((v) => `"${v}"`).join(", ")}`);
		case "path": return typeof value === "string" && value.trim() !== "" ? {
			ok: true,
			value: value.trim()
		} : bad("expected a folder path");
		case "int": {
			if (typeof value !== "number" || !Number.isFinite(value)) return bad("expected a number");
			const n = Math.round(value);
			if (n < field.min || n > field.max) return bad(`expected ${field.min} to ${field.max}`);
			return {
				ok: true,
				value: n
			};
		}
		default: return bad("unknown setting type");
	}
}
/**
* The one place a record becomes a CockpitConfig: every caller builds it from
* FIELDS, so it has every setting with a checked value.
*/
function asConfig(record) {
	return record;
}
function toRecord(config) {
	const copy = JSON.parse(JSON.stringify(config));
	if (!isRecord$1(copy)) throw new Error("config is not an object");
	return copy;
}
function defaultRecord() {
	const out = {};
	for (const f of FIELDS) setAt(out, f.path, f.def);
	return out;
}
const DEFAULT_CONFIG = asConfig(defaultRecord());
function cloneConfig(config) {
	return asConfig(toRecord(config));
}
function errorMessage$1(e) {
	return e instanceof Error ? e.message : String(e);
}
/**
* Turns whatever config.json holds into a complete, valid config: missing
* settings take their defaults, invalid ones fall back with a warning, and
* unknown keys are reported and ignored.
*/
function resolveConfig(raw) {
	const warnings = [];
	const record = defaultRecord();
	if (raw === void 0 || raw === null) return {
		config: asConfig(record),
		warnings
	};
	if (!isRecord$1(raw)) return {
		config: asConfig(record),
		warnings: ["config.json: expected an object; using the defaults"]
	};
	if (raw.version !== void 0 && raw.version !== 1) warnings.push(`version: expected 1, found ${JSON.stringify(raw.version)}`);
	for (const [key, value] of Object.entries(raw)) {
		if (key === "version" || key === "$schema") continue;
		if (!GROUPS.has(key)) {
			warnings.push(`${key}: not a Cockpit setting (ignored)`);
			continue;
		}
		if (isRecord$1(value)) for (const sub of Object.keys(value)) {
			const path = `${key}.${sub}`;
			if (!FIELD_BY_PATH.has(path) && !RETIRED.has(path)) warnings.push(`${path}: not a Cockpit setting (ignored)`);
		}
		else if (!FIELD_BY_PATH.has(key)) warnings.push(`${key}: expected an object of settings (ignored)`);
	}
	migrate(raw, record);
	for (const f of FIELDS) {
		const value = getAt(raw, f.path);
		if (value === void 0) continue;
		const checked = checkValue(f, value);
		if (checked.ok) setAt(record, f.path, checked.value);
		else warnings.push(`${checked.error}; using ${JSON.stringify(f.def)}`);
	}
	const config = asConfig(record);
	if (config.fuel.critBelow >= config.fuel.warnBelow) {
		warnings.push("fuel.critBelow must be below fuel.warnBelow; using the defaults for both");
		config.fuel.warnBelow = DEFAULT_CONFIG.fuel.warnBelow;
		config.fuel.critBelow = DEFAULT_CONFIG.fuel.critBelow;
	}
	if (config.context.critAt <= config.context.warnAt) {
		warnings.push("context.critAt must be above context.warnAt; using the defaults for both");
		config.context.warnAt = DEFAULT_CONFIG.context.warnAt;
		config.context.critAt = DEFAULT_CONFIG.context.critAt;
	}
	return {
		config,
		warnings
	};
}
/** Reads config.json's text. A missing file is the defaults; broken JSON is reported. */
function parseConfigText(text) {
	if (text === null || text.trim() === "") return resolveConfig(void 0);
	let raw;
	try {
		raw = JSON.parse(text);
	} catch (e) {
		const { config } = resolveConfig(void 0);
		return {
			config,
			warnings: [`config.json is not valid JSON (${errorMessage$1(e)}); using the defaults`]
		};
	}
	return resolveConfig(raw);
}
/** A copy of `config` with one setting changed. Throws on an unknown path or invalid value. */
function withValue(config, path, value) {
	const field = FIELD_BY_PATH.get(path);
	if (!field) throw new Error(`Unknown setting: ${path}`);
	const checked = checkValue(field, value);
	if (!checked.ok) throw new Error(checked.error);
	const next = toRecord(config);
	setAt(next, path, checked.value);
	return resolveConfig(next).config;
}
/** config.json's text: every setting, so the file documents what can be changed. */
function serializeConfig(config) {
	return `${JSON.stringify({
		version: 1,
		...config
	}, null, 2)}\n`;
}

// src/core/connect.ts
const TAP_NAME = "cockpit-tap";
/** One shell word, single-quoted: safe for any text. */
function shQuote(s) {
	return `'${s.replaceAll("'", `'\\''`)}'`;
}
function escapeDq(s) {
	return s.replace(/(["\\`$])/g, "\\$1");
}
/** A path for a double-quoted shell word, keeping a leading $HOME so it works on every machine. */
function tapPathExpr(home, absPath) {
	const h = home.endsWith("/") ? home.slice(0, -1) : home;
	if (h !== "" && absPath.startsWith(`${h}/`)) return `$HOME/${escapeDq(absPath.slice(h.length + 1))}`;
	return escapeDq(absPath);
}
function buildTapCommand(pathExpr, original) {
	const tap = `"${pathExpr}"`;
	if (!original) return `[ -f ${tap} ] && exec sh ${tap}`;
	const quoted = shQuote(original);
	return `[ -f ${tap} ] && exec sh ${tap} ${quoted} || exec sh -c ${quoted}`;
}
/**
* Splits a command into shell words, undoing quotes and backslashes but
* leaving $VARIABLES as written. Null when a quote is left open.
*/
function splitShellWords(cmd) {
	const words = [];
	let cur = "";
	let inWord = false;
	let i = 0;
	while (i < cmd.length) {
		const c = cmd[i] ?? "";
		if (c === " " || c === "	" || c === "\n") {
			if (inWord) words.push(cur);
			cur = "";
			inWord = false;
			i++;
		} else if (c === "'") {
			const end = cmd.indexOf("'", i + 1);
			if (end === -1) return null;
			cur += cmd.slice(i + 1, end);
			inWord = true;
			i = end + 1;
		} else if (c === "\"") {
			i++;
			let closed = false;
			while (i < cmd.length) {
				const d = cmd[i] ?? "";
				if (d === "\"") {
					closed = true;
					i++;
					break;
				}
				if (d === "\\" && i + 1 < cmd.length && "\"\\`$\n".includes(cmd[i + 1] ?? "")) {
					cur += cmd[i + 1];
					i += 2;
				} else {
					cur += d;
					i++;
				}
			}
			if (!closed) return null;
			inWord = true;
		} else if (c === "\\" && i + 1 < cmd.length) {
			cur += cmd[i + 1];
			inWord = true;
			i += 2;
		} else {
			cur += c;
			inWord = true;
			i++;
		}
	}
	if (inWord) words.push(cur);
	return words;
}
/** Is this status-line command Cockpit's tap, and what does it wrap? */
function parseTapCommand(cmd) {
	if (!cmd.includes("cockpit-tap")) return { tap: false };
	const w = splitShellWords(cmd);
	const isTap = (word) => word?.endsWith(`/${TAP_NAME}`) === true;
	if (!w) return {
		tap: true,
		original: null,
		parsed: false
	};
	const guarded = w[0] === "[" && w[1] === "-f" && isTap(w[2]) && w[3] === "]" && w[4] === "&&" && w[5] === "exec" && w[6] === "sh" && w[7] === w[2];
	if (guarded && w.length === 8) return {
		tap: true,
		original: null,
		parsed: true
	};
	if (guarded && w.length === 14 && w[9] === "||" && w[10] === "exec" && w[11] === "sh" && w[12] === "-c" && w[13] === w[8]) return {
		tap: true,
		original: w[8] ?? null,
		parsed: true
	};
	if (w[0] === "sh" && isTap(w[1]) && w.length <= 3) return {
		tap: true,
		original: w[2] ?? null,
		parsed: true
	};
	return {
		tap: true,
		original: null,
		parsed: false
	};
}
function isObj$9(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function errorMessage(e) {
	return e instanceof Error ? e.message : String(e);
}
function readSettings(text) {
	if (text === null || text.trim() === "") return {
		ok: true,
		root: {}
	};
	let root;
	try {
		root = JSON.parse(text);
	} catch (e) {
		return {
			ok: false,
			reason: "invalid-json",
			message: `settings.json isn't valid JSON (${errorMessage(e)}). Fix it first; Cockpit won't overwrite it.`
		};
	}
	if (!isObj$9(root)) return {
		ok: false,
		reason: "not-object",
		message: "settings.json doesn't hold a JSON object."
	};
	return {
		ok: true,
		root
	};
}
function write$1(root) {
	return `${JSON.stringify(root, null, 2)}\n`;
}
/** Puts cockpit-tap in front of the current status line, keeping every other setting. */
function planConnect(text, pathExpr) {
	const read = readSettings(text);
	if (!read.ok) return read;
	const root = read.root;
	const existing = root.statusLine;
	if (existing === void 0 || existing === null) {
		const after = buildTapCommand(pathExpr, null);
		root.statusLine = {
			type: "command",
			command: after
		};
		return {
			ok: true,
			text: write$1(root),
			before: null,
			after
		};
	}
	if (!isObj$9(existing)) return {
		ok: false,
		reason: "unsupported",
		message: "statusLine in settings.json isn't an object."
	};
	const line = existing;
	if (line.type !== void 0 && line.type !== "command") return {
		ok: false,
		reason: "unsupported",
		message: `statusLine has type ${JSON.stringify(line.type)}; Cockpit can only wrap "command".`
	};
	const before = typeof line.command === "string" && line.command.trim() !== "" ? line.command : null;
	if (before && parseTapCommand(before).tap) return {
		ok: false,
		reason: "already",
		message: "Claude Code is already connected to Cockpit."
	};
	const after = buildTapCommand(pathExpr, before);
	root.statusLine = {
		...line,
		type: "command",
		command: after
	};
	return {
		ok: true,
		text: write$1(root),
		before,
		after
	};
}
/** Takes cockpit-tap away again: the original command comes back, or no status line if there was none. */
function planDisconnect(text) {
	const read = readSettings(text);
	if (!read.ok) return read;
	const root = read.root;
	const line = root.statusLine;
	const command = isObj$9(line) && typeof line.command === "string" ? line.command : null;
	const parsed = command === null ? { tap: false } : parseTapCommand(command);
	if (!isObj$9(line) || command === null || !parsed.tap) return {
		ok: false,
		reason: "not-connected",
		message: "Claude Code isn't connected to Cockpit."
	};
	if (!parsed.parsed) return {
		ok: false,
		reason: "unparsable",
		message: "The status-line command was edited by hand; change it back in settings.json yourself."
	};
	if (parsed.original === null) {
		delete root.statusLine;
		return {
			ok: true,
			text: write$1(root),
			before: command,
			after: null
		};
	}
	root.statusLine = {
		...line,
		command: parsed.original
	};
	return {
		ok: true,
		text: write$1(root),
		before: command,
		after: parsed.original
	};
}
/** settings.json's status line: whether it goes through cockpit-tap, and whether the person has one of their own. */
function statusLineOf(text) {
	const read = readSettings(text);
	const line = read.ok ? read.root.statusLine : null;
	const command = isObj$9(line) && typeof line.command === "string" ? line.command.trim() : "";
	const tap = parseTapCommand(command);
	return tap.tap ? {
		connected: true,
		own: tap.original !== null
	} : {
		connected: false,
		own: command !== ""
	};
}
/** Expands a leading ~ to the home folder. */
function expandHome(path, home) {
	if (path === "~") return home;
	if (path.startsWith("~/")) return `${home.endsWith("/") ? home.slice(0, -1) : home}/${path.slice(2)}`;
	return path;
}

// src/core/limits.ts
const NO_LIMITS = {
	fiveHour: null,
	sevenDay: null,
	spend: null
};
/** Whether a level would be taken for a newer one than the window `w`. */
function beats([usedPct, resetsAt], w) {
	if (resetsAt === null) return false;
	if (w.resetsAt === null || resetsAt > w.resetsAt + 120) return true;
	return resetsAt >= w.resetsAt - 120 && usedPct > w.usedPct;
}
/** The newest window among the candidates, as it was reported; `outdated` levels don't count. */
function pickNewest(candidates, outdated = []) {
	let best = null;
	for (const c of candidates) {
		const w = c.window;
		if (outdated.some(([pct, resetsAt]) => pct === w.usedPct && resetsAt === w.resetsAt)) continue;
		if (!best) {
			best = {
				window: w,
				firstSeen: c.at
			};
			continue;
		}
		const a = w.resetsAt;
		const b = best.window.resetsAt;
		if (a !== null && (b === null || a > b + 120)) best = {
			window: w,
			firstSeen: c.at
		};
		else if (b !== null && (a === null || a < b - 120)) {} else if (w.usedPct > best.window.usedPct) best = {
			window: w,
			firstSeen: c.at
		};
		else if (w.usedPct === best.window.usedPct) best.firstSeen = Math.min(best.firstSeen, c.at);
	}
	if (!best) return null;
	const { window } = best;
	const still = outdated.filter((level) => beats(level, window));
	return still.length > 0 ? {
		...best,
		outdated: still
	} : best;
}
/** What a window shows at `now`: once past its reset, nothing is used and the next reset is unknown. */
function windowAt(seen, now) {
	if (!seen) return null;
	const resetsAt = seen.window.resetsAt;
	if (resetsAt !== null && resetsAt <= now) return {
		window: {
			...seen.window,
			usedPct: 0,
			resetsAt: null
		},
		firstSeen: resetsAt
	};
	return seen;
}
/** The newest of each window across the readings and what was known before, as reported. */
function latestLimits(readings, known = NO_LIMITS) {
	const five = [];
	const seven = [];
	const spend = [];
	if (known.fiveHour) five.push({
		window: known.fiveHour.window,
		at: known.fiveHour.firstSeen
	});
	if (known.sevenDay) seven.push({
		window: known.sevenDay.window,
		at: known.sevenDay.firstSeen
	});
	if (known.spend) spend.push({
		window: known.spend.window,
		at: known.spend.firstSeen
	});
	for (const r of readings) {
		if (r.fiveHour) five.push({
			window: r.fiveHour,
			at: r.at
		});
		if (r.sevenDay) seven.push({
			window: r.sevenDay,
			at: r.at
		});
		if (r.spend) spend.push({
			window: r.spend,
			at: r.at
		});
	}
	return {
		fiveHour: pickNewest(five, known.fiveHour?.outdated),
		sevenDay: pickNewest(seven, known.sevenDay?.outdated),
		spend: pickNewest(spend, known.spend?.outdated)
	};
}
/** Points a limit must fall by to count: replies that come out of order differ a little too. */
const FALL_PCT = 5;
/** The window `after` a reply, when it tells that the usage fell; null when it doesn't. */
function fallen(known, before, after, askedAt, at, others) {
	if (!known || !after || known.firstSeen > askedAt) return null;
	const [was, is] = [known.window.resetsAt, after.resetsAt];
	if (was === null || is === null || is <= at) return null;
	if (before?.usedPct === after.usedPct && before.resetsAt === is) return null;
	if (is < was - 120) {
		const had = before?.resetsAt ?? null;
		if (had === null || Math.abs(had - was) > 120) return null;
	} else if (known.window.usedPct - after.usedPct < FALL_PCT) return null;
	const levels = [known.window, ...others.filter((w) => w !== null)].map((w) => [w.usedPct, w.resetsAt]);
	return {
		window: after,
		firstSeen: at,
		outdated: [...known.outdated ?? [], ...levels].filter((level) => beats(level, after)).filter((x, i, all) => all.findIndex((y) => y[0] === x[0] && y[1] === x[1]) === i)
	};
}
/**
* The known limits after a reading of a session, given the one `before` it.
* When it had a reply in between (its time on the API grew) that says less
* than what's known, the usage really fell, and what the other `readings`
* still say is outdated. A slow reply can bring numbers from its start, so it
* only counts when the known level was there before it was asked for.
*/
function afterReply(known, before, after, readings) {
	if (!before || before.terminal !== after.terminal) return known;
	if (before.apiMs === null || after.apiMs === null || after.apiMs <= before.apiMs) return known;
	const askedAt = after.at - (after.apiMs - before.apiMs) / 1e3;
	const others = [...readings].filter((r) => r.sessionId !== after.sessionId);
	const five = others.map((r) => r.fiveHour);
	const seven = others.map((r) => r.sevenDay);
	const spend = others.map((r) => r.spend);
	const { at } = after;
	return {
		fiveHour: fallen(known.fiveHour, before.fiveHour, after.fiveHour, askedAt, at, five) ?? known.fiveHour,
		sevenDay: fallen(known.sevenDay, before.sevenDay, after.sevenDay, askedAt, at, seven) ?? known.sevenDay,
		spend: fallen(known.spend, before.spend, after.spend, askedAt, at, spend) ?? known.spend
	};
}
function newer(x, y) {
	const both = [x, y].filter((v) => v !== null);
	return pickNewest(both.map((v) => ({
		window: v.window,
		at: v.firstSeen
	})), both.flatMap((v) => v.outdated ?? []));
}
/** The newer of each window between two sets of known limits. */
function mergeKnown(a, b) {
	return {
		fiveHour: newer(a.fiveHour, b.fiveHour),
		sevenDay: newer(a.sevenDay, b.sevenDay),
		spend: newer(a.spend, b.spend)
	};
}
/** Every window as it stands at `now`. */
function limitsAt(known, now) {
	return {
		fiveHour: windowAt(known.fiveHour, now),
		sevenDay: windowAt(known.sevenDay, now),
		spend: windowAt(known.spend, now)
	};
}
function isObj$8(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num$4(v) {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function numOrNull(v) {
	return v === null ? null : num$4(v) ?? void 0;
}
function parseLevels(v) {
	if (!Array.isArray(v)) return [];
	return v.flatMap((level) => {
		if (!Array.isArray(level)) return [];
		const [usedPct, resetsAt] = [num$4(level[0]), numOrNull(level[1])];
		return usedPct === null || resetsAt === void 0 ? [] : [[usedPct, resetsAt]];
	});
}
function parseSeen(v) {
	if (!isObj$8(v) || !isObj$8(v.window)) return null;
	const usedPct = num$4(v.window.usedPct);
	const resetsAt = numOrNull(v.window.resetsAt);
	const firstSeen = num$4(v.firstSeen);
	if (usedPct === null || resetsAt === void 0 || firstSeen === null) return null;
	const outdated = parseLevels(v.outdated);
	return {
		window: {
			usedPct,
			resetsAt
		},
		firstSeen,
		...outdated.length > 0 ? { outdated } : {}
	};
}
function parseSpend(v) {
	const seen = parseSeen(v);
	if (!seen || !isObj$8(v) || !isObj$8(v.window)) return null;
	const w = v.window;
	const period = typeof w.period === "string" ? w.period : null;
	return {
		...seen,
		window: {
			...seen.window,
			usedUsd: num$4(w.usedUsd),
			limitUsd: num$4(w.limitUsd),
			period
		}
	};
}
/** Reads what limits.json saved; anything unreadable is simply not known. */
function parseKnownLimits(text) {
	if (text === null) return NO_LIMITS;
	let root;
	try {
		root = JSON.parse(text);
	} catch {
		return NO_LIMITS;
	}
	if (!isObj$8(root) || root.v !== 1) return NO_LIMITS;
	return {
		fiveHour: parseSeen(root.fiveHour),
		sevenDay: parseSeen(root.sevenDay),
		spend: parseSpend(root.spend)
	};
}
function serializeKnownLimits(known) {
	return `${JSON.stringify({
		v: 1,
		...known
	}, null, 2)}\n`;
}

// src/core/glide.ts
/** How a window stands against its glide path; null before its reset is known. */
function glideSlope(usedPct, resetsAt, windowSec, now, band) {
	if (resetsAt === null || resetsAt <= now || windowSec <= 0) return null;
	const idealPct = 100 * clamp(now - (resetsAt - windowSec), 0, windowSec) / windowSec;
	const deviation = usedPct - idealPct;
	return {
		idealPct,
		deviation,
		mark: deviation > band ? "above" : deviation < -band ? "below" : "on"
	};
}
const GLIDE_SYMBOL = {
	above: "▲",
	on: "◆",
	below: "▼"
};
/** "▲ 8 pts above", "◆ on the glide path", "▼ 12 pts below". */
function glideLabel(g) {
	const pts = Math.round(Math.abs(g.deviation));
	if (g.mark === "on") return `${GLIDE_SYMBOL.on} on the glide path`;
	return `${GLIDE_SYMBOL[g.mark]} ${pts} ${pts === 1 ? "pt" : "pts"} ${g.mark}`;
}
/**
* The window's use over time, from token counts added up at evenly spaced
* moments (`cum`, the last one now). Counts that reach back to the window's
* opening (`fromStart`) go from nothing used there to the current percentage.
* Without them, it's walked back from the current percentage, token by token,
* which needs the cost of a point.
*/
function glideCurve(cum, usedPct, tokensPerPct, fromStart) {
	const last = cum[cum.length - 1];
	if (!last) return [];
	if (fromStart && last.tokens > 0) return cum.map((c) => ({
		t: c.t,
		pct: clamp(usedPct * c.tokens / last.tokens, 0, 100)
	}));
	if (tokensPerPct === null || tokensPerPct <= 0) return [];
	return cum.map((c) => ({
		t: c.t,
		pct: clamp(usedPct - (last.tokens - c.tokens) / tokensPerPct, 0, 100)
	}));
}

// src/core/prices.ts
/**
* From a version on: dollars per million new tokens, and the part of that for
* one read again from the cache.
*/
const PRICES = {
	fable: [
		[
			"5.2",
			8,
			.025
		],
		[
			"5.1",
			10,
			.025
		],
		[
			"0",
			10,
			.1
		]
	],
	opus: [
		[
			"5.5",
			4,
			.05
		],
		[
			"4.5",
			5,
			.1
		],
		[
			"0",
			15,
			.1
		]
	],
	sonnet: [
		[
			"5.5",
			2,
			.05
		],
		[
			"5",
			2,
			.1
		],
		[
			"0",
			3,
			.1
		]
	],
	haiku: [[
		"5.5",
		.1,
		.1
	], [
		"0",
		1,
		.1
	]]
};
/** Prices here are in thousandths of a dollar. */
const PER_DOLLAR = 1e3;
/** Against a new token: one of the answer, and one written to the cache for 5 minutes or for an hour. */
const OUTPUT = 5;
const WRITE = 1.25;
const WRITE_HOUR = 2;
/** What a new token of this model costs, and what one read again does. */
function priceOf(model) {
	const key = modelKey(model);
	const version = key === null ? "99" : modelVersion(model) ?? "0";
	const [, fresh = 4, part = .05] = PRICES[key ?? "opus"].find(([from]) => byVersion(version, from) <= 0) ?? [];
	return {
		fresh: fresh / PER_DOLLAR,
		again: fresh * part / PER_DOLLAR
	};
}
/** What writing tokens to the cache costs, `hour` of them for an hour. */
function writePrice(model, tokens, hour) {
	return ((tokens - hour) * WRITE + hour * WRITE_HOUR) * priceOf(model).fresh;
}
/** What a message costs, `cacheHour` of its cache writes kept for an hour. */
function usePrice(model, e, cacheHour) {
	const { fresh, again } = priceOf(model);
	return (e.input + e.output * OUTPUT) * fresh + writePrice(model, e.cacheCreate, cacheHour) + e.cacheRead * again;
}

// src/core/ghost.ts
const WINDOW_MIN = 300;
/** The 5-hour limit: a sample every 5 minutes at least, the last 30 windows. */
const FIVE_HOUR_SHAPE = {
	lengthMin: 300,
	sampleMin: 5,
	keep: 30,
	keepDays: 21
};
/** The weekly limit: a sample every 30 minutes at least, this week and the two before. */
const WEEK_SHAPE = {
	lengthMin: 10080,
	sampleMin: 30,
	keep: 3,
	keepDays: 22
};
/** Resets this close together are the same one, reported a little differently. */
const SAME_RESET_SEC$1 = 120;
/** The usual line shows once this many windows were seen. */
const MIN_WINDOWS = 3;
const COST_MIN_PCT = 5;
const STEP_MIN = 5;
function isObj$7(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function finite(v) {
	return typeof v === "number" && Number.isFinite(v);
}
function round1(n) {
	return Math.round(n * 10) / 10;
}
/**
* The windows with a reading of the limit added: `usedPct` at `now`, in the
* window that resets at `resetsAt`, with the tokens used here since that
* opened, if they're known. Null when nothing needs keeping (the limit hasn't
* moved, and the last sample is recent).
*/
function recordWindow(windows, resetsAt, now, usedPct, shape = FIVE_HOUR_SHAPE, tokens = null) {
	const w = findWindow(windows, resetsAt);
	const key = w?.resetsAt ?? Math.round(resetsAt / 60) * 60;
	const len = shape.lengthMin;
	const minutes = round1(Math.min(len, Math.max(0, (now - (key - len * 60)) / 60)));
	const pct = round1(Math.min(100, Math.max(0, usedPct)));
	if (!(now < key) || !finite(minutes)) return null;
	const last = w?.samples[w.samples.length - 1];
	if (last && pct === last[1] && minutes - last[0] < shape.sampleMin) return null;
	if (last && minutes <= last[0]) return null;
	const next = {
		...w,
		resetsAt: key,
		samples: [...w?.samples ?? [], [minutes, pct]],
		...tokens === null ? {} : { used: {
			...tokens,
			pct
		} }
	};
	const out = windows.filter((x) => x.resetsAt !== key);
	out.push(next);
	return prune(out, now, shape);
}
/** The window recorded for the reset at `resetsAt`, give or take a little. */
function findWindow(windows, resetsAt) {
	return windows.find((w) => Math.abs(w.resetsAt - resetsAt) <= SAME_RESET_SEC$1);
}
/** The newest windows, none too old, oldest first. */
function prune(windows, now, shape) {
	return windows.filter((w) => now - w.resetsAt < shape.keepDays * 86400).toSorted((a, b) => a.resetsAt - b.resetsAt).slice(-shape.keep);
}
/**
* Percent used `minutes` into a window: straight from nothing at its opening
* to the first sample, straight between samples, flat after the last.
*/
function usedAt(samples, minutes) {
	let prev = [0, 0];
	for (const s of samples) {
		if (minutes <= s[0]) {
			const span = s[0] - prev[0];
			return span <= 0 ? s[1] : prev[1] + (s[1] - prev[1]) * (minutes - prev[0]) / span;
		}
		prev = s;
	}
	return prev[1];
}
/** A finished window seen well enough to count: from near its opening (or with little used then), with a few samples. */
function usable(w, now) {
	const first = w.samples[0];
	if (w.resetsAt > now || w.samples.length < 3 || !first) return false;
	return first[0] <= 60 || first[1] <= 10;
}
function median$1(values) {
	const s = values.toSorted((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 === 1 ? s[mid] ?? 0 : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}
/** The usual window from the finished ones; null until MIN_WINDOWS of them were seen. */
function usualWindow(windows, now) {
	const seen = windows.filter((w) => usable(w, now));
	if (seen.length < 3) return null;
	const points = [];
	for (let m = 0; m <= 300; m += STEP_MIN) points.push([m, round1(median$1(seen.map((w) => usedAt(w.samples, m))))]);
	return {
		points,
		count: seen.length
	};
}
/** What it cost. Without that on record: as if all of it was the newest Opus, with an hour's cache. */
const priceOfUsed = (used) => used.price ?? usePrice(null, used, used.cacheCreate);
/**
* What a point of the 5-hour limit usually takes, in tokens or in money, as
* `of` tells it: the median of the last finished windows. Null before there's
* one to go by.
*/
function usualCost(windows, now, of) {
	const costs = windows.filter((w) => w.resetsAt <= now).flatMap(({ used }) => used && used.pct >= COST_MIN_PCT ? [of(used) / used.pct] : []).filter((cost) => cost > 0).slice(-5);
	return costs.length === 0 ? null : median$1(costs);
}
/** windows.json's (or weeks.json's) text: the windows, compact. */
function serializeWindows(windows) {
	return `${JSON.stringify({
		version: 1,
		windows
	})}\n`;
}
const USED_KEYS = [
	"pct",
	"input",
	"cacheCreate",
	"cacheRead",
	"output"
];
function isUsed(v) {
	return isObj$7(v) && USED_KEYS.every((k) => finite(v[k]) && v[k] >= 0);
}
/** The windows in windows.json (or weeks.json); anything unreadable is left out. */
function parseWindows(text, shape = FIVE_HOUR_SHAPE) {
	if (text === null) return [];
	let o;
	try {
		o = JSON.parse(text);
	} catch {
		return [];
	}
	if (!isObj$7(o) || !Array.isArray(o.windows)) return [];
	const out = [];
	for (const w of o.windows) {
		if (!isObj$7(w) || !finite(w.resetsAt) || !Array.isArray(w.samples)) continue;
		const samples = w.samples.filter((s) => Array.isArray(s) && s.length === 2 && finite(s[0]) && finite(s[1]));
		out.push({
			resetsAt: w.resetsAt,
			samples,
			...isUsed(w.used) ? { used: w.used } : {}
		});
	}
	return out.toSorted((a, b) => a.resetsAt - b.resetsAt).slice(-shape.keep);
}

// src/core/forecast.ts
/** Too early to tell: so short after a window opened, with so little used. */
const EARLY_SEC = 900;
const EARLY_PCT = 10;
/** Running out this close to the reset is lasting until it. */
const MARGIN = {
	fiveHour: 300,
	sevenDay: 3600
};
const DAY_MIN$1 = 1440;
/** Up to here a forecast is good to the minute. */
const CLOSE_SEC = 1800;
/** Farther away it's known less well, and shows in bigger steps (seconds). */
function stepOf(ahead) {
	return ahead <= 1800 ? 60 : ahead <= 21600 ? 300 : 1800;
}
/** The time as it shows: in steps, and the one `shown` stays while the forecast is still near it. */
function steady(at, now, shown = null) {
	const step = stepOf(at - now);
	if (shown !== null && shown > now && shown % step === 0 && Math.abs(at - shown) < step * .8) return shown;
	return Math.max(Math.round(at / step), Math.floor(now / step) + 1) * step;
}
function fiveHourSpeed(used, elapsedMin, speed) {
	const whole = used / elapsedMin;
	const { tokensPerPct, recentPerMin = null } = speed;
	if (tokensPerPct === null || !(tokensPerPct > 0) || recentPerMin === null) return whole;
	return (whole + recentPerMin / tokensPerPct) / 2;
}
/** The average of the last whole days since the week opened; on its first day, what was used so far. */
function weekSpeed(used, elapsedMin, week) {
	const span = Math.max(1, Math.floor(elapsedMin / DAY_MIN$1)) * DAY_MIN$1;
	if (elapsedMin <= span) return used / span;
	const seen = (week?.samples ?? []).filter(([m]) => m < elapsedMin);
	const before = usedAt([...seen, [elapsedMin, used]], elapsedMin - span);
	return Math.max(0, used - before) / span;
}
/** How a limit goes on; null when it's used up, has just reset, or it's too early to tell. */
function forecast(id, input) {
	const { now } = input;
	const seen = input.limits[id];
	const resetsAt = seen?.window.resetsAt ?? null;
	if (!seen || resetsAt === null || resetsAt <= now) return null;
	const used = clamp(seen.window.usedPct, 0, 100);
	const elapsed = now - (resetsAt - (id === "fiveHour" ? FIVE_HOURS$1 : SEVEN_DAYS$1));
	if (used >= 100 || elapsed < 60) return null;
	if (id === "fiveHour" && elapsed < EARLY_SEC && used < EARLY_PCT) return null;
	const pctPerMin = id === "fiveHour" ? fiveHourSpeed(used, elapsed / 60, input.speed) : weekSpeed(used, elapsed / 60, findWindow(input.weeks ?? [], resetsAt));
	if (!(pctPerMin > 0)) return {
		pctPerMin: 0,
		dryAt: null,
		early: false,
		endPct: used
	};
	const from = clamp(seen.firstSeen, now - 60 / pctPerMin, now);
	const dryAt = steady(from + (100 - used) / pctPerMin * 60, now, input.shown?.[id]);
	const early = dryAt < resetsAt - MARGIN[id];
	return {
		pctPerMin,
		dryAt,
		early,
		endPct: early ? 100 : clamp(used + pctPerMin * (resetsAt - from) / 60, used, 100)
	};
}

// src/core/outlook.ts
const LIKE_THIS = "if you go on like this";
const BIG$1 = "a good time to start something big";
/** Less than this to spare is hardly any. */
const HARDLY_PCT = 2.5;
const WHY$1 = {
	fiveHour: "A forecast from two speeds, half and half: your average since this 5-hour window opened, and your last 30 minutes. A break makes the limit last longer. The further off the time is, the less exact it is.",
	sevenDay: "A forecast from your average day since the week opened. Quieter days make the limit last longer.",
	back: "Claude Code says when a limit resets. ",
	resume: `Most versions of it wake the agents it stopped. Into one it hasn't, Cockpit types "continue" ${300 / 60} minutes after the reset.`,
	noResume: "Cockpit doesn't wake the agents it stopped: Resume at reset is off (Settings → Warnings).",
	extra: "Your agents still get answers after the limit was used up. Usage credits pay for that, or an API key in one of them: both cost money on top of your plan."
};
function runsOut(f) {
	return f !== null && f.forecast?.early === true && f.forecast.dryAt !== null;
}
function isUsedUp(f) {
	return f?.usedUp === true;
}
/** Red in the last half hour. */
function outLevel(f, now) {
	return f.forecast.dryAt - now < 1800 ? "crit" : "warn";
}
/** "at 15:52" when it's close, "around 15:50" before that, "on Thu" days ahead. */
function outWhen(f, now, clock) {
	const { dryAt } = f.forecast;
	return formatWhen(dryAt, now, clock, dryAt - now > CLOSE_SEC);
}
/** For the status bar, after the percentage: "out 15:50", "out Thu". */
function outShort(f, now, clock) {
	return `out ${formatMoment(f.forecast.dryAt, now, clock)}`;
}
/** The same once it's used up: "back 14:41", "back Tue". */
function backShort(f, now, clock) {
	return `back ${formatMoment(f.resetsAt, now, clock)}`;
}
/** "49m before": between the two times as they show, to the minute. */
function before(f) {
	return `${formatSpan(Math.floor(f.resetsAt / 60) * 60 - f.forecast.dryAt)} before`;
}
/** In a sentence of its own: "The 5-hour limit runs out around 15:50, 49m before its reset". */
function outSaid(f, now, clock) {
	return `The ${f.name} limit runs out ${outWhen(f, now, clock)}, ${before(f)} its reset`;
}
function weekly(seven, now, clock) {
	if (runsOut(seven)) return {
		text: `${outSaid(seven, now, clock)}.`,
		level: outLevel(seven, now)
	};
	if (seven?.spare && seven.resetsAt !== null) return {
		text: `The weekly limit resets ${formatWhen(seven.resetsAt, now, clock)} with ${formatPercent(100 - seven.usedPct)} left: ${BIG$1}.`,
		level: "ok"
	};
	return null;
}
const agents$1 = (n, one, more) => n === 1 ? `1 agent ${one}` : `${n} agents ${more}`;
/** "Back at 14:41", and who goes on then. */
function usedUp(f, now, clock, stop) {
	const at = formatWhen(f.resetsAt, now, clock);
	const resets = `resets in ${formatSpan(f.resetsAt - now)}`;
	if (stop.extra) return {
		title: `Used up until ${at.replace(/^(at|on) /, "")}`,
		level: "warn",
		detail: `The ${f.name} limit ${resets}. What your agents use until then costs extra`,
		why: WHY$1.extra
	};
	const held = stop.held.filter((h) => Math.abs(h.until - f.resetsAt) < 600);
	const auto = held.filter((h) => h.auto).length;
	const then = auto > 0 ? `, and ${agents$1(auto, "goes on by itself", "go on by themselves")} then` : held.length > 0 ? `, and ${agents$1(held.length, "is", "are")} stopped until then` : "";
	return {
		title: `Back ${at}`,
		level: "ok",
		detail: `The ${f.name} limit is used up. It ${resets}${then}`,
		why: WHY$1.back + (stop.resume ? WHY$1.resume : WHY$1.noResume),
		waiting: true
	};
}
/** Null without limits. */
function outlookOf(five, seven, now, clock, stop = {
	held: [],
	extra: false,
	resume: true
}) {
	const [last] = [five, seven].filter(isUsedUp).toSorted((a, b) => b.resetsAt - a.resetsAt);
	if (last) {
		const later = last === five && runsOut(seven) ? weekly(seven, now, clock) : null;
		return {
			...usedUp(last, now, clock, stop),
			more: later
		};
	}
	const until = runsOut(five) ? five.forecast.dryAt : five?.resetsAt ?? now + 18e3;
	const main = runsOut(seven) && seven.forecast.dryAt < until ? seven : five ?? seven;
	if (main === null) return null;
	const more = main === five ? weekly(seven, now, clock) : null;
	const why = WHY$1[main.id];
	const own = main.id === "sevenDay";
	const { resetsAt } = main;
	if (resetsAt === null) {
		const waking = stop.held.filter((h) => h.auto && h.until <= now).length;
		return {
			title: "Full again",
			level: "ok",
			detail: waking ? `The ${main.name} limit has reset, and ${agents$1(waking, "goes on by itself", "go on by themselves")} in a few minutes` : `The ${main.name} limit has reset. It counts again from your next message`,
			more,
			why: waking ? WHY$1.back + WHY$1.resume : why
		};
	}
	const reset = formatWhen(resetsAt, now, clock);
	if (runsOut(main)) return {
		title: `Runs out ${outWhen(main, now, clock)}`,
		level: outLevel(main, now),
		detail: own ? `That's the weekly limit, ${before(main)} its reset ${reset}, ${LIKE_THIS}` : `${before(main)} the reset ${reset}, ${LIKE_THIS}`,
		more,
		why
	};
	if (main.forecast === null) return {
		title: "Just started",
		level: "ok",
		detail: `This ${own ? "week" : "5-hour window"} goes on until the reset ${reset}. In a few minutes Cockpit can tell if the limit lasts`,
		more,
		why
	};
	const spare = 100 - main.forecast.endPct;
	const rest = main.spare ? `with about ${formatPercent(spare)} to spare. It doesn't carry over: ${BIG$1}` : spare < HARDLY_PCT ? `but only just, ${LIKE_THIS}` : `with about ${formatPercent(spare)} to spare ${LIKE_THIS}`;
	return {
		title: "Lasts until the reset",
		level: "ok",
		detail: own ? `The weekly limit resets ${reset}, ${rest}` : `${reset}, ${rest}`,
		more,
		why
	};
}

// src/core/pull.ts
const GITHUB = {
	approved: [
		"approved",
		"is approved",
		"ok"
	],
	changes_requested: [
		"changes requested",
		"has a review that asks for changes",
		"warn"
	],
	draft: [
		"draft",
		"is a draft",
		"idle"
	],
	pending: [
		null,
		"is open and not approved yet",
		"idle"
	]
};
const WORDS = {
	PR: GITHUB,
	MR: {
		...GITHUB,
		approved: [
			"ready to merge",
			"is ready to merge",
			"ok"
		]
	}
};
const NAMES = {
	PR: "Pull request",
	MR: "Merge request"
};
/** It's worth saying how old the state is from here on, seconds. */
const OLD_SEC = 300;
/** `at`: when Claude Code said so, unix seconds. */
function pullOf({ kind, number, review, url }, at, now) {
	const [word, sentence, level] = review === null ? [
		null,
		"is open",
		"idle"
	] : WORDS[kind][review];
	const seen = now - at >= OLD_SEC ? ` (seen ${formatAgo(now - at)})` : "";
	return {
		label: word === null ? `${kind} ${number}` : `${kind} ${number}, ${word}`,
		level,
		detail: `${NAMES[kind]} ${number} ${sentence}${seen}.`,
		url
	};
}

// src/core/why.ts
const COUNTS = {
	new: "New tokens leave out those read again from the cache.",
	all: "All tokens count, also those read again from the cache.",
	output: "Only the tokens Claude writes count."
};
/** What follows "over the last": "minute", "2 minutes", "90 seconds". */
function stretch(sec) {
	if (sec === 60) return "minute";
	return sec % 60 === 0 ? `${sec / 60} minutes` : `${sec} seconds`;
}
/** `asShare`: as a part of the 5-hour limit per hour; "later" while that can't be told yet. */
function speedWhy(speed, asShare) {
	return [
		asShare === true ? "How much of your 5-hour limit goes in an hour at this speed." : "How many tokens a minute you use.",
		`All your Claude Code sessions together, over the last ${stretch(speed.windowSec)}.`,
		COUNTS[speed.count],
		asShare === "later" ? "It shows as a share of the 5-hour limit once the speed limit is learned (Settings → Speed)." : null
	].filter(Boolean).join(" ");
}
/** A limit: how much is used, how much would be at an even pace, and when it resets. */
function limitWhy(usedPct, resetsAt, windowSec, now, clock) {
	if (resetsAt === null) return "Full again. Your next message opens a new window.";
	const toReset = Math.max(0, resetsAt - now);
	const when = formatWhen(resetsAt, now, clock);
	const reset = `It resets ${when}${when.startsWith("in ") ? "" : `, in ${formatSpan(toReset)}`}.`;
	if (usedPct >= 100) return `Used up. ${reset}`;
	const left = Math.round(100 - usedPct);
	const even = clamp(100 * (1 - toReset / windowSec), 0, 100);
	return `${100 - left}% used, ${left}% left. At an even pace it would be ${formatPercent(even)} used by now. ${reset}`;
}

// src/core/speed.ts
/** A set that forgets its oldest entries past `max`: message ids already counted. */
var BoundedSet = class {
	max;
	items = /* @__PURE__ */ new Set();
	order = [];
	head = 0;
	constructor(max) {
		this.max = max;
	}
	has(v) {
		return this.items.has(v);
	}
	/** Adds `v`; false when it was already there. */
	add(v) {
		if (this.items.has(v)) return false;
		this.items.add(v);
		this.order.push(v);
		while (this.items.size > this.max) {
			const old = this.order[this.head++];
			if (old !== void 0) this.items.delete(old);
		}
		if (this.head > 4096 && this.head * 2 > this.order.length) {
			this.order.splice(0, this.head);
			this.head = 0;
		}
		return true;
	}
	get size() {
		return this.items.size;
	}
};
/** Token events in time order, kept for `keepMs`. */
var SpeedMeter = class {
	keepMs;
	events = [];
	constructor(keepMs) {
		this.keepMs = keepMs;
	}
	add(e) {
		let i = this.events.length;
		while (i > 0 && (this.events[i - 1]?.t ?? 0) > e.t) i--;
		this.events.splice(i, 0, e);
	}
	prune(nowMs) {
		const cutoff = nowMs - this.keepMs;
		let i = 0;
		while (i < this.events.length && (this.events[i]?.t ?? 0) < cutoff) i++;
		if (i > 0) this.events.splice(0, i);
	}
	/** Tokens in (fromMs, toMs]. */
	sum(fromMs, toMs, mode) {
		let total = 0;
		for (const e of this.events) if (e.t > fromMs && e.t <= toMs) total += countTokens(e, mode);
		return total;
	}
	/** The same by kind of token, for whichever way they're counted. */
	counts(fromMs, toMs) {
		const total = {
			input: 0,
			cacheCreate: 0,
			cacheRead: 0,
			output: 0
		};
		for (const e of this.events) {
			if (e.t <= fromMs || e.t > toMs) continue;
			total.input += e.input;
			total.cacheCreate += e.cacheCreate;
			total.cacheRead += e.cacheRead;
			total.output += e.output;
		}
		return total;
	}
	/** What they cost, in (fromMs, toMs]. */
	price(fromMs, toMs) {
		let total = 0;
		for (const e of this.events) if (e.t > fromMs && e.t <= toMs) total += e.price;
		return total;
	}
	/** The requests that finished within the last `spanMs`, oldest first; those that count for nothing left out. */
	recent(nowMs, spanMs, mode) {
		const out = [];
		for (let i = this.events.length - 1; i >= 0; i--) {
			const e = this.events[i];
			if (e === void 0 || e.t <= nowMs - spanMs) break;
			const tokens = countTokens(e, mode);
			if (e.t <= nowMs && tokens > 0) out.push({
				t: e.t,
				tokens
			});
		}
		return out.toReversed();
	}
	perMinute(nowMs, windowMs, mode) {
		if (windowMs <= 0) return 0;
		return this.sum(nowMs - windowMs, nowMs, mode) / (windowMs / 6e4);
	}
	/**
	* The highest per-minute speed in any `windowMs` window ending at an event
	* within the last `spanMs`. One pass: the events are in time order, so the
	* window slides along them.
	*/
	peak(nowMs, windowMs, spanMs, mode) {
		if (windowMs <= 0) return 0;
		const ev = this.events;
		let best = 0;
		let sum = 0;
		let first = 0;
		for (const e of ev) {
			if (e.t > nowMs) break;
			sum += countTokens(e, mode);
			for (let old = ev[first]; old !== void 0 && old.t <= e.t - windowMs; old = ev[first]) {
				sum -= countTokens(old, mode);
				first++;
			}
			if (e.t > nowMs - spanMs) best = Math.max(best, sum);
		}
		return best / (windowMs / 6e4);
	}
	/**
	* Tokens added up from `fromMs`, at `steps` + 1 evenly spaced moments up to
	* `toMs`: the shape of use over a stretch of time, for a chart.
	*/
	cumulative(fromMs, toMs, steps, mode) {
		if (steps <= 0 || toMs <= fromMs) return [];
		const out = [];
		let total = 0;
		let i = 0;
		const ev = this.events;
		while (i < ev.length && (ev[i]?.t ?? 0) <= fromMs) i++;
		for (let k = 0; k <= steps; k++) {
			const at = fromMs + (toMs - fromMs) * k / steps;
			for (let e = ev[i]; e !== void 0 && e.t <= at; e = ev[i]) {
				total += countTokens(e, mode);
				i++;
			}
			out.push({
				t: at / 1e3,
				tokens: total
			});
		}
		return out;
	}
	get size() {
		return this.events.length;
	}
};
/** The tape's scale end: a round number with headroom above the speed and the limit. */
function tapeScale(peak, limit, fixed) {
	if (fixed !== null) return fixed;
	return niceCeil(Math.max(1e3, peak * 1.15, (limit ?? 0) * 1.25));
}
function isNiceStep(step) {
	if (!Number.isFinite(step) || step <= 0) return false;
	const m = step / 10 ** Math.floor(Math.log10(step));
	return [
		1,
		2,
		2.5,
		5,
		10
	].some((n) => Math.abs(m - n) < 1e-9);
}
/**
* Where the tape's labels go: 5 or 4 equal steps, whichever makes every label
* a round number (25k: 0, 5k … 25k, not 6.3k and 18.8k).
*/
function scaleTicks(scaleMax) {
	const steps = [5, 4].find((n) => isNiceStep(scaleMax / n) && !(n === 5 && scaleMax / n < 1)) ?? 4;
	return Array.from({ length: steps + 1 }, (_, i) => scaleMax * i / steps);
}

// src/core/status.ts
const STATUS_PAGE = "https://status.claude.com";
const STATUS_SUMMARY = `${STATUS_PAGE}/api/v2/summary.json`;
function isObj$6(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function list(v) {
	return Array.isArray(v) ? v.filter(isObj$6) : [];
}
function text(v) {
	return typeof v === "string" ? v : "";
}
/** The components Claude Code depends on: itself, and the API it talks to. */
function isClaudeCodeComponent(name) {
	return /^claude code\b/i.test(name) || /\bclaude api\b|api\.anthropic\.com/i.test(name);
}
const COMPONENT_LEVEL = {
	operational: "none",
	under_maintenance: "minor",
	degraded_performance: "minor",
	partial_outage: "major",
	major_outage: "major"
};
const COMPONENT_WORDS = {
	under_maintenance: "under maintenance",
	degraded_performance: "degraded performance",
	partial_outage: "partial outage",
	major_outage: "major outage"
};
function worse(a, b) {
	const rank = {
		none: 0,
		minor: 1,
		major: 2
	};
	return rank[b] > rank[a] ? b : a;
}
/**
* Reads summary.json. `watch` "claude" looks only at Claude Code and the
* Claude API, and at open incidents that name them; "all" takes the whole
* page. Null when the answer isn't a status page summary.
*/
function parseStatusSummary(json, watch) {
	if (!isObj$6(json) || !isObj$6(json.status) || !Array.isArray(json.components)) return null;
	const watched = (name) => watch === "all" || isClaudeCodeComponent(name);
	let level = "none";
	const problems = [];
	for (const c of list(json.components)) {
		const name = text(c.name);
		const status = text(c.status);
		if (!name || !watched(name) || c.group === true) continue;
		const l = COMPONENT_LEVEL[status] ?? "none";
		if (l === "none") continue;
		level = worse(level, l);
		problems.push(`${name}: ${COMPONENT_WORDS[status] ?? status.replaceAll("_", " ")}`);
	}
	for (const i of list(json.incidents)) {
		const state = text(i.status);
		if (state === "resolved" || state === "postmortem") continue;
		const affected = list(i.components).map((c) => text(c.name));
		if (watch === "claude" && !affected.some(isClaudeCodeComponent)) continue;
		if (watch === "claude") {
			const impact = text(i.impact);
			level = worse(level, impact === "major" || impact === "critical" ? "major" : "minor");
		}
		const name = text(i.name);
		if (name) problems.push(`${name} (${state || "open"})`);
	}
	if (watch === "all") {
		const indicator = text(json.status.indicator);
		if (indicator === "major" || indicator === "critical") level = worse(level, "major");
		else if (indicator === "minor" || indicator === "maintenance") level = worse(level, "minor");
	}
	const summary = level === "none" ? watch === "claude" ? "Claude Code and the Claude API are working normally." : text(json.status.description) || "All systems operational." : problems.length > 0 ? problems.join(" · ") : text(json.status.description) || "The status page reports a problem.";
	return {
		level,
		summary,
		problems
	};
}

// src/core/spent.ts
/** Less than this is as good as nothing, $. */
const LEAST_USD = .005;
/** A spend limit this far used up is worth a look, %. */
const SPEND_WARN_PCT = 80;
const WHY = "What your conversations cost: Claude Code's own estimate, at list prices, so your bill can differ. It reports no 5-hour or 7-day limit here, as with an API key. The average is of the days you used it, without today.";
/**
* Whether you pay by use: sessions have cost something, and none has told a
* limit. One that was known before is over by then, for a day at least: until
* the first reply after a reset Claude Code leaves it out as well.
*/
function paidByUse(connected, { fiveHour, sevenDay }, days) {
	if (connected !== true) return false;
	const known = [fiveHour, sevenDay].filter((l) => l !== null);
	if (known.some((l) => l.window.resetsAt !== null)) return false;
	const over = known.length > 0 ? dayKey(Math.max(...known.map((l) => l.firstSeen))) : "";
	return Object.entries(days).some(([day, { costUsd }]) => day > over && (costUsd ?? 0) >= LEAST_USD);
}
function spentOf({ days, since }, spend, now, clock) {
	const two = historyDays(days, now);
	const used = two.filter((d) => !d.today).map((d) => d.totals.costUsd ?? 0).filter((usd) => usd >= LEAST_USD);
	const today = two.find((d) => d.today)?.totals.costUsd ?? 0;
	const from = formatDate(since);
	const detail = used.length > 0 ? `About ${aboutUsd(used.reduce((sum, usd) => sum + usd, 0) / used.length)} a day ${since > (two[0]?.from ?? 0) ? `since ${from}` : `over the last ${14} days`}` : `Counted since ${dayKey(since) === dayKey(now) ? formatClock(since, clock) : from}`;
	return {
		today: formatUsd(today),
		outlook: {
			title: today < LEAST_USD ? "Nothing spent today" : `${formatUsd(today)} today`,
			level: "ok",
			detail,
			more: spendLimit(spend, now, clock),
			why: WHY
		}
	};
}
/** The limit an organization can set for you, when Claude Code reports one. */
function spendLimit(spend, now, clock) {
	const limit = spend?.window;
	if (!limit || limit.resetsAt === null) return null;
	const { usedPct, usedUsd, limitUsd, period, resetsAt } = limit;
	const which = period === null ? "spend limit" : `${period} spend limit`;
	const at = formatWhen(resetsAt, now, clock);
	if (usedPct >= 100) return {
		text: `Your ${which} is used up. It resets ${at}.`,
		level: "crit"
	};
	const of = usedUsd !== null && limitUsd !== null ? ` (${formatUsd(usedUsd)} of ${formatUsd(limitUsd)})` : "";
	return {
		text: `${formatPercent(usedPct)} of your ${which} is used${of}. It resets ${at}.`,
		level: usedPct >= SPEND_WARN_PCT ? "warn" : "idle"
	};
}

// src/core/model.ts
/** An agent that works on for this long without reporting isn't reporting any more. */
const STALE_SEC = 600;
/** "Cache going cold" comes on this close to it: a cache that lasts an hour leaves more time. */
const CACHE_WARN_SEC = 60;
const CACHE_WARN_HOUR_SEC = 300;
/** Going on with a cold cache is worth a warning from this many percent of the 5-hour limit on, or dollars. */
const COLD_WARN_PCT = 1;
const COLD_WARN_USD = .2;
/** Until the speed limit is learned, a runaway is an agent above this many tokens a minute. */
const RUNAWAY_FALLBACK = 2e4;
/** A glide path this far above is red rather than amber. */
const GLIDE_CRIT_PTS = 25;
const UNITS = {
	new: "new tokens / min",
	all: "tokens / min",
	output: "output tokens / min"
};
function timeStyle(cfg) {
	return {
		clock: cfg.display.clock,
		resets: cfg.display.resets
	};
}
function latestFor(readings, terminal) {
	let best = null;
	for (const r of readings) if (r.terminal === terminal && (!best || r.at > best.at)) best = r;
	return best;
}
function contextLevel(pct, cfg) {
	if (pct === null) return "idle";
	if (pct >= cfg.context.critAt) return "crit";
	if (pct >= cfg.context.warnAt) return "warn";
	return "ok";
}
/**
* An agent's prompt cache: for how long it stays warm, and what going on costs
* once it's cold, in dollars when you pay by use. Its whole conversation is
* written to the cache again then.
*/
function cacheOf(r, input, byUse) {
	const c = r?.cache;
	const none = {
		cache: null,
		cacheDetail: null,
		coldIn: null,
		coldCost: null
	};
	if (!r || !c || c.warm !== false && c.expiresAt === null) return {
		...none,
		cache: c?.warm ? "warm" : null,
		cacheLevel: c?.warm ? "ok" : "idle"
	};
	const brief = c.ttl === "5m";
	const one = byUse ? PER_DOLLAR : input.speed.pricePerPct;
	const cost = c.again !== null && one ? writePrice(r.modelId, c.again, brief ? 0 : c.again) / one : null;
	const coldCost = !(cost !== null && cost >= (byUse ? .01 : .5)) ? null : byUse ? aboutUsd(cost) : `${Math.round(cost)}%`;
	const then = coldCost ? `your next message costs about ${coldCost}${byUse ? "" : " of your 5-hour limit"}, because it reads the whole conversation again.` : "your next message reads the whole conversation again.";
	const left = c.warm === false || c.expiresAt === null ? 0 : c.expiresAt - input.now;
	if (left <= 0) return {
		cache: coldCost ? `cold ≈ ${coldCost}` : "cold",
		cacheLevel: "idle",
		cacheDetail: `Its prompt cache is cold: ${then}`,
		coldIn: null,
		coldCost
	};
	const soon = left <= (brief ? CACHE_WARN_SEC : CACHE_WARN_HOUR_SEC);
	const time = left <= 60 ? `${Math.ceil(left)}s` : formatDuration(left);
	return {
		cache: time,
		cacheLevel: soon && (cost === null || cost >= (byUse ? COLD_WARN_USD : COLD_WARN_PCT)) ? "warn" : "ok",
		cacheDetail: `Its prompt cache stays warm for ${time}. After that, ${then}`,
		coldIn: left,
		coldCost
	};
}
/** 4.5% below ten, 18% above: a share of the 5-hour limit per hour. */
function formatPctRate(v) {
	if (!Number.isFinite(v) || v < 0) return "–";
	return v < 9.95 ? `${Math.round(v * 10) / 10}%` : `${Math.round(v)}%`;
}
/** `stopped`: a limit is used up, so there's no speed to keep to. */
function tape$1(input, stopped) {
	const { config, speed, limits, now } = input;
	const five = stopped ? null : limits.fiveHour?.window ?? null;
	const limit = config.speed.limitLine && five ? speedLimit(speed.tokensPerPct, five.usedPct, five.resetsAt, now) : null;
	const perMin = speed.perMin;
	let level = "ok";
	if (perMin === null) level = "idle";
	else if (limit !== null && perMin > limit) level = "crit";
	else if (limit !== null && perMin > limit * .85) level = "warn";
	const learning = config.speed.limitLine && five !== null && five.resetsAt !== null && limit === null;
	const k = speed.tokensPerPct;
	const wantPct = config.speed.unit === "pctPerHour";
	if (wantPct && k !== null && k > 0) {
		const toPct = (v) => v * 60 / k;
		const scale = niceCeil(Math.max(1, toPct(Math.max(1, speed.scaleMax))));
		const value = perMin === null ? null : toPct(perMin);
		const limitPct = limit === null ? null : toPct(limit);
		return {
			perMin,
			label: value === null ? "–" : formatPctRate(value),
			unit: "of the 5-hour limit per hour",
			why: speedWhy(config.speed, true),
			shortUnit: "/h",
			fraction: value === null ? 0 : clamp(value / scale, 0, 1),
			limitPerMin: limit,
			limitFraction: limitPct === null ? null : clamp(limitPct / scale, 0, 1),
			limitLabel: limitPct === null ? null : `${formatPctRate(limitPct)}/h`,
			learning,
			level,
			scaleMax: scale,
			ticks: scaleTicks(scale).map((v) => formatPctRate(v)),
			moves: speed.moves === true
		};
	}
	const scale = Math.max(1, speed.scaleMax);
	return {
		perMin,
		label: perMin === null ? "–" : formatTokens(perMin),
		unit: UNITS[config.speed.count],
		why: speedWhy(config.speed, wantPct ? "later" : false),
		shortUnit: "/min",
		fraction: perMin === null ? 0 : clamp(perMin / scale, 0, 1),
		limitPerMin: limit,
		limitFraction: limit === null ? null : clamp(limit / scale, 0, 1),
		limitLabel: limit === null ? null : formatTokens(limit),
		learning,
		level,
		scaleMax: scale,
		ticks: scaleTicks(scale).map((v) => formatTokens(v)),
		moves: speed.moves === true
	};
}
function glideModel(usedPct, resetsAt, windowSec, input) {
	const g = glideSlope(usedPct, resetsAt, windowSec, input.now, input.config.pace.glideBand);
	if (!g) return null;
	const level = g.mark === "above" ? g.deviation > GLIDE_CRIT_PTS ? "crit" : "warn" : g.mark === "on" ? "ok" : "idle";
	return {
		mark: g.mark,
		symbol: GLIDE_SYMBOL[g.mark],
		label: glideLabel(g),
		deviation: g.deviation,
		level
	};
}
/** Two times of a reset this close are the same one. */
const SAME_RESET_SEC = 600;
/**
* Whether Claude Code stopped an agent at this limit: then it's used up, though
* the last report may still have said 99%.
*/
function refusedAt(id, w, agents) {
	const kind = id === "fiveHour" ? "five_hour" : "seven_day";
	const at = w.resetsAt;
	if (at === null || w.usedPct < 95) return false;
	return agents.some(({ hold }) => hold && (hold.kind ?? kind) === kind && Math.abs(hold.resetsAt - at) < SAME_RESET_SEC);
}
function fuel$1(id, input) {
	const seen = input.limits[id];
	if (!seen) return null;
	const { config, now } = input;
	const style = timeStyle(config);
	const w = seen.window;
	const used = refusedAt(id, w, input.agents) ? 100 : clamp(w.usedPct, 0, 100);
	const left = 100 - used;
	const shown = config.fuel.show === "left" ? left : used;
	let reset = "new window";
	let resetShort = null;
	if (w.resetsAt !== null) {
		const r = formatReset(w.resetsAt, now, style);
		reset = r.long;
		resetShort = r.short;
	}
	const five = id === "fiveHour";
	const f = {
		id,
		title: five ? "5-hour" : "7-day",
		short: five ? "5h" : "7d",
		name: five ? "5-hour" : "weekly",
		usedPct: used,
		shownPct: shown,
		fraction: shown / 100,
		level: left < config.fuel.critBelow ? "crit" : left < config.fuel.warnBelow ? "warn" : "ok",
		value: `${formatPercent(shown)} ${config.fuel.show}`,
		resetsAt: w.resetsAt,
		reset,
		resetShort,
		why: limitWhy(used, w.resetsAt, five ? FIVE_HOURS$1 : SEVEN_DAYS$1, now, style.clock),
		forecast: used >= 100 ? null : forecast(id, input),
		usedUp: used >= 100 && w.resetsAt !== null,
		note: null,
		noteLevel: "idle",
		ends: null,
		glide: five ? glideModel(used, w.resetsAt, FIVE_HOURS$1, input) : null,
		spare: false
	};
	f.spare = isSpare(f, input);
	if (isUsedUp(f)) {
		f.note = `used up, back ${formatWhen(f.resetsAt, now, style.clock)}`;
		f.noteLevel = "crit";
		f.ends = {
			text: backShort(f, now, style.clock),
			level: "idle"
		};
	} else if (runsOut(f)) {
		f.note = `runs out ${outWhen(f, now, style.clock)}`;
		f.noteLevel = outLevel(f, now);
		f.ends = {
			text: outShort(f, now, style.clock),
			level: f.noteLevel
		};
	} else if (f.spare) {
		f.note = `${formatPercent(left)} to spare: use it before the reset`;
		f.noteLevel = "ok";
	}
	return f;
}
/**
* Whether what's left of a limit would go unused: at least the set share is
* left, the reset is close (the set time for the 5-hour limit, a day for the
* 7-day one), and it wouldn't run out first.
*/
function isSpare(f, input) {
	const cfg = input.config.fuel;
	if (!cfg.spare || f.resetsAt === null) return false;
	const toReset = f.resetsAt - input.now;
	const within = f.id === "fiveHour" ? cfg.spareWithin * 60 : 86400;
	if (toReset <= 0 || toReset > within || 100 - f.usedPct < cfg.spareLeft) return false;
	return !runsOut(f);
}
function spareModel(five, seven) {
	const f = five?.spare ? five : seven?.spare ? seven : null;
	if (!f || five?.usedUp || seven?.usedUp) return null;
	const left = 100 - f.usedPct;
	const pct = formatPercent(left);
	return {
		id: f.id,
		leftPct: left,
		label: `spare ${pct}`,
		detail: `${pct} of your ${f.title} limit is left, and it ${f.reset ?? "resets soon"}. What's left doesn't carry over: a good time to start something big.`
	};
}
function glideChart$1(five, input) {
	const resetsAt = input.limits.fiveHour?.window.resetsAt ?? null;
	if (!five?.glide || resetsAt === null) return null;
	const { now, config } = input;
	const opened = resetsAt - FIVE_HOURS$1;
	const curve = input.curve ? glideCurve(input.curve.points, five.usedPct, input.speed.tokensPerPct, input.curve.fromStart).filter((p) => p.t >= opened && p.t <= now) : [];
	const proj = projection(five, now, resetsAt);
	const usual = config.panel.ghost ? input.usual ?? null : null;
	return {
		span: "fiveHour",
		opened,
		resetsAt,
		now,
		usedPct: five.usedPct,
		curve,
		projection: proj,
		projectionLevel: runsOut(five) ? "crit" : "ok",
		glide: five.glide,
		openedLabel: formatClock(opened, config.display.clock),
		resetLabel: formatClock(resetsAt, config.display.clock),
		ghost: usual ? usual.points.map(([m, pct]) => ({
			t: opened + m * 60,
			pct
		})) : null,
		usual: usual ? usualNote(usual, five.usedPct, (now - opened) / 60) : null,
		days: null,
		curveNote: null
	};
}
/**
* The weekly glide path chart: the same as the 5-hour one over the week, with
* real use from what Cockpit recorded (weeks.json).
*/
function weekChart(seven, input) {
	const resetsAt = input.limits.sevenDay?.window.resetsAt ?? null;
	if (!seven || resetsAt === null) return null;
	const { now, config } = input;
	const glide = glideModel(seven.usedPct, resetsAt, SEVEN_DAYS$1, input);
	if (!glide) return null;
	const opened = resetsAt - SEVEN_DAYS$1;
	const curve = (findWindow(input.weeks ?? [], resetsAt)?.samples ?? []).map(([m, pct]) => ({
		t: opened + m * 60,
		pct
	})).filter((q) => q.t <= now);
	const first = curve[0];
	const clock = config.display.clock;
	const curveNote = !first ? "Cockpit draws this week's use from now on." : first.t - opened > 3600 ? `Cockpit has drawn this week's use since ${formatWeekday(first.t)} ${formatClock(first.t, clock)}.` : null;
	const proj = projection(seven, now, resetsAt);
	return {
		span: "sevenDay",
		opened,
		resetsAt,
		now,
		usedPct: seven.usedPct,
		curve,
		projection: proj,
		projectionLevel: runsOut(seven) ? "crit" : "ok",
		glide,
		openedLabel: `${formatWeekday(opened)} ${formatClock(opened, clock)}`,
		resetLabel: `${formatWeekday(resetsAt)} ${formatClock(resetsAt, clock)}`,
		ghost: null,
		usual: null,
		days: localDays(opened, resetsAt, now),
		curveNote
	};
}
/** Where a limit goes from here: to 100% when it runs out before the reset, or to its level at the reset. */
function projection(f, now, resetsAt) {
	if (f.forecast === null || f.forecast.dryAt === null || resetsAt <= now) return null;
	return runsOut(f) ? {
		t: f.forecast.dryAt,
		pct: 100
	} : {
		t: resetsAt,
		pct: f.forecast.endPct
	};
}
/** The days from `from` to `to`, split at local midnights. */
function localDays(from, to, now) {
	const out = [];
	let start = from;
	while (start < to && out.length < 10) {
		const d = /* @__PURE__ */ new Date(start * 1e3);
		d.setHours(24, 0, 0, 0);
		const end = Math.min(to, d.getTime() / 1e3);
		if (!(end > start)) break;
		out.push({
			from: start,
			to: end,
			label: formatWeekday(start),
			today: now >= start && now < end
		});
		start = end;
	}
	return out;
}
/** This window against the usual one, by now: "faster than usual" within 5 points either way is "as usual". */
function usualNote(usual, usedPct, minutes) {
	const typical = usedAt(usual.points, minutes);
	const diff = usedPct - typical;
	const pts = Math.round(Math.abs(diff));
	const text = pts < 5 ? "as usual" : diff > 0 ? "faster than usual" : "slower than usual";
	const by = pts < 1 ? "the same" : `${pts} ${pts === 1 ? "point" : "points"} ${diff > 0 ? "more" : "less"}`;
	return {
		text,
		detail: `The faint line is your usual 5-hour window: the median of the last ${usual.count} windows Cockpit saw. By this point you usually use ${formatPercent(typical)}; this window, ${formatPercent(usedPct)} (${by}).`
	};
}
/**
* Whether an agent works on without reporting. It had no reason to report
* before it was connected and at work, nor since its latest step began: one
* that takes long has nothing new to say.
*/
function isSilent(a, r, input) {
	if (input.connected !== true || a.status !== "working") return false;
	const { now, connectedAt = 0 } = input;
	const from = Math.max(r?.at ?? 0, connectedAt, now - (a.activity?.workingSec ?? 0));
	return (r === null ? now : a.action?.t ?? 0) - from >= 600;
}
function lights(input, tapeModel, five, seven, context, rows) {
	const { config, now } = input;
	const clock = config.display.clock;
	const out = [];
	const add = (l) => {
		const name = l.name ?? WARNING_NAMES[l.id];
		const word = l.word ?? WARNING_WORDS[l.id] ?? name.charAt(0).toLowerCase() + name.slice(1);
		out.push({
			...l,
			name,
			word
		});
	};
	if (config.lights.pace) {
		const early = [five, seven].filter((f) => runsOut(f));
		add({
			id: "pace",
			on: early.length > 0,
			level: early.some((f) => outLevel(f, now) === "crit") ? "crit" : "warn",
			detail: early.length > 0 ? `${early.map((f) => outSaid(f, now, clock)).join(". ")}, if you go on like this.` : "No limit is about to run out before its reset."
		});
	}
	if (config.lights.context) add({
		id: "context",
		on: context !== null && context.pct >= config.context.warnAt,
		level: context?.level === "crit" ? "crit" : "warn",
		detail: context ? `${context.of ?? "The agent"}'s context is ${formatPercent(context.pct)} full.` : "No context reported yet."
	});
	if (config.lights.cache) {
		const next = rows.filter((r) => r.cacheLevel === "warn" && r.hold === null && (r.status === "blocked" || r.focused && r.status !== "working")).toSorted((a, b) => (a.coldIn ?? 0) - (b.coldIn ?? 0))[0];
		const name = `${WARNING_NAMES.cache}${next?.coldCost ? ` ≈ ${next.coldCost}` : ""}`;
		add({
			id: "cache",
			on: next !== void 0,
			level: "warn",
			name,
			detail: next ? `${next.name}: ${next.cacheDetail?.replace("Its", "its") ?? ""}` : "No prompt cache you'd need is about to go cold.",
			...next ? { action: {
				kind: "focus",
				pane: next.pane
			} } : {}
		});
	}
	if (config.lights.fast) {
		const fast = rows.filter((r) => latestFor(input.readings, r.address)?.fast && r.status !== "idle");
		add({
			id: "fast",
			on: fast.length > 0,
			level: "warn",
			detail: fast.length > 0 ? `${fast.map((r) => r.name).join(", ")} ${fast.length === 1 ? "runs" : "run"} in fast mode, which costs more per token.` : "No agent runs in fast mode."
		});
	}
	if (config.lights.stale) {
		const stale = rows.filter((r) => r.silent);
		add({
			id: "stale",
			on: stale.length > 0,
			level: "warn",
			detail: stale.length > 0 ? `${stale.map((r) => r.name).join(", ")} ${stale.length === 1 ? "has" : "have"} worked for ${600 / 60} minutes without reporting. A project's own statusLine setting can bypass Cockpit.` : "Every working agent reports to Cockpit."
		});
	}
	if (config.lights.runaway) {
		const fixed = runawayRate(config.runaway.over);
		const threshold = fixed ?? tapeModel.limitPerMin ?? 2e4;
		const over = fixed !== null ? `${formatTokens(fixed)} a minute` : tapeModel.limitPerMin !== null ? `the ${formatTokens(tapeModel.limitPerMin)} speed limit` : `${formatTokens(RUNAWAY_FALLBACK)} a minute (the speed limit isn't learned yet)`;
		const minutes = config.runaway.minutes;
		const runaways = rows.filter((r) => r.workingSec >= minutes * 60 && r.ratePerMin !== null && r.ratePerMin > threshold).toSorted((a, b) => (b.ratePerMin ?? 0) - (a.ratePerMin ?? 0));
		const top = runaways[0];
		add({
			id: "runaway",
			on: top !== void 0,
			level: "warn",
			detail: top ? runaways.map((r) => `${r.name} has burned ${formatTokens(r.ratePerMin ?? 0)} tokens a minute for ${minutes} min without a stop, over ${over}.`).join(" ") : `No agent has burned faster than ${over} for ${minutes} min straight.`,
			...top ? { action: {
				kind: "focus",
				pane: top.pane
			} } : {}
		});
	}
	if (config.lights.wait) {
		const after = config.wait.minutes * 60;
		const waiting = rows.filter((r) => r.status === "blocked" && r.waitingSec >= after).toSorted((a, b) => b.waitingSec - a.waitingSec);
		const top = waiting[0];
		add({
			id: "wait",
			on: top !== void 0,
			level: "warn",
			detail: top ? waiting.map((r) => `${r.name}${r.ask ? ` ${r.ask}, and` : ""} has waited for you for ${formatDuration(r.waitingSec)}.`).join(" ") : `No agent has waited for you for ${config.wait.minutes} min or more.`,
			...top ? { action: { kind: "waiting" } } : {},
			...waiting.length > 1 ? {
				name: `${waiting.length} waiting for you`,
				word: `${waiting.length} need you`
			} : {}
		});
	}
	if (config.lights.hold) {
		const held = rows.filter((r) => r.hold !== null).toSorted((a, b) => a.hold.until - b.hold.until);
		const first = held[0];
		const resets = (t) => {
			if (t <= now) return "which has reset";
			const day = formatMoment(t, now, clock);
			const time = formatClock(t, clock);
			return `which resets ${day === time ? `at ${time}` : /^\d+d$/.test(day) ? `in ${day}` : `${day} ${time}`}`;
		};
		const landed = held.filter((r) => r.hold.landed).length;
		const goOn = [held.filter((r) => !r.hold.landed && r.status !== "blocked").length > 0 ? ` If ${held.length === 1 ? "it hasn't" : "one hasn't"} carried on by itself ${300 / 60} minutes after, Cockpit types "continue" into it.` : "", landed > 0 ? ` Cockpit tells ${held.length === 1 ? "it" : landed === 1 ? "the one that landed" : "those that landed"} to go on then.` : ""].join("");
		const then = !config.resume.auto ? " Resume at reset is off." : goOn !== "" ? goOn : ` Cockpit doesn't type into ${held.length === 1 ? "an agent" : "agents"} asking you something.`;
		add({
			id: "hold",
			on: first !== void 0,
			level: "warn",
			detail: first ? held.map((r) => `${r.name} ${r.hold.landed ? "landed before" : "stopped at"} the ${r.hold.limit} limit, ${resets(r.hold.until)}.`).join(" ") + then : "No agent is stopped at a usage limit.",
			...first ? {
				...landed === held.length ? { name: "Stopped before the limit" } : {},
				word: first.hold.until > now ? `back ${formatMoment(first.hold.until, now, clock)}` : first.hold.auto ? "goes on soon" : "can go on",
				action: {
					kind: "focus",
					pane: first.pane
				}
			} : {}
		});
	}
	if (config.lights.status) {
		const s = input.service ?? null;
		const status = s?.status ?? null;
		add({
			id: "status",
			on: status !== null && status.level !== "none",
			level: status?.level === "major" ? "crit" : "warn",
			detail: status ? status.summary : s?.error ? "Couldn't read status.claude.com; Cockpit tries again in 5 minutes." : "Reading status.claude.com…",
			action: {
				kind: "open",
				url: STATUS_PAGE
			}
		});
	}
	return out;
}
/** An agent's share of the 5-hour window's tokens, and what it comes to. */
function shareOf(tokens, input, name) {
	const total = input.windowTokens ?? null;
	if (tokens === null || total === null || !(total > 0)) return {
		share: null,
		shareLabel: "–",
		shareDetail: null
	};
	const share = clamp(tokens / total, 0, 1);
	const label = formatShare(share);
	const k = input.speed.tokensPerPct;
	const pts = k !== null && k > 0 ? tokens / k : null;
	const points = pts === null ? "" : pts < .5 ? ", under a point of the limit" : `, about ${Math.round(pts)} ${Math.round(pts) === 1 ? "point" : "points"} of the limit`;
	return {
		share,
		shareLabel: label,
		shareDetail: `${name}: ${label} of the tokens used in this 5-hour window (${formatTokens(tokens)} of ${formatTokens(total)})${points}.`
	};
}
/** Effort levels, least first: a step down is the one before. */
const EFFORT_LEVELS = [
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
/**
* While a limit runs out before its reset: the agent using the most (over the
* runaway window, or else of the 5-hour window), with the next model and the
* next effort level down. An agent already on the cheapest of both gives way
* to the next one.
*/
function saverModel(input, rows, five, seven) {
	const { config, readings, now } = input;
	if (!config.panel.saver) return null;
	const out = [five, seven].find((f) => runsOut(f));
	if (!out) return null;
	const busiest = rows.filter((r) => (r.ratePerMin ?? 0) > 0 || (r.share ?? 0) > 0).toSorted((a, b) => desc(a.ratePerMin, b.ratePerMin) || desc(a.share, b.share));
	for (const r of busiest) {
		const reading = latestFor(readings, r.address);
		const key = modelKey(reading?.modelId ?? null);
		const nextModel = cheaperModel(key);
		const effort = reading?.effort ?? null;
		const at = EFFORT_LEVELS.findIndex((e) => e === effort);
		const nextEffort = at > 0 ? EFFORT_LEVELS[at - 1] : void 0;
		if (nextModel === null && nextEffort === void 0) continue;
		const rate = r.ratePerMin ?? 0;
		const when = ` ${outSaid(out, now, config.display.clock)}, if you go on like this.`;
		return {
			key: `${out.id}:${input.limits[out.id]?.window.resetsAt ?? 0}`,
			limit: out.name,
			target: {
				terminal: r.address,
				name: r.name,
				status: r.status,
				effort
			},
			model: nextModel === null || key === null ? null : {
				value: nextModel,
				label: MODEL_LABELS[nextModel],
				from: MODEL_LABELS[key]
			},
			effort: nextEffort === void 0 || effort === null ? null : {
				value: nextEffort,
				from: effort
			},
			why: rate > 0 ? `${r.name} uses the most right now (${formatTokens(rate)} tokens a minute).${when}` : `${r.name} used the most of this 5-hour window (${r.shareLabel}).${when}`
		};
	}
	return null;
}
/** Highest first, unknown last. */
function desc(x, y) {
	return (y ?? -1) - (x ?? -1);
}
/** A question you answer at once doesn't move its row. */
const WAITS_SEC = 3;
function sortRows(rows, cfg) {
	const herdrOrder = new Map(rows.map((r, i) => [r, i]));
	const order = (a, b) => (herdrOrder.get(a) ?? 0) - (herdrOrder.get(b) ?? 0);
	switch (cfg.agents.sort) {
		case "speed":
			rows.sort((a, b) => desc(a.speedPerMin, b.speedPerMin) || order(a, b));
			return;
		case "share":
			rows.sort((a, b) => desc(a.share, b.share) || order(a, b));
			return;
		case "context":
			rows.sort((a, b) => desc(a.ctxPct, b.ctxPct) || order(a, b));
			return;
		case "name":
			rows.sort((a, b) => {
				const x = a.name.toLowerCase();
				const y = b.name.toLowerCase();
				return x < y ? -1 : x > y ? 1 : order(a, b);
			});
			return;
		default: {
			const waits = (r) => r.waitingSec >= WAITS_SEC ? r.waitingSec : 0;
			const rank = (r) => r.focused ? 0 : r.status === "idle" ? 2 : 1;
			rows.sort((a, b) => waits(b) - waits(a) || rank(a) - rank(b) || order(a, b));
		}
	}
}
/** How long something has gone on, once that's a minute. */
function lasted(sec) {
	return sec >= 60 ? formatDuration(sec) : null;
}
/** What an agent wants while it waits for you: "wants to run the tests", or null. */
function askOf(a, config) {
	return (config.display.privacy ? a.ask?.plain : a.ask?.text) ?? null;
}
/**
* An agent's "now doing" line: its action while it works, what it wants while
* it waits for you, when it finished, or the stop at a limit. Privacy mode
* leaves out file names and commands.
*/
function doingOf(a, hold, config, now) {
	if (!a) return null;
	if (hold) return {
		text: hold.label,
		time: null,
		level: "warn"
	};
	if (isLanding(a)) return {
		text: "landing",
		time: null,
		level: "warn"
	};
	const act = a.action ?? null;
	const what = act ? config.display.privacy ? act.plain : act.text : null;
	const since = act ? Math.max(0, now - act.t) : 0;
	switch (a.status) {
		case "working": {
			const ran = Math.min(since, a.activity?.workingSec ?? since);
			return {
				text: what ?? "working",
				time: what ? lasted(ran) : null,
				level: "idle"
			};
		}
		case "blocked": return {
			text: askOf(a, config) ?? "waiting for you",
			time: lasted(a.activity?.waitingSec ?? 0),
			level: "warn"
		};
		case "done": return {
			text: act ? `finished ${formatAgo(since)}` : "finished",
			time: null,
			level: "idle"
		};
		default: return {
			text: act && since >= 60 ? `idle for ${formatDuration(since, true)}` : "idle",
			time: null,
			level: "idle"
		};
	}
}
/** Asked to land, and at work on its last step. */
function isLanding(a) {
	return a.landing?.landed === false && !a.hold && a.status === "working";
}
/**
* Whether agents go on though a limit is used up: tokens still count after the
* ones from before it are out of the speed's average. Usage credits pay for
* that, or an API key in one agent; Claude Code doesn't say which.
*/
function costsExtra({ config, limits, speed, now }) {
	if (!(speed.perMin !== null && speed.perMin > 0)) return false;
	const since = [limits.fiveHour, limits.sevenDay].filter((l) => l !== null && l.window.resetsAt !== null && l.window.usedPct >= 100).map((l) => l?.firstSeen ?? now);
	return since.length > 0 && now - Math.max(...since) > config.speed.windowSec + 60;
}
/** An agent's stop at a usage limit, or its landing before one, worded for its row. */
function holdOf(a, config, now) {
	const landed = !a.hold && a.landing?.landed === true;
	const hit = landed ? a.landing : a.hold;
	if (!hit) return null;
	const auto = config.resume.auto && a.status !== "blocked";
	const at = formatMoment(hit.resetsAt, now, config.display.clock);
	const past = hit.resetsAt <= now;
	const then = auto ? `resumes ${at}` : landed ? `resets ${at}` : `held till ${at}`;
	return {
		until: hit.resetsAt,
		limit: limitName(hit.kind),
		landed,
		auto,
		label: past ? auto ? "resuming" : "limit reset" : landed ? `landed, ${then}` : then
	};
}
/** The one instrument a smart strip shows: whichever matters most right now. */
function smartPick(cfg, tapeModel, five, seven, context) {
	const s = cfg.strip;
	if (s.sevenDay && seven?.usedUp) return "sevenDay";
	if (s.fiveHour && (five?.usedUp || runsOut(five))) return "fiveHour";
	if (s.speed && tapeModel.level === "crit") return "speed";
	if (s.fiveHour && five && (five.level === "crit" || five.level === "warn")) return "fiveHour";
	if (s.context && context?.level === "crit") return "context";
	if (s.sevenDay && seven?.level === "crit") return "sevenDay";
	if (s.speed) return "speed";
	if (s.fiveHour && five) return "fiveHour";
	if (s.sevenDay && seven) return "sevenDay";
	if (s.context && context) return "context";
	return null;
}
/** Which tokens a day's bar counts, as the speedometer does. */
const DAY_UNITS = {
	new: ["new tokens", "New tokens (input, cache writes and output; not cache reads)"],
	all: ["tokens", "Tokens (cache reads included)"],
	output: ["output tokens", "Output tokens"]
};
/** The daily use chart: a bar a day, with its cost from the day Cockpit began counting it. */
function dailyChart(input) {
	const d = input.daily;
	const { config, now } = input;
	if (!d || !config.panel.days) return null;
	const [unit, unitLong] = DAY_UNITS[config.speed.count];
	const clock = config.display.clock;
	const days = historyDays(d.days, now);
	let costSum = 0;
	let costKnown = false;
	const bars = days.map((day, i) => {
		const tokens = countTokens(day.totals, config.speed.count);
		const until = days[i + 1]?.from ?? 1e400;
		const cost = day.totals.costUsd;
		const parts = [tokens > 0 ? `${formatTokens(tokens)} ${unit}${day.today ? " so far" : ""}` : "nothing used"];
		if (cost !== null && cost > 0) {
			costSum += cost;
			costKnown = true;
			const from = d.since > day.from && d.since < until ? ` since ${formatClock(d.since, clock)}` : "";
			parts.push(`${formatUsd(cost)}${from}`);
		}
		return {
			from: day.from,
			label: String((/* @__PURE__ */ new Date(day.from * 1e3)).getDate()),
			tokens,
			today: day.today,
			tip: `${formatDate(day.from)}${day.today ? ", today" : ""}: ${parts.join(" · ")}`
		};
	});
	const used = bars.filter((b) => b.tokens > 0);
	if (d.scanned && used.length === 0) return null;
	const avg = used.reduce((s, b) => s + b.tokens, 0) / Math.max(1, used.length);
	const since = `${formatDate(d.since)}, ${formatClock(d.since, clock)}`;
	const costNote = costKnown ? `Cost is Claude Code's own estimate, from its status line, counted since ${since}: ${formatUsd(costSum)} in all.` : `Cost is counted from ${since} on, from Claude Code's status line.`;
	return {
		bars,
		max: Math.max(1, ...bars.map((b) => b.tokens)),
		scanning: !d.scanned,
		label: !d.scanned ? "reading past days…" : `avg ${formatTokens(avg)} a day`,
		detail: !d.scanned ? `Reading the last ${31} days of Claude Code's transcripts, once. Only totals are kept, in days.json.` : [
			`${unitLong} per day over the last ${14} days, read from Claude Code's transcripts, as on the speedometer.`,
			`The average is of the ${used.length} ${used.length === 1 ? "day" : "days"} with any use.`,
			costNote
		].join(" ")
	};
}
/** What each open agent used today: every session its terminal ran, their subagents included. */
function usedToday(rows, daily, { readings, now }) {
	const { day, use } = daily.sessions;
	if (day !== dayKey(now)) return [];
	return rows.map(({ address, pane, name }) => {
		const all = noUse();
		for (const r of readings) {
			const one = r.terminal === address ? use[r.sessionId] : void 0;
			if (one) addUse(all, one);
		}
		return {
			address,
			pane,
			name,
			use: all
		};
	});
}
function co2(input, rows) {
	const d = input.daily;
	if (!d) return {
		state: "counting",
		view: null
	};
	return co2Model(d, usedToday(rows, d, input), input.config.co2.grid, input.now);
}
function buildModel(input) {
	const { config, now, readings } = input;
	const privacy = config.display.privacy;
	const byUse = paidByUse(input.connected, input.limits, input.daily?.days ?? {});
	const rows = input.agents.map((a, i) => {
		const r = latestFor(readings, a.address);
		const ctxPct = r?.context.usedPct ?? null;
		return {
			address: a.address,
			pane: a.pane,
			name: privacy ? `Agent ${i + 1}` : a.name,
			space: privacy ? "" : a.space,
			status: a.status,
			focused: a.focused || a.address === input.focusedTerminal,
			ctxPct,
			ctxLevel: contextLevel(ctxPct, config),
			...cacheOf(r, input, byUse),
			model: r?.modelName ?? null,
			reported: r !== null,
			silent: isSilent(a, r, input),
			speedPerMin: a.activity?.perMin ?? null,
			costUsd: r?.costUsd ?? null,
			linesAdded: r?.linesAdded ?? null,
			linesRemoved: r?.linesRemoved ?? null,
			apiMs: r?.apiMs ?? null,
			workingSec: a.activity?.workingSec ?? 0,
			waitingSec: a.activity?.waitingSec ?? 0,
			ratePerMin: a.activity?.ratePerMin ?? null,
			...shareOf(a.activity?.windowTokens ?? null, input, privacy ? `Agent ${i + 1}` : a.name),
			shareTop: false,
			ask: a.status === "blocked" ? askOf(a, config) : null,
			hold: holdOf(a, config, now),
			landing: isLanding(a),
			doing: null,
			pr: r?.pr && config.agents.pr ? pullOf(r.pr, r.at, now) : null
		};
	});
	const biggest = rows.reduce((best, r) => (r.share ?? 0) > (best?.share ?? 0) ? r : best, null);
	if (biggest && (biggest.share ?? 0) >= .01) biggest.shareTop = true;
	if (config.agents.doing) for (const [i, row] of rows.entries()) row.doing = doingOf(input.agents[i], row.hold, config, now);
	sortRows(rows, config);
	let context = null;
	const withCtx = rows.filter((r) => r.ctxPct !== null);
	if (config.context.source === "highest") {
		const top = withCtx.reduce((best, r) => !best || r.ctxPct > best.ctxPct ? r : best, null);
		if (top) context = {
			pct: top.ctxPct,
			level: contextLevel(top.ctxPct, config),
			of: top.name
		};
	} else {
		const pick = withCtx.find((r) => r.focused) ?? withCtx.reduce((best, r) => {
			return (latestFor(readings, r.address)?.at ?? 0) > (best ? latestFor(readings, best.address)?.at ?? 0 : -1) ? r : best;
		}, null);
		if (pick) context = {
			pct: pick.ctxPct,
			level: contextLevel(pick.ctxPct, config),
			of: pick.name
		};
	}
	const fiveHour = byUse ? null : fuel$1("fiveHour", input);
	const sevenDay = byUse ? null : fuel$1("sevenDay", input);
	const { clock } = config.display;
	const spent = byUse && input.daily ? spentOf(input.daily, input.limits.spend, now, clock) : null;
	const tapeModel = tape$1(input, [fiveHour, sevenDay].some((f) => f?.usedUp));
	const focusedRow = rows.find((r) => r.focused);
	const headerReading = (focusedRow ? latestFor(readings, focusedRow.address) : null) ?? readings.reduce((best, r) => !best || r.at > best.at ? r : best, null);
	const latestAt = readings.reduce((m, r) => Math.max(m, r.at), 0);
	const targetTerminal = headerReading?.terminal ?? null;
	const targetRow = targetTerminal === null ? void 0 : rows.find((r) => r.address === targetTerminal);
	const target = targetTerminal !== null && targetRow ? {
		terminal: targetTerminal,
		name: targetRow.name,
		status: targetRow.status,
		effort: headerReading?.effort ?? null
	} : null;
	return {
		tape: tapeModel,
		outlook: spent?.outlook ?? outlookOf(fiveHour, sevenDay, now, clock, {
			held: rows.flatMap((r) => r.hold ?? []),
			extra: costsExtra(input),
			resume: config.resume.auto
		}),
		spent,
		fiveHour,
		sevenDay,
		glide: glideChart$1(fiveHour, input),
		weekGlide: weekChart(sevenDay, input),
		spare: spareModel(fiveHour, sevenDay),
		saver: saverModel(input, rows, fiveHour, sevenDay),
		daily: dailyChart(input),
		co2: co2(input, rows),
		context,
		agents: rows,
		lights: lights(input, tapeModel, fiveHour, sevenDay, context, rows),
		header: {
			model: headerReading?.modelName ?? null,
			effort: headerReading?.effort ?? null,
			updated: latestAt > 0 ? formatAgo(now - latestAt) : null,
			target,
			models: modelFamilies(input.catalog ?? null, headerReading?.modelId ?? null)
		},
		smart: smartPick(config, tapeModel, fiveHour, sevenDay, context),
		quiet: config.strip.quiet && !input.agents.some((a) => a.status === "working"),
		connected: input.connected,
		hasReadings: readings.length > 0
	};
}

// src/core/ping.ts
/** Samples kept: three minutes at one a second. */
const PING_KEEP = 180;
/** So many lost pings, among those kept, are worth amber. */
const LOSSY = 3;
var PingSeries = class {
	keep;
	items = [];
	constructor(keep = 180) {
		this.keep = keep;
	}
	add(s) {
		this.items.push(s);
		if (this.items.length > this.keep) this.items.splice(0, this.items.length - this.keep);
	}
	clear() {
		this.items.length = 0;
	}
	get samples() {
		return this.items;
	}
	stats(which) {
		const sent = this.items.map((s) => s[which]).filter((v) => v !== void 0);
		if (sent.length === 0) return {
			avg: null,
			loss: null,
			lossy: false
		};
		const got = sent.filter((v) => v !== null);
		const lost = sent.length - got.length;
		return {
			avg: got.length === 0 ? null : got.reduce((a, b) => a + b, 0) / got.length,
			loss: lost / sent.length,
			lossy: lost >= LOSSY
		};
	}
};
/** The chart's top, ms: a round number above most pings, so one spike doesn't flatten the rest. */
function chartTop(samples) {
	const all = samples.flatMap((s) => [s.router, s.internet]).filter((v) => typeof v === "number");
	if (all.length === 0) return 50;
	const sorted = all.toSorted((a, b) => a - b);
	const high = sorted[Math.floor(.95 * (sorted.length - 1))] ?? 0;
	for (const step of [
		10,
		20,
		50,
		100,
		200,
		500,
		1e3,
		2e3
	]) if (high <= step * .9) return step;
	return 5e3;
}

// src/core/speedtest.ts
/**
* curl's numbers for each transfer, on a line of their own: "@@ code down up
* namelookup connect pretransfer starttransfer total". It starts with a
* newline: a `-w` value starting with "@" names a file to read the format from.
*/
const CURL_FORMAT = "\\n@@ %{http_code} %{size_download} %{size_upload} %{time_namelookup} %{time_connect} %{time_pretransfer} %{time_starttransfer} %{time_total}\\n";
/** Latency probes: each on a new connection, so each has a handshake to time. */
const FRESH_CONNECTION = [
	"--http1.1",
	"-H",
	"Connection: close"
];
const LATENCY_URL = "https://speed.cloudflare.com/__down?bytes=0";
const UP_URL = "https://speed.cloudflare.com/__up";
function downUrl(bytes) {
	return `https://speed.cloudflare.com/__down?bytes=${bytes}`;
}
/** Downloads, then uploads, smallest first: about 60 MB in all. */
const DOWN_SIZES = [
	1e6,
	1e7,
	1e7,
	25e6
];
const UP_SIZES = [
	1e6,
	5e6,
	5e6
];
/** Transfers shorter than this say more about the start than the speed: left out when there are longer ones. */
const SHORTEST_SEC = .1;
/** Each transfer's numbers from curl's output (CURL_FORMAT lines). */
function parseTransfers(text) {
	const out = [];
	for (const line of text.split("\n")) {
		const m = /^@@ (\d+)((?: [\d.]+){7})\s*$/.exec(line.trim());
		if (!m) continue;
		const [down, up, namelookup, connect, pretransfer, starttransfer, total] = (m[2] ?? "").trim().split(" ").map(Number);
		out.push({
			code: Number(m[1]),
			down: down ?? 0,
			up: up ?? 0,
			namelookup: namelookup ?? 0,
			connect: connect ?? 0,
			pretransfer: pretransfer ?? 0,
			starttransfer: starttransfer ?? 0,
			total: total ?? 0
		});
	}
	return out;
}
function downloadOf(t) {
	const seconds = t.total - t.starttransfer;
	return t.code === 200 && t.down > 0 && seconds > 0 ? {
		bytes: t.down,
		seconds
	} : null;
}
function uploadOf(t) {
	const seconds = t.total - t.pretransfer;
	return t.code === 200 && t.up > 0 && seconds > 0 ? {
		bytes: t.up,
		seconds
	} : null;
}
/** Handshake times, ms, of the answered requests that made a new connection. */
function latencies(ts) {
	return ts.filter((t) => t.code === 200 && t.connect > t.namelookup).map((t) => (t.connect - t.namelookup) * 1e3);
}
function mbps(m) {
	return m.bytes * 8 / m.seconds / 1e6;
}
/** The `p`th percentile (0–100) of `values`, interpolated; null when empty. */
function percentile(values, p) {
	if (values.length === 0) return null;
	const sorted = values.toSorted((a, b) => a - b);
	const at = p / 100 * (sorted.length - 1);
	const lo = Math.floor(at);
	const hi = Math.ceil(at);
	const a = sorted[lo] ?? 0;
	return a + ((sorted[hi] ?? a) - a) * (at - lo);
}
function median(values) {
	return percentile(values, 50);
}
/** How much the latency wobbles: the mean difference between one request and the next, ms. */
function jitter(samples) {
	if (samples.length < 2) return null;
	let sum = 0;
	for (let i = 1; i < samples.length; i++) sum += Math.abs((samples[i] ?? 0) - (samples[i - 1] ?? 0));
	return sum / (samples.length - 1);
}
/** The speed the measurements add up to, Mbit/s: the 90th percentile, of the long enough ones. */
function estimate(ms) {
	const long = ms.filter((m) => m.seconds >= SHORTEST_SEC);
	return percentile((long.length > 0 ? long : ms).map(mbps), 90);
}
const STEPS = 1 + DOWN_SIZES.length + UP_SIZES.length;
function emptyResult(at) {
	return {
		at,
		pingMs: null,
		jitterMs: null,
		busyMs: null,
		downMbps: null,
		upMbps: null,
		bytes: 0
	};
}
/** What the run is doing, for the line under the button. */
function phaseText(run) {
	switch (run.phase) {
		case "ping": return "Measuring latency…";
		case "down": return `Measuring download… (${run.step} of ${run.steps})`;
		case "up": return `Measuring upload… (${run.step} of ${run.steps})`;
		case "failed": return run.error ?? "The test failed.";
		case "stopped": return "Stopped before it finished.";
		default: return "";
	}
}
/** "52 MB". */
function formatBytes(bytes) {
	const mb = bytes / 1e6;
	return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

// src/core/demo.ts
/** A made-up "Mine" lane for demo mode: a birthday soon enough for the list, and a day off. */
function demoOwnDates(today) {
	const on = (days) => {
		const [, m, d] = civil(today + days);
		return `${pad2(m)}-${pad2(d)}`;
	};
	return ownCalendar([{
		name: "Alex's birthday",
		when: on(2),
		kind: "people"
	}, {
		name: "Day off",
		about: "booked",
		when: on(17),
		kind: "dayOff"
	}]);
}
/** The calendars the sample has picked: with days off, birthdays and culture days. */
const PICKED = [
	"french",
	"japanese",
	"persian",
	"swedish",
	"uk",
	"world"
];
/** The settings the sample shows: the defaults, with calendars, reset times and today's CO₂ in the status bar. */
function demoConfig() {
	const c = cloneConfig(DEFAULT_CONFIG);
	c.strip.resetTimes = true;
	c.co2.strip = true;
	for (const id of PICKED) c.calendars[id] = true;
	return c;
}
/** The sample's usual window: a calmer day than this one, about 70% used by the reset. */
function sampleUsual() {
	const points = [];
	for (let m = 0; m <= 300; m += 5) {
		const x = m / 300;
		points.push([m, Math.round(700 * (3 * x * x - 2 * x * x * x)) / 10]);
	}
	return {
		points,
		count: 12
	};
}
const AGENTS = [
	{
		name: "api-refactor",
		status: "working",
		ctx: 64,
		cacheMin: 59,
		perMin: 9800,
		workingMin: 12,
		waitingMin: 0,
		sharePct: 38,
		doing: {
			text: "editing routes.ts",
			plain: "editing a file",
			min: .4
		},
		pr: {
			number: 42,
			review: "changes_requested"
		}
	},
	{
		name: "landing-page",
		status: "working",
		ctx: 38,
		cacheMin: 58,
		perMin: 5300,
		workingMin: 6,
		waitingMin: 0,
		sharePct: 24,
		doing: {
			text: "running npm run build",
			plain: "running a command",
			min: 2.2
		}
	},
	{
		name: "test-runner",
		status: "blocked",
		ctx: 22,
		cacheMin: 56,
		perMin: 0,
		workingMin: 0,
		waitingMin: 3.4,
		sharePct: 14,
		doing: {
			text: "run the flaky e2e tests",
			plain: "running a command",
			min: 3.4
		},
		ask: {
			text: "wants to run the flaky e2e tests",
			plain: "wants to run a command"
		}
	},
	{
		name: "docs-site",
		status: "idle",
		ctx: 9,
		cacheMin: null,
		perMin: 0,
		workingMin: 0,
		waitingMin: 0,
		sharePct: 3,
		doing: {
			text: "writing a reply",
			plain: "writing a reply",
			min: 25
		}
	},
	{
		name: "db-migrations",
		status: "done",
		ctx: 81,
		cacheMin: 41,
		perMin: 0,
		workingMin: 0,
		waitingMin: 0,
		sharePct: 9,
		doing: {
			text: "writing a reply",
			plain: "writing a reply",
			min: 19
		},
		pr: {
			number: 39,
			review: "approved"
		}
	}
];
/** The pane each sample session is open in. */
const DEMO_OPEN = new Map(AGENTS.map((_, i) => [`demo-${i + 1}`, `demo-p${i + 1}`]));
const FIVE_HOURS = 18e3;
/** What one point of the 5-hour limit costs in the sample: in tokens, and in thousandths of a dollar. */
const TOKENS_PER_PCT = 29e3;
const PRICE_PER_PCT = 240;
const USED_5H = 50;
const USED_7D = 41;
const SEVEN_DAYS = 604800;
function reading(i, a, now, limits) {
	return {
		sessionId: `demo-${i}`,
		terminal: `demo-t${i}`,
		at: now - 3 - i,
		transcriptPath: null,
		cwd: null,
		sessionName: a.name,
		modelId: "claude-opus-5-5",
		modelName: "Opus 5.5",
		effort: "high",
		fast: false,
		costUsd: 4.2 + i * 3.1,
		linesAdded: 320 + i * 140,
		linesRemoved: 90 + i * 35,
		apiMs: (25 + i * 11) * 6e4,
		context: {
			usedPct: a.ctx,
			size: 1e6,
			tokens: a.ctx * 1e4
		},
		cache: {
			warm: a.cacheMin !== null,
			expiresAt: a.cacheMin === null ? null : now + a.cacheMin * 60,
			ttl: "1h",
			hitRatio: .95,
			again: a.ctx * 1e4
		},
		fiveHour: limits ? {
			usedPct: USED_5H,
			resetsAt: now + 7200 + 3e3
		} : null,
		sevenDay: limits ? {
			usedPct: USED_7D,
			resetsAt: weekReset(now)
		} : null,
		spend: null,
		pr: a.pr ? {
			...a.pr,
			kind: "PR",
			url: `https://example.com/pull/${a.pr.number}`
		} : null
	};
}
/** The sample week resets in 3.6 days. */
function weekReset(now) {
	return now + 311040;
}
/**
* The sample week as Cockpit would have recorded it, every 30 minutes: busy
* working hours, quiet evenings and nights, a lighter weekend, ending at what
* the 7-day percentage says was used.
*/
function sampleWeek(now) {
	const resetsAt = weekReset(now);
	const opened = resetsAt - SEVEN_DAYS;
	const step = 30;
	const weights = [];
	for (let m = step; opened + m * 60 <= now; m += step) {
		const d = /* @__PURE__ */ new Date((opened + m * 60) * 1e3);
		const h = d.getHours();
		const weekend = d.getDay() === 0 || d.getDay() === 6;
		const hours = h >= 9 && h < 19 ? 1 : h >= 19 && h < 23 ? .3 : .01;
		const day = Math.floor(m / 1440);
		weights.push(hours * (weekend ? .25 : 1) * (.6 + .8 * (day * 37 % 10 / 10)));
	}
	const sum = weights.reduce((a, w) => a + w, 0) || 1;
	const samples = [];
	let acc = 0;
	weights.forEach((w, i) => {
		acc += w / sum * USED_7D;
		samples.push([(i + 1) * step, Math.round(acc * 10) / 10]);
	});
	return {
		resetsAt,
		samples
	};
}
/**
* Tokens added up over the window so far, in bursts and lulls, ending at what
* the 5-hour percentage says was used.
*/
function sampleCurve(opened, now) {
	const steps = 120;
	const weights = [];
	for (let k = 0; k < steps; k++) {
		const x = k / steps;
		const lull = x > .32 && x < .41 ? .15 : 1;
		weights.push(lull * (.55 + .45 * Math.sin(k / 3.7) ** 2 + .6 * x));
	}
	const total = USED_5H * TOKENS_PER_PCT;
	const sum = weights.reduce((s, w) => s + w, 0);
	const out = [{
		t: opened,
		tokens: 0
	}];
	let acc = 0;
	for (let k = 0; k < steps; k++) {
		acc += (weights[k] ?? 0) / sum * total;
		out.push({
			t: opened + (now - opened) * (k + 1) / steps,
			tokens: acc
		});
	}
	return out;
}
/** New tokens (millions) a day over two weeks, oldest first: quieter weekends, today half done. */
const DAILY_M = [
	1.4,
	1.9,
	.3,
	.2,
	1.6,
	2.3,
	1.8,
	2.6,
	1.2,
	.4,
	0,
	1.7,
	2.1,
	1.1
];
/** Cost counted for the last three days (from 09:00 on the first of them). */
const DAILY_USD = [
	11.2,
	16.85,
	9.4
];
/** `m` million new tokens, with the cache reads that go with them. */
function sampleUse(m) {
	return {
		input: Math.round(m * 4e4),
		cacheCreate: Math.round(m * 86e4),
		cacheRead: Math.round(m * 9e6),
		output: Math.round(m * 1e5)
	};
}
/** A month of daily use, the last two weeks over and over, with cost for its last three days. */
function sampleDaily(now) {
	const midnights = lastDays(now, 31);
	const days = {};
	midnights.forEach((from, i) => {
		const back = midnights.length - 1 - i;
		const m = DAILY_M[DAILY_M.length - 1 - back % DAILY_M.length] ?? 0;
		if (m === 0) return;
		days[dayKey(from)] = {
			...sampleUse(m),
			costUsd: DAILY_USD[DAILY_USD.length - 1 - back] ?? null
		};
	});
	const today = DAILY_M[DAILY_M.length - 1] ?? 0;
	const use = Object.fromEntries(AGENTS.map((a, i) => [`demo-${i + 1}`, sampleUse(a.sharePct / 100 * today)]));
	const firstCost = midnights[midnights.length - DAILY_USD.length] ?? now;
	return {
		days,
		older: noUse(),
		first: Object.keys(days)[0] ?? null,
		sessions: {
			day: dayKey(now),
			use
		},
		since: firstCost + 32400,
		scanned: true
	};
}
/** The sample's finished requests of the last minute (ms): about one in four seconds, most of them small. */
function demoRequests(now) {
	const out = [];
	const last = Math.floor(now / 1e3);
	for (let s = last - RECENT_MS / 1e3 + 1; s <= last; s++) {
		const roll = s * 7919 % 101;
		if (roll < 25) out.push({
			t: s * 1e3,
			tokens: 150 + roll ** 3
		});
	}
	return out;
}
/** Everything the views need, made up, as of `now` (unix seconds). */
function demoInput(now) {
	const readings = AGENTS.map((a, i) => reading(i + 1, a, now, i === 0));
	const first = readings[0];
	const limits = {
		fiveHour: first?.fiveHour ? {
			window: first.fiveHour,
			firstSeen: now - 600
		} : null,
		sevenDay: first?.sevenDay ? {
			window: first.sevenDay,
			firstSeen: now - 600
		} : null,
		spend: null
	};
	const agents = AGENTS.map((a, i) => ({
		address: `demo-t${i + 1}`,
		pane: `demo-p${i + 1}`,
		status: a.status,
		name: a.name,
		space: "work",
		focused: i === 0,
		activity: {
			perMin: a.perMin,
			ratePerMin: a.perMin,
			workingSec: a.workingMin * 60,
			waitingSec: a.waitingMin * 60,
			windowTokens: a.sharePct / 100 * USED_5H * TOKENS_PER_PCT
		},
		action: {
			t: now - a.doing.min * 60,
			text: a.doing.text,
			plain: a.doing.plain
		},
		ask: a.ask ?? null
	}));
	const resetsAt = first?.fiveHour?.resetsAt ?? now + 10800;
	return {
		now,
		config: demoConfig(),
		readings,
		limits,
		speed: {
			perMin: 15100,
			tokensPerPct: TOKENS_PER_PCT,
			scaleMax: 25e3,
			recentPerMin: 12400,
			pricePerPct: PRICE_PER_PCT,
			moves: true
		},
		agents,
		focusedTerminal: "demo-t1",
		connected: true,
		curve: {
			points: sampleCurve(resetsAt - FIVE_HOURS, now),
			fromStart: true
		},
		windowTokens: USED_5H * TOKENS_PER_PCT,
		service: null,
		usual: sampleUsual(),
		weeks: [sampleWeek(now)],
		daily: sampleDaily(now)
	};
}
/**
* The Network page's sample: a Wi-Fi connection with made-up addresses (a
* private range, and ranges set aside for documentation), a finished speed
* test and three minutes of pings.
*/
function demoNetwork(nowMs) {
	const samples = [];
	for (let i = 0; i < 180; i++) {
		const wobble = Math.round(3 * Math.sin(i / 7) + 2 * Math.sin(i / 3)) / 2;
		samples.push({
			t: nowMs - (180 - i) * 1e3,
			router: i === 121 ? null : 3 + i % 5 * .4,
			internet: i === 121 ? null : i === 64 ? 96 : 18 + wobble
		});
	}
	return {
		connection: {
			device: "wlan0",
			kind: "wifi",
			ssid: "HomeNet",
			signal: 72,
			band: "5 GHz",
			rateMbps: 866,
			ipv4: "192.168.1.24",
			ipv6: "2001:db8::24",
			gateway: "192.168.1.1",
			dns: ["192.168.1.1"],
			vpn: null,
			metered: false
		},
		check: {
			at: nowMs - 12e3,
			link: true,
			routerMs: 3.2,
			routerOk: true,
			dns: true,
			internet: true,
			internetMs: 18.4,
			portal: false,
			trace: {
				ip: "203.0.113.42",
				loc: "DE",
				warp: false
			},
			trace6: null
		},
		run: {
			phase: "done",
			step: STEPS,
			steps: STEPS,
			error: null,
			result: {
				at: nowMs - 24e4,
				pingMs: 17.6,
				jitterMs: 2.1,
				busyMs: 46,
				downMbps: 312.4,
				upMbps: 48.2,
				bytes: 57e6
			}
		},
		samples
	};
}

// src/core/landing.ts
/** Of the weekly limit, 1% is about as much work as 10% of the 5-hour one. */
const WEEK_LEFT_PCT = 1;
/** An agent that has just started gets this long before it's asked: a small job is done by then. */
const FRESH_SEC = 120;
/** Its turn counts as over once it has been quiet this long: a queued message can start the next one at once. */
const SETTLE_SEC = 5;
/** Work this long after it landed means someone talked to it; less is a flicker. */
const STIR_SEC = 2;
/** How long after the reset Cockpit tells it to go on. */
const GO_ON_DELAY_SEC = 60;
/**
* The limit to land before now, if any: at most `left` percent of the 5-hour
* one is left, or 1% of the weekly one, and it runs out before its reset. The
* weekly one first, since its reset is the one to wait for.
*/
function landBefore(input, left) {
	const low = (kind, id, most) => {
		const w = input.limits[id]?.window;
		if (!w || w.resetsAt === null || 100 - w.usedPct > most) return null;
		return forecast(id, input)?.early ? {
			kind,
			usedPct: w.usedPct,
			resetsAt: w.resetsAt
		} : null;
	};
	return low("seven_day", "sevenDay", 1) ?? low("five_hour", "fiveHour", left);
}
/** Whether a session's own reading is of that limit: another account's agents have other limits. */
function sharesLimit(reading, low) {
	const own = low.kind === "five_hour" ? reading.fiveHour : reading.sevenDay;
	return own?.resetsAt != null && sameReset(own.resetsAt, low.resetsAt);
}
function sameReset(a, b) {
	return Math.abs(a - b) <= 120;
}
/** What Cockpit types into an agent to land it. */
function landText(low, now, clock) {
	const at = formatClock(low.resetsAt, clock);
	const when = sameLocalDay(low.resetsAt, now) || low.resetsAt - now < 43200 ? `at ${at}` : `on ${formatDate(low.resetsAt)} at ${at}`;
	return `Automatic message from Cockpit: ${formatPercent(Math.floor(low.usedPct))} of the ${limitName(low.kind)} limit is used. It resets ${when}. Finish the step you are on, leave the files in a working state and start nothing new. Then stop with a short note: what is done, and what comes next.`;
}
/** What it types after the reset. */
function goOnText(kind) {
	return `Automatic message from Cockpit: the ${limitName(kind)} limit has reset, so you can go on with your work. If nothing is left to do, say so and stop.`;
}
const change = (l, to) => ({
	...l,
	...to
});
/** The landing Cockpit still follows for a session: asked, and not over. */
function landingOf(list, session) {
	return list.find((l) => l.session === session && l.asked !== null && !l.over) ?? null;
}
/** Whether another try is allowed: a claim keeps two Herdr windows from typing at once. */
function mayTry(l, now) {
	return l.tries === 0 || l.tries < 2 && now - l.tried >= 180;
}
/**
* Whether to ask an agent now that has worked for `workedSec` without a stop:
* once per session and limit, and never while an earlier landing isn't over.
*/
function askDue(list, session, low, workedSec, now) {
	if (workedSec < 120) return false;
	return list.every((l) => l.session !== session || (sameReset(l.resetsAt, low.resetsAt) ? l.asked === null && mayTry(l, now) : l.over));
}
/** Notes a try to ask an agent, before typing; null when it isn't this window's turn any more. */
function claimAsk(list, session, low, now) {
	if (!askDue(list, session, low, 120, now)) return null;
	const same = (l) => l.session === session && sameReset(l.resetsAt, low.resetsAt);
	const { kind, resetsAt } = low;
	const tries = (list.find(same)?.tries ?? 0) + 1;
	return [...list.filter((l) => !same(l)), {
		session,
		kind,
		resetsAt,
		tried: now,
		tries,
		asked: null,
		landed: null,
		over: false
	}];
}
/** The message is in. */
function noteAsked(list, session, low, now) {
	return list.map((l) => l.session === session && sameReset(l.resetsAt, low.resetsAt) ? change(l, {
		asked: now,
		tries: 0
	}) : l);
}
/**
* Follows the agents asked: one that ends its turn has landed, and one at work
* again after that, before its reset, is somebody else's. Drops those whose
* reset is long past. Null when nothing changed.
*/
function followLandings(list, look, now) {
	const kept = list.filter((l) => now <= l.resetsAt + RESUME_WITHIN_SEC);
	const next = kept.map((l) => {
		const seen = l.asked === null || l.over ? null : look(l.session);
		if (seen === null) return l;
		if (seen.held) return l.landed === null ? l : change(l, { landed: null });
		if (l.landed === null) return seen.quiet && seen.sec >= 5 ? change(l, { landed: Math.max(l.asked ?? 0, now - seen.sec) }) : l;
		return !seen.quiet && seen.sec >= 2 ? change(l, { over: true }) : l;
	});
	return kept.length === list.length && next.every((l, i) => l === kept[i]) ? null : next;
}
/** Whether to tell an agent now that its limit has reset. */
function goOnDue(l, now) {
	if (l === null || l.asked === null || l.over) return false;
	if (now < l.resetsAt + 60 || now > l.resetsAt + 1800) return false;
	return mayTry(l, now);
}
/** Notes a try to tell an agent to go on, before typing; null when it isn't due any more. */
function claimGoOn(list, session, now) {
	const mine = landingOf(list, session);
	if (!goOnDue(mine, now)) return null;
	return list.map((l) => l === mine ? change(l, {
		tried: now,
		tries: l.tries + 1
	}) : l);
}
/** Cockpit is done with a session's landing; null when it was already. */
function endLanding(list, session) {
	const mine = landingOf(list, session);
	if (mine === null) return null;
	return list.map((l) => l === mine ? change(l, { over: true }) : l);
}
function isObj$5(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function num$3(v) {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function parseLanding(v) {
	if (!isObj$5(v) || typeof v.session !== "string" || v.session === "") return null;
	if (v.kind !== "five_hour" && v.kind !== "seven_day") return null;
	const resetsAt = num$3(v.resetsAt);
	const tried = num$3(v.tried);
	if (resetsAt === null || tried === null) return null;
	return {
		session: v.session,
		kind: v.kind,
		resetsAt,
		tried,
		tries: num$3(v.tries) ?? 0,
		asked: num$3(v.asked),
		landed: num$3(v.landed),
		over: v.over === true
	};
}
/** Reads landings.json; what can't be read is left out. */
function parseLandings(text) {
	let root;
	try {
		root = JSON.parse(text ?? "");
	} catch {
		return [];
	}
	if (!isObj$5(root) || root.v !== 1 || !Array.isArray(root.landings)) return [];
	return root.landings.map(parseLanding).filter((l) => l !== null);
}
function serializeLandings(list) {
	return `${JSON.stringify({
		v: 1,
		landings: list
	}, null, 2)}\n`;
}

// src/core/hc.ts
function isObj$4(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** Why `hc` didn't do it; null when it did. */
function refusalOf({ code, stdout, stderr }) {
	if (code === 0) return null;
	const said = stderr.trim() || stdout.trim();
	try {
		const answer = JSON.parse(said);
		const error = isObj$4(answer) ? answer.error : null;
		if (isObj$4(error) && typeof error.message === "string" && error.message !== "") return {
			kind: typeof error.kind === "string" ? error.kind : null,
			why: error.message
		};
	} catch {}
	return {
		kind: null,
		why: said || `hc exited with ${code}`
	};
}
/** Whether nothing was typed because the agent had just stopped working, or asks its person something. */
function justStopped(r) {
	return r.kind === "status_mismatch" || r.kind === "blocked";
}

// src/core/names.ts
/** A title without the status glyphs agents put in front ("✳ Fix login" → "Fix login"). */
function cleanTitle(title) {
	return title.replace(/^[^\p{L}\p{N}~/]+/u, "").trim();
}
function agentName(a) {
	if (a.paneName) return a.paneName;
	if (a.tabName !== String(a.tabIndex) && a.tabName !== a.programName) return a.tabName;
	const live = cleanTitle(a.title);
	return live !== "" && live !== a.address && live !== a.programName && live.toLowerCase() !== a.programKey && !/^[~/]|^[A-Za-z]:\\/.test(live) && !live.includes("@") ? live : a.programName || a.tabName;
}

// src/core/tap.ts
/** How the review of a pull request goes. "pending": nobody has approved it, or asked for changes. */
const REVIEWS = [
	"approved",
	"pending",
	"changes_requested",
	"draft"
];
function isObj$3(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function obj(v) {
	return isObj$3(v) ? v : null;
}
function num$2(v) {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str$2(v) {
	return typeof v === "string" && v !== "" ? v : null;
}
function limitWindow(v) {
	const o = obj(v);
	const used = num$2(o?.used_percentage);
	if (!o || used === null) return null;
	return {
		usedPct: used,
		resetsAt: num$2(o.resets_at)
	};
}
function spend(v) {
	const w = limitWindow(v);
	const o = obj(v);
	if (!w || !o) return null;
	return {
		...w,
		usedUsd: num$2(o.used_usd),
		limitUsd: num$2(o.limit_usd),
		period: str$2(o.period)
	};
}
function pullRequest$1(v) {
	const o = obj(v);
	const number = num$2(o?.number);
	if (!o || number === null) return null;
	const url = str$2(o.url);
	return {
		kind: o.kind === "mr" ? "MR" : "PR",
		number,
		review: REVIEWS.find((r) => r === o.review_state) ?? null,
		url: url?.startsWith("https://") === true ? url : null
	};
}
function parseTapFile(text) {
	let root;
	try {
		root = JSON.parse(text);
	} catch {
		return null;
	}
	const r = obj(root);
	const data = obj(r?.data);
	if (!r || r.v !== 1 || !data) return null;
	const sessionId = str$2(data.session_id);
	if (!sessionId) return null;
	const model = obj(data.model);
	const cost = obj(data.cost);
	const ctx = obj(data.context_window);
	const usage = obj(ctx?.current_usage);
	const cache = obj(data.prompt_cache);
	const limits = obj(data.rate_limits);
	const workspace = obj(data.workspace);
	const effort = data.effort;
	const usageTokens = usage ? (num$2(usage.input_tokens) ?? 0) + (num$2(usage.cache_creation_input_tokens) ?? 0) + (num$2(usage.cache_read_input_tokens) ?? 0) : null;
	return {
		sessionId,
		terminal: str$2(r.terminal),
		at: num$2(r.at) ?? 0,
		transcriptPath: str$2(data.transcript_path),
		cwd: str$2(workspace?.current_dir) ?? str$2(data.cwd),
		sessionName: str$2(data.session_name),
		modelId: str$2(model?.id),
		modelName: str$2(model?.display_name),
		effort: typeof effort === "string" ? effort : str$2(obj(effort)?.level),
		fast: data.fast_mode === true,
		costUsd: num$2(cost?.total_cost_usd),
		linesAdded: num$2(cost?.total_lines_added),
		linesRemoved: num$2(cost?.total_lines_removed),
		apiMs: num$2(cost?.total_api_duration_ms),
		context: {
			usedPct: num$2(ctx?.used_percentage),
			size: num$2(ctx?.context_window_size),
			tokens: usageTokens
		},
		cache: cache ? {
			warm: typeof cache.warm === "boolean" ? cache.warm : null,
			expiresAt: num$2(cache.expires_at),
			ttl: str$2(cache.ttl),
			hitRatio: num$2(cache.hit_ratio),
			again: num$2(cache.recache_tokens_if_cold)
		} : null,
		fiveHour: limitWindow(limits?.five_hour),
		sevenDay: limitWindow(limits?.seven_day),
		spend: spend(limits?.spend_limit),
		pr: pullRequest$1(data.pr)
	};
}

// src/core/turn.ts
/** A quiet spell (done or idle) this long before an agent works again starts a new turn; a shorter one is a flicker. */
const TURN_GAP_MS = 3e3;
/** The next look at an agent: a quiet spell ending in work starts a new turn. */
function trackTurn(prev, status, now) {
	const quiet = status === "done" || status === "idle";
	if (!prev) return {
		status,
		at: now,
		quietFrom: quiet ? now : null,
		finished: status === "done",
		from: null
	};
	const resumed = status === "working" && prev.quietFrom !== null && (prev.finished || prev.at - prev.quietFrom >= 3e3);
	return {
		status,
		at: now,
		quietFrom: quiet ? prev.quietFrom ?? now : null,
		finished: quiet && (prev.quietFrom !== null && prev.finished || status === "done"),
		from: resumed ? prev.at : prev.from
	};
}
/** The action to show: none from an earlier turn while the agent works on a new one. */
function turnAction(action, status, track) {
	if (action === null || status !== "working" || track?.from == null) return action;
	return action.t * 1e3 >= track.from ? action : null;
}

// src/core/logbook.ts
/** Everything over this many tokens counts as the long part of a conversation. */
const LONG$1 = 1e5;
/** From this length on a conversation is a big one. */
const BIG = 2e5;
/** A conversation at least this long that goes cold is worth a word. */
const COLD_FROM = 5e4;
/** Conversations kept, the biggest and the latest: a script can start hundreds a day. */
const MOST_CONVERSATIONS = 400;
/** Projects kept for a day that's over; the smaller ones become `OTHERS`. */
const MOST_PROJECTS = 20;
/** The id of all projects too small to keep on a day. */
const OTHERS = "0";
/** Projects kept over all days: past that the oldest days go, since Herdr doesn't read a file over 1 MiB. */
const MOST_DAY_PROJECTS = 15e3;
/** Letters kept of a title. */
const MOST_TITLE = 200;
function emptyLogbook() {
	return {
		projects: {},
		days: {},
		conversations: {},
		files: {},
		listedAt: 0,
		scanned: false
	};
}
/** What Claude Code makes of a path to name its folder: a hash follows after 200 characters. */
const MOST_LETTERS$1 = 200;
const folderOf = (dir) => dir.replace(/[^a-zA-Z0-9]/g, "-").slice(0, MOST_LETTERS$1);
/** The project of a transcript's folder. Agents go to other folders too, so only one with that name is its own. */
function projectAt(b, folder, dirs) {
	const ids = Object.values(b.projects).map((p) => Number(p.id));
	const project = b.projects[folder] ??= {
		id: String(Math.max(0, ...ids) + 1),
		dir: null
	};
	project.dir ??= dirs.find((d) => folderOf(d) === folder.slice(0, MOST_LETTERS$1)) ?? null;
	return project;
}
/** A session's conversation; one with only a title so far counts as used now. */
function conversationAt(b, session, project, now) {
	const blank = {
		project,
		title: null,
		named: false,
		at: now,
		days: {}
	};
	const c = b.conversations[session] ??= blank;
	c.project = project;
	return c;
}
const contextOf = (e) => e.input + e.cacheCreate + e.cacheRead;
/**
* Weighs one message of a conversation. `before` is the one before it: when,
* and how long the conversation was; null for a subagent's, which nobody can
* keep short or warm.
*/
function weigh(e, before, main) {
	const { again } = priceOf(e.model);
	const hour = e.cacheHour ?? 0;
	const all = usePrice(e.model, e, hour);
	const context = contextOf(e);
	const spent = {
		all,
		big: 0,
		long: 0,
		cold: 0,
		breaks: 0
	};
	if (!main) return spent;
	if (context > 2e5) spent.big = all;
	spent.long = Math.min(e.cacheRead, Math.max(0, context - LONG$1)) * again;
	const pause = before === null ? 0 : e.t / 1e3 - before.t;
	if (before !== null && before.context >= COLD_FROM && pause > (hour > 0 ? 3600 : 300) && e.cacheCreate > before.context / 2) {
		spent.cold = writePrice(e.model, e.cacheCreate, hour) - e.cacheCreate * again;
		spent.breaks = 1;
	}
	return spent;
}
function plus(to, more) {
	to.all += more.all;
	to.big += more.big;
	to.long += more.long;
	to.cold += more.cold;
	to.breaks += more.breaks;
}
const nothingSpent = () => ({
	all: 0,
	big: 0,
	long: 0,
	cold: 0,
	breaks: 0
});
/** Adds up some days of a conversation. */
function spentOn(c, days) {
	const sum = nothingSpent();
	for (const day of days) {
		const spent = c.days[day];
		if (spent) plus(sum, spent);
	}
	return sum;
}
/** Counts what a read of a transcript found, and moves its mark to `next` (see `newEvents`). */
function countFound(b, t, found, next, now, from, seen) {
	const was = b.files[t.key];
	let before = was?.t === void 0 ? null : {
		t: was.t,
		context: was.context ?? 0
	};
	const fresh = new Set(newEvents(b.files, t.key, found.events, next, now, from, seen));
	const titled = !t.subagent && (found.title !== null || found.named !== null);
	if (found.events.length === 0 && !titled) return;
	const project = projectAt(b, t.folder, found.dirs).id;
	const c = t.session === null ? null : conversationAt(b, t.session, project, now);
	const unused = c !== null && Object.keys(c.days).length === 0;
	const oldest = oldestKey(now);
	let last = 0;
	for (const e of found.events) {
		const context = contextOf(e);
		if (context + e.output === 0) continue;
		const day = dayKey(e.t / 1e3);
		if (fresh.delete(e) && day >= oldest) {
			const spent = weigh(e, before, !t.subagent);
			const use = (b.days[day] ??= {})[project] ??= [0, 0];
			use[0] += spent.all;
			use[1] += countTokens(e, "new");
			if (c !== null) plus(c.days[day] ??= nothingSpent(), spent);
			last = Math.max(last, e.t / 1e3);
		}
		before = {
			t: e.t / 1e3,
			context
		};
	}
	const mark = b.files[t.key];
	if (!t.subagent && mark && before) Object.assign(mark, before);
	if (c === null) return;
	if (last > 0) c.at = unused ? last : Math.max(c.at, last);
	if (!titled) return;
	if (found.named !== null) c.named = found.named !== "";
	const title = found.named || (c.named ? null : found.title);
	if (title) c.title = title.slice(0, MOST_TITLE);
}
/** Notes that a pass listed the transcripts at `now` and read them all (see `endPass` in history.ts). */
function endLogbookPass(b, now) {
	b.listedAt = Object.keys(b.days).length + Object.keys(b.files).length === 0 ? 0 : now;
	b.scanned = true;
}
/** Lets go of conversations older than a month, and of what would make the file too big. */
function pruneLogbook(b, now) {
	const oldest = oldestKey(now);
	const today = dayKey(now);
	for (const [sid, c] of Object.entries(b.conversations)) {
		for (const day of Object.keys(c.days)) if (day < oldest) delete c.days[day];
		if (dayKey(c.at) < oldest) delete b.conversations[sid];
	}
	const all = Object.entries(b.conversations);
	if (all.length > MOST_CONVERSATIONS) {
		const weight = ([, c]) => dayKey(c.at) === today ? 1e400 : spentOn(c, Object.keys(c.days)).all;
		const least = all.toSorted((x, y) => weight(x) - weight(y));
		for (const [sid] of least.slice(0, all.length - MOST_CONVERSATIONS)) delete b.conversations[sid];
	}
	for (const [day, use] of Object.entries(b.days)) {
		if (day === today || Object.keys(use).length <= MOST_PROJECTS) continue;
		const small = Object.entries(use).filter(([id]) => id !== "0").toSorted(([, x], [, y]) => y[0] - x[0]).slice(MOST_PROJECTS);
		const others = use["0"] ??= [0, 0];
		for (const [id, [weight, tokens]] of small) {
			others[0] += weight;
			others[1] += tokens;
			delete use[id];
		}
	}
	let kept = 0;
	for (const day of Object.keys(b.days).toSorted().toReversed()) {
		kept += Object.keys(b.days[day] ?? {}).length;
		if (kept > MOST_DAY_PROJECTS) delete b.days[day];
	}
	const used = new Set(Object.values(b.days).flatMap((use) => Object.keys(use)));
	for (const c of Object.values(b.conversations)) used.add(c.project);
	for (const [folder, p] of Object.entries(b.projects)) if (!used.has(p.id)) delete b.projects[folder];
	if (pruneMarks(b.files, now) && !b.scanned) endLogbookPass(b, now);
}
/** Weights to a tenth: they run from tens to millions. */
const tenth = (v) => Math.round(v * 10) / 10;
/** Numbers in lists, without their names: the file holds years of them. */
function serializeLogbook(b) {
	const days = Object.fromEntries(Object.entries(b.days).map(([day, use]) => [day, Object.fromEntries(Object.entries(use).map(([id, [w, tokens]]) => [id, [tenth(w), tokens]]))]));
	const conversations = Object.fromEntries(Object.entries(b.conversations).map(([sid, c]) => [sid, {
		...c,
		days: Object.fromEntries(Object.entries(c.days).map(([day, s]) => [day, [
			tenth(s.all),
			tenth(s.big),
			tenth(s.long),
			tenth(s.cold),
			s.breaks
		]]))
	}]));
	return `${JSON.stringify({
		version: 1,
		...b,
		days,
		conversations
	})}\n`;
}
const numbers$1 = (v) => Array.isArray(v) ? v.map(num$5) : [];
/** An object's parts by date. */
const dated = (v) => Object.entries(isObj$10(v) ? v : {}).filter(([day]) => DAY_KEY.test(day));
/** What logbook.json holds; null when it's missing or unreadable (counting starts over). */
function parseLogbook(text) {
	let o;
	try {
		o = JSON.parse(text ?? "null");
	} catch {
		return null;
	}
	if (!isObj$10(o) || o.version !== 1) return null;
	const b = emptyLogbook();
	for (const [folder, p] of entries(o.projects)) if (typeof p.id === "string") b.projects[folder] = {
		id: p.id,
		dir: typeof p.dir === "string" ? p.dir : null
	};
	for (const [day, use] of dated(o.days)) {
		const parts = Object.entries(isObj$10(use) ? use : {}).map(([id, v]) => {
			const [weight = 0, tokens = 0] = numbers$1(v);
			return [id, [weight, tokens]];
		});
		b.days[day] = Object.fromEntries(parts);
	}
	for (const [sid, c] of entries(o.conversations)) {
		if (typeof c.project !== "string") continue;
		b.conversations[sid] = {
			project: c.project,
			title: typeof c.title === "string" ? c.title : null,
			named: c.named === true,
			at: num$5(c.at),
			days: Object.fromEntries(dated(c.days).map(([day, v]) => {
				const [all = 0, big = 0, long = 0, cold = 0, breaks = 0] = numbers$1(v);
				return [day, {
					all,
					big,
					long,
					cold,
					breaks
				}];
			}))
		};
	}
	b.files = marksOf(o.files);
	b.listedAt = num$5(o.listedAt);
	b.scanned = o.scanned === true;
	return b;
}

// src/host/private-file.ts
/**
* Makes a file only its owner can read (600), since it says what they worked
* on: empty, and a rewrite keeps its mode. What it holds then, for writing it
* safely; null when there is one already.
*/
async function createPrivate(file) {
	return (await exec("sh", [
		"-c",
		"umask 077 && set -C && : > \"$1\"",
		"sh",
		file
	]).catch(() => null))?.code === 0 ? "" : null;
}

// src/host/daily.ts
const READ_CAP$1 = 4194304;
/** Read in one pass at most: the first scan takes several, a moment apart. */
const PASS_BYTES = 25165824;
/** How often to look for new lines once the past is read; and while a page shows the counts. */
const EVERY_MS = 3e5;
const OPEN_EVERY_MS = 6e4;
/** The page was drawn this recently (it is every 5 s): it's open. */
const LOOK_MS$1 = 1e4;
/** Between the passes of the first scan. */
const SCAN_GAP_MS = 2e3;
/** After a pass that failed to read or save. */
const RETRY_MS = 6e4;
/** Slack on when the last pass listed the transcripts. */
const LIST_SLACK_SEC = 120;
/** Message ids kept of those counted in this run. */
const RUN_IDS = 4e4;
/** Message ids counted in this run or, until they're saved, in this pass. */
var PassIds = class {
	counted;
	fresh = /* @__PURE__ */ new Set();
	constructor(counted) {
		this.counted = counted;
	}
	has(id) {
		return this.counted.has(id) || this.fresh.has(id);
	}
	add(id) {
		this.fresh.add(id);
	}
	saved() {
		for (const id of this.fresh) this.counted.add(id);
	}
};
var DailyUse = class {
	/** What days.json held after the last pass, with the costs seen since, for the charts; null before the first load. */
	history = null;
	/** The same for logbook.json, and its page. */
	logbook = null;
	/** A pass is running (cleared by the job that runs it, however it stops). */
	busy = false;
	next = 0;
	/** Asked for while a pass runs: another one follows at once. */
	again = false;
	lastPass = 0;
	lookingAt = 0;
	/** Against one message counted from two transcripts. */
	countedDays = new BoundedSet(RUN_IDS);
	countedBook = new BoundedSet(RUN_IDS);
	/** Session totals seen since the last save, oldest first. */
	costs = [];
	file(name) {
		return `${paths().configDir}/${name}.json`;
	}
	read(name) {
		return readTextFile(this.file(name)).catch(() => null);
	}
	async load() {
		this.show(parseHistory(await this.read("days")));
		this.logbook = parseLogbook(await this.read("logbook"));
	}
	/** What was spent since the file was saved counts right away. */
	show(h) {
		if (h) for (const c of this.costs) addCost(h, c.sid, c.usd, c.at);
		this.history = h;
	}
	/** A page shows the counts, so they should be fresh. */
	looking() {
		this.lookingAt = Date.now();
	}
	/** The next pass comes at once. */
	soon() {
		this.next = 0;
		this.again = this.busy;
	}
	/** The next pass starts this long after the last one did, unless it's wanted at once. */
	wait(ms) {
		this.next = this.again ? 0 : this.lastPass + ms;
	}
	due(nowMs) {
		if (this.busy) return false;
		return nowMs >= (nowMs - this.lookingAt < LOOK_MS$1 ? Math.min(this.next, this.lastPass + OPEN_EVERY_MS) : this.next);
	}
	/** A session's running cost, from its status line. */
	noteCost(sid, usd, at) {
		if (usd === null || !Number.isFinite(usd)) return;
		if (this.history) {
			if (this.history.costs[sid] === void 0) this.soon();
			addCost(this.history, sid, usd, at);
		}
		const last = this.costs.findLast((c) => c.sid === sid);
		if (last && last.at <= at && usd >= last.usd && dayKey(last.at) === dayKey(at)) {
			last.usd = usd;
			last.at = at;
			return;
		}
		this.costs.push({
			sid,
			usd,
			at
		});
		if (this.costs.length > 5e3) this.costs.shift();
	}
	/** Reads what's new in the transcripts under `claudeDir` and saves the counts. */
	async pass(claudeDir) {
		const startMs = Date.now();
		const now = startMs / 1e3;
		this.lastPass = startMs;
		this.again = false;
		const daysText = await this.read("days");
		const bookText = await this.read("logbook");
		const h = parseHistory(daysText) ?? emptyHistory(now);
		const b = parseLogbook(bookText) ?? emptyLogbook();
		const since = now - Math.min(h.listedAt, b.listedAt) + LIST_SLACK_SEC;
		const minutes = Math.min(32 * 1440, Math.ceil(since / 60));
		const listing = await exec("find", [
			"-H",
			`${claudeDir}/projects`,
			"-type",
			"f",
			"-name",
			"*.jsonl",
			"-mmin",
			`-${minutes}`
		], { timeout: 3e4 }).catch(() => null);
		if (listing === null) {
			this.wait(RETRY_MS);
			return;
		}
		const from = (c) => Math.max(0, c.listedAt - LIST_SLACK_SEC);
		const [daysFrom, bookFrom] = [from(h), from(b)];
		const daysIds = new PassIds(this.countedDays);
		const bookIds = new PassIds(this.countedBook);
		const tallies = [{
			marks: h.files,
			count: (t, { events }, next) => countEvents(h, t, events, next, now, daysFrom, daysIds)
		}, {
			marks: b.files,
			count: (t, found, next) => countFound(b, t, found, next, now, bookFrom, bookIds)
		}];
		let budget = PASS_BYTES;
		let whole = true;
		for (const path of listing.stdout.split("\n").filter((l) => l.startsWith("/"))) {
			if (budget <= 0) {
				whole = false;
				break;
			}
			budget -= await this.readFile(tallies, path, budget);
		}
		if (budget <= 0) whole = false;
		if (whole) {
			endPass(h, now);
			endLogbookPass(b, now);
		}
		const costs = this.costs;
		this.costs = [];
		for (const c of costs) addCost(h, c.sid, c.usd, c.at);
		pruneHistory(h, now);
		pruneLogbook(b, now);
		const daysSaved = await this.save("days", serializeHistory(h), daysText);
		if (daysSaved) {
			daysIds.saved();
			this.show(h);
		} else this.costs = [...costs, ...this.costs];
		const bookSaved = await this.save("logbook", serializeLogbook(b), bookText);
		if (bookSaved) {
			bookIds.saved();
			this.logbook = b;
		}
		if (!daysSaved || !bookSaved) this.wait(RETRY_MS);
		else this.wait(whole ? EVERY_MS : SCAN_GAP_MS);
	}
	/** False when another window wrote the file since it was read as `was`: this pass counts again from what it saved. */
	async save(name, text, was) {
		if (text === was) return true;
		try {
			await fs.mkdir(paths().configDir, { recursive: true });
			await writeTextFile(this.file(name), text, was ?? await createPrivate(this.file(name)));
			return true;
		} catch {
			return false;
		}
	}
	/** Counts one transcript, up to `budget` bytes, for each tally from where that one stopped; the bytes read. */
	async readFile(tallies, path, budget) {
		const transcript = transcriptAt(path);
		let read = 0;
		for (;;) {
			const marks = tallies.map((t) => t.marks[transcript.key]?.at ?? 0);
			const at = Math.min(...marks);
			const furthest = Math.max(...marks);
			const cap = Math.min(READ_CAP$1, budget - read);
			if (cap <= 0) return read;
			const args = [
				"-c",
				COUNT_SCRIPT,
				"sh",
				path,
				String(at),
				String(cap),
				String(furthest > at ? furthest : 0)
			];
			const run = () => exec("sh", args, { timeout: 3e4 }).catch(() => null);
			const r = await run() ?? await run();
			if (!r || r.code !== 0) return read;
			const chunk = parseTailOutput(r.stdout);
			if (!chunk) return read;
			read += Math.max(chunk.length, 1);
			if (chunk.size < furthest) {
				for (const t of tallies) delete t.marks[transcript.key];
				continue;
			}
			const found = parseFound(chunk.lines);
			const next = nextOffset(chunk, READ_CAP$1);
			tallies.forEach((t, i) => {
				if (marks[i] === at) t.count(transcript, found, next);
			});
			if (next <= chunk.start || next >= chunk.size) return read;
		}
	}
};

// src/host/jobs.ts
var Jobs = class {
	running = /* @__PURE__ */ new Set();
	get size() {
		return this.running.size;
	}
	/** Runs `body` for `owner` (the copy whose `cx` this is); `end` follows it, however it stops. */
	run(owner, cx, body, end = () => {}) {
		const job = {
			owner,
			end,
			ended: false
		};
		this.running.add(job);
		cx.spawn(async (cx) => {
			try {
				await body(cx);
			} catch (e) {
				console.log(`cockpit: ${e instanceof Error ? e.message : String(e)}`);
			} finally {
				this.finish(job);
			}
		});
	}
	/** The copy `owner` closed: its jobs are over, finished or not. */
	release(owner) {
		for (const job of this.running) if (job.owner === owner) this.finish(job);
	}
	finish(job) {
		this.running.delete(job);
		if (job.ended) return;
		job.ended = true;
		job.end();
	}
};

// src/host/landings.ts
/** How often to look again when another window wrote the file first. */
const TRIES$2 = 3;
var Landings = class {
	/** What the file held when last read or written. */
	list = [];
	file() {
		return `${paths().configDir}/landings.json`;
	}
	read() {
		return readTextFile(this.file()).catch(() => null);
	}
	async load() {
		this.list = parseLandings(await this.read());
	}
	/** False when `edit` had nothing to change any more, or it couldn't be saved. */
	async change(edit) {
		for (let i = 0; i < TRIES$2; i++) {
			const was = await this.read();
			const now = parseLandings(was);
			const next = edit(now);
			if (next === null) {
				this.list = now;
				return false;
			}
			try {
				await fs.mkdir(paths().configDir, { recursive: true });
				const expected = was ?? await createPrivate(this.file());
				await writeTextFile(this.file(), serializeLandings(next), expected);
				this.list = next;
				return true;
			} catch {}
		}
		return false;
	}
};

// src/host/read.ts
const TRIES$1 = 4;
const WAIT_MS = 300;
/** A file's text, or null when there's none (or it can't be read). */
async function readSure(file, cx) {
	for (let i = 1;; i++) {
		const text = await readTextFile(file).catch(() => null);
		if (text !== null || i === TRIES$1 || !await fs.exists(file).catch(() => false)) return text;
		await cx.sleep(WAIT_MS);
	}
}

// src/host/window-file.ts
/** Written at most this often while a window fills. */
const SAVE_EVERY_MS = 3e5;
var WindowFile = class {
	name;
	shape;
	windows = [];
	/** The file's text when last read or written, for writing it safely. */
	text = null;
	dirty = false;
	savedAt = 0;
	constructor(name, shape) {
		this.name = name;
		this.shape = shape;
	}
	file() {
		return `${paths().configDir}/${this.name}`;
	}
	async load(cx) {
		const text = await readSure(this.file(), cx);
		this.text = text;
		this.windows = parseWindows(text, this.shape);
	}
	/**
	* Adds a reading of the limit, with the tokens used here since its window
	* opened, if they're known. Null when there was nothing to keep; true when
	* it started a window, so the one before is done.
	*/
	record(resetsAt, now, usedPct, tokens = null) {
		const next = recordWindow(this.windows, resetsAt, now, usedPct, this.shape, tokens);
		if (!next) return null;
		const newest = next[next.length - 1]?.resetsAt;
		const started = !this.windows.some((w) => w.resetsAt === newest);
		this.windows = next;
		this.dirty = true;
		return started;
	}
	/** Saves what changed, at most every few minutes unless `now` says so. */
	async save(now = false) {
		if (!this.dirty || !now && Date.now() - this.savedAt < SAVE_EVERY_MS) return;
		const file = this.file();
		try {
			await fs.mkdir(paths().configDir, { recursive: true });
			const current = await readTextFile(file).catch(() => null);
			if (current !== this.text && current !== null) {
				const theirs = parseWindows(current, this.shape);
				const mine = new Set(this.windows.map((w) => w.resetsAt));
				this.windows = [...theirs.filter((w) => !mine.has(w.resetsAt)), ...this.windows].toSorted((a, b) => a.resetsAt - b.resetsAt).slice(-this.shape.keep);
			}
			const merged = serializeWindows(this.windows);
			await writeTextFile(file, merged, current);
			this.text = merged;
			this.dirty = false;
			this.savedAt = Date.now();
		} catch {}
	}
};

// src/host/hub.ts
/** Bytes read from one transcript per pass; exec's output limit is 8 MiB. */
const READ_CAP = 4194304;
/** Where the settings go that Reset, or a change of a file with mistakes, would lose. */
const OLD_CONFIG = "config.old.json";
/** The backfill reads this far past where the first read began, so the line split there isn't lost. */
const OVERLAP = 65536;
const MAX_BACKFILLS = 4;
/** Long enough to cover a whole 5-hour window. */
const KEEP_EVENTS_MS = 198e5;
const DISCOVER_MS = 3e4;
const IDLE_POLL_MS = 3e4;
const ACTIVE_FOR_MS = 12e4;
const PRUNE_MS = 36e5;
const CONNECT_CHECK_MS = 6e4;
/** Claude Code fetches its list of models about once an hour. */
const CATALOG_MS = 6e5;
/** One file per account. */
const MAX_CATALOGS = 8;
const CALIBRATION_TTL_MS = 216e5;
/** Each session's own events are kept this long: a whole 5-hour window, for each agent's share of it. */
const KEEP_SESSION_MS = KEEP_EVENTS_MS;
/** A working agent may pause this long (between tools, say) and still count as working non-stop. */
const WORK_GAP_MS = 2e4;
/** The speed bar's picture stands still this long after the last agent stopped and the speed fell to nothing. */
const STILL_AFTER_MS = 8e3;
const STATUS_EVERY_MS = 3e5;
const STATUS_TIMEOUT_MS = 15e3;
/** Points on the glide chart's curve. */
const CURVE_STEPS = 120;
/** Transcripts read per pass; with more, the rest take turns. */
const MAX_TRANSCRIPTS = 16;
/** A session's last turn is forgotten this long after it, unless a limit stopped it. */
const KEEP_TURN_MS = 216e5;
/** What an agent asked stays longer: it may wait for you over a weekend. */
const KEEP_CALLS_MS = 2592e5;
/** A limit this nearly used up keeps Cockpit reading while Herdr is hidden: an agent may stop at it. */
const NEAR_LIMIT_PCT = 95;
const QUIET = {
	busy: false,
	pending: null,
	shown: false,
	message: null,
	error: false
};
function isClaude(a) {
	return a.app === "claude-code" || a.program.key === "claude";
}
function errorText(e) {
	return e instanceof Error ? e.message : String(e);
}
function stamp(d = /* @__PURE__ */ new Date()) {
	return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}
var Hub = class {
	config = cloneConfig(DEFAULT_CONFIG);
	warnings = [];
	connected = null;
	/** Since when this knows that it is, unix seconds. */
	connectedAt = 0;
	/** Claude Code has a status line of the person's own. */
	ownLine = false;
	connect = QUIET;
	configText = null;
	/** The person's own dates (dates.json): the "Mine" lane, what's wrong, whether the file is there. */
	ownDates = {
		calendar: null,
		problems: [],
		exists: false,
		version: 0
	};
	/** dates.json as last read; undefined before the first read. */
	ownDatesText = void 0;
	configLoaded = false;
	/** config.json had mistakes when it was read: saving a change would lose what they were. */
	configFlawed = false;
	readings = /* @__PURE__ */ new Map();
	/** The newest of each limit window, kept past its reset and across restarts (limits.json). */
	known = NO_LIMITS;
	/** limits.json's text when last read or written, for writing it safely. */
	knownText = null;
	/** The 5-hour windows seen, for your usual window (windows.json). */
	fives = new WindowFile("windows.json", FIVE_HOUR_SHAPE);
	usual = null;
	/** The weekly windows seen, for the weekly chart's line (weeks.json). */
	weeks = new WindowFile("weeks.json", WEEK_SHAPE);
	/** Tokens and cost per day (days.json), for the daily use chart and the CO₂ page; and the logbook. */
	daily = new DailyUse();
	/** Where the transcripts beyond one pass's share take turns from. */
	readTurn = 0;
	history = new LimitHistory();
	meter = new SpeedMeter(KEEP_EVENTS_MS);
	/** Each session's own events (subagents' included), for per-agent speed and 5-hour share. */
	sessionMeters = /* @__PURE__ */ new Map();
	/** Per terminal: since when an agent has worked without stopping for you, and when it last did. */
	working = /* @__PURE__ */ new Map();
	/** Per terminal: since when an agent has waited for you. */
	waiting = /* @__PURE__ */ new Map();
	/** Per terminal: when its current turn began, so the last turn's steps don't show as now. */
	turns = /* @__PURE__ */ new Map();
	/** Per session: its latest turn on the main thread, to tell when a usage limit stopped it. */
	lastTurns = /* @__PURE__ */ new Map();
	/** Per session: what it last started doing on its main thread (a tool, a reply, thinking). */
	lastActions = /* @__PURE__ */ new Map();
	/** Each session's latest message's tool calls, for what its agent asks when it waits for you. */
	lastCalls = /* @__PURE__ */ new Map();
	/** Per session and reset: how often Cockpit typed "continue" into it, and when last. */
	resumeTries = /* @__PURE__ */ new Map();
	resuming = false;
	/** The agents asked to land before a limit (landings.json). */
	landings = new Landings();
	landing = false;
	/** The status page's last summary, and whether the last read failed. */
	serviceRaw = null;
	serviceError = false;
	lastStatusCheck = 0;
	statusChecking = false;
	/** Tokens added up over the 5-hour window, for the glide chart. */
	curve = null;
	recentPerMin = null;
	/** When each limit runs out, as it showed last, so the time doesn't flicker. */
	shownOut = {};
	/** What the views show: see `model`. Once there's news it's stale. */
	made = null;
	stale = false;
	/** Showing sample data (`cockpit.demo`), for screenshots. */
	demo = false;
	/** The strips showing now: without one, the panel answers commands itself. */
	strips = /* @__PURE__ */ new Set();
	/** When adding to or removing from the status bar started; 0 when nothing runs. */
	setupAt = 0;
	/** What the last Add or Remove did, or why it couldn't. */
	setupNote = null;
	/** A note above the panel's menu: what was typed into an agent or why not, or where Cockpit opens now. */
	note = null;
	seen = new BoundedSet(5e4);
	offsets = /* @__PURE__ */ new Map();
	/** Per transcript: from when its usage is fully known (unix seconds); -Infinity when read from its start. */
	reach = /* @__PURE__ */ new Map();
	/** Transcripts whose older bytes are still being read, newest first already done. */
	backfill = /* @__PURE__ */ new Map();
	/** Transcripts whose newest bytes haven't all been read yet (they grew by more than a read). */
	behind = /* @__PURE__ */ new Set();
	speedPerMin = null;
	scaleMax = 1e3;
	tokensPerPct = null;
	/** The same in money (see prices.ts). */
	pricePerPct = null;
	calibration = null;
	/** Token counts are complete from here on (unix seconds): calibration uses nothing older. */
	coverageFrom = null;
	sawTranscripts = false;
	owner = null;
	jobs = new Jobs();
	watching = false;
	polling = false;
	lastPoll = 0;
	lastDiscover = 0;
	lastPrune = 0;
	lastConnectCheck = 0;
	/** Claude Code's list of the models the account can use; null without one. */
	catalog = null;
	lastCatalog = 0;
	lastActivity = 0;
	/** When an agent last worked, or tokens still counted. */
	lastStir = 0;
	waiters = [];
	/** Resolves the next time anything changes. */
	changed() {
		return new Promise((resolve) => this.waiters.push(resolve));
	}
	/** Shows a note above the panel's menu for a moment. */
	say(text, error = false) {
		this.note = {
			text,
			error,
			at: Date.now()
		};
		this.publish();
	}
	/** Draws every copy again: something they all show has changed. */
	publish() {
		this.stale = true;
		const waiting = this.waiters;
		this.waiters = [];
		for (const wake of waiting) wake();
	}
	detach(view) {
		if (this.owner === view && this.polling) this.lookAgain();
		this.jobs.release(view);
		if (this.owner === view) {
			this.owner = null;
			this.watching = false;
		}
	}
	/** Runs work for a copy, safely cut short if that copy closes (see Jobs). */
	job(view, cx, body, end) {
		this.jobs.run(view, cx, body, end);
	}
	/** The panes whose agents wait for you, the longest wait first, as on Claude's page. */
	waitingPanes() {
		const now = Date.now();
		const since = (a) => this.waiting.get(a.address) ?? now;
		return agents$2().filter((a) => isClaude(a) && a.status === "blocked").toSorted((a, b) => since(a) - since(b)).map((a) => a.pane);
	}
	/** A page that shows the counts is open: keep them fresh. */
	watchingUse() {
		this.daily.looking();
	}
	/** The logbook as last counted; null before it was read. */
	get logbook() {
		return this.daily.logbook;
	}
	/** The pane of each session open in Herdr. */
	openSessions() {
		const latest = this.latestByTerminal();
		const open = /* @__PURE__ */ new Map();
		for (const a of agents$2().filter(isClaude)) {
			const session = latest.get(a.address)?.sessionId;
			if (session) open.set(session, a.pane);
		}
		return open;
	}
	/** Called by every copy every few seconds; only the owner works. */
	tick(view, cx) {
		if (checking()) return;
		if (this.owner !== null && this.owner !== view) return;
		if (this.owner === null) {
			this.owner = view;
			this.watching = false;
		}
		if (!this.watching) {
			this.watching = true;
			this.watch(view, cx);
		}
		if (!this.configLoaded) return;
		const now = Date.now();
		this.trackAgents(now);
		if (this.anyWorking() || (this.speedPerMin ?? 0) > 0) this.lastStir = now;
		this.resumeHeld(view, cx);
		this.land(view, cx);
		const hidden = window$1()?.visible === false;
		if (hidden && !this.mayHold(now / 1e3)) return;
		if (!hidden && this.daily.due(now)) {
			this.daily.busy = true;
			this.job(view, cx, () => this.daily.pass(this.claudeDir()), () => {
				this.daily.busy = false;
				this.publish();
			});
		}
		const every = !hidden && (this.anyWorking() || now - this.lastActivity < ACTIVE_FOR_MS) ? this.config.pollSec * 1e3 : Math.max(IDLE_POLL_MS, this.config.pollSec * 1e3);
		if (this.polling || now - this.lastPoll < every) return;
		this.polling = true;
		this.lastPoll = now;
		this.job(view, cx, (cx) => this.poll(cx), () => {
			this.polling = false;
			this.statusChecking = false;
		});
	}
	anyWorking() {
		return agents$2().some((a) => isClaude(a) && a.status === "working");
	}
	/**
	* Notes since when each agent has worked without a stop, or waited for you.
	* Waiting, or finishing its turn, ends a stretch of work at once; any other
	* pause only after WORK_GAP_MS, so a flicker between tools doesn't.
	*/
	trackAgents(now) {
		const present = /* @__PURE__ */ new Set();
		for (const a of agents$2()) {
			if (!isClaude(a)) continue;
			present.add(a.address);
			const w = this.working.get(a.address);
			if (a.status === "working") {
				if (!w || now - w.last > WORK_GAP_MS) this.working.set(a.address, {
					since: now,
					last: now
				});
				else w.last = now;
			} else if (a.status === "blocked" || a.status === "done") this.working.delete(a.address);
			if (a.status === "blocked") {
				if (!this.waiting.has(a.address)) this.waiting.set(a.address, now);
			} else this.waiting.delete(a.address);
			this.turns.set(a.address, trackTurn(this.turns.get(a.address), a.status, now));
		}
		for (const k of this.working.keys()) if (!present.has(k)) this.working.delete(k);
		for (const k of this.waiting.keys()) if (!present.has(k)) this.waiting.delete(k);
		for (const k of this.turns.keys()) if (!present.has(k)) this.turns.delete(k);
	}
	/**
	* Tokens used in the 5-hour window so far: in all, and per terminal (every
	* session that ran there, subagents included); null with no window known.
	*/
	windowShare(now, nowMs) {
		const resetsAt = limitsAt(this.known, now).fiveHour?.window.resetsAt ?? null;
		if (resetsAt === null) return null;
		const fromMs = (resetsAt - FIVE_HOURS$1) * 1e3;
		const mode = this.config.speed.count;
		const byTerminal = /* @__PURE__ */ new Map();
		for (const r of this.readings.values()) {
			if (r.terminal === null) continue;
			const used = this.sessionMeters.get(r.sessionId)?.sum(fromMs, nowMs, mode) ?? 0;
			byTerminal.set(r.terminal, (byTerminal.get(r.terminal) ?? 0) + used);
		}
		return {
			total: this.meter.sum(fromMs, nowMs, mode),
			of: (terminal) => byTerminal.get(terminal) ?? 0
		};
	}
	activityFor(address, status, reading, now) {
		const cfg = this.config;
		const mode = cfg.speed.count;
		const meter = reading ? this.sessionMeters.get(reading.sessionId) : void 0;
		const w = this.working.get(address);
		const since = this.waiting.get(address);
		return {
			perMin: meter ? meter.perMinute(now, cfg.speed.windowSec * 1e3, mode) : null,
			ratePerMin: meter ? meter.perMinute(now, cfg.runaway.minutes * 6e4, mode) : null,
			workingSec: status === "working" && w && now - w.last <= WORK_GAP_MS ? (now - w.since) / 1e3 : 0,
			waitingSec: status === "blocked" && since !== void 0 ? (now - since) / 1e3 : 0
		};
	}
	watch(view, cx) {
		const p = paths();
		cx.spawn(async (cx) => {
			await this.loadConfig(cx);
			cx.spawn((cx) => this.checkConnected(cx));
			this.tick(view, cx);
			await this.loadOwnDates(cx);
			await this.landings.load();
			for (;;) {
				try {
					await fs.mkdir(p.configDir, { recursive: true });
					await watchFolder(p.configDir);
				} catch {
					await cx.sleep(3e4);
				}
				await this.loadConfig(cx);
				await this.loadOwnDates(cx);
				await this.landings.load();
			}
		});
		cx.spawn(async (cx) => {
			await exec("sh", [
				"-c",
				"umask 077 && mkdir -p \"$1\" && chmod 700 \"$1\" \"$(dirname \"$1\")\"",
				"sh",
				p.tapDir
			]).catch(() => null);
			await this.loadKnown();
			await this.fives.load(cx);
			this.usual = usualWindow(this.fives.windows, Date.now() / 1e3);
			await this.weeks.load(cx);
			await this.daily.load();
			await this.loadAllTaps();
			for (;;) try {
				const changed = await watchFolder(p.tapDir);
				await (changed.length === 0 || changed.includes(p.tapDir) ? this.loadAllTaps() : this.loadTaps(changed));
			} catch {
				await cx.sleep(15e3);
				await this.loadAllTaps();
			}
		});
	}
	/**
	* Takes new settings. A different Claude Code folder means other
	* transcripts and another settings.json: look again at once, not at the
	* next round of checks a minute later.
	*/
	useConfig(next) {
		const moved = next.claude.configDir !== this.config.claude.configDir;
		this.config = next;
		if (!moved) return;
		this.lookAgain();
		this.daily.soon();
	}
	/** The next poll comes at once, and looks for everything again. */
	lookAgain() {
		this.lastDiscover = 0;
		this.lastConnectCheck = 0;
		this.lastCatalog = 0;
		this.lastStatusCheck = 0;
		this.lastPoll = 0;
	}
	async loadConfig(cx) {
		const text = await readSure(paths().configFile, cx);
		if (this.configLoaded && text === this.configText) return;
		this.configLoaded = true;
		this.configText = text;
		const { config, warnings } = parseConfigText(text);
		this.useConfig(config);
		this.warnings = warnings;
		this.configFlawed = warnings.length > 0;
		this.publish();
	}
	/** Reads dates.json again, when it has changed. */
	async loadOwnDates(cx) {
		const text = await readSure(paths().datesFile, cx);
		if (text === this.ownDatesText) return;
		this.ownDatesText = text;
		this.ownDates = {
			...parseOwnDates(text),
			exists: text !== null,
			version: this.ownDates.version + 1
		};
		this.publish();
	}
	/** Writes dates.json with one example date to change; never over a file that's there. */
	async createOwnDates(cx) {
		const p = paths();
		let failed = null;
		try {
			await fs.mkdir(p.configDir, { recursive: true });
			await writeTextFile(p.datesFile, OWN_DATES_EXAMPLE, null);
		} catch (e) {
			failed = errorText(e);
		}
		await this.loadOwnDates(cx);
		if (failed !== null && !this.ownDates.exists) {
			this.ownDates = {
				...this.ownDates,
				problems: [`Couldn't create it: ${failed}`]
			};
			this.publish();
		}
	}
	async loadAllTaps() {
		const dir = paths().tapDir;
		const names = await fs.readdir(dir).catch(() => null);
		if (names === null) return;
		const removed = this.dropGone(names);
		await this.loadTaps(names.map((n) => `${dir}/${n}`), removed);
	}
	/** Forgets sessions whose files are gone (pruned after a week); true if any were. */
	dropGone(names) {
		const present = new Set(names.filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)));
		let removed = false;
		for (const id of this.readings.keys()) {
			if (present.has(id)) continue;
			this.readings.delete(id);
			removed = true;
		}
		return removed;
	}
	async loadTaps(files, changedAlready = false) {
		let changed = changedAlready;
		let missing = false;
		for (const file of files) {
			const name = file.slice(file.lastIndexOf("/") + 1);
			if (!name.endsWith(".json") || name.startsWith(".")) continue;
			const text = await readTextFile(file).catch(() => null);
			if (text === null) missing = true;
			const reading = text === null ? null : parseTapFile(text);
			if (!reading) continue;
			const before = this.readings.get(reading.sessionId);
			if (before && before.at > reading.at) continue;
			this.readings.set(reading.sessionId, reading);
			this.known = afterReply(this.known, before, reading, this.readings.values());
			this.daily.noteCost(reading.sessionId, reading.costUsd, reading.at);
			this.lastActivity = Math.max(this.lastActivity, reading.at * 1e3);
			changed = true;
		}
		if (missing && !changedAlready) {
			const names = await fs.readdir(paths().tapDir).catch(() => null);
			if (names !== null && this.dropGone(names)) changed = true;
		}
		if (!changed) return;
		await this.updateKnown();
		this.publish();
	}
	/** Folds the readings into the known limits, saves them if they moved, and notes the 5-hour level. */
	async updateKnown() {
		this.known = latestLimits(this.readings.values(), this.known);
		const nowSec = Date.now() / 1e3;
		const { fiveHour: five, sevenDay: week } = limitsAt(this.known, nowSec);
		let rolled = false;
		if (five && five.window.resetsAt !== null) {
			const { usedPct, resetsAt } = five.window;
			this.history.add({
				t: five.firstSeen,
				usedPct,
				resetsAt
			});
			const used = this.usedSince(resetsAt - FIVE_HOURS$1);
			rolled = this.fives.record(resetsAt, nowSec, usedPct, used) === true;
			if (rolled) this.usual = usualWindow(this.fives.windows, nowSec);
		}
		const weekRolled = week !== null && week.window.resetsAt !== null && this.weeks.record(week.window.resetsAt, nowSec, week.window.usedPct) === true;
		await this.saveKnown();
		await this.fives.save(rolled);
		await this.weeks.save(weekRolled);
	}
	knownFile() {
		return `${paths().configDir}/limits.json`;
	}
	async loadKnown() {
		const text = await readTextFile(this.knownFile()).catch(() => null);
		this.knownText = text;
		this.known = mergeKnown(this.known, parseKnownLimits(text));
	}
	async saveKnown() {
		const file = this.knownFile();
		const text = serializeKnownLimits(this.known);
		if (text === this.knownText) return;
		try {
			await fs.mkdir(paths().configDir, { recursive: true });
			await writeTextFile(file, text, this.knownText);
			this.knownText = text;
		} catch {
			try {
				const current = await readTextFile(file).catch(() => null);
				this.known = mergeKnown(this.known, parseKnownLimits(current));
				const merged = serializeKnownLimits(this.known);
				await writeTextFile(file, merged, current);
				this.knownText = merged;
			} catch {}
		}
	}
	async poll(cx) {
		const now = Date.now();
		if (this.coverageFrom === null) this.coverageFrom = now / 1e3;
		if (now - this.lastDiscover >= DISCOVER_MS) {
			this.lastDiscover = now;
			await this.discover();
		}
		const pass = readOrder([...this.offsets.keys()], this.hotTranscripts(), this.readTurn, MAX_TRANSCRIPTS);
		this.readTurn = pass.next;
		for (const file of pass.files) await this.readTranscript(file);
		for (const file of [...this.backfill.keys()].slice(0, MAX_BACKFILLS)) await this.backfillTranscript(file);
		this.meter.prune(now);
		for (const [sid, m] of this.sessionMeters) {
			m.prune(now);
			if (m.size === 0) this.sessionMeters.delete(sid);
		}
		this.history.prune(now / 1e3);
		this.pruneTurns(now / 1e3);
		this.updateSpeed(now);
		await this.checkStatus(cx);
		if (now - this.lastPrune >= PRUNE_MS) {
			this.lastPrune = now;
			await exec("find", [
				paths().tapDir,
				...[
					"(",
					"-name",
					"*.json",
					"-o",
					"-name",
					".*.tmp",
					")",
					"-mtime",
					"+7"
				],
				"-delete"
			]).catch(() => null);
		}
		if (now - this.lastConnectCheck >= CONNECT_CHECK_MS) await this.checkConnected(cx);
		if (now - this.lastCatalog >= CATALOG_MS) {
			this.lastCatalog = now;
			await this.readCatalog();
		}
		this.publish();
	}
	/** Claude Code keeps a catalog for each account it was used with: the last one fetched counts. */
	async readCatalog() {
		const dir = `${this.claudeDir()}/cache/model-catalog`;
		const names = (await fs.readdir(dir).catch(() => null) ?? []).filter(isCatalogFile);
		let last = null;
		for (const name of names.slice(0, MAX_CATALOGS)) {
			const catalog = parseCatalog(await readTextFile(`${dir}/${name}`).catch(() => null));
			if (catalog !== null && (last === null || catalog.at > last.at)) last = catalog;
		}
		this.catalog = last;
	}
	claudeDir() {
		return expandHome(this.config.claude.configDir, paths().home);
	}
	/** Transcripts written to within a 5-hour window, plus any a fresh reading names. */
	async discover() {
		const minutes = String(Math.max(this.config.pace.windowMin, FIVE_HOURS$1 / 60) + 5);
		const r = await exec("find", [
			"-H",
			`${this.claudeDir()}/projects`,
			"-type",
			"f",
			"-name",
			"*.jsonl",
			"-mmin",
			`-${minutes}`
		], { timeout: 2e4 }).catch(() => null);
		const found = new Set((r?.stdout ?? "").split("\n").filter((l) => l.startsWith("/")));
		const nowSec = Date.now() / 1e3;
		const dir = this.claudeDir();
		for (const reading of this.readings.values()) {
			const t = reading.transcriptPath;
			if (t && nowSec - reading.at < 3600 && isTranscriptPath(t, dir)) found.add(t);
		}
		if (found.size > 0) this.sawTranscripts = true;
		for (const file of found) if (!this.offsets.has(file)) this.offsets.set(file, -4194304);
		for (const file of this.offsets.keys()) if (!found.has(file)) this.forget(file);
	}
	/** Transcripts to read on every pass: new ones, ones behind, and busy agents' (with their subagents'). */
	hotTranscripts() {
		const hot = /* @__PURE__ */ new Set();
		for (const file of this.offsets.keys()) if (!this.reach.has(file) && !this.backfill.has(file) || this.behind.has(file)) hot.add(file);
		const busy = new Set(agents$2().filter((a) => isClaude(a) && (a.status === "working" || a.status === "blocked")).map((a) => a.address));
		const sessions = [];
		for (const r of this.readings.values()) if (r.transcriptPath && r.terminal !== null && busy.has(r.terminal)) {
			hot.add(r.transcriptPath);
			if (r.transcriptPath.endsWith(".jsonl")) sessions.push(`${r.transcriptPath.slice(0, -6)}/`);
		}
		if (sessions.length > 0) {
			for (const file of this.offsets.keys()) if (sessions.some((dir) => file.startsWith(dir))) hot.add(file);
		}
		return hot;
	}
	forget(file) {
		this.offsets.delete(file);
		this.reach.delete(file);
		this.backfill.delete(file);
		this.behind.delete(file);
	}
	/** From when every transcript in play is fully read (unix seconds), or null while one isn't. */
	coveredFrom() {
		if (this.offsets.size === 0 || this.backfill.size > 0 || this.behind.size > 0) return null;
		let latest = Number.NEGATIVE_INFINITY;
		for (const file of this.offsets.keys()) {
			const r = this.reach.get(file);
			if (r === void 0) return null;
			latest = Math.max(latest, r);
		}
		return latest;
	}
	/** What was used here since `from` (unix seconds); null while the transcripts aren't read back to it. */
	usedSince(from) {
		const covered = this.coveredFrom();
		if (covered === null || covered > from) return null;
		const [since, now] = [from * 1e3, Date.now()];
		return {
			...this.meter.counts(since, now),
			price: this.meter.price(since, now)
		};
	}
	/** Reads a transcript's slice; counts each new message once. Returns the earliest message's time. */
	async readSlice(file, offset, end) {
		const r = await exec("sh", [
			"-c",
			TAIL_SCRIPT,
			"sh",
			file,
			String(offset),
			String(READ_CAP),
			String(end)
		], { timeout: 2e4 }).catch(() => null);
		if (!r || r.code !== 0) return null;
		const chunk = parseTailOutput(r.stdout);
		if (!chunk) return null;
		let earliest = null;
		const sid = sessionOfTranscript(file);
		const own = sid !== null && !file.includes("/subagents/");
		const keepFrom = Date.now() - KEEP_SESSION_MS;
		for (const line of chunk.lines) {
			const done = doneCalls(line);
			if (done) {
				const calls = own ? this.lastCalls.get(sid) : void 0;
				if (own && calls) this.lastCalls.set(sid, withResults(calls, done));
				continue;
			}
			const parsed = parseAssistantLine(line);
			if (own && parsed?.turn) {
				const last = this.lastTurns.get(sid);
				if (!last || parsed.turn.t >= last.t) this.lastTurns.set(sid, parsed.turn);
			}
			if (own && parsed?.action) {
				const last = this.lastActions.get(sid);
				if (!last || parsed.action.t >= last.t) this.lastActions.set(sid, parsed.action);
			}
			if (own && parsed?.part) this.lastCalls.set(sid, withCall(this.lastCalls.get(sid), parsed.part));
			const e = parsed?.usage;
			if (!e) continue;
			earliest = Math.min(earliest ?? e.t / 1e3, e.t / 1e3);
			if (!this.seen.add(e.id)) continue;
			const event = {
				t: e.t,
				input: e.input,
				cacheCreate: e.cacheCreate,
				cacheRead: e.cacheRead,
				output: e.output,
				price: usePrice(e.model, e, e.cacheHour ?? 0)
			};
			this.meter.add(event);
			if (sid !== null && e.t > keepFrom) {
				let m = this.sessionMeters.get(sid);
				if (!m) {
					m = new SpeedMeter(KEEP_SESSION_MS);
					this.sessionMeters.set(sid, m);
				}
				m.add(event);
			}
			this.lastActivity = Math.max(this.lastActivity, e.t);
		}
		return {
			chunk,
			earliest
		};
	}
	/** New lines since the last read; the first read takes the newest bytes and queues the older ones. */
	async readTranscript(file) {
		const first = !this.reach.has(file) && !this.backfill.has(file);
		const read = await this.readSlice(file, this.offsets.get(file) ?? -4194304, 0);
		if (!read) {
			this.forget(file);
			return;
		}
		const { chunk, earliest } = read;
		this.offsets.set(file, nextOffset(chunk, READ_CAP));
		if (chunk.start + chunk.length < chunk.size) this.behind.add(file);
		else this.behind.delete(file);
		if (!first) return;
		if (chunk.start === 0) this.reach.set(file, Number.NEGATIVE_INFINITY);
		else {
			const from = Math.max(0, chunk.start - 8388608);
			this.backfill.set(file, {
				from,
				next: from,
				end: chunk.start + OVERLAP,
				earliest
			});
		}
	}
	/** One step of reading a transcript's older bytes, for the speed limit over the whole window. */
	async backfillTranscript(file) {
		const b = this.backfill.get(file);
		if (!b) return;
		const read = await this.readSlice(file, b.next, b.end);
		if (!read) {
			this.forget(file);
			return;
		}
		const { chunk, earliest } = read;
		if (earliest !== null) b.earliest = Math.min(b.earliest ?? earliest, earliest);
		const next = nextOffset(chunk, READ_CAP);
		if (!(chunk.length === 0 || next >= b.end || next === chunk.start && chunk.length < READ_CAP)) {
			b.next = next;
			return;
		}
		this.backfill.delete(file);
		this.reach.set(file, b.from === 0 ? Number.NEGATIVE_INFINITY : b.earliest ?? Date.now() / 1e3);
	}
	updateSpeed(now) {
		const cfg = this.config;
		const mode = cfg.speed.count;
		const windowMs = cfg.speed.windowSec * 1e3;
		const nowSec = now / 1e3;
		this.speedPerMin = this.sawTranscripts ? this.meter.perMinute(now, windowMs, mode) : null;
		const from = this.coverageFrom ?? nowSec;
		const samples = this.history.recent(nowSec, cfg.pace.windowMin * 60).filter((s) => s.t >= from);
		const fiveNow = limitsAt(this.known, nowSec).fiveHour?.window;
		const learn = (between, of) => pointCost(movedLately(samples, between, cfg.pace.minDeltaPct), fiveNow ? movedInWindow(fiveNow.usedPct, fiveNow.resetsAt, FIVE_HOURS$1, this.coveredFrom(), between, nowSec) : null, usualCost(this.fives.windows, nowSec, of));
		this.pricePerPct = learn((a, b) => this.meter.price(a * 1e3, b * 1e3), priceOfUsed) ?? this.pricePerPct;
		const learned = learn((a, b) => this.meter.sum(a * 1e3, b * 1e3, mode), (used) => countTokens(used, mode));
		if (learned !== null) {
			this.tokensPerPct = learned;
			this.calibration = {
				at: now,
				mode
			};
		} else if (this.calibration && (this.calibration.mode !== mode || now - this.calibration.at > CALIBRATION_TTL_MS)) {
			this.tokensPerPct = null;
			this.calibration = null;
		}
		const limit = cfg.speed.limitLine && fiveNow ? speedLimit(this.tokensPerPct, fiveNow.usedPct, fiveNow.resetsAt, nowSec) : null;
		const scale = scaleSetting(cfg.speed.scale);
		if ("fixed" in scale) this.scaleMax = scale.fixed;
		else {
			const peak = this.meter.peak(now, windowMs, scale.spanMs, mode);
			this.scaleMax = tapeScale(Math.max(peak, this.speedPerMin ?? 0), limit, null);
		}
		this.recentPerMin = this.sawTranscripts ? this.meter.perMinute(now, 18e5, mode) : null;
		const covered = this.coveredFrom();
		if (fiveNow?.resetsAt != null && covered !== null) {
			const opened = fiveNow.resetsAt - FIVE_HOURS$1;
			const start = Math.max(opened, covered);
			this.curve = start < nowSec ? {
				points: this.meter.cumulative(start * 1e3, now, CURVE_STEPS, mode),
				fromStart: covered <= opened
			} : null;
		} else this.curve = null;
	}
	/** Reads status.claude.com every few minutes while the warning about it is on. */
	async checkStatus(cx) {
		if (!this.config.lights.status) {
			this.serviceRaw = null;
			this.serviceError = false;
			this.lastStatusCheck = 0;
			return;
		}
		const now = Date.now();
		if (this.statusChecking || now - this.lastStatusCheck < STATUS_EVERY_MS) return;
		this.statusChecking = true;
		this.lastStatusCheck = now;
		try {
			const answer = await Promise.race([fetch(STATUS_SUMMARY).then((r) => r.ok ? r.json() : null), cx.sleep(STATUS_TIMEOUT_MS).then(() => null)]);
			const readable = answer !== null && parseStatusSummary(answer, "all") !== null;
			if (readable) this.serviceRaw = answer;
			this.serviceError = !readable;
		} catch {
			this.serviceError = true;
		} finally {
			this.statusChecking = false;
		}
	}
	/**
	* Types a command into an agent's prompt and presses Enter, through Herdr's
	* own `hc send`, which holds it while you're typing there yourself.
	*/
	async typeInto(terminal, text, who) {
		const agent = agents$2().find((a) => isClaude(a) && a.address === terminal);
		const refused = !/^\/(model|effort) [a-z0-9][a-z0-9.-]*$/.test(text) ? `${text} isn't a model or effort command.` : !agent ? `${who} isn't running any more.` : agent.status === "blocked" ? `${who} is waiting for you. Answer it first: Enter there would answer its question.` : null;
		if (refused !== null) {
			this.say(`Didn't type into ${who}: ${refused}`, true);
			return;
		}
		this.say(`Typing ${text} into ${who}…`);
		const failed = await this.send(terminal, text);
		const then = text.startsWith("/model ") ? " If it asks to confirm, answer there." : "";
		if (failed === null) this.say(`Typed ${text} into ${who}.${then}`);
		else this.say(`Couldn't type into ${who}: ${failed.why}`, true);
	}
	/** Types into a terminal with `hc send`; null when that worked, or why it didn't. */
	async send(terminal, text, onlyIf) {
		const args = [
			"send",
			...onlyIf ? ["--if", onlyIf] : [],
			terminal,
			text
		];
		const ran = await exec("hc", args, { timeout: 2e4 }).catch((e) => ({
			code: -1,
			stdout: "",
			stderr: errorText(e)
		}));
		return refusalOf(ran);
	}
	/** An agent's name as its row shows it. */
	nameOf(address) {
		return this.model().agents.find((r) => r.address === address)?.name ?? "an agent";
	}
	/** The latest reading of each terminal's session. */
	latestByTerminal() {
		const latest = /* @__PURE__ */ new Map();
		for (const r of this.readings.values()) {
			if (r.terminal === null) continue;
			const known = latest.get(r.terminal);
			if (!known || r.at > known.at) latest.set(r.terminal, r);
		}
		return latest;
	}
	/** The usage limit that stopped the agent in a terminal, while it waits for the reset. */
	holdOf(address, status, latest, now) {
		const session = latest.get(address)?.sessionId;
		return session ? heldAt(this.lastTurns.get(session), status === "working", now) : null;
	}
	/**
	* What the agent in a terminal last started doing, from its session's
	* transcript; nothing yet while it works on a new turn whose first step
	* isn't written.
	*/
	actionOf(address, status, latest) {
		const session = latest.get(address)?.sessionId;
		const action = session ? this.lastActions.get(session) ?? null : null;
		return turnAction(action, status, this.turns.get(address));
	}
	/** The landing the agent in a terminal was asked for, until its limit resets (or it's told to go on). */
	landingAt(address, latest, now) {
		const session = latest.get(address)?.sessionId;
		const asked = session ? landingOf(this.landings.list, session) : null;
		if (!asked || now > asked.resetsAt && !this.config.resume.auto) return null;
		return {
			kind: asked.kind,
			resetsAt: asked.resetsAt,
			landed: asked.landed !== null
		};
	}
	/** Whether an agent waits at a limit, or one is nearly used up: one may stop at it, or be asked to land. */
	mayHold(now) {
		const { resume, landing } = this.config;
		if (!resume.auto && !landing.auto) return false;
		const from = landing.auto ? Math.min(NEAR_LIMIT_PCT, 100 - landing.left) : NEAR_LIMIT_PCT;
		const limits = limitsAt(this.known, now);
		return [limits.fiveHour, limits.sevenDay].some((l) => l !== null && l.window.usedPct >= from) || [...this.lastTurns.values()].some((t) => heldAt(t, false, now) !== null);
	}
	/** Forgets old turns: a limit's once its reset is long past, others after a few hours. */
	pruneTurns(now) {
		for (const [sid, turn] of this.lastTurns) if (turn.limit ? now > turn.limit.resetsAt + 1800 : now * 1e3 - turn.t * 1e3 > KEEP_TURN_MS) this.lastTurns.delete(sid);
		for (const [sid, action] of this.lastActions) if (now * 1e3 - action.t * 1e3 > KEEP_TURN_MS) this.lastActions.delete(sid);
		for (const [sid, calls] of this.lastCalls) if (now * 1e3 - calls.t * 1e3 > KEEP_CALLS_MS) this.lastCalls.delete(sid);
		for (const [key, tries] of this.resumeTries) if (now - tries.at > 2 * 1800) this.resumeTries.delete(key);
	}
	/**
	* Resume at reset: a few minutes after a usage limit resets, types
	* "continue" into each agent it stopped that hasn't carried on by itself
	* (one per tick), unless the agent asks you something or works already.
	*/
	resumeHeld(view, cx) {
		if (!this.config.resume.auto || this.resuming || this.demo) return;
		const now = Date.now() / 1e3;
		const latest = this.latestByTerminal();
		for (const a of agents$2()) {
			if (!isClaude(a) || a.status === "blocked") continue;
			const hit = this.holdOf(a.address, a.status, latest, now);
			const session = latest.get(a.address)?.sessionId;
			if (!hit || !session) continue;
			const key = `${session}:${hit.resetsAt}`;
			const tries = this.resumeTries.get(key);
			if (!resumeDue(hit, now, tries)) continue;
			this.resumeTries.set(key, {
				count: (tries?.count ?? 0) + 1,
				at: now
			});
			this.resuming = true;
			const who = this.nameOf(a.address);
			this.job(view, cx, async () => {
				const asked = landingOf(this.landings.list, session) !== null;
				const text = asked ? goOnText(hit.kind) : RESUME_TEXT;
				if (await this.resume(a.address, who, hit.kind, text) && asked) await this.landings.change((l) => endLanding(l, session));
			}, () => {
				this.resuming = false;
			});
			return;
		}
	}
	/**
	* Types "continue" (or `text`) into an agent whose limit has reset, checking
	* first that it still waits at its prompt: not working, not asking you
	* something, and no menu on its screen, where Enter would pick an option.
	* Whether it did.
	*/
	async resume(terminal, who, kind, text) {
		const waits = () => {
			const agent = agents$2().find((a) => isClaude(a) && a.address === terminal);
			return agent !== void 0 && agent.status !== "working" && agent.status !== "blocked";
		};
		if (!waits()) return false;
		const screen = await exec("hc", ["read", terminal], { timeout: 1e4 }).catch(() => null);
		if (!screen || screen.code !== 0 || menuShowing(screen.stdout)) {
			const why = screen?.code === 0 ? "it shows a menu. Pick an option there yourself." : "couldn't read its screen.";
			this.say(`Didn't resume ${who}: ${why}`, true);
			return false;
		}
		if (!waits()) return false;
		const refused = await this.send(terminal, text);
		const did = text === "continue" ? `Typed ${RESUME_TEXT} into ${who}` : `Told ${who} to go on`;
		if (refused === null) this.say(`${did}: its ${limitName(kind)} limit reset.`);
		else this.say(`Couldn't resume ${who}: ${refused.why}`, true);
		return refused === null;
	}
	/** What the forecast of both limits goes by. */
	forecastInput(now) {
		return {
			now,
			limits: limitsAt(this.known, now),
			speed: {
				tokensPerPct: this.tokensPerPct,
				recentPerMin: this.recentPerMin
			},
			weeks: this.weeks.windows,
			shown: this.shownOut
		};
	}
	/** For how many seconds Cockpit has seen an agent at work, or else done or idle. */
	seenFor(a, nowMs) {
		return (nowMs - ((a.status === "working" ? this.working.get(a.address)?.since : this.turns.get(a.address)?.quietFrom) ?? nowMs)) / 1e3;
	}
	/**
	* Soft landing (see core/landing.ts), one step per tick: follows the agents
	* it asked, tells them to go on after the reset, and asks the next one at
	* work to land while a limit is about to run out.
	*/
	land(view, cx) {
		if (this.landing || this.demo) return;
		if (!this.config.landing.auto && this.landings.list.length === 0) return;
		const nowMs = Date.now();
		const now = nowMs / 1e3;
		const latest = this.latestByTerminal();
		const seats = agents$2().filter(isClaude).map((agent) => ({
			agent,
			reading: latest.get(agent.address)
		}));
		const look = (session) => {
			const agent = seats.find((s) => s.reading?.sessionId === session)?.agent;
			if (!agent) return null;
			return {
				quiet: agent.status === "done" || agent.status === "idle",
				sec: this.seenFor(agent, nowMs),
				held: this.holdOf(agent.address, agent.status, latest, now) !== null
			};
		};
		const step = (body) => {
			this.landing = true;
			this.job(view, cx, body, () => {
				this.landing = false;
				this.publish();
			});
		};
		if (followLandings(this.landings.list, look, now) !== null) {
			step(async () => {
				await this.landings.change((l) => followLandings(l, look, now));
			});
			return;
		}
		const low = this.config.landing.auto ? landBefore(this.forecastInput(now), this.config.landing.left) : null;
		for (const { agent, reading } of seats) {
			if (!reading || agent.status === "blocked") continue;
			const { address, status } = agent;
			const session = reading.sessionId;
			const asked = landingOf(this.landings.list, session);
			if (this.config.resume.auto && goOnDue(asked, now)) {
				if (this.holdOf(address, status, latest, now) !== null) continue;
				step(() => this.tellToGoOn(address, session, asked?.kind ?? null, status === "working"));
				return;
			}
			if (low === null || status !== "working" || !sharesLimit(reading, low)) continue;
			if (!askDue(this.landings.list, session, low, this.seenFor(agent, nowMs), now)) continue;
			step(() => this.askToLand(address, session, low));
			return;
		}
	}
	/** Asks an agent at work to finish its step and stop. */
	async askToLand(terminal, session, low) {
		const now = Date.now() / 1e3;
		if (!await this.landings.change((l) => claimAsk(l, session, low, now))) return;
		const who = this.nameOf(terminal);
		const text = landText(low, now, this.config.display.clock);
		const refused = await this.send(terminal, text, "working");
		if (refused !== null) {
			if (!justStopped(refused)) this.say(`Couldn't ask ${who} to land: ${refused.why}`, true);
			return;
		}
		await this.landings.change((l) => noteAsked(l, session, low, Date.now() / 1e3));
		this.say(`Asked ${who} to finish its step: the ${limitName(low.kind)} limit is nearly used up.`);
	}
	/** Tells an agent that landed, or still works by that message, that its limit has reset. */
	async tellToGoOn(terminal, session, kind, working) {
		if (!await this.landings.change((l) => claimGoOn(l, session, Date.now() / 1e3))) return;
		const who = this.nameOf(terminal);
		const text = goOnText(kind);
		if (working ? await this.send(terminal, text, "working") === null : await this.resume(terminal, who, kind, text)) await this.landings.change((l) => endLanding(l, session));
	}
	/** Opens a web page in the default browser, without waiting for it. */
	async openUrl(url) {
		if (!/^https:\/\/[^\s"'`]+$/.test(url)) return;
		await exec("sh", [
			"-c",
			"(if command -v xdg-open >/dev/null 2>&1; then xdg-open \"$1\"; else open \"$1\"; fi) >/dev/null 2>&1 &",
			"sh",
			url
		], { timeout: 1e4 }).catch(() => null);
	}
	setConfig(path, value) {
		return this.setConfigs({ [path]: value });
	}
	/** Changes several settings in one go, by their paths. */
	async setConfigs(values) {
		try {
			let next = this.config;
			for (const [path, value] of Object.entries(values)) next = withValue(next, path, value);
			this.useConfig(next);
			if ("lights.status" in values) this.lastStatusCheck = 0;
		} catch (e) {
			this.warnings = [errorText(e)];
			this.publish();
			return;
		}
		this.updateSpeed(Date.now());
		this.publish();
		await this.saveConfig();
	}
	async resetConfig() {
		if (serializeConfig(this.config) !== serializeConfig(DEFAULT_CONFIG)) await this.keepConfig();
		this.useConfig(cloneConfig(DEFAULT_CONFIG));
		this.updateSpeed(Date.now());
		this.publish();
		await this.saveConfig();
	}
	/** Copies config.json, as last read, to config.old.json; false when it couldn't. */
	async keepConfig() {
		const file = `${paths().configDir}/${OLD_CONFIG}`;
		const text = this.configText;
		if (text === null) return false;
		try {
			const old = await readTextFile(file).catch(() => null);
			if (old !== text) await writeTextFile(file, text, old);
			return true;
		} catch {
			return false;
		}
	}
	async saveConfig() {
		const p = paths();
		const flawed = this.configFlawed;
		this.configFlawed = false;
		this.warnings = [];
		if (flawed && await this.keepConfig()) this.warnings = [`Written anew with your change. The file with the mistakes is ${OLD_CONFIG}.`];
		try {
			await fs.mkdir(p.configDir, { recursive: true });
			await this.writeConfig(this.configText);
		} catch {
			try {
				await this.writeConfig(await readTextFile(p.configFile));
			} catch (e) {
				this.warnings = [`Couldn't save ${p.configFile}: ${errorText(e)}`];
			}
		}
		this.publish();
	}
	/** Writes the settings as they are now, clicks since the save began too; rejects when the file isn't `expected`. */
	async writeConfig(expected) {
		const text = serializeConfig(this.config);
		await writeTextFile(paths().configFile, text, expected);
		this.configText = text;
	}
	settingsFile() {
		return `${this.claudeDir()}/settings.json`;
	}
	/** settings.json, or the file it links to: a dotfiles symlink must stay a symlink. */
	async realSettingsFile() {
		const file = this.settingsFile();
		const r = await exec("sh", [
			"-c",
			"if [ -L \"$1\" ]; then t=$(readlink \"$1\"); case $t in /*) ;; *) t=$(dirname \"$1\")/$t ;; esac; printf %s \"$t\"; else printf %s \"$1\"; fi",
			"sh",
			file
		]).catch(() => null);
		return r && r.code === 0 && r.stdout.startsWith("/") ? r.stdout : file;
	}
	async checkConnected(cx) {
		this.lastConnectCheck = Date.now();
		const text = await readSure(this.settingsFile(), cx);
		const { connected, own } = statusLineOf(text);
		if (connected === this.connected && own === this.ownLine) return;
		this.ownLine = own;
		this.noteConnected(connected);
		this.publish();
	}
	noteConnected(now) {
		if (now && !this.connected) this.connectedAt = Date.now() / 1e3;
		this.connected = now;
	}
	tapExpr() {
		const p = paths();
		return tapPathExpr(p.home, p.tapScript);
	}
	/** Works out the change, and shows it unless it's about to be made. */
	async prepare(action, shown = true) {
		this.connect = {
			...QUIET,
			busy: true
		};
		this.publish();
		const path = await this.realSettingsFile();
		const text = await readTextFile(path).catch(() => null);
		const plan = action === "connect" ? planConnect(text, this.tapExpr()) : planDisconnect(text);
		if (!plan.ok) {
			if (plan.reason === "already") this.noteConnected(true);
			if (plan.reason === "not-connected") this.noteConnected(false);
			const quiet = plan.reason === "already" || plan.reason === "not-connected";
			this.connect = {
				...QUIET,
				message: plan.message,
				error: !quiet
			};
		} else {
			const { before, after } = plan;
			this.connect = {
				...QUIET,
				pending: {
					action,
					path,
					before,
					after
				},
				shown
			};
		}
		this.publish();
	}
	/** After a Connect or Disconnect job, even one cut short: not busy any more, and look again. */
	connectEnded() {
		if (!this.connect.busy) return;
		this.connect = {
			...this.connect,
			busy: false
		};
		this.lastConnectCheck = 0;
		this.publish();
	}
	/** Forgets the last Connect/Disconnect message, e.g. when Settings closes. */
	clearMessage() {
		if (this.connect.message === null || this.connect.busy) return;
		this.connect = {
			...this.connect,
			message: null,
			error: false
		};
	}
	cancel() {
		this.connect = QUIET;
		this.publish();
	}
	/** Applies the confirmed change: a backup first, then settings.json, only if it hasn't changed since. */
	async apply() {
		const pending = this.connect.pending;
		if (!pending) return;
		this.connect = {
			...this.connect,
			busy: true
		};
		this.publish();
		try {
			const text = await readTextFile(pending.path).catch(() => null);
			const plan = pending.action === "connect" ? planConnect(text, this.tapExpr()) : planDisconnect(text);
			if (!plan.ok) throw new Error(plan.message);
			if (text !== null) await this.backUp(pending.path, text);
			await writeTextFile(pending.path, plan.text, text);
			this.noteConnected(pending.action === "connect");
			const message = this.connected ? "Connected. Each Claude Code session reports at its next reply." : "Disconnected. Your status line is back as it was.";
			this.connect = {
				...QUIET,
				message
			};
		} catch (e) {
			this.connect = {
				...QUIET,
				message: `Nothing changed: ${errorText(e)}`,
				error: true
			};
		}
		this.publish();
	}
	/**
	* Keeps a copy of settings.json next to it before changing it. The copy is
	* private from the start (600), since settings.json can hold API keys: it's
	* created empty with a strict umask, then filled, which keeps its mode.
	*/
	async backUp(path, text) {
		const file = `${path}.cockpit-backup-${stamp()}`;
		const made = await exec("sh", [
			"-c",
			"umask 077 && : > \"$1\"",
			"sh",
			file
		]).catch(() => null);
		await writeTextFile(file, text, made?.code === 0 ? "" : null);
	}
	/** Connect or disconnect without asking: for `herdr-app do cockpit.connect`, run on the person's behalf. */
	async now(action) {
		if (this.connect.pending?.action !== action) await this.prepare(action, false);
		if (this.connect.pending) await this.apply();
	}
	/** What the engine knows, for `herdr-app do cockpit.debug`: numbers only, no transcript text. */
	diagnostics() {
		const nowSec = Date.now() / 1e3;
		const cfg = this.config;
		return {
			at: (/* @__PURE__ */ new Date()).toISOString(),
			paths: paths(),
			connected: this.connected,
			readings: [...this.readings.values()].map((r) => ({
				session: r.sessionId.slice(0, 8),
				terminal: r.terminal,
				ageSec: Math.round(nowSec - r.at),
				fiveHour: r.fiveHour,
				sevenDay: r.sevenDay,
				context: r.context.usedPct
			})),
			limits: limitsAt(this.known, nowSec),
			known: this.known,
			history: this.history.recent(nowSec, cfg.pace.windowMin * 60),
			coverageFrom: this.coverageFrom,
			transcriptsReadFrom: this.coveredFrom(),
			backfilling: this.backfill.size,
			behind: this.behind.size,
			transcripts: this.offsets.size,
			events: this.meter.size,
			speedPerMin: this.speedPerMin,
			recentPerMin: this.recentPerMin,
			tokensPerPct: this.tokensPerPct,
			usualTokensPerPct: usualCost(this.fives.windows, nowSec, (used) => countTokens(used, cfg.speed.count)),
			pricePerPct: this.pricePerPct,
			scaleMax: this.scaleMax,
			sessions: this.sessionMeters.size,
			curvePoints: this.curve?.points.length ?? 0,
			curveFromStart: this.curve?.fromStart ?? null,
			working: Object.fromEntries([...this.working].map(([k, w]) => [k, Math.round((Date.now() - w.since) / 1e3)])),
			waiting: Object.fromEntries([...this.waiting].map(([k, at]) => [k, Math.round((Date.now() - at) / 1e3)])),
			held: [...this.lastTurns].filter(([, t]) => t.limit !== null).map(([sid, t]) => ({
				session: sid.slice(0, 8),
				resetsAt: t.limit?.resetsAt,
				kind: t.limit?.kind
			})),
			resumeTries: this.resumeTries.size,
			landings: this.landings.list.map((l) => Object.assign({}, l, { session: l.session.slice(0, 8) })),
			lastPollAgoSec: Math.round((Date.now() - this.lastPoll) / 1e3),
			busy: {
				polling: this.polling,
				resuming: this.resuming,
				landing: this.landing,
				statusChecking: this.statusChecking,
				connect: this.connect.busy
			},
			status: this.config.lights.status ? {
				error: this.serviceError,
				level: this.service()?.status?.level ?? null
			} : "off",
			owner: this.owner ? `${this.owner.role} #${this.owner.serial}` : null,
			jobs: this.jobs.size,
			warnings: this.warnings
		};
	}
	async writeDiagnostics() {
		const file = `${paths().configDir}/debug.json`;
		const current = await readTextFile(file).catch(() => null);
		await fs.mkdir(paths().configDir, { recursive: true });
		await writeTextFile(file, `${JSON.stringify(this.diagnostics(), null, 2)}\n`, current);
		return file;
	}
	service() {
		if (!this.config.lights.status) return null;
		return {
			status: this.serviceRaw === null ? null : parseStatusSummary(this.serviceRaw, this.config.status.watch),
			error: this.serviceError
		};
	}
	/** Marks a change of the layout as running; false when one runs already. */
	beginSetup() {
		if (Date.now() - this.setupAt < 15e3) return false;
		this.setupAt = Date.now();
		this.setupNote = null;
		this.publish();
		return true;
	}
	/** It's done, with this outcome; null when the change closed the copy that made it. */
	endSetup(result) {
		this.setupAt = 0;
		if (result !== null) this.setupNote = {
			...result,
			at: Date.now()
		};
		this.publish();
	}
	get setupBusy() {
		return Date.now() - this.setupAt < 15e3;
	}
	/** Shows made-up agents and usage, or the real ones again. */
	toggleDemo() {
		this.demo = !this.demo;
		this.publish();
	}
	/** The settings the views follow: the sample's while it shows, but it looks and moves as you like it. */
	shownConfig() {
		if (!this.demo) return this.config;
		const c = demoConfig();
		c.speed.style = this.config.speed.style;
		c.animation = this.config.animation;
		c.display.colorBlind = this.config.display.colorBlind;
		return c;
	}
	/** The requests of the last minute, for the speed bar's moving looks. */
	requests() {
		const now = Date.now();
		return this.demo ? demoRequests(now) : this.meter.recent(now, RECENT_MS, this.config.speed.count);
	}
	/**
	* What the views show. Working it out takes a while, and a drawing has little
	* time: so this is as it was when `freshen` last did that.
	*/
	model() {
		this.made ??= this.make(this.live());
		return this.made.model;
	}
	/** Works out what to show now, unless that was just done: for any copy that's about to be drawn. */
	freshen() {
		const live = this.live();
		const { made } = this;
		if (made !== null && !this.stale && made.live.key === live.key && Date.now() - made.at < 1e3) return;
		this.made = null;
		this.made = this.make(live);
	}
	/** Has Herdr told something else since then: has an agent come, gone, or begun to work? */
	get outdated() {
		return this.made !== null && this.made.live.key !== this.live().key;
	}
	make(live) {
		this.stale = false;
		const now = Date.now() / 1e3;
		return {
			model: this.demo ? buildModel(demoInput(now)) : this.modelAt(now, live),
			live,
			at: Date.now()
		};
	}
	/** What Herdr tells about Claude Code's agents, as far as the views show it. */
	live() {
		const list = this.demo ? [] : agents$2().filter(isClaude).map((a) => ({
			address: a.address,
			pane: a.pane,
			status: a.status,
			name: agentName({
				address: a.address,
				paneName: a.pane_name,
				tabName: a.tab_name,
				tabIndex: a.tab_index,
				title: a.title,
				programName: a.program.name,
				programKey: a.program.key
			}),
			space: a.space_name,
			focused: a.focused
		}));
		const terminal = focused()?.terminal ?? null;
		return {
			agents: list,
			terminal,
			key: JSON.stringify([
				this.demo,
				list,
				terminal
			])
		};
	}
	modelAt(now, live) {
		const nowMs = Date.now();
		const latest = this.latestByTerminal();
		const share = this.windowShare(now, nowMs);
		const list = live.agents.map((a) => ({
			...a,
			activity: {
				...this.activityFor(a.address, a.status, latest.get(a.address) ?? null, nowMs),
				windowTokens: share?.of(a.address) ?? null
			},
			hold: this.holdOf(a.address, a.status, latest, now),
			landing: this.landingAt(a.address, latest, now),
			action: this.actionOf(a.address, a.status, latest),
			ask: askedFor(this.lastCalls.get(latest.get(a.address)?.sessionId ?? ""))
		}));
		const known = this.forecastInput(now);
		const model = buildModel({
			...known,
			config: this.config,
			readings: [...this.readings.values()],
			speed: {
				...known.speed,
				pricePerPct: this.pricePerPct,
				perMin: this.speedPerMin,
				scaleMax: this.scaleMax,
				moves: nowMs - this.lastStir < STILL_AFTER_MS
			},
			curve: this.curve,
			windowTokens: share?.total ?? null,
			service: this.service(),
			usual: this.usual,
			daily: this.daily.history ?? emptyHistory(now),
			agents: list,
			focusedTerminal: live.terminal,
			connected: this.connected,
			connectedAt: this.connectedAt,
			catalog: this.catalog
		});
		for (const f of [model.fiveHour, model.sevenDay]) if (f) this.shownOut[f.id] = f.forecast?.dryAt ?? null;
		return model;
	}
};
const hub = new Hub();

// src/core/place.ts
/** The column at the side, logical px: how far its edge can be dragged, and as wide as a window at first. */
const SIDE = {
	min: 368,
	max: 640,
	first: 460
};
/** On a small screen it starts narrower: the terminals need the room more. */
const SIDE_SHARE = .28;
/** How wide the column at the side opens the first time, in a Herdr window this wide. */
function sideWidth(windowWidth) {
	return Math.round(Math.max(SIDE.min, Math.min(SIDE.first, windowWidth * SIDE_SHARE)));
}
/** A `Corner` from a window's props, or null. */
function cornerFrom(v) {
	if (typeof v !== "object" || v === null) return null;
	const { x, y } = v;
	return typeof x === "number" && typeof y === "number" ? {
		x,
		y
	} : null;
}
/**
* Where a panel of this size (logical px) puts its top left corner in a Herdr
* window of `room` (window px): in the bottom right corner, less the margins,
* or with its bottom edge where it was dragged to. Its top never leaves the window.
*/
function windowCorner(size, room, zoom, margins, spot) {
	const height = size.height * zoom;
	if (spot !== null) return {
		x: spot.x,
		y: Math.max(0, Math.round(spot.bottom - height))
	};
	return {
		x: Math.max(margins.top, Math.round(room.width - (size.width + margins.right) * zoom)),
		y: Math.max(margins.top, Math.round(room.height - margins.bottom * zoom - height))
	};
}
/** The least the panel is drawn at, however low Herdr's window is. */
const LEAST$1 = 160;
/** Herdr cuts off a dialog, its frame included, at this much of the window's height. */
const DIALOG_SHARE = .85;
/** The tallest the panel can be between the margins above and below it, logical px. */
function roomFor(windowHeight, zoom, margins) {
	return Math.max(LEAST$1, Math.floor(windowHeight / zoom - margins.bottom - margins.top));
}
/** The tallest it can be in a dialog, inside a frame of `frame` on each side, logical px. */
function dialogRoom(windowHeight, zoom, frame) {
	return Math.max(LEAST$1, Math.floor(windowHeight * DIALOG_SHARE / zoom - 2 * frame));
}

// src/core/setup.ts
/** The strip's width in the status bar, and the height of a bar of its own. */
const STRIP_PX = 580;
const BAR_PX = 30;
/** The id of the column Cockpit wraps a layout in to give it a bottom bar. */
const WRAP_ID = "cockpit-root";
/** The id of the row it wraps the terminals in when they have none, for its column beside them. */
const BESIDE_ID = "cockpit-beside";
/** What a node is made of; anything else on the top node is the layout's look. */
const NODE_KEYS = /* @__PURE__ */ new Set([
	"id",
	"type",
	"size",
	"children",
	"content",
	"resizable"
]);
/** How much room a node takes in the row or column it's in. */
const ROOM_KEYS = /* @__PURE__ */ new Set([
	"size",
	"min",
	"max",
	"hidden"
]);
function isNode(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function kids(n) {
	return Array.isArray(n.children) ? n.children.filter(isNode) : [];
}
function contentOf(n) {
	return isNode(n.content) ? n.content : null;
}
function copy(v) {
	return JSON.parse(JSON.stringify(v));
}
/** Is this block Cockpit's (the mod in `mod`), in this role? */
function hasRole(n, mod, role) {
	const c = contentOf(n);
	const props = c && isNode(c.props) ? c.props : null;
	return n.type === "block" && c?.mod === mod && props?.role === role;
}
/** The first node that `is` what's looked for, and the one it's in. */
function find(n, is, parent = null) {
	if (is(n, parent)) return {
		node: n,
		parent
	};
	for (const k of kids(n)) {
		const found = find(k, is, n);
		if (found) return found;
	}
	return null;
}
function hasStrip(tree, mod) {
	return isNode(tree) && find(tree, (n) => hasRole(n, mod, "strip")) !== null;
}
/** Cockpit's column at the side: null when the layout has none. */
function findSide(tree, mod) {
	const side = isNode(tree) ? find(tree, (n) => hasRole(n, mod, "side")) : null;
	if (typeof side?.node.id !== "string") return null;
	return {
		id: side.node.id,
		hidden: side.node.hidden === true
	};
}
function ids(n, out = /* @__PURE__ */ new Set()) {
	if (typeof n.id === "string") out.add(n.id);
	for (const k of kids(n)) ids(k, out);
	return out;
}
function freeId(base, taken) {
	let id = base;
	for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
	taken.add(id);
	return id;
}
function strip(mod, id, px) {
	return {
		id,
		type: "block",
		size: { px },
		content: {
			mod,
			props: { role: "strip" }
		}
	};
}
function isHerdrStatus(n) {
	return contentOf(n)?.mod === "workspace-status";
}
/** `n` in a new row or column that takes over the keys `up` says, with `added` after it. */
function wrap(n, outer, added, up) {
	const over = {};
	const inner = {};
	for (const [k, v] of Object.entries(n)) (up(k) ? over : inner)[k] = v;
	return {
		...over,
		...outer,
		children: [inner, added]
	};
}
/** Is this a row or column that `wrap` made? */
function isWrap(n) {
	return [WRAP_ID, BESIDE_ID].some((id) => n.id === id || String(n.id).startsWith(`${id}-`));
}
/** The tree without the blocks that are `gone`, and without what Cockpit made to hold them. */
function without(n, gone) {
	if (!Array.isArray(n.children)) return n;
	const before = kids(n);
	const left = before.filter((k) => !gone(k)).map((k) => without(k, gone));
	n.children = left;
	const only = left[0];
	if (only === void 0 || left.length !== 1 || before.length === 1) return n;
	if (n.type === "row" && isHerdrStatus(only)) {
		const { id: _inner, size: _none, ...block } = only;
		return {
			...block,
			id: n.id,
			...n.size === void 0 ? {} : { size: n.size }
		};
	}
	if (!isWrap(n)) return n;
	const { id: _id, type: _type, children: _children, ...over } = n;
	return {
		...over,
		...only
	};
}
/** The layout with Cockpit's strip in its status bar; null when it's there already. */
function addStrip(tree, mod) {
	if (!isNode(tree) || hasStrip(tree, mod)) return null;
	const root = copy(tree);
	const taken = ids(root);
	const found = find(root, (n) => n.id === "status" || n.type === "block" && isHerdrStatus(n));
	if (found?.node.type === "row") {
		found.node.children = [...kids(found.node), strip(mod, freeId("cockpit", taken), 580)];
		return {
			tree: root,
			where: "status"
		};
	}
	if (found?.node.type === "block" && found.parent) {
		const { size, id, ...rest } = found.node;
		const row = {
			id: id ?? "status",
			type: "row",
			size: size ?? { px: 30 },
			resizable: false,
			children: [{
				...rest,
				id: freeId("status-herdr", taken)
			}, strip(mod, freeId("cockpit", taken), 580)]
		};
		found.parent.children = kids(found.parent).map((k) => k === found.node ? row : k);
		return {
			tree: root,
			where: "status"
		};
	}
	const bar = strip(mod, freeId("cockpit", taken), 30);
	if (root.type === "column") {
		root.children = [...kids(root), bar];
		return {
			tree: root,
			where: "bottom"
		};
	}
	return {
		tree: wrap(root, {
			id: freeId(WRAP_ID, taken),
			type: "column"
		}, bar, (k) => !NODE_KEYS.has(k)),
		where: "bottom"
	};
}
/** The layout without Cockpit's strip, put back as it was; null when it isn't there. */
function removeStrip(tree, mod) {
	if (!isNode(tree) || !hasStrip(tree, mod)) return null;
	return without(copy(tree), (n) => hasRole(n, mod, "strip"));
}
/** The layout with Cockpit's column at the side, open and this wide; null when it's there already. */
function addSide(tree, mod, width) {
	if (!isNode(tree) || findSide(tree, mod)) return null;
	const root = copy(tree);
	const taken = ids(root);
	const side = {
		id: freeId("cockpit-side", taken),
		type: "block",
		size: { px: width },
		min: SIDE.min,
		max: SIDE.max,
		content: {
			mod,
			props: { role: "side" }
		}
	};
	const { node, parent } = find(root, (n, up) => n.id === "panel" && up?.type === "row") ?? find(root, (n) => contentOf(n)?.tab !== void 0) ?? {
		node: root,
		parent: null
	};
	if (parent?.type === "row") {
		parent.children = kids(parent).flatMap((k) => k === node ? [k, side] : [k]);
		return root;
	}
	const outer = {
		id: freeId(BESIDE_ID, taken),
		type: "row"
	};
	if (parent === null) return wrap(root, outer, side, (k) => !NODE_KEYS.has(k));
	const row = wrap(node, outer, side, (k) => ROOM_KEYS.has(k));
	parent.children = kids(parent).map((k) => k === node ? row : k);
	return root;
}
/** The layout without Cockpit's column at the side, put back as it was; null when it isn't there. */
function removeSide(tree, mod) {
	if (!isNode(tree) || !findSide(tree, mod)) return null;
	return without(copy(tree), (n) => hasRole(n, mod, "side"));
}
/**
* The name for a copy of a layout with Cockpit in it ("main-cockpit"), made
* safe for a file name in the layouts folder and not in use yet.
*/
function copyNameFor(layout, taken) {
	return freeLayoutName(`${layout.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "") || "main"}-cockpit`, taken);
}
/** A layout name not in use yet: "main-cockpit", then "main-cockpit-2"… */
function freeLayoutName(base, taken) {
	let name = base;
	for (let i = 2; taken.includes(name); i++) name = `${base}-${i}`;
	return name;
}

// src/host/setup.ts
/** Herdr's own layouts: replaced at every start, so Cockpit goes into a copy of them. */
const SHIPPED = /* @__PURE__ */ new Set([
	"main",
	"terminals",
	"win98"
]);
/** The name of the layout showing now. */
function shownLayout() {
	const name = shared("layout");
	return typeof name === "string" ? name : "";
}
function inStatusBar(mod) {
	return hasStrip(layout(), mod);
}
/** Cockpit's column at the side, in the layout showing now; null when that has none. */
function sideColumn(mod) {
	return findSide(layout(), mod);
}
/** Waits for something to be so, 3 s at most; false when it isn't by then. */
async function until(cx, test, ms = 3e3) {
	for (let waited = 0; waited < ms; waited += 150) {
		if (test()) return true;
		await cx.sleep(150);
	}
	return test();
}
const fileOf$1 = (name) => `${paths().layoutsDir}/${name}.json`;
const why = (e) => e instanceof Error ? e.message : String(e);
/** Is this layout one of Herdr's own? A newer Herdr may have more: it keeps a list of what it installed. */
async function isShipped(name) {
	if (SHIPPED.has(name)) return true;
	return (await readTextFile(`${appHome()}/installed.json`).catch(() => null))?.includes(`"layout:${name}"`) === true;
}
/**
* Changes the person's own layout, the one showing now, in its file: Herdr
* shows that at once, and windows stay open. `done` tells whether it did; if
* not, the file is put back. Null when it worked, else what went wrong.
* (`layout.set` can't do this: it takes 16 levels, and Herdr's main layout
* has more with a bar along the bottom.)
*/
async function rewrite(change, mod, done, cx) {
	const file = fileOf$1(shownLayout());
	try {
		const before = await readTextFile(file);
		const tree = change(JSON.parse(before ?? "null"), mod);
		if (tree === null) return `There's nothing to change in ${file}.`;
		const after = JSON.stringify(tree, null, 2) + (before?.endsWith("\n") ? "\n" : "");
		await writeTextFile(file, after, before);
		if (await until(cx, done)) return null;
		await writeTextFile(file, before ?? "", after);
		return "Herdr didn't take the change to your layout.";
	} catch (e) {
		return `Couldn't change ${file}: ${why(e)}`;
	}
}
/**
* Puts Cockpit into the layout showing now. A layout of Herdr's gets a copy
* ("main-cockpit"), written as a file and switched to as the very last step:
* a switch ends the old layout's copies and closes their windows, so nothing
* may follow it. (The palette's dialog stays.)
*/
async function put(change, mod, there, text, cx) {
	const name = shownLayout() || "main";
	if (!await isShipped(name)) {
		const problem = await rewrite(change, mod, there, cx);
		return problem === null ? {
			ok: true,
			text: `${text}.`
		} : {
			ok: false,
			text: problem
		};
	}
	const tree = change(layout(), mod);
	if (!tree) return {
		ok: false,
		text: "Herdr didn't say which layout is showing."
	};
	const copy = copyNameFor(name, layouts());
	const file = fileOf$1(copy);
	try {
		if (await readTextFile(file).catch(() => null) !== null) throw new Error(`${copy}.json exists already`);
		await writeTextFile(file, `${JSON.stringify(tree, null, 2)}\n`, null);
	} catch (e) {
		return {
			ok: false,
			text: `Couldn't write ${file}: ${why(e)}`
		};
	}
	await until(cx, () => layouts().includes(copy));
	run("layout.switch", { name: copy });
	return {
		ok: true,
		text: `${text}, in a copy of "${name}" called "${copy}". "${name}" stays as it was.`
	};
}
/** Takes Cockpit, or a part of it, out of the layout showing now, and puts that back as it was. */
async function take(change, mod, gone, text, cx) {
	const problem = await rewrite(change, mod, gone, cx);
	return problem === null ? {
		ok: true,
		text
	} : {
		ok: false,
		text: problem
	};
}
/** Adds the strip to the layout showing now, and the column at the side when that gets a `width`. */
async function addToStatusBar(mod, cx, width) {
	if (inStatusBar(mod)) return {
		ok: true,
		text: "Cockpit is in your status bar already."
	};
	const where = addStrip(layout(), mod)?.where === "bottom" ? "in a bar of its own along the bottom" : "at the right end of your status bar";
	const change = (tree) => {
		const placed = addStrip(tree, mod)?.tree ?? null;
		return width === null ? placed : addSide(placed ?? tree, mod, width) ?? placed;
	};
	const there = () => inStatusBar(mod) && (width === null || sideColumn(mod) !== null);
	return put(change, mod, there, `Cockpit is ${where}${width === null ? "" : ", and opens at the side"}`, cx);
}
/** Takes the strip out of the layout showing now, putting its status bar back as it was. */
async function removeFromStatusBar(mod, cx) {
	const gone = () => !inStatusBar(mod);
	if (gone()) return {
		ok: true,
		text: "Cockpit isn't in this layout's status bar."
	};
	return take(removeStrip, mod, gone, "Cockpit is out of the status bar. The panel still opens from the palette.", cx);
}
/** Shows the column at the side; a layout that has none gets one, this wide. */
async function openAtSide(mod, cx, width) {
	const there = () => sideColumn(mod) !== null;
	const text = "Cockpit opens at the side now";
	const result = there() ? {
		ok: true,
		text: `${text}.`
	} : await put((tree) => addSide(tree, mod, width), mod, there, text, cx);
	const column = sideColumn(mod);
	if (column?.hidden) run("layout.show", { id: column.id });
	return result;
}
/** Takes the column out of the layout showing now, for a panel that opens in a window. */
async function openInWindow(mod, cx) {
	const gone = () => sideColumn(mod) === null;
	const text = "Cockpit opens in a window now.";
	return gone() ? {
		ok: true,
		text
	} : take(removeSide, mod, gone, text, cx);
}
/** Takes all of Cockpit out of the layout showing now, in one go: its copies in there end with it. */
async function removeFromLayout(mod, cx) {
	const gone = () => !inStatusBar(mod) && sideColumn(mod) === null;
	if (gone()) return {
		ok: true,
		text: "Cockpit isn't in this layout."
	};
	const change = (tree) => {
		const bare = removeStrip(tree, mod);
		return removeSide(bare ?? tree, mod) ?? bare;
	};
	return take(change, mod, gone, "Cockpit is out of the layout. The panel still opens from the palette.", cx);
}

// src/core/copies.ts
/** Another copy has ticked this often since it last did: it has stopped. */
const SILENT_TICKS = 3;
var Copies = class {
	/** For each copy, how often each other one has ticked since it last did. */
	silent = /* @__PURE__ */ new Map();
	/**
	* `copy` is running, as it says every second. Returns the copies that have
	* stopped, once each. Counted in ticks, not in time: after the computer
	* slept, or while Herdr was busy, they're all late together.
	*/
	tick(copy) {
		this.silent.set(copy, /* @__PURE__ */ new Map());
		const gone = [];
		for (const [other, since] of this.silent) {
			if (other === copy) continue;
			const ticks = (since.get(copy) ?? 0) + 1;
			since.set(copy, ticks);
			if (ticks >= SILENT_TICKS) gone.push(other);
		}
		for (const other of gone) this.silent.delete(other);
		return gone;
	}
	/** `copy` has closed. */
	leave(copy) {
		this.silent.delete(copy);
	}
};

// src/core/net.ts
const NO_CONNECTION = {
	device: null,
	kind: null,
	ssid: null,
	signal: null,
	band: null,
	rateMbps: null,
	ipv4: null,
	ipv6: null,
	gateway: null,
	dns: [],
	vpn: null,
	metered: null
};
/** Cloudflare's trace over IPv4 and IPv6: one tiny HTTPS request each, by address (no name lookup). */
const TRACE_URL = "https://1.1.1.1/cdn-cgi/trace";
const TRACE6_URL = "https://[2606:4700:4700::1111]/cdn-cgi/trace";
/** Answers 204 over plain HTTP; a sign-in page answers anything else. */
const PORTAL_URL = "http://cp.cloudflare.com/";
/** The name looked up to check DNS. */
const DNS_NAME = "cloudflare.com";
/** Pinged for the internet line of the ping chart. */
const PING_HOST = "1.1.1.1";
/**
* Prints everything Linux knows about the connection, in sections ("@@name").
* `ip route get` is a lookup in the routing table: it sends nothing. In
* English, as nmcli's manual asks of scripts, but with every letter a Wi-Fi
* network's name may have.
*/
const LINUX_SCRIPT = `
export LC_ALL=C.UTF-8 LANGUAGE=
r4=$(ip -j route get 1.1.1.1 2>/dev/null)
dev=$(printf %s "$r4" | sed -n 's/.*"dev":"\\([^"]*\\)".*/\\1/p')
echo "@@route4"; printf '%s\\n' "$r4"
echo "@@route6"; ip -j -6 route get 2606:4700:4700::1111 2>/dev/null
echo "@@addr"; ip -j addr show 2>/dev/null
echo "@@devices"; nmcli -t -f DEVICE,TYPE,STATE,CONNECTION device 2>/dev/null
if [ -n "$dev" ]; then
  echo "@@show"; nmcli -t -f GENERAL.TYPE,GENERAL.METERED,IP4.DNS,IP6.DNS device show "$dev" 2>/dev/null
  if [ -d "/sys/class/net/$dev/wireless" ]; then
    echo "@@wireless"
    echo "@@wifi"; nmcli -t -f ACTIVE,SSID,SIGNAL,FREQ,RATE device wifi list ifname "$dev" --rescan no 2>/dev/null
    echo "@@iw"; iw dev "$dev" link 2>/dev/null
  fi
  echo "@@speed"; cat "/sys/class/net/$dev/speed" 2>/dev/null
  echo "@@resolved"; resolvectl dns "$dev" 2>/dev/null
fi
echo "@@resolv"; cat /etc/resolv.conf 2>/dev/null
`;
/** The same for macOS. */
const MAC_SCRIPT = `
r4=$(route -n get 1.1.1.1 2>/dev/null)
dev=$(printf '%s\\n' "$r4" | awk '/interface:/{print $2; exit}')
echo "@@route4"; printf '%s\\n' "$r4"
echo "@@route6"; route -n get -inet6 2606:4700:4700::1111 2>/dev/null
echo "@@ifconfig"; ifconfig 2>/dev/null
echo "@@ports"; networksetup -listallhardwareports 2>/dev/null
if [ -n "$dev" ]; then
  echo "@@airport"; networksetup -getairportnetwork "$dev" 2>/dev/null
  echo "@@summary"; ipconfig getsummary "$dev" 2>/dev/null | grep -E '^ *SSID *:'
fi
echo "@@dns"; scutil --dns 2>/dev/null | sed -n '1,/^resolver #2/p'
`;
function isObj$2(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
function str$1(v) {
	return typeof v === "string" && v !== "" ? v : null;
}
/** A script's output split at its "@@name" lines. */
function splitSections(text) {
	const out = /* @__PURE__ */ new Map();
	let name = null;
	let lines = [];
	const flush = () => {
		if (name !== null) out.set(name, lines.join("\n").trim());
	};
	for (const line of text.split("\n")) {
		const m = /^@@([a-z0-9]+)\s*$/.exec(line);
		if (m?.[1]) {
			flush();
			name = m[1];
			lines = [];
		} else lines.push(line);
	}
	flush();
	return out;
}
function json(text) {
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}
/** nmcli's terse fields: split at colons, `\:` being a colon inside a value. */
function nmcliFields(line) {
	const out = [];
	let cur = "";
	for (let i = 0; i < line.length; i++) {
		const c = line[i];
		if (c === "\\" && i + 1 < line.length) {
			cur += line[i + 1];
			i++;
		} else if (c === ":") {
			out.push(cur);
			cur = "";
		} else cur += c;
	}
	out.push(cur);
	return out;
}
const VPN_NAMES = [
	[/^tailscale/, "Tailscale"],
	[/^nordlynx/, "NordVPN"],
	[/^(mullvad|wg-mullvad)/, "Mullvad"],
	[/^proton/, "Proton VPN"],
	[/^zt/, "ZeroTier"],
	[/^wg/, "WireGuard"],
	[/^(tun|tap)/, "VPN"],
	[/^(ppp|ipsec)/, "VPN"]
];
function isVpnName(dev) {
	return VPN_NAMES.some(([re]) => re.test(dev));
}
/** "tailscale0" → "Tailscale", "wg0" → "WireGuard (wg0)", "tun0" → "VPN (tun0)". */
function vpnName(dev) {
	const known = VPN_NAMES.find(([re]) => re.test(dev))?.[1];
	if (!known) return dev;
	return known === "WireGuard" || known === "VPN" ? `${known} (${dev})` : known;
}
/** The kind of link from an interface's name, when nothing better says. */
function kindFromName(dev) {
	if (isVpnName(dev)) return "vpn";
	if (/^(wl|wlan|wifi|ath|ra)/.test(dev)) return "wifi";
	if (/^(ww|wwan|rmnet|usb)/.test(dev)) return "cellular";
	if (/^(en|eth|em|eno|enp|ens)/.test(dev)) return "ethernet";
	return "other";
}
/** Wi-Fi band from a frequency in MHz. */
function band$1(mhz) {
	if (mhz === null || !Number.isFinite(mhz) || mhz <= 0) return null;
	if (mhz < 3e3) return "2.4 GHz";
	if (mhz < 5925) return "5 GHz";
	return "6 GHz";
}
function num$1(v) {
	if (v == null) return null;
	const n = Number.parseFloat(v);
	return Number.isFinite(n) ? n : null;
}
/** An `ip -j route get` answer: the device, router and source address used. */
function linuxRoute(text) {
	const v = json(text);
	const r = Array.isArray(v) && isObj$2(v[0]) ? v[0] : null;
	return {
		dev: r ? str$1(r.dev) : null,
		gateway: r ? str$1(r.gateway) : null,
		src: r ? str$1(r.prefsrc) : null
	};
}
/** Connection facts from LINUX_SCRIPT's output. */
function parseLinux(text) {
	const s = splitSections(text);
	const r4 = linuxRoute(s.get("route4"));
	const r6 = linuxRoute(s.get("route6"));
	const dev = r4.dev ?? r6.dev;
	if (dev === null) return { ...NO_CONNECTION };
	const addrs = json(s.get("addr"));
	const upVpn = [];
	const connected = /* @__PURE__ */ new Set();
	let ipv6 = r6.src;
	if (Array.isArray(addrs)) for (const i of addrs) {
		if (!isObj$2(i)) continue;
		const name = str$1(i.ifname);
		const flags = Array.isArray(i.flags) ? i.flags : [];
		const reachable = (Array.isArray(i.addr_info) ? i.addr_info : []).some((a) => isObj$2(a) && a.scope === "global");
		if (name && flags.includes("UP") && reachable) connected.add(name);
		if (name && connected.has(name) && (i.link_type === "none" || isVpnName(name))) upVpn.push(name);
		if (name === dev && ipv6 === null && Array.isArray(i.addr_info)) {
			const global = i.addr_info.find((a) => isObj$2(a) && a.family === "inet6" && a.scope === "global" && a.temporary !== true);
			if (isObj$2(global)) ipv6 = str$1(global.local);
		}
	}
	let kind = null;
	const nmTypes = /* @__PURE__ */ new Map();
	for (const line of (s.get("devices") ?? "").split("\n")) {
		const [d, type, state] = nmcliFields(line);
		if (d && type) nmTypes.set(d, type);
		if (d && type && state?.startsWith("connected") && /^(tun|wireguard|vpn|ip-tunnel)$/.test(type) && connected.has(d) && !upVpn.includes(d)) upVpn.push(d);
	}
	const nm = nmTypes.get(dev);
	if (nm === "wifi") kind = "wifi";
	else if (nm === "ethernet") kind = "ethernet";
	else if (nm === "gsm" || nm === "cdma" || nm === "modem") kind = "cellular";
	else if (nm && /^(tun|wireguard|vpn|ip-tunnel)$/.test(nm)) kind = "vpn";
	if (s.has("wireless")) kind = "wifi";
	kind ??= kindFromName(dev);
	let ssid = null;
	let signal = null;
	let mhz = null;
	let rate = null;
	const active = kind === "wifi" ? (s.get("wifi") ?? "").split("\n").map(nmcliFields).find((f) => f[0] === "yes") : void 0;
	if (active) {
		ssid = str$1(active[1]);
		signal = num$1(active[2]);
		mhz = num$1(active[3]);
		rate = num$1(active[4]);
	} else if (kind === "wifi" && s.get("iw")) {
		const iw = s.get("iw") ?? "";
		ssid = str$1(/^\s*SSID:\s*(.+)$/m.exec(iw)?.[1]?.trim());
		mhz = num$1(/^\s*freq:\s*([\d.]+)/m.exec(iw)?.[1]);
		const dbm = num$1(/^\s*signal:\s*(-?\d+)/m.exec(iw)?.[1]);
		signal = dbm === null ? null : Math.max(0, Math.min(100, 2 * (dbm + 100)));
		rate = num$1(/^\s*tx bitrate:\s*([\d.]+)/m.exec(iw)?.[1]);
	}
	if (kind !== "wifi") {
		const speed = num$1(s.get("speed"));
		rate = speed !== null && speed > 0 ? speed : null;
	}
	const show = s.get("show") ?? "";
	let dns = [...show.matchAll(/^IP[46]\.DNS\[\d+\]:(.+)$/gm)].map((m) => (m[1] ?? "").trim());
	if (dns.length === 0) dns = (/^Link \d+ \([^)]*\):\s*(.*)$/m.exec(s.get("resolved") ?? "")?.[1] ?? "").split(/\s+/).filter((x) => x !== "");
	if (dns.length === 0) dns = [...(s.get("resolv") ?? "").matchAll(/^nameserver\s+(\S+)/gm)].map((m) => m[1] ?? "");
	const meteredWord = /^GENERAL\.METERED:(\w+)/m.exec(show)?.[1];
	const metered = meteredWord === "yes" ? true : meteredWord === "no" ? false : null;
	const vpnDev = kind === "vpn" ? dev : upVpn[0] ?? null;
	return {
		device: dev,
		kind,
		ssid,
		signal,
		band: band$1(mhz),
		rateMbps: rate,
		ipv4: r4.src,
		ipv6,
		gateway: r4.gateway ?? r6.gateway,
		dns: dns.filter((d) => d !== "").slice(0, 3),
		vpn: vpnDev ? {
			name: vpnName(vpnDev),
			carries: vpnDev === dev
		} : null,
		metered
	};
}
/** `route -n get` on macOS: "  interface: en0", "    gateway: 192.168.1.1". */
function macRoute(text) {
	const t = text ?? "";
	return {
		dev: str$1(/^\s*interface:\s*(\S+)/m.exec(t)?.[1]),
		gateway: str$1(/^\s*gateway:\s*(\S+)/m.exec(t)?.[1])
	};
}
/** One interface's block of `ifconfig`. */
function ifconfigBlock(text, dev) {
	const lines = text.split("\n");
	const start = lines.findIndex((l) => l.startsWith(`${dev}:`));
	if (start < 0) return "";
	const end = lines.findIndex((l, i) => i > start && /^\S/.test(l));
	return lines.slice(start, end < 0 ? void 0 : end).join("\n");
}
/** Connection facts from MAC_SCRIPT's output. */
function parseMac(text) {
	const s = splitSections(text);
	const r4 = macRoute(s.get("route4"));
	const r6 = macRoute(s.get("route6"));
	const dev = r4.dev ?? r6.dev;
	if (dev === null) return { ...NO_CONNECTION };
	const block = ifconfigBlock(s.get("ifconfig") ?? "", dev);
	const ipv4 = str$1(/^\s*inet (\d+\.\d+\.\d+\.\d+)/m.exec(block)?.[1]);
	const ipv6 = block.split("\n").map((l) => /^\s*inet6 ([0-9a-f:]+)(?:%\S+)?\s.*$/i.exec(l)).filter((m) => m !== null).find((m) => !/^fe80:/i.test(m[1] ?? "") && !/\btemporary\b/.test(m[0]))?.[1] ?? null;
	let port = null;
	const ports = (s.get("ports") ?? "").split(/\n\s*\n/);
	for (const p of ports) if (new RegExp(`^Device:\\s*${dev}\\s*$`, "m").test(p)) port = str$1(/^Hardware Port:\s*(.+)$/m.exec(p)?.[1]?.trim());
	let kind;
	if (isVpnName(dev) || dev.startsWith("utun")) kind = "vpn";
	else if (port && /wi-?fi|airport/i.test(port)) kind = "wifi";
	else if (port && /iphone|ipad|modem|cellular/i.test(port)) kind = "cellular";
	else if (port && /ethernet|lan|thunderbolt/i.test(port)) kind = "ethernet";
	else kind = kindFromName(dev);
	let ssid = null;
	if (kind === "wifi") {
		ssid = str$1(/Current Wi-Fi Network:\s*(.+)$/m.exec(s.get("airport") ?? "")?.[1]?.trim());
		const fromSummary = str$1(/^\s*SSID\s*:\s*(.+)$/m.exec(s.get("summary") ?? "")?.[1]?.trim());
		if (ssid === null && fromSummary !== null && !/redacted/i.test(fromSummary)) ssid = fromSummary;
	}
	const media = /^\s*media:.*\((\d+)(G|M)base/m.exec(block);
	const rate = media ? Number(media[1]) * (media[2] === "G" ? 1e3 : 1) : null;
	const dns = [...(s.get("dns") ?? "").matchAll(/^\s*nameserver\[\d+\]\s*:\s*(\S+)/gm)].map((m) => m[1] ?? "");
	return {
		device: dev,
		kind,
		ssid,
		signal: null,
		band: null,
		rateMbps: kind === "ethernet" ? rate : null,
		ipv4,
		ipv6,
		gateway: r4.gateway ?? r6.gateway,
		dns: dns.filter((d) => d !== "").slice(0, 3),
		vpn: kind === "vpn" ? {
			name: vpnName(dev),
			carries: true
		} : null,
		metered: null
	};
}
/** Cloudflare's trace: `ip=…`, `loc=…`, `warp=on|off` lines. Null without an address. */
function parseTrace(text) {
	const field = (k) => new RegExp(`^${k}=(.*)$`, "m").exec(text)?.[1]?.trim() ?? null;
	const ip = field("ip");
	if (!ip || !/^[0-9a-f.:]+$/i.test(ip)) return null;
	const loc = field("loc");
	return {
		ip,
		loc: loc && /^[A-Z]{2}$/.test(loc) ? loc : null,
		warp: /^(on|plus)$/.test(field("warp") ?? "")
	};
}
/** A ping's round trip in ms, or null when it got no answer. */
function parsePing(text) {
	const m = /time[=<]\s*([\d.]+)\s*ms/.exec(text);
	return m?.[1] ? Number.parseFloat(m[1]) : null;
}
/**
* Whether this system won't let Cockpit ping: there's no ping, or it isn't
* allowed. Without a way to the host it fails too, but that's a lost ping.
*/
function pingRefused(code, stderr, mac) {
	if (/permission denied|not permitted|privilege/i.test(stderr)) return true;
	if (code === 0 || code === (mac ? 2 : 1)) return false;
	return !/unreachable|no route|is down|assign requested address/i.test(stderr);
}
/** The curl `-w` line the probes end with: "@@ <code> <connect> <tls> <total>", seconds. */
function parseProbe(text) {
	const at = text.lastIndexOf("\n@@ ");
	const tail = at < 0 ? text.startsWith("@@ ") ? text : null : text.slice(at + 1);
	if (tail === null) return null;
	const [, code, connect, , total] = tail.trim().split(/\s+/);
	const c = Number(code);
	if (!Number.isFinite(c)) return null;
	return {
		code: c,
		connect: Number(connect) || 0,
		total: Number(total) || 0,
		body: at < 0 ? "" : text.slice(0, at)
	};
}
function formatMs(ms) {
	return ms < 1 ? "<1 ms" : `${Math.round(ms)} ms`;
}
/** What the steps add up to. */
function verdict(c) {
	if (c === null) return {
		level: "idle",
		text: "Checking…",
		detail: "Looking at the connection."
	};
	if (!c.link) return {
		level: "crit",
		text: "Offline · no network",
		detail: "This computer has no network connection with a way to the internet."
	};
	if (c.internet) {
		if (c.dns === false) return {
			level: "warn",
			text: "Online, but DNS isn't answering",
			detail: "The internet answers by address, but names don't resolve: most apps can't reach anything."
		};
		return {
			level: "ok",
			text: c.internetMs === null ? "Online" : `Online · ${formatMs(c.internetMs)} to the internet`,
			detail: "The internet answers."
		};
	}
	if (c.portal) return {
		level: "warn",
		text: "A sign-in page is in the way",
		detail: "This network wants you to sign in first (hotel or café Wi-Fi, say): open any web page to do it."
	};
	return {
		level: "crit",
		text: "No internet",
		detail: c.routerOk === true ? "Your router answers, but the internet doesn't: the problem is past it (your provider, say)." : "Neither your router nor the internet answers: check the cable or Wi-Fi."
	};
}
/** Shown instead of an address you'd rather not show. */
const MASK = "•••••••••";
/** "312 Mbps", "4.7 Mbps", "1.24 Gbps". */
function formatMbps(mbps) {
	if (mbps >= 1e3) return `${(mbps / 1e3).toFixed(2)} Gbps`;
	if (mbps >= 100) return `${Math.round(mbps)} Mbps`;
	if (mbps >= 10) return `${mbps.toFixed(1).replace(/\.0$/, "")} Mbps`;
	return `${mbps.toFixed(1)} Mbps`;
}
/** "Wi-Fi", "Ethernet"… */
function kindName(kind) {
	switch (kind) {
		case "wifi": return "Wi-Fi";
		case "ethernet": return "Ethernet";
		case "vpn": return "VPN";
		case "cellular": return "Mobile";
		case "other": return "Network";
		default: return "Unknown";
	}
}
/** That warning after a check: on after two failures in a row; `back` when it goes off. */
function nextLight(state, check) {
	const v = verdict(check);
	if (v.level !== "crit" && v.level !== "warn") return {
		state: {
			lit: null,
			suspect: false
		},
		back: state.lit !== null
	};
	if (state.lit === null && !state.suspect) return {
		state: {
			lit: null,
			suspect: true
		},
		back: false
	};
	const word = check?.portal ? "Wi-Fi sign-in" : check?.link === false ? "offline" : "no internet";
	return {
		state: {
			lit: {
				level: v.level,
				word,
				detail: `${v.text}. ${v.detail}`
			},
			suspect: false
		},
		back: false
	};
}

// src/host/net.ts
/** While the page is open: the connection's details this often, the online check this often. */
const GATHER_MS = 1e4;
const CHECK_MS = 3e4;
/** The warning's own check, and how soon a failed one is checked again before it shows. */
const LIGHT_MS = 6e4;
const CONFIRM_MS = 1e4;
/** The page counts as open this long after it was last drawn. */
const LOOK_MS = 3e3;
/** Samples older than this when the chart starts again are from another look: dropped. */
const STALE_PING_MS = 1e4;
function platform() {
	const p = window$1()?.platform;
	return p === "linux" || p === "macos" ? p : p === void 0 ? "linux" : "other";
}
/** What makes it another network: the interface, this computer's address in it, the router. */
function wayOut(c) {
	return [
		c?.device,
		c?.ipv4,
		c?.gateway
	].join(" ");
}
var NetHub = class {
	connection = null;
	check = null;
	/** The speed test running now, or the last one. */
	run = null;
	ping = new PingSeries();
	/** This system won't let Cockpit ping (no ping, or not allowed): the chart says so. */
	pingUnavailable = false;
	/** It's tried again from this time (ms). */
	pingAgainAt = 0;
	/** Whether curl is installed (null until looked); without it probes use fetch, and there's no speed test. */
	hasCurl = null;
	jobs = new Jobs();
	owner = null;
	lookingAt = 0;
	lastGather = 0;
	lastCheck = 0;
	lastLightCheck = 0;
	gathering = false;
	checking = false;
	/** The last check was the warning's quick one: the open page wants the full one. */
	quick = false;
	pinging = false;
	testing = false;
	testWanted = false;
	/** The warning: showing, and a failure waiting to be confirmed. */
	lightState = {
		lit: null,
		suspect: false
	};
	waiters = [];
	changed() {
		return new Promise((resolve) => this.waiters.push(resolve));
	}
	publish() {
		const waiting = this.waiters;
		this.waiters = [];
		for (const wake of waiting) wake();
	}
	detach(view) {
		if (this.owner === view && (this.gathering || this.checking)) this.refresh();
		this.jobs.release(view);
		if (this.owner === view) this.owner = null;
	}
	/** The Network page was drawn: keep its facts fresh while it shows. */
	looking() {
		this.lookingAt = Date.now();
	}
	get supported() {
		return platform() !== "other";
	}
	get busy() {
		return this.testing || this.testWanted;
	}
	/** Asks for a speed test; the owner starts it at its next tick, so closing the panel needn't stop it. */
	startTest() {
		if (this.busy || !this.supported) return;
		this.testWanted = true;
		this.publish();
	}
	/** Checks again now, for the ↻ button. */
	refresh() {
		this.lastGather = 0;
		this.lastCheck = 0;
		this.pingAgainAt = 0;
	}
	/** The warning that the internet is down, when it's switched on and is. */
	light(on) {
		return on ? this.lightState.lit : null;
	}
	verdict() {
		return verdict(this.check);
	}
	/** Called by every copy every second; only the owner works. */
	tick(view, cx, opts) {
		if (checking() || !this.supported) return;
		if (this.owner !== null && this.owner !== view) return;
		this.owner = view;
		if (!opts.light && (this.lightState.lit || this.lightState.suspect)) {
			this.lightState = {
				lit: null,
				suspect: false
			};
			this.publish();
		}
		if (window$1()?.visible === false) return;
		const now = Date.now();
		const open = now - this.lookingAt < LOOK_MS;
		if (this.testWanted && !this.testing) {
			this.testWanted = false;
			this.testing = true;
			this.jobs.run(view, cx, () => this.speedTest(), () => {
				this.testing = false;
				if (this.run && !["done", "failed"].includes(this.run.phase)) this.run.phase = "stopped";
				this.publish();
			});
		}
		if (open && !this.gathering && now - this.lastGather >= GATHER_MS) {
			this.gathering = true;
			this.lastGather = now;
			this.jobs.run(view, cx, async () => {
				const before = this.connection;
				await this.gather();
				if (before !== null && wayOut(before) !== wayOut(this.connection)) this.lastCheck = 0;
			}, () => {
				this.gathering = false;
			});
		}
		const lightDue = opts.light && now - this.lastLightCheck >= (this.lightState.suspect ? CONFIRM_MS : LIGHT_MS);
		const tabDue = open && (this.quick || now - this.lastCheck >= CHECK_MS);
		if (!this.checking && !this.testing && (tabDue || lightDue)) {
			this.checking = true;
			this.lastCheck = now;
			this.lastLightCheck = now;
			const quick = !open;
			this.jobs.run(view, cx, async (cx) => {
				await this.checkOnline(cx, quick);
				if (opts.light) this.judgeLight();
			}, () => {
				this.checking = false;
			});
		}
		const mayPing = !this.pingUnavailable || now >= this.pingAgainAt;
		if (open && opts.ping && !this.pinging && !this.testing && mayPing) {
			this.pinging = true;
			const last = this.ping.samples.at(-1);
			if (last && now - last.t > STALE_PING_MS) this.ping.clear();
			this.jobs.run(view, cx, () => this.pingOnce(), () => {
				this.pinging = false;
			});
		}
	}
	async gather() {
		const mac = platform() === "macos";
		const r = await exec("sh", ["-c", mac ? MAC_SCRIPT : LINUX_SCRIPT], { timeout: 1e4 }).catch(() => null);
		if (!r) return;
		this.connection = mac ? parseMac(r.stdout) : parseLinux(r.stdout);
		this.publish();
	}
	/** Whether curl is installed, looked up once. */
	async curlThere() {
		if (this.hasCurl === null) {
			const r = await exec("sh", ["-c", "command -v curl"], { timeout: 5e3 }).catch(() => null);
			if (r !== null) this.hasCurl = r.code === 0;
		}
		return this.hasCurl === true;
	}
	get noCurl() {
		return this.hasCurl === false;
	}
	/** One HTTPS (or HTTP) request, timed by curl: the time to connect is about one round trip. */
	async probe(url, cx, ipv6 = false) {
		if (await this.curlThere()) {
			const args = [
				"-sS",
				"-g",
				"-m",
				"6",
				"--connect-timeout",
				"5",
				...ipv6 ? ["-6"] : []
			];
			const r = await exec("curl", [
				...args,
				"-w",
				"\\n@@ %{http_code} %{time_connect} %{time_appconnect} %{time_total}",
				url
			], { timeout: 1e4 }).catch(() => null);
			const p = r ? parseProbe(r.stdout) : null;
			return p ? {
				code: p.code,
				ms: p.connect > 0 ? p.connect * 1e3 : null,
				body: p.body
			} : null;
		}
		const t0 = Date.now();
		try {
			const answer = await Promise.race([fetch(url).then(async (res) => ({
				code: res.status,
				body: await res.text()
			})), cx.sleep(6e3).then(() => null)]);
			return answer ? {
				...answer,
				ms: Date.now() - t0
			} : null;
		} catch {
			return null;
		}
	}
	/** A ping's round trip in ms, null when it's lost, "refused" when this system won't let Cockpit ping. */
	async pingHost(host) {
		const mac = platform() === "macos";
		const r = await exec("env", [
			"LC_ALL=C",
			"ping",
			...[
				"-n",
				"-c",
				"1",
				mac ? "-t" : "-W",
				"1",
				host
			]
		], { timeout: 3e3 }).catch(() => null);
		if (r === null) return null;
		return pingRefused(r.code, r.stderr, mac) ? "refused" : parsePing(r.stdout);
	}
	async resolves(name) {
		const r = platform() === "macos" ? await exec("dscacheutil", [
			"-q",
			"host",
			"-a",
			"name",
			name
		], { timeout: 5e3 }).catch(() => null) : await exec("getent", ["ahosts", name], { timeout: 5e3 }).catch(() => null);
		return r !== null && r.code === 0 && /\d+\.\d+|:[0-9a-f]/i.test(r.stdout);
	}
	/**
	* Link → router → DNS → internet, plus what Cloudflare sees. `quick` (the
	* warning's check with the page closed) asks Cloudflare once, and goes
	* through the steps only when that fails.
	*/
	async checkOnline(cx, quick) {
		await this.gather();
		const c = this.connection;
		const link = c !== null && c.device !== null;
		this.quick = false;
		if (link && quick) {
			const v4 = await this.probe(TRACE_URL, cx);
			const trace = v4 && v4.code === 200 ? parseTrace(v4.body) : null;
			if (trace) {
				this.check = {
					at: Date.now(),
					link: true,
					routerMs: null,
					routerOk: null,
					dns: null,
					internet: true,
					internetMs: v4?.ms ?? null,
					portal: false,
					trace,
					trace6: null
				};
				this.quick = true;
				this.publish();
				return;
			}
		}
		if (!link) {
			this.check = {
				at: Date.now(),
				link: false,
				routerMs: null,
				routerOk: null,
				dns: null,
				internet: false,
				internetMs: null,
				portal: false,
				trace: null,
				trace6: null
			};
			this.publish();
			return;
		}
		const router = c.gateway && /^\d+\.\d+\.\d+\.\d+$/.test(c.gateway) ? c.gateway : null;
		const [ping, dns, v4, v6] = await Promise.all([
			router ? this.pingHost(router) : Promise.resolve(null),
			this.resolves(DNS_NAME),
			this.probe(TRACE_URL, cx),
			c.ipv6 ? this.probe(TRACE6_URL, cx, true) : Promise.resolve(null)
		]);
		const routerMs = ping === "refused" ? null : ping;
		const trace = v4 && v4.code === 200 ? parseTrace(v4.body) : null;
		const trace6 = v6 && v6.code === 200 ? parseTrace(v6.body) : null;
		const way = trace ? v4 : trace6 ? v6 : null;
		let internet = way !== null;
		let portal = false;
		if (!internet) {
			const p = await this.probe(PORTAL_URL, cx);
			internet = p?.code === 204;
			portal = !internet && p !== null && p.code !== 0;
		}
		this.check = {
			at: Date.now(),
			link: true,
			routerMs,
			routerOk: router === null ? null : routerMs !== null ? true : null,
			dns,
			internet,
			internetMs: way?.ms ?? null,
			portal,
			trace,
			trace6
		};
		this.publish();
	}
	/** Warns after two failed checks in a row; a note when it's back. */
	judgeLight() {
		const before = this.lightState.lit;
		const { state, back } = nextLight(this.lightState, this.check);
		this.lightState = state;
		if (back) notify({
			title: "Back online",
			body: "The internet answers again.",
			level: "success",
			timeout: 6e3
		});
		if (JSON.stringify(before) !== JSON.stringify(state.lit)) this.publish();
	}
	async pingOnce() {
		const gw = this.connection?.gateway ?? null;
		const router = gw && /^\d+\.\d+\.\d+\.\d+$/.test(gw) ? gw : null;
		const t = Date.now();
		const [r, i] = await Promise.all([router ? this.pingHost(router) : Promise.resolve(void 0), this.pingHost(PING_HOST)]);
		this.pingUnavailable = i === "refused";
		if (i === "refused") this.pingAgainAt = Date.now() + CHECK_MS;
		else this.ping.add({
			t,
			router: r === "refused" ? null : r,
			internet: i
		});
		this.publish();
	}
	/** curl's transfers; none when it failed or timed out. */
	async curl(args, timeoutMs) {
		const r = await exec("curl", [
			"-sS",
			"--connect-timeout",
			"5",
			"-w",
			CURL_FORMAT,
			...args
		], { timeout: timeoutMs }).catch(() => null);
		return r ? parseTransfers(r.stdout) : [];
	}
	latencyArgs(n) {
		return [...FRESH_CONNECTION, ...Array.from({ length: n }, () => [
			"-o",
			"/dev/null",
			LATENCY_URL
		]).flat()];
	}
	async upload(bytes) {
		const r = await exec("sh", [
			"-c",
			"head -c \"$1\" /dev/zero | curl -sS --connect-timeout 5 -m 60 -o /dev/null -w \"$2\" --data-binary @- \"$3\"",
			"sh",
			String(bytes),
			CURL_FORMAT,
			UP_URL
		], { timeout: 7e4 }).catch(() => null);
		return r ? parseTransfers(r.stdout) : [];
	}
	async speedTest() {
		const result = emptyResult(Date.now());
		const run = {
			phase: "ping",
			step: 0,
			steps: STEPS,
			result,
			error: null
		};
		this.run = run;
		this.publish();
		const fail = (error) => {
			run.phase = "failed";
			run.error = error;
			this.publish();
		};
		if (!await this.curlThere()) {
			fail("The speed test needs curl, which isn't installed.");
			return;
		}
		const idle = await this.curl([
			"-m",
			"10",
			...this.latencyArgs(10)
		], 3e4);
		const samples = latencies(idle);
		if (samples.length === 0) {
			fail("Couldn't reach Cloudflare's speed test (speed.cloudflare.com).");
			return;
		}
		result.pingMs = median(samples);
		result.jitterMs = jitter(samples);
		run.step = 1;
		run.phase = "down";
		this.publish();
		const downs = [];
		for (const [i, size] of DOWN_SIZES.entries()) {
			const busy = i === 1 ? this.curl([
				"-m",
				"20",
				...this.latencyArgs(8)
			], 3e4) : null;
			const t = await this.curl([
				"-m",
				"60",
				"-o",
				"/dev/null",
				downUrl(size)
			], 7e4);
			const m = t[0] ? downloadOf(t[0]) : null;
			if (m) {
				downs.push(m);
				result.bytes += m.bytes;
				result.downMbps = estimate(downs);
			}
			if (busy) result.busyMs = median(latencies(await busy));
			run.step++;
			this.publish();
			if (m && m.seconds >= 6) break;
		}
		if (downs.length === 0) {
			fail("The download didn't get through.");
			return;
		}
		run.step = 1 + DOWN_SIZES.length;
		run.phase = "up";
		this.publish();
		const ups = [];
		for (const size of UP_SIZES) {
			const t = await this.upload(size);
			const m = t[0] ? uploadOf(t[0]) : null;
			if (m) {
				ups.push(m);
				result.bytes += m.bytes;
				result.upMbps = estimate(ups);
			}
			run.step++;
			this.publish();
			if (m && m.seconds >= 6) break;
		}
		run.step = STEPS;
		run.phase = "done";
		result.at = Date.now();
		this.publish();
	}
};
const net = new NetHub();

// src/core/update.ts
const REPO = "blacksrc/herdr-cockpit";
const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
/** The newest releases with their notes, for what's new after an update that skipped some. */
const LIST_URL = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const ASSET = "cockpit.tar.gz";
const SUMS = "SHA256SUMS";
/** A day between checks; the first a minute after Herdr starts. */
const CHECK_EVERY_MS = 864e5;
const FIRST_CHECK_MS = 6e4;
/** GitHub couldn't be reached: the next try is this much later. */
const RETRY_CHECK_MS = 36e5;
/** A version that failed to install isn't tried again by itself for this long. */
const RETRY_INSTALL_MS = 216e5;
/** A swap another copy is busy with is looked at again this often. */
const SWAP_WAIT_MS = 3e4;
/** A check cut short (its copy closed) is made again this much later. */
const CHECK_AGAIN_MS = 6e4;
/** The note after an update has a line for so many versions, the newest ones. */
const MOST_TOLD = 3;
function isObj$1(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** "v1.2.3" or "1.2.3" → [1, 2, 3]; null for anything else, pre-releases included. */
function parseVersion(v) {
	const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
	return m ? [
		Number(m[1]),
		Number(m[2]),
		Number(m[3])
	] : null;
}
/** Whether `latest` is a later version than `current`. */
function isNewer(latest, current) {
	const a = parseVersion(latest);
	const b = parseVersion(current);
	if (!a || !b) return false;
	for (let i = 0; i < 3; i++) {
		const x = a[i] ?? 0;
		const y = b[i] ?? 0;
		if (x !== y) return x > y;
	}
	return false;
}
/** What release notes say first, past headings, links and list marks, and how many more points they have. */
function gistOf(notes) {
	const [first, ...rest] = notes.split("\n").map((raw) => ({
		point: /^\s*[-*]\s/.test(raw),
		text: raw.replace(/^#+\s*/, "").replace(/^\s*[-*]\s+/, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s*\(\s*[0-9a-f]{7,40}\s*\)\s*$/, "").replace(/\*\*/g, "").trim()
	})).filter(({ text }) => text !== "" && !/^v?\d+\.\d+\.\d+/.test(text) && !/^(features|bug fixes|performance improvements|reverts|miscellaneous)$/i.test(text));
	const text = first?.text ?? "";
	return {
		first: text.length > 90 ? `${text.slice(0, 89)}…` : text,
		more: rest.filter((l) => l.point).length
	};
}
/** The first line of release notes worth showing. */
function summaryOf(notes) {
	return gistOf(notes).first;
}
/**
* What's new since version `from`, out of GitHub's list of releases: the first
* piece of news and how many more there are, for each version up to `to` on a
* line of its own. Null when the list doesn't have that one.
*/
function newsSince(list, from, to) {
	const passed = (Array.isArray(list) ? list : []).filter(isObj$1).filter((r) => r.draft !== true && r.prerelease !== true).map((r) => {
		const tag = typeof r.tag_name === "string" ? r.tag_name : "";
		const { first, more } = gistOf(typeof r.body === "string" ? r.body : "");
		const news = `${first || "small things"}${more === 0 ? "" : ` (and ${more} more)`}`;
		return {
			version: parseVersion(tag)?.join(".") ?? "",
			news
		};
	}).filter((r) => r.version === to || isNewer(r.version, from) && isNewer(to, r.version)).toSorted((a, b) => isNewer(a.version, b.version) ? -1 : 1);
	const versions = passed.length;
	const [newest] = passed;
	if (newest?.version !== to) return null;
	if (versions === 1) {
		const { news } = newest;
		return {
			text: `${news.charAt(0).toUpperCase()}${news.slice(1)}`,
			versions
		};
	}
	return {
		text: [...passed.slice(0, MOST_TOLD).map((r) => `${r.version}: ${r.news}`), ...versions > MOST_TOLD ? ["and more"] : []].join("\n"),
		versions
	};
}
/**
* The release GitHub calls latest, if Cockpit can install it: not a draft or
* a pre-release, a plain version, and both files on this repository's own
* download path.
*/
function parseRelease(v) {
	if (!isObj$1(v) || v.draft === true || v.prerelease === true) return null;
	const parsed = parseVersion(typeof v.tag_name === "string" ? v.tag_name : "");
	if (!parsed) return null;
	const assets = Array.isArray(v.assets) ? v.assets.filter(isObj$1) : [];
	const link = (name) => {
		const a = assets.find((x) => x.name === name);
		const url = a && typeof a.browser_download_url === "string" ? a.browser_download_url : "";
		return url.startsWith(`https://github.com/${"blacksrc/herdr-cockpit"}/releases/download/`) ? url : null;
	};
	const asset = link(ASSET);
	const sums = link(SUMS);
	if (!asset || !sums) return null;
	const page = typeof v.html_url === "string" ? v.html_url : "";
	return {
		version: parsed.join("."),
		url: page.startsWith(`https://github.com/${"blacksrc/herdr-cockpit"}/releases/`) ? page : RELEASES_PAGE,
		summary: summaryOf(typeof v.body === "string" ? v.body : ""),
		asset,
		sums
	};
}
/** The SHA-256 sum SHA256SUMS lists for `name` ("<hex>  name" or "<hex> *name"). */
function sumFor(text, name) {
	for (const line of text.split("\n")) {
		const m = /^([0-9a-f]{64}) [ *]?(\S+)$/i.exec(line.trim());
		if (m?.[1] && m[2] === name) return m[1].toLowerCase();
	}
	return null;
}
/** mod.json's version, or null. */
function versionOf(modJson) {
	if (modJson === null) return null;
	try {
		const v = JSON.parse(modJson);
		if (!isObj$1(v) || typeof v.version !== "string") return null;
		return parseVersion(v.version)?.join(".") ?? null;
	} catch {
		return null;
	}
}
/** Whether an unpacked mod.json is Cockpit's, at `version`. */
function isRelease(modJson, version) {
	if (modJson === null || versionOf(modJson) !== version) return false;
	try {
		const v = JSON.parse(modJson);
		return isObj$1(v) && v.title === "Cockpit";
	} catch {
		return false;
	}
}
/** Why the scripts below stopped, by exit code. 17 (another swap runs) isn't a failure. */
const INSTALL_ERRORS = {
	10: "this copy is linked for development",
	11: "the download didn't match its SHA-256 sum",
	12: "the download couldn't be unpacked",
	13: "the download isn't a Cockpit release",
	14: "Herdr's check of the new version failed",
	15: "its files couldn't be replaced, so the old ones were put back"
};
const SWAP_BUSY = 17;
/**
* Exits 0 when the mod's folder ($1) is a developer's copy: a link, a git
* checkout of its own, or the mods/cockpit folder of Cockpit's repository.
*/
const DEV_COPY_TEST = "[ -L \"$1\" ] || [ -e \"$1/.git\" ] || grep -qs '\"name\": \"herdr-cockpit\"' \"$1/../../package.json\"";
/** Stops when $1, $2 are missing or $1 isn't a folder, or it's a developer's copy (10). */
const GUARD = `
[ -n "$1" ] && [ -n "$2" ] && [ -d "$1" ] || exit 15
if ${DEV_COPY_TEST}; then exit 10; fi
`;
/**
* Checks and unpacks a downloaded release. $1 the mod's folder, $2 a work
* folder on the same disk, $3 the download, $4 its expected SHA-256 sum. The
* release ends up in $2/new/cockpit, its files timed now (tar -m), so Herdr
* sees each one change when it's moved in.
*/
const UNPACK_SCRIPT = `${GUARD}
work=$2 tarball=$3 want=$4
if [ -d "$work/swap.lock" ] && [ -z "$(find "$work/swap.lock" -maxdepth 0 -mmin +2)" ]; then exit ${17}; fi
if command -v sha256sum >/dev/null 2>&1; then got=$(sha256sum "$tarball" | cut -d' ' -f1)
else got=$(shasum -a 256 "$tarball" | cut -d' ' -f1); fi
[ -n "$want" ] && [ "$got" = "$want" ] || exit 11
rm -rf "$work/new" && mkdir -p "$work/new" || exit 12
tar -xzmf "$tarball" -C "$work/new" || exit 12
for f in mod.json main.js bin/cockpit-tap; do [ -f "$work/new/cockpit/$f" ] || exit 13; done
`;
/**
* Moves an unpacked release ($2/new/cockpit) into the mod's folder ($1).
* Idempotent: run again after it was cut short, it finishes the job, and with
* nothing left to move it does nothing. The first run checks the release with
* `herdr-app check` (when there is one) and keeps a copy of the old folder in
* $2/previous; a move that fails puts the old files back. Files the release
* doesn't have (Herdr's own, say) are left alone. One swap at a time: another
* one running exits ${SWAP_BUSY}; a lock older than 2 minutes was left by one that died.
*/
const SWAP_SCRIPT = `${GUARD}
mod=$1 work=$2 new="$2/new/cockpit"
[ -d "$new" ] || exit 0
if ! mkdir "$work/swap.lock" 2>/dev/null; then
  [ -n "$(find "$work/swap.lock" -maxdepth 0 -mmin +2)" ] || exit ${17}
  rm -rf "$work/swap.lock" && mkdir "$work/swap.lock" || exit ${17}
fi
trap 'rmdir "$work/swap.lock" 2>/dev/null' EXIT
if [ ! -f "$work/new/.checked" ]; then
  if command -v herdr-app >/dev/null 2>&1; then
    herdr-app check "$new" >"$work/check.log" 2>&1 || exit 14
  fi
  rm -rf "$work/previous" && cp -Rp "$mod" "$work/previous" || exit 15
  : >"$work/new/.checked"
fi
restore() { cp -Rp "$work/previous/." "$mod/"; touch "$mod/main.js"; exit 15; }
cd "$new" || exit 15
find . -type f ! -path ./main.js >"$work/files" || exit 15
while IFS= read -r f; do
  cmp -s "$f" "$mod/$f" && continue
  mkdir -p "$mod/\${f%/*}" && mv -f "$f" "$mod/$f" || restore
done <"$work/files"
chmod 755 "$mod/bin/cockpit-tap" 2>/dev/null
if [ -f main.js ]; then mv -f main.js "$mod/main.js" || restore; fi
touch "$mod/main.js"
cd "$work" && rm -rf "$work/new" "$work/files"
`;

// src/host/update.ts
/** Sent with every request to GitHub, which asks for one: a name, nothing about the person. */
const USER_AGENT = "herdr-cockpit";
/** How long GitHub may take to answer, s: when somebody waits for it, and for the news after an update. */
const ANSWER_SEC = 20;
const NEWS_SEC = 8;
/** How long the note after an update shows: about one version, and about several. */
const NOTE_MS$1 = 1e4;
const LONG_NOTE_MS = 2e4;
function isObj(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
const num = (v) => typeof v === "number" && Number.isFinite(v) ? v : void 0;
const str = (v) => typeof v === "string" ? v : void 0;
/** update.json, keeping only the parts that have the right shape: a damaged file is no worse than none. */
function parseSaved(text) {
	let v;
	try {
		v = text === null ? null : JSON.parse(text);
	} catch {
		return {};
	}
	if (!isObj(v)) return {};
	const out = {};
	const checkedAt = num(v.checkedAt);
	if (checkedAt !== void 0) out.checkedAt = checkedAt;
	const n = isObj(v.found) ? v.found : null;
	const nVersion = str(n?.version);
	if (nVersion !== void 0) out.found = {
		version: nVersion,
		url: str(n?.url) ?? "",
		summary: str(n?.summary) ?? ""
	};
	const f = isObj(v.failed) ? v.failed : null;
	const fVersion = str(f?.version);
	const fAt = num(f?.at);
	if (fVersion !== void 0 && fAt !== void 0) out.failed = {
		version: fVersion,
		at: fAt,
		why: str(f?.why) ?? "it failed"
	};
	const w = isObj(v.swapping) ? v.swapping : null;
	const wTo = str(w?.to);
	if (wTo !== void 0) out.swapping = {
		to: wTo,
		at: num(w?.at) ?? 0,
		tries: num(w?.tries) ?? 0
	};
	const u = isObj(v.updated) ? v.updated : null;
	const uFrom = str(u?.from);
	const uTo = str(u?.to);
	if (uFrom !== void 0 && uTo !== void 0) out.updated = {
		from: uFrom,
		to: uTo,
		at: num(u?.at) ?? 0,
		url: str(u?.url) ?? "",
		summary: str(u?.summary) ?? "",
		told: u?.told === true
	};
	return out;
}
/** Downloads `url` to `to`; whether it worked. */
async function download(url, to) {
	const r = await exec("curl", [
		"-fsSL",
		"-m",
		"120",
		"-A",
		USER_AGENT,
		"-o",
		to,
		url
	], { timeout: 15e4 }).catch(() => null);
	return r !== null && r.code === 0;
}
var Updater = class {
	jobs = new Jobs();
	owner = null;
	/** Settings let Cockpit ask GitHub by itself. */
	asks = false;
	startedAt = 0;
	started = false;
	/** A start whose reads failed (right after a reload, say) is tried again from this time. */
	startAgainAt = 0;
	startTries = 0;
	busy = false;
	/** Checks now, from Settings or `cockpit.update`; `install` installs whatever it finds. */
	wanted = null;
	/** GitHub couldn't be reached: not asked again before this (ms). */
	retryAt = 0;
	/** A swap another copy was busy with: looked at again from this time (ms). */
	swapAt = 0;
	/** A check cut short (its copy closed): asked again from this time (ms), waiting longer each time. */
	againAt = 0;
	againDelay = CHECK_AGAIN_MS;
	saved = {};
	info = {
		version: null,
		status: "starting",
		latest: null,
		checkedAt: null,
		error: null,
		failedVersion: null,
		dev: false,
		updatedFrom: null,
		notesUrl: null
	};
	waiters = [];
	changed() {
		return new Promise((resolve) => this.waiters.push(resolve));
	}
	publish() {
		const waiting = this.waiters;
		this.waiters = [];
		for (const wake of waiting) wake();
	}
	get state() {
		return this.info;
	}
	/** A newer version waits for a click (or failed): Settings in the panel's menu shows a dot. */
	get waiting() {
		return !this.info.dev && (this.info.status === "available" || this.info.status === "failed");
	}
	detach(view) {
		this.jobs.release(view);
		if (this.owner === view) this.owner = null;
	}
	/** Checks GitHub at the next tick; `install` installs a newer version even with that switched off. */
	checkNow(install) {
		this.wanted = { install };
		this.retryAt = 0;
		this.publish();
	}
	/** The notes of the newer version that's out, or else of the one just installed. */
	notesUrl() {
		return this.info.latest?.url ?? this.info.notesUrl;
	}
	set(patch) {
		this.info = {
			...this.info,
			...patch
		};
		this.publish();
	}
	file() {
		return `${paths().configDir}/update.json`;
	}
	work() {
		return `${paths().configDir}/update`;
	}
	/**
	* Changes update.json: reads it, applies `edit` and writes it back only if
	* it hasn't changed since (another try if it has), so what this copy has in
	* memory never overwrites more than the change itself.
	*/
	async change(edit) {
		for (let attempt = 0; attempt < 3; attempt++) {
			const current = await readTextFile(this.file()).catch(() => null);
			const next = parseSaved(current);
			edit(next);
			try {
				await fs.mkdir(paths().configDir, { recursive: true });
				await writeTextFile(this.file(), `${JSON.stringify(next, null, 2)}\n`, current);
				this.saved = next;
				return;
			} catch {}
		}
		edit(this.saved);
	}
	/** Called by every copy every second; only the owner works. */
	tick(view, cx, opts, modName) {
		if (checking()) return;
		if (this.owner !== null && this.owner !== view) return;
		this.owner = view;
		this.asks = opts.check;
		if (this.busy) return;
		const run = (body, end = () => {}) => {
			this.busy = true;
			this.jobs.run(view, cx, body, () => {
				this.busy = false;
				end();
			});
		};
		/** A swap cut short is looked at again, like one that another copy is busy with. */
		const swapLater = () => {
			if (this.saved.swapping && this.swapAt === 0) this.swapAt = Date.now() + SWAP_WAIT_MS;
		};
		const now = Date.now();
		if (!this.started) {
			if (this.startedAt === 0) this.startedAt = now;
			if (now < this.startAgainAt) return;
			run(async () => {
				this.started = await this.start(modName).catch(() => true);
			});
			return;
		}
		if (this.swapAt > 0 && now >= this.swapAt) {
			this.swapAt = 0;
			run(() => this.finishSwap(modName), swapLater);
			return;
		}
		if (this.saved.swapping) return;
		if (window$1()?.visible === false && this.wanted === null) return;
		const again = this.againAt > 0 && now >= this.againAt;
		const due = opts.check && now - this.startedAt >= 6e4 && now >= this.retryAt && now - (this.saved.checkedAt ?? 0) >= 864e5;
		if (this.wanted === null && !due && !again) return;
		const manual = this.wanted?.install === true;
		this.wanted = null;
		this.againAt = 0;
		let finished = false;
		run(async () => {
			await this.checkAndInstall(opts.auto || manual, manual);
			finished = true;
		}, () => {
			if (finished) return;
			swapLater();
			if (!this.saved.swapping) {
				this.againAt = Date.now() + this.againDelay;
				this.againDelay = Math.min(this.againDelay * 4, RETRY_CHECK_MS);
			}
			if (this.info.status === "checking" || this.info.status === "installing") this.set({ status: this.info.version ? "current" : "starting" });
		});
	}
	/**
	* This copy's version, whether it's a developer's, and a word about an update
	* just installed. False when it couldn't read them yet and should be asked again.
	*/
	async start(modName) {
		const dir = paths().modDir;
		if (await this.ownVersion() === null && this.startTries < 5) {
			this.startTries++;
			this.startAgainAt = Date.now() + 3e3;
			return false;
		}
		const text = await readTextFile(this.file()).catch(() => null);
		if (text === null && this.startTries < 5 && await fs.exists(this.file()).catch(() => false)) {
			this.startTries++;
			this.startAgainAt = Date.now() + 3e3;
			return false;
		}
		const dev = await exec("sh", [
			"-c",
			`if ${DEV_COPY_TEST}; then echo dev; fi`,
			"sh",
			dir
		], { timeout: 5e3 }).then((r) => r.stdout.trim() === "dev").catch(() => false);
		this.saved = parseSaved(text);
		this.info = {
			...this.info,
			dev,
			checkedAt: this.saved.checkedAt ?? null,
			status: "current"
		};
		await (this.saved.swapping ? this.finishSwap(modName) : this.settle(modName));
		return true;
	}
	/** This copy's version, from its mod.json; null when it can't be read. */
	async ownVersion() {
		return versionOf(await readTextFile(`${paths().modDir}/mod.json`).catch(() => null));
	}
	/** Reads this copy's version and says so once if it's the one just installed. */
	async settle(modName) {
		const version = await this.ownVersion();
		const u = this.saved.updated;
		const fresh = u !== void 0 && u.to === version;
		const failed = this.saved.failed && version !== null && isNewer(this.saved.failed.version, version) ? this.saved.failed : null;
		const found = this.saved.found;
		const latest = found && version !== null && isNewer(found.version, version) ? found : null;
		this.set({
			version,
			latest,
			status: failed ? "failed" : latest ? "available" : fresh ? "updated" : "current",
			updatedFrom: fresh ? u.from : null,
			notesUrl: fresh ? u.url : null,
			error: failed ? failed.why : null,
			failedVersion: failed ? failed.version : null
		});
		if (u && fresh && !u.told) await this.tell(u, modName);
	}
	/** Says once what an update brought, with the versions it skipped. */
	async tell(u, modName) {
		const list = this.asks ? await this.getJson(LIST_URL, NEWS_SEC) : null;
		const news = newsSince(list, u.from, u.to);
		const several = news !== null && news.versions > 1;
		const url = several ? RELEASES_PAGE : u.url;
		this.set({ notesUrl: url });
		notify({
			title: `Cockpit updated to ${u.to}`,
			body: news?.text || u.summary || "Click for what's new.",
			level: "success",
			timeout: several ? LONG_NOTE_MS : NOTE_MS$1,
			action: { name: `${modName}.whatsnew` }
		});
		await this.change((s) => {
			if (s.updated?.to === u.to) Object.assign(s.updated, {
				told: true,
				url
			});
		});
	}
	/**
	* Finishes a swap that was cut short or that another copy is busy with. A
	* failed swap puts the old files back, which reloads the mod, possibly before
	* the failure is noted: tries are counted first, so that can't go on forever.
	* Every reload of the update itself comes by here too, so one that finds
	* nothing left to do is no try.
	*/
	async finishSwap(modName) {
		const swapping = this.saved.swapping;
		if (!swapping) return;
		if (await this.filesLeft()) {
			if (swapping.tries >= 3) {
				await this.fail(swapping.to, "its files couldn't be moved in");
				return;
			}
			await this.change((s) => {
				if (s.swapping) s.swapping.tries++;
			});
			this.set({
				status: "installing",
				latest: null
			});
			const r = await exec("sh", [
				"-c",
				SWAP_SCRIPT,
				"sh",
				paths().modDir,
				this.work()
			], { timeout: 12e4 }).catch(() => null);
			if (r?.code === 17) {
				this.swapAt = Date.now() + SWAP_WAIT_MS;
				return;
			}
			if (!r || r.code !== 0) {
				await this.fail(swapping.to, INSTALL_ERRORS[r?.code ?? -1] ?? "its files couldn't be moved in");
				return;
			}
		}
		await this.change((s) => {
			delete s.swapping;
		});
		await this.settle(modName);
	}
	/** Whether an update still has files to move in: the script takes their folder away last. */
	async filesLeft() {
		return exec("sh", [
			"-c",
			"[ -d \"$1\" ]",
			"sh",
			`${this.work()}/new`
		], { timeout: 5e3 }).then((r) => r.code === 0).catch(() => true);
	}
	/**
	* Asks GitHub for the newest release; installs it when it's newer and
	* `install` allows. A version that failed to install waits a few hours
	* before the next try by itself; asked by hand (`manual`) it tries at once.
	*/
	async checkAndInstall(install, manual) {
		this.set({
			status: "checking",
			error: null
		});
		const answer = await this.getJson(LATEST_URL);
		if (answer === null) {
			this.retryAt = Date.now() + RETRY_CHECK_MS;
			if (this.info.latest && !manual) this.set({ status: "available" });
			else this.set({
				status: "unreachable",
				error: "couldn't reach GitHub"
			});
			return;
		}
		this.againDelay = CHECK_AGAIN_MS;
		const checkedAt = Date.now();
		const current = this.info.version;
		const release = answer === "missing" ? null : parseRelease(answer);
		const newer = release !== null && current !== null && isNewer(release.version, current);
		await this.change((s) => {
			s.checkedAt = checkedAt;
			if (newer) s.found = {
				version: release.version,
				url: release.url,
				summary: release.summary
			};
			else delete s.found;
		});
		if (!newer) {
			this.set({
				status: answer === "missing" ? "none" : this.info.updatedFrom ? "updated" : "current",
				checkedAt: this.saved.checkedAt,
				latest: null,
				error: null,
				failedVersion: null
			});
			return;
		}
		this.set({
			status: "available",
			latest: release,
			checkedAt: this.saved.checkedAt
		});
		if (!install || this.info.dev) return;
		const failed = this.saved.failed;
		if (!manual && failed?.version === release.version && Date.now() - failed.at < 216e5) {
			this.set({
				status: "failed",
				error: failed.why,
				failedVersion: failed.version
			});
			return;
		}
		await this.install(release, current);
	}
	/** GitHub's answer as JSON; "missing" for a 404; null when it couldn't be read. */
	async getJson(url, seconds = ANSWER_SEC) {
		const r = await exec("curl", [
			"-sS",
			"-m",
			String(seconds),
			"-A",
			USER_AGENT,
			"-H",
			"Accept: application/vnd.github+json",
			"-w",
			"\\n@@%{http_code}",
			url
		], { timeout: 3e4 }).catch(() => null);
		if (r === null) try {
			const res = await fetch(url, { headers: {
				Accept: "application/vnd.github+json",
				"User-Agent": USER_AGENT
			} });
			if (res.status === 404) return "missing";
			return res.ok ? await res.json() : null;
		} catch {
			return null;
		}
		const at = r.stdout.lastIndexOf("\n@@");
		if (at < 0) return null;
		const code = Number(r.stdout.slice(at + 3).trim());
		if (code === 404) return "missing";
		if (code !== 200) return null;
		try {
			return JSON.parse(r.stdout.slice(0, at));
		} catch {
			return null;
		}
	}
	async fail(version, why) {
		await this.change((s) => {
			s.failed = {
				version,
				at: Date.now(),
				why
			};
			delete s.updated;
			delete s.swapping;
		});
		this.set({
			status: "failed",
			error: why,
			failedVersion: version
		});
	}
	async install(release, from) {
		const dir = paths().modDir;
		const work = this.work();
		this.set({
			status: "installing",
			error: null
		});
		await fs.mkdir(work, { recursive: true }).catch(() => null);
		const tarball = `${work}/${ASSET}`;
		const sumsFile = `${work}/${SUMS}`;
		if (!await download(release.asset, tarball) || !await download(release.sums, sumsFile)) {
			await this.fail(release.version, "the download didn't finish");
			return;
		}
		const sum = sumFor(await readTextFile(sumsFile).catch(() => null) ?? "", ASSET);
		if (sum === null) {
			await this.fail(release.version, "the release has no SHA-256 sum for its download");
			return;
		}
		const unpacked = await exec("sh", [
			"-c",
			UNPACK_SCRIPT,
			"sh",
			dir,
			work,
			tarball,
			sum
		], { timeout: 6e4 }).catch(() => null);
		if (unpacked?.code === 17) {
			this.set({ status: "available" });
			return;
		}
		if (!unpacked || unpacked.code !== 0) {
			await this.fail(release.version, INSTALL_ERRORS[unpacked?.code ?? -1] ?? "it couldn't be unpacked");
			return;
		}
		const modJson = await readTextFile(`${work}/new/cockpit/mod.json`).catch(() => null);
		if (!isRelease(modJson, release.version)) {
			await this.fail(release.version, INSTALL_ERRORS[13] ?? "it isn't a Cockpit release");
			return;
		}
		await this.change((s) => {
			s.updated = {
				from,
				to: release.version,
				at: Date.now(),
				url: release.url,
				summary: release.summary,
				told: false
			};
			s.swapping = {
				to: release.version,
				at: Date.now(),
				tries: 0
			};
			delete s.failed;
		});
		const swapped = await exec("sh", [
			"-c",
			SWAP_SCRIPT,
			"sh",
			dir,
			work
		], { timeout: 12e4 }).catch(() => null);
		if (swapped?.code === 17) {
			this.swapAt = Date.now() + SWAP_WAIT_MS;
			return;
		}
		if (!swapped || swapped.code !== 0) {
			await this.fail(release.version, INSTALL_ERRORS[swapped?.code ?? -1] ?? "its files couldn't be moved in");
			return;
		}
		await this.change((s) => {
			delete s.swapping;
		});
		this.set({
			status: "updated",
			version: release.version,
			updatedFrom: from,
			notesUrl: release.url,
			latest: null
		});
	}
};
const updater = new Updater();

// src/core/bar.ts
const SMALL = [
	"strip.speed",
	"strip.fiveHour",
	"strip.range",
	"strip.lights"
];
const NORMAL = [
	...SMALL,
	"strip.sevenDay",
	"strip.context",
	"dates.dot"
];
/** All but the internet: looking after that sends requests, so it's only ever turned on by itself. */
const EVERYTHING = [
	...NORMAL,
	"strip.glide",
	"strip.resetTimes",
	"co2.strip"
];
const SIZES = {
	small: SMALL,
	normal: NORMAL,
	everything: EVERYTHING
};
const BAR_SIZES = [
	{
		value: "small",
		label: "Small"
	},
	{
		value: "normal",
		label: "Normal"
	},
	{
		value: "everything",
		label: "Everything"
	}
];
/** The settings a size sets. The smart strip shows one thing, whatever is on: it goes off. */
function barOf(size) {
	const on = new Set(SIZES[size]);
	return {
		...Object.fromEntries(EVERYTHING.map((path) => [path, on.has(path)])),
		"strip.smart": false
	};
}
const PATHS = Object.keys(barOf("everything"));
/** The bar as it's set now. */
function barNow(config) {
	return Object.fromEntries(PATHS.map((path) => [path, getAt(config, path) === true]));
}
/** Which size that is; null when it's the person's own. */
function sizeOf(bar) {
	return BAR_SIZES.find(({ value }) => {
		const size = barOf(value);
		return PATHS.every((path) => size[path] === bar[path]);
	})?.value ?? null;
}
/** One that was kept, from ui.json: only what's a setting of the bar today, and nothing if one is missing. */
function keptBar(v) {
	const kept = PATHS.map((path) => [path, field(v, path)]);
	return kept.every((e) => typeof e[1] === "boolean") ? Object.fromEntries(kept) : null;
}
function field(v, key) {
	return typeof v === "object" && v !== null ? Object.getOwnPropertyDescriptor(v, key)?.value : null;
}

// src/core/logbook-folders.ts
const lastPart = (dir) => dir.slice(dir.lastIndexOf("/") + 1);
const HERDRS = "/.herdr/worktrees/";
/**
* The folder a project belongs to: a worktree goes with what it was made from.
* Claude Code keeps its worktrees in there, Herdr in a folder with that name.
*/
function rootOf(dir, dirs) {
	const inside = dir.indexOf("/.claude/worktrees/");
	if (inside > 0) return dir.slice(0, inside);
	const at = dir.indexOf(HERDRS);
	if (at < 0) return dir;
	const repo = dir.slice(at + 18).split("/")[0] ?? "";
	return dirs.find((d) => !d.includes(HERDRS) && lastPart(d) === repo) ?? `${dir.slice(0, at)}${HERDRS}${repo}`;
}
/** Each project id's folder. Two with the same name get their parent's in front. */
function foldersOf(b, { home, privacy }) {
	const projects = Object.entries(b.projects);
	const dirs = projects.flatMap(([, p]) => p.dir === null ? [] : [p.dir]);
	const roots = projects.map(([folder, p]) => ({
		id: p.id,
		dir: p.dir === null ? null : rootOf(p.dir, dirs),
		key: p.dir === null ? folder : rootOf(p.dir, dirs)
	}));
	const keys = [...new Set(roots.map((r) => r.key))];
	const inHome = folderOf(`${home}/`);
	const nameOf = (key) => {
		if (key === home) return "~";
		if (key.startsWith(inHome)) return key.slice(inHome.length);
		const name = lastPart(key) || key;
		return keys.some((k) => k !== key && lastPart(k) === name) ? key.split("/").slice(-2).join("/") : name;
	};
	const folders = /* @__PURE__ */ new Map();
	for (const { id, key, dir } of roots) {
		const name = privacy ? `Project ${keys.indexOf(key) + 1}` : nameOf(key);
		folders.set(id, {
			key,
			name,
			dir
		});
	}
	folders.set("0", {
		key: "0",
		name: "Smaller projects",
		dir: null
	});
	return folders;
}
/** What each folder used on these days. */
function totalsOf(b, folders, days) {
	const totals = /* @__PURE__ */ new Map();
	for (const day of days) {
		const seen = /* @__PURE__ */ new Set();
		for (const [id, [weight, tokens]] of Object.entries(b.days[day] ?? {})) {
			const folder = folders.get(id);
			if (!folder) continue;
			const total = totals.get(folder.key) ?? {
				folder,
				weight: 0,
				tokens: 0,
				days: 0
			};
			totals.set(folder.key, total);
			total.weight += weight;
			total.tokens += tokens;
			if (!seen.has(folder.key)) total.days += 1;
			seen.add(folder.key);
		}
	}
	return totals;
}

// src/core/logbook-year.ts
/** Months shown at first, and all of them. */
const SOME_MONTHS = 4;
const ALL_MONTHS = 12;
/** Steps of brightness for a day with some use; 0 has none. */
const LEVELS = 4;
/** Projects named in a day's tooltip. */
const NAMED = 3;
/** A day's step: by the square root, so one huge day doesn't darken all the others. */
function levelOf(weight, most) {
	if (weight <= 0 || most <= 0) return 0;
	return Math.min(4, Math.max(1, Math.ceil(Math.sqrt(weight / most) * 4)));
}
const NOTHING$1 = {
	weight: 0,
	tokens: 0,
	parts: []
};
/** A day's use, or only one project's part of it. */
function usedOn(day, folders, project) {
	const used = {
		weight: 0,
		tokens: 0,
		parts: []
	};
	for (const [id, [weight, tokens]] of Object.entries(day)) {
		const folder = folders.get(id);
		if (!folder || project !== null && folder.key !== project.key) continue;
		used.weight += weight;
		used.tokens += tokens;
		const same = used.parts.find((p) => p.folder.key === folder.key);
		if (same) same.weight += weight;
		else used.parts.push({
			folder,
			weight
		});
	}
	return used;
}
/** What a day used: "1.2M new tokens. shop-api 60%, website 30%, infra 8% and 2 more." */
function told$1({ weight, tokens, parts }, project) {
	const inIt = project === null ? "" : ` in ${project.name}`;
	if (parts.length === 0) return `nothing used${inIt}.`;
	const all = `${formatTokens(tokens)} new tokens`;
	if (project !== null) return `${all}${inIt}.`;
	if (parts.length === 1) return `${all}, all in ${parts[0]?.folder.name ?? "?"}.`;
	const named = parts.toSorted((a, b) => b.weight - a.weight).slice(0, NAMED).map((p) => `${p.folder.name} ${formatShare(weight > 0 ? p.weight / weight : 0)}`).join(", ");
	const more = parts.length - NAMED;
	return `${all}. ${named}${more > 0 ? ` and ${more} more` : ""}.`;
}
/**
* The logbook's last months, for all projects or one of them. Its dates are
* put together as text: a Date for each day is slow in Herdr.
*/
function yearView(b, folders, project, ask, now) {
	const today = dayKey(now);
	const d = /* @__PURE__ */ new Date(now * 1e3);
	const monthAt = (back) => {
		const start = new Date(d.getFullYear(), d.getMonth() - back, 1);
		const [year, month] = [start.getFullYear(), start.getMonth()];
		return {
			key: `${year}-${pad2(month + 1)}`,
			name: MONTHS[month] ?? "",
			lead: (start.getDay() + 6) % 7,
			count: new Date(year, month + 1, 0).getDate()
		};
	};
	const from = `${monthAt(11).key}-01`;
	const used = /* @__PURE__ */ new Map();
	let most = 0;
	let first = today;
	for (const [key, day] of Object.entries(b.days)) {
		if (key < first) first = key;
		if (key < from || key > today) continue;
		const its = usedOn(day, folders, project);
		used.set(key, its);
		most = Math.max(most, its.weight);
	}
	const shown = ask.whole ? 12 : 4;
	const months = Array.from({ length: shown }, (_, i) => {
		const { key: month, name, lead, count } = monthAt(shown - 1 - i);
		const days = [];
		let tokens = 0;
		let busy = 0;
		for (let date = 1; date <= count; date++) {
			const key = `${month}-${pad2(date)}`;
			if (key > today) break;
			const its = used.get(key) ?? NOTHING$1;
			tokens += its.tokens;
			if (its.weight > 0) busy += 1;
			const known = key >= first;
			const day = `${WEEKDAYS[(lead + date) % 7] ?? ""} ${date} ${name}`;
			days.push({
				key,
				level: levelOf(its.weight, most),
				known,
				today: key === today,
				picked: key === ask.day,
				tip: `${day}${key === today ? ", today" : ""}: ${known ? told$1(its, project) : "before the logbook began."}`
			});
		}
		const on = `${busy} day${busy === 1 ? "" : "s"}`;
		return {
			key: month,
			name,
			lead,
			days,
			sum: `${name}: ${busy === 0 ? "nothing used" : `${formatTokens(tokens)} new tokens on ${on}`}`
		};
	});
	const span = `the last ${shown} months`;
	return {
		title: project === null ? `T${span.slice(1)}` : `${project.name}, ${span}`,
		months
	};
}

// src/core/logbook-view.ts
/** How far back "Where it went" looks, in days with today's. */
const SPANS$1 = {
	today: 1,
	week: 7,
	month: 30
};
const SPAN_CHOICES = [
	{
		value: "today",
		label: "Today"
	},
	{
		value: "week",
		label: "7 days"
	},
	{
		value: "month",
		label: "30 days"
	}
];
const BY_CHOICES = [{
	value: "projects",
	label: "Projects"
}, {
	value: "conversations",
	label: "Conversations"
}];
const FIRST_ASK = {
	span: "month",
	by: "projects",
	project: null,
	all: false,
	day: null,
	whole: false
};
const HOW_WEIGHED = "Tokens weigh what they cost on Claude's API: a big model's more than a small one's, those of an answer most, and those read again from the cache least. It's an estimate, since Anthropic doesn't say how it counts your limits.";
/** Lines shown at first; with one more than that, all of them. */
const MOST_ROWS = 8;
/** A conversation gets a warning when this much of it was used while it was big, or it went cold this often. */
const WARN_BIG = .25;
const WARN_BREAKS = 2;
/** What's worth a tip: that much of all use. */
const TIP_LONG = .1;
const TIP_COLD = .05;
/** An open conversation with this much of it goes before a bigger one that's closed. */
const TIP_OPEN = .02;
/**
* The biggest lines first, up to MOST_ROWS and one for the rest of `total`.
* With `hidden` they're called that and a number.
*/
function rowsOf(lines, total, all, hidden) {
	const used = lines.filter((l) => l.weight > 0).toSorted((a, b) => b.weight - a.weight);
	const top = used[0]?.weight ?? 1;
	const many = used.length > 9;
	const shown = many && !all ? used.slice(0, MOST_ROWS) : used;
	const rows = shown.map(({ weight, tip, ...line }, i) => {
		const name = hidden === null ? line.name : `${hidden} ${i + 1}`;
		const share = {
			label: formatShare(weight / total),
			fraction: weight / top
		};
		return {
			...line,
			...share,
			name,
			tip: tip(name)
		};
	});
	if (!many) return rows;
	const rest = Math.max(0, total - shown.reduce((sum, l) => sum + l.weight, 0));
	const more = {
		id: "all",
		name: all ? "Show fewer" : `${used.length - MOST_ROWS} more`,
		note: null,
		warn: null,
		label: all ? "" : formatShare(rest / total),
		fraction: 0,
		tip: all ? "Show only the biggest" : "Show all of them",
		go: {
			kind: "all",
			all: !all
		}
	};
	return [...rows, more];
}
function projectLine({ folder, weight, tokens, days }, around, oneDay, talks) {
	const { dir, key } = folder;
	const where = dir === null || around.privacy ? folder.name : dir.startsWith(`${around.home}/`) ? `~${dir.slice(around.home.length)}` : dir;
	const when = oneDay ? "" : ` on ${days === 1 ? "one day" : `${days} days`}`;
	const used = `${formatTokens(tokens)} new tokens${when}`;
	return {
		id: key,
		name: folder.name,
		note: null,
		warn: null,
		weight,
		tip: () => key === "0" ? `${used}, in projects too small to list.` : `${where}: ${used}. Click for its ${talks ? "conversations" : "days"}.`,
		go: key === "0" ? null : {
			kind: "project",
			project: key
		}
	};
}
/** "today", "yesterday", "Tue 22 Dec". */
function lastUsed(at, now) {
	const day = dayKey(at);
	const [yesterday, today] = lastDays(now, 2).map(dayKey);
	return day === today ? "today" : day === yesterday ? "yesterday" : formatDate(at);
}
/** What made a conversation dear, if something did: its line's words, and the whole story. */
function warningOf(spent) {
	const big = spent.big / spent.all;
	if (spent.breaks >= WARN_BREAKS && (big < WARN_BIG || spent.cold > spent.long)) return {
		warn: `went cold ${spent.breaks} times`,
		why: `${spent.breaks} times it was left until the cache had let go of it, and then written there again in full.`
	};
	if (big < WARN_BIG) return null;
	return {
		warn: `${formatShare(big)} over ${formatTokens(BIG)} tokens`,
		why: `${formatShare(big)} of it went to messages sent when it was over ${formatTokens(BIG)} tokens long: each one reads all of that again.`
	};
}
const quoted = (path) => `'${path.replaceAll("'", "'\\''")}'`;
/** What opens a closed conversation again, in the folder it belongs to. */
function resumeCommand(session, dir) {
	if (!/^[\w-]+$/.test(session)) return null;
	const command = `claude --resume ${session}`;
	return dir === null ? command : `cd ${quoted(dir)} && ${command}`;
}
function conversationLine(session, c, spent, folder, dir, inProject, around) {
	const when = lastUsed(c.at, around.now);
	const warning = warningOf(spent);
	const pane = around.open.get(session);
	const command = resumeCommand(session, dir);
	const go = pane ? {
		kind: "focus",
		pane
	} : command === null ? null : {
		kind: "copy",
		command
	};
	const click = pane ? " Click to jump to it." : command === null ? "" : " Click to copy the command that opens it again.";
	const from = inProject ? [] : [folder?.name ?? "?"];
	return {
		id: session,
		name: c.title ?? "Untitled",
		note: (warning ? from : [...from, when]).join(" · "),
		warn: warning?.warn ?? null,
		weight: spent.all,
		tip: (name) => `${name}, last used ${when}.${warning ? ` ${warning.why}` : ""}${click}`,
		go
	};
}
const HABITS = {
	long: "Long conversations are read again for every message. Start a new one for a new task, or type /compact.",
	cold: "After a long break the whole conversation is written to the cache again. Type /compact before one, or start a new conversation after it."
};
/**
* The one habit whose change would save the most, if it's worth a word, and the
* conversation to begin with: one that's open now, since something can be done
* about it, or else the one with the biggest part. `listed`: they're all on the
* page already.
*/
function tipOf(talks, total, listed) {
	const shareOf = (habit, of = talks) => of.reduce((sum, t) => sum + t.spent[habit], 0) / total;
	const [long, cold] = [shareOf("long"), shareOf("cold")];
	const habit = long >= TIP_LONG && long >= cold ? "long" : cold >= TIP_COLD ? "cold" : null;
	if (habit === null) return null;
	const biggest = (of) => of.toSorted((a, b) => b.spent[habit] - a.spent[habit])[0];
	const open = biggest(talks.filter((t) => t.pane !== void 0));
	const isOpen = open !== void 0 && shareOf(habit, [open]) >= TIP_OPEN;
	const one = isOpen ? open : biggest(talks);
	const name = one?.name ? `“${one.name}”` : "one conversation";
	const share = formatShare(one ? shareOf(habit, [one]) : 0);
	return {
		save: `Save up to ${formatShare(shareOf(habit))}`,
		how: HABITS[habit],
		where: `In ${name}${isOpen ? ", which is open now," : " alone"} it's ${share}.`,
		act: isOpen && open.pane !== void 0 ? {
			label: "Go to it",
			said: `Go to ${open.name ?? "it"}`,
			go: {
				kind: "focus",
				pane: open.pane
			}
		} : listed ? null : {
			label: "Show them",
			said: "Show the conversations",
			go: { kind: "conversations" }
		}
	};
}
/** Said in place of a day's conversations once they're gone. */
const LONG_AGO = "Conversations are kept for a month. Older days show projects only.";
const NOTHING = {
	today: "Nothing used today yet.",
	week: "Nothing used in the last 7 days.",
	month: "Nothing used in the last 30 days."
};
function logbookModel(b, ask, around) {
	if (b === null || !b.scanned) return {
		state: "counting",
		view: null
	};
	if (Object.keys(b.days).length === 0) return {
		state: "nothing",
		view: null
	};
	const { tall = true } = around;
	const folders = foldersOf(b, around);
	const picked = [...folders.values()].find((f) => f.key === ask.project) ?? null;
	const day = ask.day === null ? null : formatDate(dayStart(ask.day));
	const days = ask.day === null ? lastDays(around.now, SPANS$1[ask.span]).map(dayKey) : [ask.day];
	const talks = ask.day === null || ask.day >= oldestKey(around.now);
	const totals = totalsOf(b, folders, days);
	const total = picked ? totals.get(picked.key)?.weight ?? 0 : [...totals.values()].reduce((sum, t) => sum + t.weight, 0);
	const dirs = new Map(Object.values(b.projects).map((p) => [p.id, p.dir]));
	const talked = [];
	const lines = [];
	for (const [session, c] of Object.entries(b.conversations)) {
		const folder = folders.get(c.project);
		if (picked && folder?.key !== picked.key) continue;
		const spent = spentOn(c, days);
		if (spent.all <= 0) continue;
		const name = around.privacy ? null : c.title;
		talked.push({
			name,
			spent,
			pane: around.open.get(session)
		});
		const dir = dirs.get(c.project) ?? null;
		lines.push(conversationLine(session, c, spent, folder, dir, picked !== null, around));
	}
	const byProject = picked === null && (ask.by === "projects" || !talks);
	const rows = byProject ? rowsOf([...totals.values()].map((t) => projectLine(t, around, day !== null, talks)), total, ask.all, null) : rowsOf(lines, total, ask.all, around.privacy ? "Conversation" : null);
	return {
		state: "ready",
		view: {
			year: yearView(b, folders, picked, {
				...ask,
				whole: ask.whole && tall
			}, around.now),
			wider: tall,
			project: picked?.name ?? null,
			day,
			choice: picked === null && talks,
			rows,
			empty: !talks ? LONG_AGO : day === null ? NOTHING[ask.span] : `Nothing used on ${day}.`,
			tip: day !== null || ask.span === "today" || total <= 0 ? null : tipOf(talked, total, !byProject)
		}
	};
}

// src/core/pages.ts
/**
* The menu's order: first what's about Claude (your use now, where it went and
* what it puts out), then what's around you (the network and the calendars'
* dates), and Settings at the end.
*/
const MENU = [
	"claude",
	"logbook",
	"co2",
	"network",
	"dates",
	"settings"
];
const PAGE_NAMES = {
	claude: "Claude",
	logbook: "Logbook",
	co2: "CO₂",
	network: "Network",
	dates: "Dates",
	settings: "Settings"
};
function isPage(v) {
	return MENU.some((page) => page === v) || SETTINGS_GROUPS.some((g) => v === `settings/${g.id}`);
}
function isHomePage(v) {
	return v !== "settings" && MENU.some((page) => page === v);
}
/** A page to open the panel on again, from what was saved; Claude's for anything else. */
function homePage(v) {
	return isHomePage(v) ? v : "claude";
}
/** The group of Settings a page is; null for its list, and for other pages. */
function groupOf(page) {
	return SETTINGS_GROUPS.find((g) => page === `settings/${g.id}`)?.id ?? null;
}
/**
* Whether a click on the status bar item for `page` closes the panel rather
* than showing that page: it's a second click on what opened the panel,
* wherever the menu went since, or the page is showing already.
*/
function clickCloses(page, open) {
	return open !== null && (open.by === page || open.page === page);
}

// src/core/unsaved.ts
/** Failed or cut-short saves in a row before it waits for the next change. */
const MAX_TRIES = 5;
var Unsaved = class {
	waiting = {};
	writing = false;
	tries = 0;
	/** Keeps a change until it's written; a newer value for the same thing wins. */
	add(change) {
		this.waiting = {
			...this.waiting,
			...change
		};
		this.tries = 0;
	}
	/**
	* What to write now, or null: nothing waits, a save is under way, or saving
	* keeps failing. After it, call `ended` however the save stops.
	*/
	take() {
		if (this.writing || this.tries >= MAX_TRIES) return null;
		if (Object.keys(this.waiting).length === 0) return null;
		this.writing = true;
		this.tries++;
		return this.waiting;
	}
	/** `change` is in the file. What came in while it was written still waits. */
	written(change) {
		if (this.waiting === change) this.waiting = {};
	}
	/** The save stopped: done, failed, or cut short by its copy closing. */
	ended() {
		this.writing = false;
	}
};

// src/host/ui-state.ts
const file = () => `${paths().configDir}/ui.json`;
function spanOf(v) {
	return v === "sevenDay" || v === "days" ? v : "fiveHour";
}
function countOf(v) {
	return typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : 0;
}
/** ui.json's fields that make sense; for the others what a fresh Cockpit shows. */
function parseUi(text) {
	let v = null;
	try {
		v = JSON.parse(text ?? "null");
	} catch {}
	const field = (key) => typeof v === "object" && v !== null ? Object.getOwnPropertyDescriptor(v, key)?.value : null;
	return {
		panelTab: homePage(field("panelTab")),
		glideSpan: spanOf(field("glideSpan")),
		logSpan: SPAN_CHOICES.find((c) => c.value === field("logSpan"))?.value ?? FIRST_ASK.span,
		logBy: BY_CHOICES.find((c) => c.value === field("logBy"))?.value ?? FIRST_ASK.by,
		logWhole: field("logWhole") === true,
		surprises: countOf(field("surprises")),
		ownBar: keptBar(field("ownBar"))
	};
}
/** What the panel showed last. */
async function loadUi() {
	return parseUi(await readTextFile(file()).catch(() => null));
}
async function write(change) {
	await fs.mkdir(paths().configDir, { recursive: true });
	const current = await readTextFile(file()).catch(() => null);
	const next = {
		...parseUi(current),
		...change
	};
	await writeTextFile(file(), `${JSON.stringify(next, null, 2)}\n`, current);
}
const unsaved = new Unsaved();
const jobs = new Jobs();
/** Remembers part of what the panel shows, for `tickUi` to save. */
function saveUi(change) {
	unsaved.add(change);
}
/**
* Called by every copy when it opens and every second: writes what's waiting.
* If this copy closes first, the next one does.
*/
function tickUi(view, cx) {
	const change = unsaved.take();
	if (change === null) return;
	jobs.run(view, cx, async () => {
		await write(change);
		unsaved.written(change);
	}, () => unsaved.ended());
}
/** The copy `view` closed: a save it was doing is over. */
function detachUi(view) {
	jobs.release(view);
}
/** The key the panel's tab was kept under in localStorage, before ui.json. */
const OLD_KEY = "cockpit.panelTab";
/**
* Deletes the stores the panel's tab left in Cockpit's data folder, one per
* panel height: Herdr's localStorage files (store-<16 hex>.json) that hold
* that one key and nothing else.
*/
async function removeOldTabStores() {
	const dir = paths().configDir;
	const names = await fs.readdir(dir).catch(() => []);
	for (const name of names) {
		if (!/^store-[0-9a-f]{16}\.json$/.test(name)) continue;
		const text = await readTextFile(`${dir}/${name}`).catch(() => null);
		let keys = [];
		try {
			const v = JSON.parse(text ?? "null");
			keys = typeof v === "object" && v !== null && !Array.isArray(v) ? Object.keys(v) : [];
		} catch {
			continue;
		}
		if (keys.length === 1 && keys[0] === OLD_KEY) await fs.unlink(`${dir}/${name}`).catch(() => null);
	}
}

// src/core/demo-logbook.ts
const YEAR = 366;
const PROJECTS = [
	{
		name: "shop-api",
		from: 170,
		to: 0,
		often: .8,
		much: 1
	},
	{
		name: "website",
		from: 330,
		to: 0,
		often: .6,
		much: .75
	},
	{
		name: "mobile-app",
		from: 95,
		to: 0,
		often: .55,
		much: .6
	},
	{
		name: "infra",
		from: YEAR,
		to: 0,
		often: .22,
		much: .5
	},
	{
		name: "design-system",
		from: YEAR,
		to: 0,
		often: .12,
		much: .4
	},
	{
		name: "old-shop",
		from: YEAR,
		to: 200,
		often: .7,
		much: .9
	}
];
/** Days back without any work: a holiday, and a long weekend. */
const OFF = [[165, 150], [6, 5]];
const talk = (title, project, [from, to], much, { big = .1, long = .06, breaks = 0 } = {}) => ({
	title,
	project,
	from,
	to,
	much,
	big,
	long,
	breaks
});
/** The first five are the sample's open agents, in their order. */
const CONVERSATIONS = [
	talk("Move the auth checks into one middleware", 0, [2, 0], 1.6, {
		big: .31,
		long: .14
	}),
	talk("New landing page", 1, [4, 0], 1.2),
	talk("Fix the flaky checkout tests", 0, [0, 0], .6),
	talk("Rewrite the guides", 1, [8, 0], .4),
	talk("Database migrations", 0, [6, 0], .5, { breaks: 1 }),
	talk("Checkout rewrite", 0, [26, 3], 3, {
		big: .71,
		long: .33
	}),
	talk("Rate limits", 0, [30, 14], 1, { breaks: 4 }),
	talk("Offline mode", 2, [28, 1], 2, {
		big: .54,
		long: .26
	}),
	talk("Push notifications", 2, [19, 9], .8),
	talk("Better search", 1, [30, 10], 1.1, { breaks: 2 }),
	talk("Product page speed", 1, [21, 12], .7),
	talk("Faster builds", 3, [30, 0], 1),
	talk("Backups", 3, [17, 8], .6),
	talk("Dark mode colors", 4, [30, 0], 1)
];
/** A number between 0 and 1, the same for the same two. */
function roll$1(a, b) {
	let x = Math.imul(a * 7919 + b * 104729 + 17, 0x9e3779b1) >>> 0;
	x ^= x >>> 15;
	x = Math.imul(x, 0x85ebca77) >>> 0;
	return ((x ^ x >>> 13) >>> 0) / 2 ** 32;
}
/** What a project weighs on the day `back` days ago; 0 on a day without it. */
function weightOf(p, index, back, weekend) {
	if (back > p.from || back < p.to) return 0;
	if (OFF.some(([from, to]) => back <= from && back >= to)) return 0;
	if (back > 0 && roll$1(back, index) >= p.often * (weekend ? .3 : 1)) return 0;
	return p.much * (.15 + 1.3 * roll$1(back, index + 9) ** 2);
}
/** Of a heavy day in the sample: thousandths of a dollar, and new tokens. */
const WEIGHT = 4e4;
const TOKENS = 21e5;
function sample(now) {
	const b = {
		...emptyLogbook(),
		listedAt: now,
		scanned: true
	};
	PROJECTS.forEach(({ name }, i) => {
		b.projects[`-home-you-${name}`] = {
			id: String(i + 1),
			dir: `/home/you/${name}`
		};
	});
	CONVERSATIONS.forEach((c, i) => {
		b.conversations[`demo-${i + 1}`] = {
			project: String(c.project + 1),
			title: c.title,
			named: false,
			at: now,
			days: {}
		};
	});
	const midnights = lastDays(now, YEAR);
	midnights.forEach((midnight, i) => {
		const back = midnights.length - 1 - i;
		const day = dayKey(midnight);
		const weekend = [0, 6].includes((/* @__PURE__ */ new Date(midnight * 1e3)).getDay());
		PROJECTS.forEach((p, project) => {
			const much = weightOf(p, project, back, weekend);
			if (much === 0) return;
			(b.days[day] ??= {})[project + 1] = [much * WEIGHT, Math.round(much * TOKENS)];
			if (back >= 31) return;
			const having = CONVERSATIONS.filter((c) => c.project === project);
			const those = having.filter((c) => back <= c.from && back >= c.to);
			const used = those.length > 0 ? those : having.slice(-1);
			const total = used.reduce((sum, c) => sum + c.much, 0);
			for (const c of used) {
				const all = much * WEIGHT * c.much / total;
				const kept = b.conversations[`demo-${CONVERSATIONS.indexOf(c) + 1}`];
				if (!kept) continue;
				const broke = back - c.to < c.breaks ? 1 : 0;
				const spent = {
					all,
					big: all * c.big,
					long: all * c.long,
					cold: broke * all * .3
				};
				kept.days[day] = {
					...nothingSpent(),
					...spent,
					breaks: broke
				};
				kept.at = back === 0 ? now : midnight + 61200;
			}
		});
	});
	return b;
}
let last$1 = null;
/** The sample as of `now` (unix seconds), made once a day. */
function demoLogbook(now) {
	const day = dayKey(now);
	if (last$1?.day !== day) last$1 = {
		day,
		book: sample(now)
	};
	return last$1.book;
}

// src/core/spoken.ts
/** Before and after a number with a unit, so a name such as "api-2m" stays as it is. */
const BEFORE = String.raw`(?<=^|[\s(<$+−])`;
const AFTER = String.raw`(?=$|[\s,.;:!?)/])`;
const count$1 = (n, one) => `${n} ${one}${n === "1" ? "" : "s"}`;
/** "2h 50m", "1h36m", "3d 4h", "45s": spelled out. */
const TIME = new RegExp(String.raw`${BEFORE}(?:(\d+)d ?)?(?:(\d+)h ?)?(?:(\d+)m)?${AFTER}`, "g");
const SECONDS = new RegExp(String.raw`${BEFORE}(\d+)s${AFTER}`, "g");
const LARGE = new RegExp(String.raw`${BEFORE}(\d+(?:\.\d+)?)([kM])${AFTER}`, "g");
/** Signs without a sound, or with a wrong one, and what's said for them; in this order. */
const SIGNS = [
	[/[▲▼◆✓✗↻↓↑›] ?/gu, ""],
	[/≈ ?/g, "about "],
	[/\/h\b/g, " per hour"],
	[/ ?\/ ?min\b/g, " per minute"],
	[/\bpts\b/g, "points"],
	[/\bavg\b/g, "average"],
	[/\bms\b/g, "milliseconds"],
	[/\bMbit\/s/g, "megabits per second"],
	[/\bGbit\/s/g, "gigabits per second"],
	[/CO₂/g, "CO2"],
	[/\bPR (?=\d)/g, "pull request "],
	[/\bMR (?=\d)/g, "merge request "],
	[/<(?=\d)/g, "less than "],
	[/\s*·\s*/g, ", "],
	[/…/g, ""],
	[/\s+/g, " "]
];
/** Texts already put into words: most stay the same from one drawing to the next. */
const known = /* @__PURE__ */ new Map();
const KNOWN_MOST = 1e3;
/** One of the panel's texts as it's read aloud. */
function spoken(text) {
	const before = known.get(text);
	if (before !== void 0) return before;
	if (known.size >= KNOWN_MOST) known.clear();
	const said = inWords(text);
	known.set(text, said);
	return said;
}
function inWords(text) {
	let said = text;
	for (const [sign, word] of SIGNS) said = said.replace(sign, word);
	return said.replace(TIME, (all, d, h, m) => {
		const parts = [
			d && count$1(d, "day"),
			h && count$1(h, "hour"),
			m && count$1(m, "minute")
		];
		return parts.some(Boolean) ? parts.filter(Boolean).join(" ") : all;
	}).replace(SECONDS, (_all, s) => count$1(s, "second")).replace(LARGE, (_all, n, unit) => unit === "k" ? `${n} thousand` : `${n} million`).trim();
}
/** Parts of a sentence, without the ones that aren't there. */
const listed = (...parts) => parts.filter(Boolean).join(", ");
/** Sentences one after the other, each with a full stop. */
const told = (...sentences) => sentences.filter((s) => Boolean(s)).map((s) => /[.!?]$/.test(s) ? s : `${s}.`).join(" ");
/** The answer at the top, whole. Its detail goes on with the title ("at 16:39, …"), or is a sentence of its own. */
function outlookSaid({ title, detail, more }) {
	return /^[A-Z]/.test(detail) ? told(title, detail, more?.text) : told(listed(title, detail), more?.text);
}
/** The speed, with its limit: also the status bar's tooltip. */
function speedSaid(t) {
	if (t.perMin === null) return "Speed: waiting for Claude Code's transcripts";
	const limit = t.limitLabel ? ` · speed limit ≈ ${t.limitLabel}` : t.learning ? " · learning the speed limit" : "";
	return `Speed: ${t.label} ${t.unit}${limit}`;
}
/** A limit: what's left, against the glide path, until when. Also the status bar's tooltip. */
function limitSaid(f) {
	return [
		`${f.title} limit: ${f.value}`,
		f.glide ? `${f.glide.label.slice(2)} the glide path` : null,
		f.reset,
		f.note
	].filter(Boolean).join(" · ");
}
/** The glide path chart. */
function glideSaid(g) {
	const which = g.span === "sevenDay" ? "week" : "5-hour window";
	return told(`Glide path of the ${which} from ${g.openedLabel} to ${g.resetLabel}`, listed(`${formatPercent(g.usedPct)} used`, g.glide.label, g.usual?.text));
}
const STATUS = {
	working: "working",
	blocked: "waiting for you",
	done: "done",
	idle: "idle"
};
/** An agent's row: who it is and what it's doing, then what its columns say. */
function agentSaid(r, columns) {
	return told(listed(r.name, r.space === r.name ? null : `in ${r.space}`, r.model), r.doing ? listed(r.doing.text, r.doing.time) : listed(r.ask ?? STATUS[r.status], r.hold?.label ?? (r.landing && "landing")), r.pr?.label, listed(...columns), !r.reported && "no numbers yet");
}
/** What an agent's columns say, by their setting; null where the row has only a dash. */
const COLUMNS_SAID = {
	context: (r) => r.ctxPct !== null && `context ${formatPercent(r.ctxPct)} full`,
	speed: (r) => r.speedPerMin !== null && `${formatTokens(r.speedPerMin)} tokens / min`,
	share: (r) => r.share !== null && `${r.shareLabel} of this 5-hour window`,
	cost: (r) => r.costUsd !== null && formatUsd(r.costUsd),
	lines: (r) => (r.linesAdded !== null || r.linesRemoved !== null) && `${r.linesAdded ?? 0} lines added and ${r.linesRemoved ?? 0} removed`,
	cache: (r) => r.cache !== null && `cache ${r.cache.replace(" ≈ ", ", to go on costs about ")}`
};
/** A warning and what it's about. */
function lightSaid({ name, detail }) {
	return `${name}: ${detail}`;
}
/** A calendar's next four weeks. */
function laneSaid(l) {
	return `${l.label}: ${l.marks.length === 0 ? "nothing in the next four weeks" : told(...l.marks.map((m) => m.tip))}`;
}
/** A date in the list. */
function dateSaid(r) {
	return told(`${r.date}: ${listed(r.name, r.about, r.aside)}`);
}
/** A project's line in the Logbook, or a conversation's. */
function logSaid(r) {
	return told(listed(r.name, r.label), listed(r.note, r.warn), r.tip);
}

// src/core/focus.ts
const ARROWS = {
	left: -1,
	up: -1,
	right: 1,
	down: 1
};
const isArrow = (key) => Object.hasOwn(ARROWS, key);
/** Where Tab (1) or Shift-Tab (-1) goes from `at`, round in a circle; null when there's nowhere. */
function tabFrom(stops, at, by) {
	const ways = /* @__PURE__ */ new Map();
	for (const stop of stops) {
		if (stop.group === void 0) continue;
		const way = ways.get(stop.group);
		if (way === void 0 || stop.id === at || stop.door && way.id !== at) ways.set(stop.group, stop);
	}
	const tabs = stops.filter((s) => s.group === void 0 || ways.get(s.group) === s);
	if (tabs.length === 0) return null;
	const from = tabs.findIndex((s) => s.id === at);
	const to = from < 0 && by < 0 ? -1 : from + by;
	return tabs.at(to % tabs.length)?.id ?? null;
}
/** Where an arrow goes from `at`: through its group, or to the next control, as Tab does. */
function arrowFrom(stops, at, arrow) {
	const by = ARROWS[arrow];
	const me = stops.find((s) => s.id === at);
	const group = stops.filter((s) => s.group !== void 0 && s.group === me?.group);
	if (me === void 0 || group.length < 2) return tabFrom(stops, at, by);
	const from = group.indexOf(me);
	const { across } = me;
	if (across === void 0 || arrow === "left" || arrow === "right") return group.at((from + by) % group.length)?.id ?? null;
	const row = (i) => Math.floor(i / across);
	if (arrow === "up") return group[from - across]?.id ?? me.id;
	return row(from) === row(group.length - 1) ? me.id : group[Math.min(from + across, group.length - 1)]?.id ?? me.id;
}
/**
* Where the keyboard goes when the panel shows other controls: `before` were
* the last ones, `now` are these. It stays where it is if that's still there,
* and while there are none at all.
*/
function settle(before, now, place) {
	const { at, trail } = place;
	const shown = new Set(now.map((s) => s.id));
	const rest = trail.filter((id) => !shown.has(id));
	if (shown.has(at)) return {
		at,
		trail: rest
	};
	const opener = trail.findLast((id) => shown.has(id));
	if (opener !== void 0) return {
		at: opener,
		trail: rest
	};
	const back = now.find((s) => s.back && !before.some((b) => b.id === s.id));
	if (back !== void 0) return {
		at: back.id,
		trail: [...trail, at]
	};
	const was = before.findIndex((s) => s.id === at);
	const near = (was < 0 ? [] : [...before.slice(was + 1), ...before.slice(0, was).toReversed()]).find((s) => shown.has(s.id));
	if (near !== void 0) {
		const { id, group } = near;
		return {
			at: (group === void 0 || group === before[was]?.group ? void 0 : now.find((s) => s.group === group && s.door))?.id ?? id,
			trail
		};
	}
	const door = now.find((s) => s.door) ?? now[0];
	return door === void 0 ? place : {
		at: door.id,
		trail: [...trail, at]
	};
}

// src/ui/tokens.ts
/** Text sizes, px. */
const TEXT = {
	/** Tick labels and light pills. */
	micro: 10.5,
	/** Secondary lines: resets, hints, cache, column heads. */
	meta: 11,
	/** Section titles, as Herdr's "Agents" header. */
	section: 11.5,
	/** Rows, labels and values. */
	body: 12.5,
	/** Window titles. */
	title: 14,
	/** The answer at the top of Claude's page, and today's CO₂. */
	hero: 26,
	/** Herdr's status bar. */
	strip: 11.8
};
/** Spacing, px; `section` is between a page's sections. */
const SPACE = {
	xs: 4,
	sm: 6,
	md: 8,
	lg: 12,
	xl: 16,
	section: 20
};
/** Corner radii, px. `window` is the inside of Herdr's own frame around the panel. */
const RADIUS = {
	sm: 4,
	md: 6,
	lg: 8,
	window: 7
};
/** Fixed sizes, px. */
const SIZE = {
	/** Height of a page's top bar, and of the menu along the panel's bottom edge. */
	header: 44,
	menu: 40,
	/** Settings' gear at the menu's end, and the width of its place. */
	menuIcon: 16,
	menuGear: 52,
	/** Square of an icon button, and the icon in it. */
	iconButton: 26,
	icon: 15,
	/** Height of buttons and of a list row. */
	button: 26,
	row: 28,
	/** An agent row with its "now doing" line. */
	row2: 40,
	/** The speed bar's height, plain, and with a moving look. */
	tape: 10,
	band: 36,
	/** The arrow at the speed limit, under the speed bar, and under the status bar's. */
	limitArrow: {
		width: 10,
		height: 6
	},
	limitArrowSmall: {
		width: 5,
		height: 3
	},
	/** Padding of the panel's content. */
	pad: 16,
	/** The panel's width; its height follows what it shows. */
	panelWidth: 460,
	/** The tallest the panel gets when the screen's size isn't known. */
	panelHeight: 640,
	/** The effort dropdown, and the model one, with six versions in a row. */
	dropdownWidth: 220,
	modelsWidth: 292
};
/**
* Lines up a smaller text with a bigger one in a row. GPUI gives each line a
* box 1.618 × its size tall and doesn't align baselines itself: with the boxes'
* bottoms aligned (`items_end`), Geist's baseline sits 0.454 × the size above
* the bottom, so the smaller text needs lifting by the difference.
*/
function baselineLift(big, small) {
	return Math.round(.454 * (big - small) * 10) / 10;
}
/** The small words beside a big number, or a plain one, on its baseline. */
const HERO_LIFT = baselineLift(TEXT.hero, TEXT.meta);
const BODY_LIFT = baselineLift(TEXT.body, TEXT.meta);

// src/ui/keyboard.ts
const KEYS = "CockpitKeys";
const NEXT = "cockpit_next";
const PREVIOUS = "cockpit_previous";
/** Herdr asks again this soon, ms, when the keyboard should come in and nothing took it. */
const AGAIN_MS = 300;
/** When it should go elsewhere, how often Herdr is asked for that, ms, and how many times. */
const LEAVE_MS = 50;
const LEAVE_TRIES = 10;
/** Page Up and Page Down go by this much of what's in sight. */
const PAGE_SHARE = .85;
/** How long after a key the names stay in a screen reader's sight, ms: see `awake`. */
const AWAKE_MS = 6e4;
/** Far enough for something to move that long, px. */
const AWAKE_WAY = 1e3;
/** Where it does that: on the bare ground at the top bar's left end, px from the top. */
const AWAKE_AT = SIZE.header / 2;
/** The board of the copy that's being drawn; null for the status bar, which takes no keys. */
let drawing = null;
const boardNow = () => drawing;
/**
* Every copy says this first when it's drawn. (Not once it's done: Herdr stops
* a drawing that takes too long wherever it is, without a word.)
*/
function drawFor(board) {
	drawing = board;
}
/** Tab is Herdr's own, so the panel has to ask for it. Once is enough for every copy. */
let bound = false;
function bindTab(cx) {
	if (bound) return;
	bound = true;
	cx.bind_keys([{
		keystroke: "tab",
		action: NEXT,
		context: KEYS
	}, {
		keystroke: "shift-tab",
		action: PREVIOUS,
		context: KEYS
	}]);
}
/** Follows the keyboard through one copy of the panel. */
var Board = class {
	cx;
	inWindow;
	onEscape;
	onLeave;
	/** Has the keyboard while this copy does: tracked by the control it's on, or by the whole panel. */
	keys;
	/** What scrolls on the page. */
	scroll;
	/** The control with the keyboard. Null while that's elsewhere, or on a window as a whole. */
	place = null;
	/** The one it was on before that, or that was clicked last. */
	last = null;
	/** The controls of the last complete drawing, in its order, and those of the one that's being made. */
	stops = [];
	sheet = [];
	/** How many of these know their line. */
	lined = 0;
	look = {
		ring: "#000",
		ground: "#000"
	};
	/** Goes up when the names start over, and is in their ids: see `awake`. */
	round = 0;
	/** The keyboard goes to `place` once that's drawn. */
	coming = false;
	cameAt = 0;
	/** It goes elsewhere in a moment: see `leave`. */
	leaving = false;
	/** A list is open over the page, and it's what the keyboard came in for: it goes back when that closes. */
	listing = false;
	lent = false;
	/** Where Page Up or Page Down goes, from the page's top, px. */
	edge = null;
	/** Which end `awake` moves to, when that changed last, and whether Herdr's window is the active one. */
	far = false;
	keyAt = 0;
	active = true;
	/**
	* `cx` is the one of `init`: Herdr makes handles only there. A click in a
	* window brings the keyboard in. `onEscape` tells whether it did something;
	* `onLeave` has Herdr send the keyboard elsewhere.
	*/
	constructor(cx, inWindow, onEscape, onLeave) {
		this.cx = cx;
		this.inWindow = inWindow;
		this.onEscape = onEscape;
		this.onLeave = onLeave;
		this.keys = cx.focus_handle();
		this.scroll = ScrollHandle.new();
		bindTab(cx);
	}
	/**
	* Draws the panel, whose controls `build` makes. When the one with the
	* keyboard is gone, that goes on to another, and it's built `again`.
	*/
	draw(look, build) {
		this.look = look;
		const before = this.stops;
		const listed = this.listing;
		let el = this.built(() => build(false));
		if (this.place !== null) {
			const { at } = this.place;
			this.place = settle(before, this.stops, this.place);
			if (this.place.at !== at) {
				this.reveal();
				el = this.built(() => build(true));
			}
		}
		this.edge = null;
		if (this.listing && !listed && (this.leaving || !this.keys.is_focused())) {
			this.leaving = false;
			this.lent = this.coming = true;
		}
		if (this.leaving) return this.held(el);
		if (this.coming) Promise.resolve().then(() => this.arrive());
		if (this.lent && !this.listing) Promise.resolve().then(() => this.giveBack());
		return el.when(this.whole, (it) => it.track_focus(this.keys)).when(this.place !== null, (it) => it.child(this.awake())).key_context(KEYS).on_action(NEXT, () => this.tab(1)).on_action(PREVIOUS, () => this.tab(-1)).on_key_down(({ keystroke }, cx) => {
			if (keystroke === "escape" ? this.onEscape(cx) : this.key(keystroke)) cx.stop_propagation();
		});
	}
	/** Holds the keyboard in `el`, which doesn't hear it: at a speck of it, so a press on it doesn't count. */
	held(el) {
		return el.child(div$1().absolute().top(0).left(0).size(1).track_focus(this.keys));
	}
	built(build) {
		this.start();
		this.listing = false;
		const el = build();
		this.stops = this.sheet;
		return el;
	}
	start() {
		this.sheet = [];
		this.lined = 0;
	}
	/**
	* The controls built from now on are a list's, open over the page: the only
	* ones. It gets the keyboard too, if a click opened it, so Escape closes it.
	*/
	list() {
		this.start();
		this.listing = true;
	}
	/** A control is there. Returns whether the keyboard is on it. */
	add(stop) {
		this.sheet.push({
			...stop,
			line: null
		});
		return stop.id === this.place?.at;
	}
	/** The controls built since the last call are in this line of what scrolls, or in none of it. */
	line(line) {
		for (const stop of this.sheet.slice(this.lined)) stop.line = line;
		this.lined = this.sheet.length;
	}
	/** Has the keyboard scroll `el`, which has this many lines in it. */
	scrolls(el, lines) {
		const { edge, scroll } = this;
		if (edge === null) return el.track_scroll(scroll);
		scroll.scroll_to_item(lines);
		return el.track_scroll(scroll).child(div$1().absolute().left(0).top(edge).size(1));
	}
	/** Has the control its line in what scrolls? Brings that into sight. */
	reveal() {
		const line = this.stops.find((s) => s.id === this.place?.at)?.line;
		if (typeof line === "number") this.scroll.scroll_to_item(line);
	}
	/** The control that gets the keyboard is drawn. Another drawing sets `awake` going. */
	arrive() {
		if (!this.coming) return;
		this.coming = false;
		this.keys.focus();
		this.stayAwake();
		this.cx.notify();
	}
	/** The list that the keyboard came in for has closed. A click elsewhere may have taken it along. */
	giveBack() {
		if (!this.lent || this.listing) return;
		this.lent = false;
		if (this.keys.is_focused()) this.leave();
	}
	/** The keyboard is here, but not on a control: it's on the panel as a whole. */
	get whole() {
		const { place, stops } = this;
		return place === null ? this.inWindow || this.lent : !stops.some((s) => s.id === place.at);
	}
	/**
	* Keeps the panel's names in a screen reader's sight while the keyboard is
	* here. Herdr drops a mod's names in every frame that doesn't draw the mod
	* (a terminal that prints is enough), and a screen reader ignores a name that
	* comes back. So something unseen moves for a minute after every key, and
	* the names start over, by `round`, once that has stopped.
	*/
	awake() {
		return div$1().absolute().top(AWAKE_AT).left(1).size(1).overflow_hidden().when(this.active, (el) => el.child(div$1().id("awake").absolute().top(0).left(this.far ? AWAKE_WAY : 0).size(1).bg(this.look.ground).transition("left", {
			duration: AWAKE_MS,
			easing: "linear"
		})));
	}
	stayAwake() {
		const now = Date.now();
		if (now - this.keyAt > AWAKE_MS) this.round += 1;
		this.keyAt = now;
		this.far = !this.far;
	}
	/** What another copy needs to take over the keyboard; null while it's elsewhere. */
	get memory() {
		const { place, last, stops } = this;
		return this.keys.is_focused() ? {
			place,
			last,
			stops
		} : null;
	}
	/** Takes over the keyboard. */
	take({ place, last, stops }) {
		this.place = place;
		this.last = last;
		this.stops = stops;
		this.leaving = false;
		this.coming = place !== null;
		if (this.inWindow) this.keys.focus();
		this.cx.notify();
	}
	/** The keyboard comes in: to the control it was on last, or else to `door`. */
	come(door) {
		const { at, trail } = this.from ?? {
			at: door,
			trail: []
		};
		const now = Date.now();
		const again = now - this.cameAt < AGAIN_MS;
		this.cameAt = now;
		this.place = {
			at: !again && this.stops.some((s) => s.id === at) ? at : door,
			trail
		};
		this.leaving = false;
		this.coming = true;
		this.round += 1;
		this.reveal();
		this.cx.notify();
	}
	/**
	* Sends it elsewhere. Herdr takes a moment for that, and stays when the panel
	* is drawn again meanwhile, as any key it hears has it do. So it stops to
	* hear them first, and asks until the keyboard is gone.
	*/
	leave() {
		if (this.leaving) return;
		this.last = this.from;
		this.place = null;
		this.coming = false;
		this.leaving = true;
		this.cx.notify();
		const ask = async (cx) => {
			for (let i = 0; i < LEAVE_TRIES && this.leaving && this.keys.is_focused(); i++) {
				this.onLeave();
				await cx.sleep(LEAVE_MS);
			}
			if (!this.leaving) return;
			this.leaving = false;
			if (this.keys.is_focused()) this.place = this.last;
			this.cx.notify();
		};
		this.cx.spawn(ask, { owner: null });
	}
	/** The panel closes, and there's nothing left to ask for. */
	close() {
		this.leaving = false;
	}
	/** Every second: has the keyboard gone elsewhere? Has Herdr's window become the `active` one, or another? */
	tick(active) {
		if (this.place === null || this.coming) return;
		if (!this.keys.is_focused()) {
			this.last = this.place;
			this.place = null;
		} else if (active === this.active) return;
		this.active = active;
		this.round += 1;
		this.cx.notify();
	}
	/** A press with the mouse: on a control, or somewhere else. The ring, if there's one, goes along. */
	press(id) {
		if (id !== null) {
			const to = {
				at: id,
				trail: this.from?.trail ?? []
			};
			if (this.place === null) this.last = to;
			else this.place = to;
			this.cx.notify();
		}
		if (this.inWindow) this.keys.focus();
	}
	/** The panel shows another page: from its top, and the keyboard comes in at its name again. */
	turn() {
		this.scroll.scroll_to_item(0);
		this.last = null;
		if (!this.keys.is_focused()) this.place = null;
	}
	/** The control the keyboard is on, or comes from. */
	get from() {
		return this.place ?? this.last;
	}
	go(to) {
		if (to === null) return;
		const first = this.listing && this.place === null ? this.last : null;
		this.place = first ?? {
			at: to,
			trail: this.from?.trail ?? []
		};
		this.stayAwake();
		this.reveal();
		this.cx.notify();
	}
	tab(by) {
		this.go(tabFrom(this.stops, this.from?.at ?? null, by));
	}
	/** Any key but Escape. Returns whether it was one of the panel's: Enter and Space click by themselves. */
	key(keystroke) {
		if (isArrow(keystroke)) this.go(arrowFrom(this.stops, this.from?.at ?? null, keystroke));
		else if (keystroke === "tab") this.tab(1);
		else if (keystroke === "shift-tab") this.tab(-1);
		else if (keystroke === "pagedown") this.page(1);
		else if (keystroke === "pageup") this.page(-1);
		else {
			if (this.place !== null) this.stayAwake();
			this.cx.notify();
			return false;
		}
		return true;
	}
	/** Page Down (1) or Page Up (-1): what's in sight moves, the keyboard stays where it is. */
	page(by) {
		const top = this.scroll.offset().y;
		const seen = this.scroll.viewport_size().height;
		const most = this.scroll.content_size().height - 1;
		const edge = by > 0 ? top + seen * 1.85 : top - seen * PAGE_SHARE;
		this.edge = Math.max(0, Math.min(most, edge));
		this.stayAwake();
		this.cx.notify();
	}
};

// src/ui/controls.ts
/** A press with any mouse button that gets to Herdr takes the keyboard from where it is. */
const stop = (_e, cx) => cx.stop_propagation();
/** Keeps the presses on `el` to itself, so the keyboard stays where it is. */
function calm$1(el) {
	return el.on_mouse_down("left", stop).on_mouse_down("right", stop).on_mouse_down("middle", stop);
}
/** The unseen control for one of ours: it has the name, takes the clicks, and shows when the keyboard is on it. */
function layer$1(id, said, onClick) {
	const { name, role, on, ticked, picked, group, across, back, aside, door = picked } = said;
	const board = boardNow();
	const here = board?.add({
		id,
		group,
		across,
		back,
		door
	}) ?? false;
	const key = `key-${id}-${board?.round ?? 0}`;
	const changed = (_now, cx) => onClick(cx);
	const named = (on !== void 0 ? Checkbox.new(key).role("switch").checked(on).on_change(changed) : ticked !== void 0 ? Checkbox.new(key).checked(ticked).on_change(changed) : picked !== void 0 && role === void 0 ? Radio.new(key).checked(picked).on_change(changed) : Button.new(key).role(role ?? "button").on_click((_e, cx) => {
		cx.stop_propagation();
		onClick(cx);
	})).absolute().cursor_pointer().tab_stop(false).accessibility_label(spoken(name)).on_mouse_down("left", (_e, cx) => {
		cx.stop_propagation();
		board?.press(id);
	}).on_mouse_down("right", (_e, cx) => {
		cx.stop_propagation();
		aside?.(cx);
	}).on_mouse_down("middle", stop);
	if (board === null || !here) return named;
	const { ring } = board.look;
	return named.track_focus(board.keys).focus((s) => s.border_2().border_color(ring).rounded(RADIUS.md));
}
/**
* Takes the clicks on `el` and stops the presses, so a press on it inside the
* panel window clicks rather than drags the window.
*/
function catches(el, onClick) {
	const board = boardNow();
	return el.cursor_pointer().on_mouse_down("left", (_e, cx) => {
		cx.stop_propagation();
		board?.press(null);
	}).on_click((_e, cx) => {
		cx.stop_propagation();
		onClick?.(cx);
	});
}
/** Makes `el` a control, known by `id`: a click on it does something, and it has a name. */
function control(id, el, said, onClick) {
	const all = typeof said === "string" ? { name: said } : said;
	return withLayer(id, catches(el.id(id), onClick), all, onClick);
}
function withLayer(id, el, said, onClick) {
	const out = said.bare && boardNow()?.place?.at === id ? -4 : 0;
	return el.relative().child(layer$1(id, said, onClick).top(out).right(out).bottom(out).left(out));
}
/**
* Makes `el` one of very many small controls, whose clicks their parent takes
* (`controlAt`). A layer on each would be slow: only the door to them has one,
* and the one with the keyboard.
*/
function oneOfMany(id, el, said, onClick) {
	const board = boardNow();
	if (said.door || board?.place?.at === id) return withLayer(id, el, said, onClick);
	board?.add({
		id,
		group: said.group,
		across: said.across
	});
	return el;
}
/** Where a press on `controlAt` was; a click tells only that there was one. */
let pressedAt = null;
/** A control made of many small parts: its click tells where in it the press was, 0–1 both ways. */
function controlAt(id, el, onClick) {
	const board = boardNow();
	return el.id(id).on_mouse_down("left", (e, cx) => {
		cx.stop_propagation();
		board?.press(null);
		const { local_position: at, bounds } = e;
		pressedAt = at && bounds ? {
			id,
			x: at.x / bounds.width,
			y: at.y / bounds.height
		} : null;
	}).on_click((_e, cx) => {
		cx.stop_propagation();
		if (pressedAt?.id === id) onClick(pressedAt.x, pressedAt.y, cx);
		pressedAt = null;
	});
}
/** A button for screen readers only, in the corner of something that takes clicks as a whole. */
function unseen$1(id, name, onClick) {
	return layer$1(id, { name }, onClick).top(0).left(0).size(1);
}
/**
* Says `text` for the element it's put into. It's unseen, in that one's corner:
* a plain element's own name never gets to a screen reader.
*/
function aloud(id, as, text) {
	return Button.new(`said-${id}`).role(as).absolute().top(0).left(0).size(1).tab_stop(false).accessibility_label(spoken(text));
}

// src/core/bars.ts
function unit(fraction) {
	return Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
}
/**
* The fill's width: nothing at zero, and otherwise never narrower than the bar
* is tall, so a sliver of 1% still has round ends instead of a square chip.
*/
function fillWidth(width, height, fraction) {
	const f = unit(fraction);
	if (f === 0 || width <= 0) return 0;
	return Math.min(width, Math.max(Math.min(height, width), Math.round(width * f)));
}
/** The left edge of a `size`-wide mark whose middle is at `fraction` along the bar, kept within the bar's ends. */
function markLeft(width, size, fraction) {
	return Math.max(0, Math.min(width - size, Math.round(width * unit(fraction) - size / 2)));
}

// src/ui/theme.ts
function isColor(v) {
	return typeof v === "string" && v.startsWith("#");
}
/** How light a #rrggbb color is, 0–1, to tell a light theme from a dark one. */
function lightness(c) {
	const n = Number.parseInt(c.slice(1, 7), 16);
	if (!Number.isFinite(n)) return 0;
	const r = n >> 16 & 255;
	const g = n >> 8 & 255;
	const b = n & 255;
	return (.2126 * r + .7152 * g + .0722 * b) / 255;
}
/** Can `text` be read on `ground`? */
function readable(ground, text) {
	return Math.abs(lightness(ground) - lightness(text)) > .4;
}
/**
* Okabe and Ito's color-blind-safe blue, orange and vermillion, in place of
* green, amber and red; darker on a light background so they stay readable.
*/
const COLOR_BLIND = {
	dark: {
		ok: "#56b4e9",
		warn: "#e69f00",
		crit: "#ff7a45"
	},
	light: {
		ok: "#0072b2",
		warn: "#b86e00",
		crit: "#d55e00"
	}
};
function palette(glide = 600, colorBlind = false) {
	const t = theme();
	const pick = (key, fallback) => {
		const v = t[key];
		return isColor(v) ? v : fallback;
	};
	const base = paletteFrom(pick, glide);
	if (!colorBlind) return base;
	const set = isLight(base) ? COLOR_BLIND.light : COLOR_BLIND.dark;
	return {
		...base,
		ok: set.ok,
		warn: set.warn,
		crit: set.crit
	};
}
/** Is this a light theme? */
const isLight = (p) => lightness(p.background) > .5;
function paletteFrom(pick, glide) {
	return {
		background: pick("background", "#17191d"),
		chrome: pick("chrome", "#101114"),
		popover: pick("popover", "#1d1f23"),
		raised: pick("raised", "#2c2e31"),
		hover: pick("hover", "#ffffff10"),
		selected: pick("selected", "#ffffff18"),
		border: pick("border", "#ffffff18"),
		input: pick("input", "#ffffff24"),
		foreground: pick("foreground", "#eeeeef"),
		muted: pick("muted", "#98999b"),
		dim: pick("dim", "#696a6d"),
		accent: pick("accent", "#96b2d7"),
		accentForeground: pick("accent_foreground", "#101114"),
		solid: pick("solid", "#eeeeef"),
		solidForeground: pick("solid_foreground", "#101114"),
		ok: pick("ansi2", "#a6bd91"),
		warn: pick("working", "#e5c07b"),
		crit: pick("blocked", "#f0705f"),
		working: pick("working", "#e5c07b"),
		done: pick("done", "#76a8ff"),
		idle: pick("idle", "#696a6d"),
		glide
	};
}
function levelColor(p, level) {
	switch (level) {
		case "ok": return p.ok;
		case "warn": return p.warn;
		case "crit": return p.crit;
		default: return p.dim;
	}
}
/** A #rrggbb color's red, green and blue. */
function channels(c) {
	return [
		1,
		3,
		5
	].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
}
/** The color `t` of the way from `a` to `b`, 0–1. */
function mix(a, b, t) {
	const to = channels(b);
	const mixed = channels(a).map((v, i) => Math.round(v + ((to[i] ?? v) - v) * t));
	return mixed.every((v) => v >= 0) ? `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}` : a;
}
/** What a see-through #rrggbbaa color looks like on `behind`; another color as it is. */
function over(behind, c) {
	return c.length === 9 ? mix(behind, c, Number.parseInt(c.slice(7), 16) / 255) : c;
}
/** A #rrggbb color with an alpha byte added, e.g. alpha(c, "26") for a tint. */
function alpha(c, aa) {
	return c.length === 7 ? `${c}${aa}` : c;
}
/** Herdr ships Geist Mono, so readouts keep their digits in place as they change. */
const MONO = "Geist Mono";

// src/ui/parts.ts
/** A native glide on `property` for the palette's animation setting; none when it's off. */
function glide$1(el, property, p) {
	return p.glide > 0 ? el.transition(property, {
		duration: p.glide,
		easing: "ease-out"
	}) : el;
}
/** How long the spring of `follow` takes for one swing, ms, if it could swing. */
const responseOf = (p) => 4 * p.glide;
/**
* A softer glide, for what follows the speed: it sets off slowly, and a new
* speed on the way only bends it.
*/
function follow(el, property, p) {
	return p.glide > 0 ? el.spring(property, {
		response: responseOf(p),
		damping: 1
	}) : el;
}
function icon(name, size, color) {
	return svg(`mods/cockpit/icons/${name}.svg`).size(size).flex_none().text_color(color);
}
/** A square icon button, dim until hovered, as in Herdr's own lists. Its name is its tooltip, unless `said` says more. */
function iconButton(id, name, tip, p, onClick, said = tip) {
	return control(id, h_flex().flex_none().size(SIZE.iconButton).items_center().justify_center().rounded(RADIUS.md).text_color(p.muted).hover((s) => s.bg(p.hover).text_color(p.foreground)).tooltip(hoverText(tip)).child(svg(`mods/cockpit/icons/${name}.svg`).size(SIZE.icon).flex_none()), said, onClick);
}
/** A section's title, or a word in its place that does something. */
function titleText(text, p) {
	return div$1().text_size(TEXT.section).font_medium().text_color(p.dim).child(text);
}
function sectionTitle(text, p) {
	return titleText(text, p).child(aloud(`title-${text}`, "heading", text));
}
function mono(text, size, color) {
	return div$1().font_family(MONO).text_size(size).text_color(color).whitespace_nowrap().child(text);
}
/** The speed tape: a plain bar filled to the speed. */
function tape({ id, width, height, fraction, level, p }) {
	const r = height / 2;
	return div$1().id(`${id}-${width}`).relative().flex_none().w(width).h(height).rounded(r).bg(p.input).child(follow(div$1().id("tape-fill").absolute().top(0).left(0).h(height).w(fillWidth(width, height, fraction)).rounded(r).bg(levelColor(p, level === "idle" ? "ok" : level)), "width", p));
}
/** An arrow that points up, as large as what it's in. */
const ARROW = PathBuilder.fill().move_to("50%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
/**
* The speed limit: a small arrow under a bar `width` wide, that points at its
* place on the scale from `top` px down whatever it's put in.
*/
function limitArrow(id, width, fraction, size, top, p) {
	return follow(window.paint_path(ARROW, p.crit).id(`${id}-${width}`).absolute().top(top).left(markLeft(width, size.width, fraction)).w(size.width).h(size.height), "left", p);
}
const TICK_LABEL = 44;
/**
* The tape's scale: a tick at each quarter with its label centred under it,
* the first flush left and the last flush right, so nothing hangs past the tape.
*/
function tapeTicks(id, width, labels, p) {
	const last = labels.length - 1;
	let el = div$1().id(id).relative().flex_none().w(width).h(18);
	labels.forEach((label, i) => {
		const x = last > 0 ? Math.round(width * i / last) : 0;
		el = el.child(div$1().absolute().top(0).left(Math.min(width - 1, Math.max(0, x - (i === last ? 1 : 0)))).w(1).h(4).bg(p.input));
		const text = div$1().absolute().top(6).font_family(MONO).text_size(TEXT.micro).text_color(p.dim).whitespace_nowrap().child(label);
		el = el.child(i === 0 ? text.left(0) : i === last ? text.right(0) : text.left(x - TICK_LABEL / 2).w(TICK_LABEL).text_center());
	});
	return el;
}
/** A plain level bar for fuel and context. */
function bar(id, width, height, fraction, color, p) {
	return div$1().id(id).relative().flex_none().w(width).h(height).rounded(height / 2).bg(p.input).child(glide$1(div$1().absolute().top(0).left(0).h(height).w(fillWidth(width, height, fraction)).rounded(height / 2).bg(color), "width", p));
}
/** Between two days' bars. */
const DAY_GAP$1 = 4;
/** A bar a day, today's brightest, with its date under it and its numbers on hover. */
function dayBars(id, days, width, height, p) {
	const n = Math.max(1, days.length);
	const barW = Math.max(2, Math.floor((width - DAY_GAP$1 * (n - 1)) / n));
	const pad = Math.max(0, Math.floor((width - n * barW - (n - 1) * DAY_GAP$1) / 2));
	const row = (h) => h_flex().w(width).h(h).pl(pad).gap(DAY_GAP$1);
	return v_flex().gap(SPACE.sm).child(row(height).id(`${id}-chart`).items_end().children(days.map((d, i) => v_flex().id(`${id}-bar-${i}`).flex_none().w(barW).h(height).justify_end().tooltip(hoverText(d.tip)).child(aloud(`${id}-day-${i}`, "list_item", d.tip)).child(div$1().w(barW).h(d.fraction > 0 ? Math.max(2, Math.round(d.fraction * height)) : 1).rounded_t(2).bg(d.today ? p.accent : d.fraction > 0 ? alpha(p.accent, "73") : p.border))))).child(row(14).text_size(TEXT.micro).text_color(p.dim).children(days.map((d) => div$1().flex_none().w(barW).text_center().when(d.today, (el) => el.text_color(p.foreground).font_medium()).child(d.label))));
}
/** A warning that's on, in words; one with something to do is a button. */
function lightPill(l, p, act) {
	const color = levelColor(p, l.level);
	const id = `light-${l.id}`;
	const said = lightSaid(l);
	const box = h_flex().id(id).flex_none().h(20).px(SPACE.xs + 1).items_center().rounded(RADIUS.sm + 1).border_1().border_color(alpha(color, "99")).bg(alpha(color, "22")).text_size(TEXT.meta).font_medium().text_color(color).tooltip(hoverText(l.detail)).child(l.name);
	if (act) {
		const role = l.action?.kind === "open" ? "link" : void 0;
		return control(id, box.hover((st) => st.opacity(.8)), {
			name: said,
			...role && { role }
		}, act);
	}
	return box.child(aloud(id, "paragraph", said));
}
/**
* Solid for the one thing to do, quiet (outlined) for the rest, danger for
* undoing. `said` is its name for who can't see what it stands beside.
*/
function button(id, label, kind, p, onClick, said = label) {
	let el = h_flex().flex_none().h(SIZE.button).px(SPACE.lg).items_center().rounded(RADIUS.md).border_1().text_size(12).font_medium();
	if (kind === "solid") el = el.bg(p.solid).border_color(p.solid).text_color(p.solidForeground).hover((s) => s.opacity(.88));
	else if (kind === "danger") el = el.bg(alpha(p.crit, "1f")).border_color(alpha(p.crit, "66")).text_color(p.crit).hover((s) => s.bg(alpha(p.crit, "33")));
	else el = el.border_color(p.input).text_color(p.foreground).hover((s) => s.bg(p.hover));
	return control(id, el.child(label), said, onClick);
}
/** An on/off switch for `what`; its knob slides natively. */
function toggle(id, what, on, p, onClick) {
	return control(id, div$1().flex_none().w(30).h(18).rounded(9).bg(on ? p.accent : p.raised).border_1().border_color(on ? p.accent : p.input).child(div$1().id(`${id}-knob`).absolute().top(1).left(on ? 13 : 1).size(14).rounded(7).bg(on ? p.accentForeground : p.muted).when(p.glide > 0, (el) => el.transition("left", {
		duration: 140,
		easing: "ease-out"
	}))), {
		name: what,
		on,
		bare: true
	}, onClick);
}
/** A row of choices for `what`, one of them picked. */
function segmented(id, what, choices, value, p, onPick) {
	return h_flex().id(id).flex_none().p(2).gap(2).rounded(RADIUS.md + 1).bg(p.raised).border_1().border_color(p.border).children(choices.map((c, i) => {
		const on = c.value === value;
		return control(`${id}-${i}`, h_flex().h(22).px(SPACE.md + 1).items_center().rounded(RADIUS.sm + 1).text_size(TEXT.meta + .5).when(on, (el) => el.bg(p.popover).text_color(p.foreground).font_medium()).when(!on, (el) => el.text_color(p.muted).hover((s) => s.text_color(p.foreground))).child(c.label), {
			name: `${what}: ${c.label}`,
			picked: on,
			group: id
		}, (cx) => onPick(c.value, cx));
	}));
}
/** The box of a page: a window's, or one that `fills` the column at the side. */
function pageBox(id, fills, p) {
	return v_flex().id(id).w_full().when(fills, (el) => el.h_full()).when(!fills, (el) => el.rounded(RADIUS.window)).bg(p.popover).text_color(p.foreground);
}
/**
* A page's top bar: what it's about, what goes with that, then the page's
* buttons and × (null in a dialog, which closes with Esc).
*/
function topBar(id, title, rest, close, p) {
	return h_flex().id(id).flex_none().h(SIZE.header).pl(SIZE.pad).pr(SPACE.md + 2).gap(SPACE.md).items_center().border_b(1).border_color(p.border).child(title).children([...rest]).when(close !== null, (el) => el.child(iconButton("close-panel", "close", "Close", p, (cx) => close?.(cx), "Close Cockpit")));
}
/** A top bar's title: the page's name, or on Claude's page the agent's. */
function pageTitle(text) {
	return div$1().text_size(TEXT.title).font_semibold().whitespace_nowrap().child(text).child(aloud("page", "heading", text));
}
/** A top bar's small print at its right end: when a page last looked, or today's date. */
function aside(text, p) {
	return div$1().min_w(0).truncate().text_size(TEXT.meta).text_color(p.dim).child(text);
}
/** Why there's a dot on Settings in the menu, and on General in its list. */
const UPDATE_WAITS = "A Cockpit update is waiting";
/** The dot that leads to an update that waits for a click, or failed. */
function updateDot(p) {
	return div$1().flex_none().size(6).rounded(3).bg(p.warn);
}
/** Settings in the menu: no page of numbers like the others, so a gear, with a dot while an update waits. */
function gear(updateWaiting, p) {
	return div$1().relative().flex_none().size(SIZE.menuIcon).child(svg("mods/cockpit/icons/gear.svg").size(SIZE.menuIcon)).when(updateWaiting, (el) => el.child(updateDot(p).absolute().top(-3).right(-5)));
}
/** A page's item in the menu. */
const menuItem = (page) => `menu-${page}`;
/**
* The menu along the panel's bottom edge, just above the status bar. Pages
* differ in height, and that's the edge that stays in place, so its items are
* always in the same spot. `updateWaiting` marks Settings with a dot.
*/
function pageMenu(shown, updateWaiting, p, onPick) {
	const item = (page) => {
		const on = page === shown;
		const settings = page === "settings";
		const name = PAGE_NAMES[page];
		const news = settings && updateWaiting ? `. ${UPDATE_WAITS}` : "";
		const el = h_flex().h_full().items_center().justify_center().text_size(TEXT.body).when(!settings, (it) => it.flex_1().child(name)).when(settings, (it) => it.flex_none().w(SIZE.menuGear).border_l(1).border_color(p.border).rounded_br(RADIUS.window).tooltip(hoverText(`${name}${news}`)).child(gear(updateWaiting, p))).when(page === MENU[0], (it) => it.rounded_bl(RADIUS.window)).when(on, (it) => it.text_color(p.accent).font_medium()).when(!on, (it) => it.text_color(p.muted).hover((s) => s.bg(p.hover).text_color(p.foreground))).when(on, (it) => it.child(div$1().absolute().top(-1).left(0).w_full().h(2).bg(p.accent)));
		const said = `${name}${on ? ", shown" : ""}${news}`;
		return control(menuItem(page), el, {
			name: said,
			role: "tab",
			picked: on,
			group: "menu"
		}, (cx) => onPick(page, cx));
	};
	return h_flex().id("panel-menu").flex_none().w_full().h(SIZE.menu).bg(p.chrome).rounded_b(RADIUS.window).border_t(1).border_color(p.border).children(MENU.map(item));
}
/**
* A small dropdown: a title, its rows, and a line underneath saying what
* picking one does. `disabled` says why nothing can be picked right now instead.
*/
function dropdown(id, width, title, rows, footer, disabled, p) {
	return catches(v_flex().id(id).w(width).p(SPACE.xs).gap(1).rounded(RADIUS.lg).bg(p.popover).border_1().border_color(p.input).shadow_lg().child(div$1().px(SPACE.md).pt(SPACE.xs).pb(SPACE.xs).text_size(TEXT.meta).text_color(p.dim).child(title).child(aloud("title", "heading", title))).children([...rows]).child(div$1().px(SPACE.md).pt(SPACE.xs + 2).pb(SPACE.xs).mt(2).border_t(1).border_color(p.border).text_size(TEXT.micro).text_color(disabled ? p.warn : p.dim).whitespace_normal().child(disabled ?? footer).child(aloud("footer", "paragraph", disabled ?? footer))));
}
/** A dropdown's row, ticked when it's the current one; it can't be picked without `onPick`. */
function dropdownRow(id, label, current, p, onPick) {
	const row = h_flex().id(id).h(SIZE.row - 2).px(SPACE.md).gap(SPACE.md).items_center().rounded(RADIUS.md).text_size(TEXT.body).text_color(onPick === null ? p.dim : p.foreground).when(current, (el) => el.bg(p.selected)).child(div$1().flex_1().min_w(0).truncate().child(label)).child(div$1().w(12).flex_none().text_color(p.accent).child(current ? "✓" : ""));
	return onPick === null ? row : control(id, row.hover((st) => st.bg(p.hover)), {
		name: label,
		picked: current
	}, onPick);
}
/** A polyline through `pts`, in pixels: open, or closed down to `baseY` for a fill. */
function line$1(pts, stroke, baseY) {
	let b = stroke === null ? PathBuilder.fill() : PathBuilder.stroke(stroke);
	const first = pts[0];
	if (!first) return b.build();
	if (baseY !== void 0) b = b.move_to(first[0], baseY).line_to(first[0], first[1]);
	else b = b.move_to(first[0], first[1]);
	for (const [x, y] of pts.slice(1)) b = b.line_to(x, y);
	const last = pts[pts.length - 1] ?? first;
	if (baseY !== void 0) b = b.line_to(last[0], baseY).close();
	return b.build();
}
function dashed(from, to, width) {
	return PathBuilder.stroke(width).dash_array([3, 3]).move_to(from[0], from[1]).line_to(to[0], to[1]).build();
}
/**
* The glide path chart: the window from its opening (left) to its reset
* (right), empty at the bottom and used up at the top. A dashed line is the
* glide path; the solid one, real use; a dot, now; a dashed one from the dot,
* where this speed is heading; a faint one, your usual window. The weekly one
* has a faint line at each midnight.
*/
function glideChart(c) {
	const { width: w, height: h, p } = c;
	const span = Math.max(1, c.resetsAt - c.opened);
	const x = (t) => Math.round((t - c.opened) / span * (w - 2)) + 1;
	const y = (pct) => Math.round((1 - Math.min(100, Math.max(0, pct)) / 100) * (h - 2)) + 1;
	const pts = c.curve.map((q) => [x(q.t), y(q.pct)]);
	const now = [x(c.now), y(c.usedPct)];
	if (pts.length === 0 || (pts[pts.length - 1]?.[0] ?? -1) < now[0]) pts.push(now);
	const layer = (path, paint) => window.paint_path(path, paint).absolute().top(0).left(0).w(w).h(h);
	let el = div$1().id(c.id).relative().flex_none().w(w).h(h).rounded(RADIUS.md).border_1().border_color(p.border).child(div$1().absolute().left(1).top(Math.round(h / 2)).w(w - 2).h(1).bg(alpha(p.border, "80")));
	for (const t of c.days ?? []) el = el.child(div$1().absolute().left(x(t)).top(1).w(1).h(h - 2).bg(alpha(p.border, "80")));
	el = el.child(layer(dashed([1, h - 1], [w - 1, 1], 1), p.dim));
	const ghost = (c.ghost ?? []).map((q) => [x(q.t), y(q.pct)]);
	if (ghost.length > 1) el = el.child(layer(line$1(ghost, 1), alpha(p.muted, "70")));
	if (pts.length > 1) el = el.child(layer(line$1(pts, null, h - 1), alpha(c.color, "22"))).child(layer(line$1(pts, 1.5), c.color));
	if (c.projection) el = el.child(layer(dashed(now, [x(c.projection.t), y(c.projection.pct)], 1.5), c.ahead));
	return el.child(div$1().absolute().left(now[0] - 4).top(now[1] - 4).size(8).rounded(4).bg(c.color).border_2().border_color(p.popover));
}
/**
* The ping chart: round trips to your router and to the internet, newest on
* the right. A gap in a line is a ping lost, marked red at the bottom.
*/
function pingChart(c) {
	const { width: w, height: h, p } = c;
	const n = c.samples.length;
	const step = (w - 2) / Math.max(1, c.slots - 1);
	const x = (i) => Math.round(1 + (c.slots - n + i) * step);
	const y = (ms) => Math.round((1 - Math.min(1, ms / c.top)) * (h - 4)) + 2;
	const layer = (path, paint) => window.paint_path(path, paint).absolute().top(0).left(0).w(w).h(h);
	/** A line's runs between lost pings. */
	const runs = (pick) => {
		const out = [];
		let cur = [];
		c.samples.forEach((s, i) => {
			const v = pick(s);
			if (typeof v === "number") cur.push([x(i), y(v)]);
			else if (cur.length > 0) {
				out.push(cur);
				cur = [];
			}
		});
		if (cur.length > 0) out.push(cur);
		return out;
	};
	let el = div$1().id(c.id).relative().flex_none().w(w).h(h).rounded(RADIUS.md).border_1().border_color(p.border).child(div$1().absolute().left(1).top(Math.round(h / 2)).w(w - 2).h(1).bg(alpha(p.border, "80"))).child(div$1().absolute().top(2).left(SPACE.xs).text_size(TEXT.micro).text_color(p.dim).child(`${c.top} ms`));
	for (const [pick, color] of [[(s) => s.router, c.router], [(s) => s.internet, c.internet]]) for (const run of runs(pick)) {
		const [first] = run;
		if (run.length > 1) el = el.child(layer(line$1(run, 1.5), color));
		else if (first) el = el.child(div$1().absolute().left(first[0] - 1).top(first[1] - 1).size(3).rounded(1.5).bg(color));
	}
	c.samples.forEach((s, i) => {
		if (s.internet === null || s.router === null) el = el.child(div$1().absolute().left(x(i) - 1).bottom(1).w(2).h(5).bg(p.crit));
	});
	return el;
}

// src/ui/network.ts
const LABEL_W$1 = 78;
const CHART_H$1 = 56;
const BAR_H = 8;
/** "About 60 MB": what the speed test uses, said before it runs. */
const TEST_SIZE = "about 60 MB";
function dot(color, size = 8) {
	return div$1().flex_none().size(size).rounded(size / 2).bg(color);
}
/** One step of the online check: ✓, ✗, or ? when it can't tell. */
function step$1(label, ok, p, tip) {
	const mark = ok === true ? "✓" : ok === false ? "✗" : "?";
	const color = ok === true ? p.ok : ok === false ? p.crit : p.dim;
	const said = ok === true ? "yes" : ok === false ? "no" : "unknown";
	return h_flex().id(`net-step-${label}`).flex_none().gap(3).items_center().tooltip(hoverText(tip)).child(aloud(label, "list_item", `${label}: ${said}. ${tip}`)).child(div$1().text_color(p.muted).child(label)).child(div$1().text_color(color).font_semibold().child(mark));
}
function status(info, p) {
	const c = info.check;
	const v = info.verdict;
	const color = v.level === "idle" ? p.dim : levelColor(p, v.level);
	const steps = c ? [
		step$1("Link", c.link, p, "A network connection with a way to the internet."),
		step$1("Router", c.routerOk, p, c.routerOk === true ? `Your router answered a ping in ${formatMs(c.routerMs ?? 0)}.` : "Your router didn't answer a ping. Many don't, so this alone isn't a problem."),
		step$1("DNS", c.dns, p, c.dns === null ? "Not looked at without a connection." : c.dns ? "Names resolve to addresses." : "Names don't resolve."),
		step$1("Internet", c.link ? c.internet : null, p, c.trace || c.trace6 ? "Cloudflare (1.1.1.1) answered over HTTPS." : c.internet ? "Cloudflare answered, though not at 1.1.1.1: this network seems to block that address." : "Cloudflare (1.1.1.1) didn't answer.")
	] : [];
	return v_flex().id("net-status").gap(SPACE.sm).child(h_flex().gap(SPACE.md).items_center().tooltip(hoverText(v.detail)).child(aloud("online", "paragraph", told(v.text, v.detail))).child(dot(color)).child(div$1().text_size(TEXT.body).font_medium().text_color(p.foreground).child(v.text))).when(steps.length > 0, (el) => el.child(h_flex().pl(16).gap(SPACE.lg + 2).text_size(TEXT.meta).children(steps))).when(v.level === "crit" || v.level === "warn", (el) => el.child(div$1().pl(16).text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(v.detail)));
}
/** The scale's end for the speed bars: a round number above the faster of the two. */
function barTop(mbps) {
	for (const top of [
		10,
		25,
		50,
		100,
		250,
		500,
		1e3,
		2500,
		5e3,
		1e4
	]) if (mbps <= top) return top;
	return 25e3;
}
function speedRow(id, arrow, label, mbps, top, width, color, p) {
	const barW = Math.max(80, width - 24 - 76 - 88);
	const value = mbps === null ? "—" : formatMbps(mbps);
	return h_flex().id(id).h(22).gap(SPACE.md).items_center().child(aloud(id, "paragraph", `${label}: ${mbps === null ? "not measured" : value}`)).child(div$1().w(16).text_size(TEXT.title).text_color(p.muted).child(arrow)).child(div$1().w(72).text_size(TEXT.meta).text_color(p.muted).child(label)).child(bar(`${id}-bar`, barW, BAR_H, mbps === null ? 0 : Math.min(1, mbps / top), color, p)).child(div$1().flex_1().min_w(0).font_family(MONO).text_size(TEXT.body).text_color(mbps === null ? p.dim : p.foreground).child(value));
}
function speedTest(info, width, p, a) {
	const run = info.run;
	const r = run?.result ?? null;
	const top = barTop(Math.max(r?.downMbps ?? 0, r?.upMbps ?? 0, 1));
	const label = info.testing ? "Testing…" : run ? "Run again" : "Run test";
	const latency = [
		r?.pingMs != null ? `latency ${formatMs(r.pingMs)}` : null,
		r?.jitterMs != null ? `jitter ${formatMs(r.jitterMs)}` : null,
		r?.busyMs != null ? `when busy ${formatMs(r.busyMs)}` : null
	].filter(Boolean).join(" · ");
	const note = !run ? `Download, upload and latency against Cloudflare's servers: ${TEST_SIZE}${info.connection?.metered ? ", on a metered connection" : ""}.` : run.phase === "done" ? `${formatClock(r?.at ? r.at / 1e3 : 0, info.clock)} · used ${formatBytes(r?.bytes ?? 0)} · Cloudflare` : phaseText(run);
	const under = info.noCurl ? "The speed test needs curl, which isn't installed." : note;
	const runButton = info.testing ? div$1().id("net-test").flex_none().px(SPACE.lg).text_size(12).text_color(p.dim).child(label) : button("net-test", label, run ? "quiet" : "solid", p, (cx) => a.runTest(cx), run ? "Run the speed test again" : "Run the speed test");
	return v_flex().id("net-speed").gap(SPACE.xs).child(h_flex().items_center().child(sectionTitle("Speed test", p)).child(div$1().flex_1()).child(info.noCurl ? div$1() : runButton)).when(run !== null, (el) => el.child(speedRow("net-down", "↓", "Download", r?.downMbps ?? null, top, width, p.accent, p)).child(speedRow("net-up", "↑", "Upload", r?.upMbps ?? null, top, width, p.done, p))).when(latency !== "", (el) => el.child(div$1().pl(24).text_size(TEXT.meta).text_color(p.muted).child(latency).child(aloud("latency", "paragraph", latency)))).child(div$1().pl(run ? 24 : 0).text_size(TEXT.meta).text_color(run?.phase === "failed" ? p.crit : p.dim).whitespace_normal().child(under).child(aloud("test", "paragraph", under)));
}
function stats(name, s, color, p) {
	const words = s.avg === null && s.loss === null ? "—" : `${s.avg === null ? "no answer" : formatMs(s.avg)}${s.loss ? ` · ${Math.round(s.loss * 100)}% lost` : ""}`;
	return h_flex().flex_none().gap(SPACE.xs + 1).items_center().child(aloud(name, "paragraph", `Ping to the ${name}: ${words === "—" ? "nothing yet" : words}`)).child(div$1().w(10).h(2).bg(color)).child(div$1().text_color(p.muted).child(name)).child(div$1().text_color(s.lossy ? p.warn : p.foreground).child(words));
}
function pings(info, width, p) {
	const samples = info.ping.samples;
	const none = info.ping.unavailable ? "This system doesn't let Cockpit ping: the ping command is missing or not allowed." : info.testing ? "Paused while the speed test runs." : "Starting…";
	return v_flex().id("net-ping").gap(SPACE.sm).child(h_flex().items_center().gap(SPACE.lg).child(sectionTitle("Ping", p)).child(div$1().flex_1()).text_size(TEXT.meta).child(stats("router", info.ping.router, p.muted, p)).child(stats("internet", info.ping.internet, p.accent, p))).child(samples.length === 0 || info.ping.unavailable ? div$1().h(CHART_H$1).text_size(TEXT.meta).text_color(p.dim).whitespace_normal().child(none).child(aloud("ping", "paragraph", none)) : pingChart({
		id: "net-ping-chart",
		width,
		height: CHART_H$1,
		samples,
		slots: 180,
		top: chartTop(samples),
		router: alpha(p.muted, "cc"),
		internet: p.accent,
		p
	}));
}
/** A row of the connection's details; a value that's an address copies on click. */
function row$2(id, label, value, p, opts = {}) {
	const text = div$1().min_w(0).text_color(opts.dim ? p.dim : p.foreground).child(div$1().truncate().child(value));
	const { copy, a, extra } = opts;
	return h_flex().id(id).h(22).gap(SPACE.md).items_center().text_size(TEXT.body).child(div$1().flex_none().w(LABEL_W$1).text_size(TEXT.meta).text_color(p.muted).child(label)).child(copy && a ? control(`${id}-value`, text.hover((s) => s.text_color(p.accent)).tooltip("Click to copy"), {
		name: `${label}: ${value}. Copy it`,
		bare: true
	}, (cx) => a.copy(copy, cx)) : text.child(aloud(id, "paragraph", `${label}: ${value === "•••••••••" ? "hidden" : value}`))).when(extra !== void 0, (el) => el.child(extra?.() ?? div$1()));
}
function linkWords(c) {
	const rate = c.rateMbps === null ? null : c.rateMbps >= 1e3 ? `${c.rateMbps / 1e3} Gbit/s` : `${Math.round(c.rateMbps)} Mbit/s`;
	if (c.kind === "wifi") return [
		c.ssid ?? "network name hidden",
		c.signal === null ? null : `signal ${Math.round(c.signal)}%`,
		c.band,
		rate
	].filter(Boolean).join(" · ");
	return [c.device, rate].filter(Boolean).join(" · ");
}
function external(label, t, info, p, a, id) {
	const hidden = info.hideIp && !info.revealed;
	const toggle = () => control(`${id}-reveal`, div$1().flex_none().text_size(TEXT.meta).text_color(p.dim).hover((s) => s.text_color(p.foreground)).child(hidden ? "show" : "hide"), {
		name: `${hidden ? "Show" : "Hide"} the external address`,
		bare: true
	}, (cx) => a.reveal(cx));
	return row$2(id, label, hidden ? MASK : `${t.ip}${t.loc ? ` · ${t.loc}` : ""}`, p, {
		...hidden ? {} : { copy: t.ip },
		a,
		...info.hideIp ? { extra: toggle } : {}
	});
}
/** The connection's details, a row each. */
function details(info, p, a) {
	const c = info.connection;
	const check = info.check;
	const rows = [];
	if (!c || c.device === null) rows.push(row$2("net-none", "Network", c ? "no connection" : "reading…", p, { dim: true }));
	else {
		rows.push(row$2("net-link", kindName(c.kind), linkWords(c), p));
		if (c.ipv4) rows.push(row$2("net-ip4", "Internal", c.ipv4, p, {
			copy: c.ipv4,
			a
		}));
		if (c.ipv6) rows.push(row$2("net-ip6", "Internal v6", c.ipv6, p, {
			copy: c.ipv6,
			a
		}));
		if (check?.trace) rows.push(external("External", check.trace, info, p, a, "net-ext4"));
		if (check?.trace6) rows.push(external("External v6", check.trace6, info, p, a, "net-ext6"));
		if (c.gateway) {
			const ms = check?.routerMs ?? null;
			rows.push(row$2("net-router", "Router", `${c.gateway}${ms === null ? "" : ` · ${formatMs(ms)}`}`, p, {
				copy: c.gateway,
				a
			}));
		}
		if (c.dns.length > 0) rows.push(row$2("net-dns", "DNS", c.dns.join(", "), p));
		const warp = check?.trace?.warp === true;
		const vpn = warp ? "Cloudflare WARP · carries your internet" : c.vpn ? `${c.vpn.name} · ${c.vpn.carries ? "carries your internet" : "internet goes direct"}` : "off";
		rows.push(row$2("net-vpn", "VPN", vpn, p, { dim: !warp && !c.vpn }));
		if (c.metered) rows.push(row$2("net-metered", "Metered", "yes: data may cost", p));
	}
	return rows;
}
/** The Network page. */
function renderNetwork(lines, info, width, p, a) {
	if (!info.supported) {
		const text = "The Network page works on Linux and macOS for now.";
		lines.add(div$1().id("net-unsupported").text_size(TEXT.body).text_color(p.muted).whitespace_normal().child(text).child(aloud("unsupported", "paragraph", text)));
		return;
	}
	lines.add(status(info, p));
	lines.add(speedTest(info, width, p, a));
	if (info.ping.on) lines.add(pings(info, width, p));
	lines.add(v_flex().id("net-connection").gap(2).child(div$1().pb(SPACE.xs).child(sectionTitle("Connection", p))).children(details(info, p, a)));
}
/** The top bar's right side on the Network page: when it last looked. */
function checkedWords(check, clock) {
	return check ? `checked ${formatClock(check.at / 1e3, clock)}` : null;
}

// src/core/memory.ts
/**
* More than comes in from one look to the next, bytes. That's half a megabyte a
* second, 2 with the looks in Settings, and up to 8 for a piece of a long
* transcript. Not much more than needed, either: the engine has 256 in all.
*/
const ROOM = 16777216;
/** Has the engine clean up now, if it's about to. For a timer, which has 500 ms: not for a drawing or a click. */
function makeRoom() {
	if ("document" in globalThis) return false;
	try {
		return [new ArrayBuffer(ROOM)].length > 0;
	} catch {
		return false;
	}
}

// src/ui/connect.ts
const CONNECT_WHY = "This changes one line in Claude Code's settings. The old file is kept as a copy.";
const NO_LINE = "no status line";
/** A command can be a whole script: the tooltip has the rest. */
const MOST_LETTERS = 320;
function small(text, color) {
	return div$1().text_size(TEXT.meta).text_color(color).whitespace_normal().child(text);
}
/** A box with what it's like now, and what it's like after. */
function changeBox(state, own, ground, p) {
	const exact = state.shown ? state.pending : null;
	const line = (tag, text, color) => h_flex().gap(SPACE.md).items_start().child(small(tag, p.dim).w(34).flex_none()).child(exact === null || text === NO_LINE ? small(text, color).flex_1().min_w(0) : mono(text.slice(0, MOST_LETTERS) + (text.length > MOST_LETTERS ? "…" : ""), 10, color).id(`change-${tag}`).flex_1().min_w(0).whitespace_normal().tooltip(hoverText(text)));
	const [now, after] = exact !== null ? [exact.before ?? NO_LINE, exact.after ?? NO_LINE] : own ? ["your own status line", "The same one, and Cockpit listens in. It looks just as before."] : [NO_LINE, "Cockpit listens in. Nothing new shows in your terminal."];
	const where = exact === null ? null : `statusLine in ${exact.path}`;
	return v_flex().id("connect-change").gap(SPACE.xs).p(SPACE.md + 2).rounded(RADIUS.md).bg(ground).child(aloud("change", "paragraph", told(where, `Now: ${now}`, `After: ${after}`))).when(where !== null, (el) => el.child(small(where ?? "", p.muted).pb(2))).child(line("now", now, p.muted)).child(line("after", after, p.foreground));
}
/** The change, its buttons, and what went wrong if it did. */
function connectParts(state, own, solid, ground, p, a) {
	const exact = state.shown && state.pending?.action === "connect";
	return [
		changeBox(state, own, ground, p),
		h_flex().flex_wrap().gap(SPACE.md).items_center().child(button("connect", state.busy ? "Connecting…" : "Connect", solid ? "solid" : "quiet", p, (cx) => {
			if (!state.busy) a.connect(cx);
		}, state.busy ? "Connecting Claude Code" : "Connect Claude Code")).child(button("connect-exact", exact ? "Hide the exact change" : "Show the exact change", "quiet", p, (cx) => exact ? a.cancel(cx) : a.prepare(cx, "connect"))),
		...state.message !== null && state.error ? [connectMessage(state, p)] : []
	];
}
/** What came of it. */
function connectMessage(state, p) {
	return small(state.message ?? "", state.error ? p.crit : p.ok).child(aloud("claude-message", "paragraph", state.message ?? ""));
}

// src/ui/lines.ts
var Lines = class {
	shape;
	lines = [];
	/** Starts after the top bar, whose controls don't scroll. */
	constructor(shape) {
		this.shape = shape;
		boardNow()?.line(null);
		this.push(div$1().flex_none().h(shape.pad), "top");
	}
	/** Adds a line under the last one, as another section, or `gap` px below it. */
	add(el, gap = SPACE.section, reach = 0) {
		boardNow()?.line(this.shape.scrolls ? this.lines.length : null);
		this.push(this.under(gap, reach).flex_none().child(el));
	}
	/** Adds a list as a section: a line for each row, or a window's that scrolls. */
	list({ id, head, items, row, height, reach }) {
		const [first, ...rest] = items;
		if (first === void 0) this.add(head, SPACE.section, reach);
		else if (this.shape.scrolls) {
			this.add(v_flex().child(head).child(row(first)), SPACE.section, reach);
			for (const item of rest) this.add(row(item), 0, reach);
		} else {
			this.add(head, SPACE.section, reach);
			const rows = items.map((item, i) => {
				const el = row(item);
				boardNow()?.line(i);
				return el;
			});
			this.give(this.rows(id, rows, height, 6), 0, reach);
		}
	}
	/** Adds what gives way on a short screen, since there are `rows` in it. */
	give(el, gap = SPACE.section, reach = 0) {
		if (this.shape.scrolls) this.add(el, gap, reach);
		else this.push(this.under(gap, reach).flex_initial().min_h(0).child(el));
	}
	/** A list's rows, `height` px each: all of them, or in a window up to `most`, and then they scroll. */
	rows(id, rows, height, most) {
		const list = v_flex().id(id).children([...rows]);
		if (this.shape.scrolls) return list;
		list.flex_initial().min_h(0).h(Math.min(rows.length, most) * height).overflow_y_scrollbar();
		return boardNow()?.scrolls(list, rows.length) ?? list;
	}
	/** Puts them into the page's body. */
	into(body) {
		this.push(div$1().flex_none().h(this.shape.pad), `end-${this.lines.length}`);
		const el = body.children(this.lines);
		const board = this.shape.scrolls ? boardNow() : null;
		return board === null ? el : board.scrolls(el, this.lines.length);
	}
	under(gap, reach) {
		return v_flex().px(SIZE.pad - reach).pt(this.lines.length === 1 ? 0 : gap);
	}
	push(el, name = String(this.lines.length)) {
		const { sized } = this.shape;
		const line = this.lines.length;
		if (sized) el.id(`${sized.id}-${name}`).on_size_change((size, cx) => sized.told(line, size.height, this.lines.length, cx));
		this.lines.push(el);
	}
};

// src/ui/co2.ts
const CHART_H = 64;
const ROW_H = 26;
/** An agent's bar, and its grams beside it ("<0.1 g" is the widest). */
const BAR_W = 150;
const GRAMS_W = 44;
function hero(v, p) {
	return h_flex().id("co2-today").flex_none().items_end().gap(SPACE.sm).tooltip(hoverText(v.todayTip)).child(aloud("today", "paragraph", `Today: ≈ ${v.today}. ${v.todayTip}`)).child(div$1().text_size(TEXT.hero).font_semibold().child(`≈ ${v.today}`)).child(div$1().pb(HERO_LIFT).text_size(TEXT.meta).text_color(p.muted).child("today"));
}
function days(v, width, p) {
	const { average } = v;
	return v_flex().id("co2-days").flex_none().gap(SPACE.sm).child(h_flex().items_end().justify_between().child(sectionTitle("Last 14 days", p)).when(average !== null, (el) => el.child(div$1().id("co2-average").text_size(TEXT.meta).text_color(p.muted).tooltip(hoverText(average?.tip ?? "")).child(average?.text ?? "").child(aloud("average", "paragraph", `${average?.text ?? ""}. ${average?.tip ?? ""}`))))).child(dayBars("co2", v.bars.map((b) => ({
		...b,
		fraction: b.grams / v.max
	})), width, CHART_H, p));
}
/** Numbers side by side over the page's width, each with its words above or below it. */
function figures(id, list, wordsFirst, p) {
	return h_flex().id(id).flex_none().justify_between().gap(SPACE.md).children(list.map((f, i) => {
		const words = div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_nowrap().child(f.label);
		const value = div$1().text_size(TEXT.body).font_medium().whitespace_nowrap().child(f.value);
		return v_flex().id(`${id}-${i}`).flex_none().gap(1).tooltip(hoverText(f.tip)).children(wordsFirst ? [words, value] : [value, words]).child(aloud(`${id}-${i}`, "list_item", `${wordsFirst ? `${f.label}: ${f.value}` : `${f.value} ${f.label}`}. ${f.tip}`));
	}));
}
/** A line of the list; clicking an agent's jumps to it, as on Claude's page. */
function agentLine(a, p, focus) {
	const { pane } = a;
	const color = pane === null ? p.muted : p.foreground;
	const id = `co2-agent-${a.address ?? "rest"}`;
	const said = `${a.name}: ${a.value}. ${a.tip}`;
	const line = h_flex().id(id).flex_none().h(ROW_H).px(SPACE.md).gap(SPACE.lg).items_center().rounded(RADIUS.lg).tooltip(hoverText(a.tip)).child(div$1().flex_1().min_w(0).truncate().text_size(TEXT.body).text_color(color).child(a.name)).child(bar(`co2-bar-${a.address ?? "rest"}`, BAR_W, 5, a.fraction, pane === null ? p.dim : p.accent, p)).child(div$1().flex_none().w(GRAMS_W).text_right().whitespace_nowrap().text_size(TEXT.body).text_color(color).child(a.value));
	return pane === null ? line.child(aloud(id, "list_item", said)) : control(id, line.hover((s) => s.bg(p.hover)), {
		name: `${said} Go to it`,
		role: "link",
		group: "co2-agents"
	}, () => focus(pane));
}
/** The CO₂ page. */
function renderCo2(lines, m, width, p, focus) {
	const v = m.view;
	if (v === null) {
		const text = m.state === "counting" ? "Reading the last month of Claude Code's transcripts, once. That can take a few minutes; your numbers show here when it's done." : "There's nothing to count yet. Once Claude Code has answered you, its CO₂ shows here.";
		lines.add(div$1().id("co2-empty").text_size(TEXT.body).text_color(p.muted).whitespace_normal().child(text).child(aloud("empty", "paragraph", text)));
		return;
	}
	lines.add(hero(v, p));
	lines.add(days(v, width, p));
	lines.add(figures("co2-totals", v.totals, true, p));
	if (v.comparisons.length > 0) lines.add(v_flex().gap(SPACE.sm).child(sectionTitle("Today is about the same as", p)).child(figures("co2-same", v.comparisons, false, p)));
	if (v.agents.length > 0) {
		const reach = SPACE.md;
		const closed = v.agents.filter((a) => a.pane === null);
		lines.list({
			id: "co2-agents",
			head: div$1().px(reach).pb(SPACE.xs).child(sectionTitle("Agents today", p)),
			items: v.agents.filter((a) => a.pane !== null),
			row: (a) => agentLine(a, p, focus),
			height: ROW_H,
			reach
		});
		for (const a of closed) lines.add(agentLine(a, p, focus), 0, reach);
	}
	lines.add(div$1().id("co2-note").pt(SPACE.lg).border_t(1).border_color(p.border).text_size(TEXT.meta).text_color(p.dim).whitespace_normal().child(v.note).child(aloud("note", "paragraph", v.note)));
}

// src/ui/dates.ts
/** The lanes' labels take as much as the longest needs, "Swedish" or "Latin American": this, or this much a letter. */
const LABEL_MIN = 56;
const LETTER_W = 6;
const LANE_H = 18;
/** A date's mark; two or three on a day stack up. */
const DOT = 5;
/** In a window, this many lanes show at once, and more scroll. */
const MOST_LANES = 14;
/** The least a day takes of a lane. */
const DAY_MIN = 6;
/** The list's dates: "Tomorrow", "Thu 31 Dec". */
const DATE_W = 74;
/** Between two of them. */
const ROW_GAP = 2;
/** Where a day starts in lanes this wide: whole pixels, and no room left over at the end. */
function dayLeft(index, across) {
	return Math.round(index * across / 28);
}
/** Behind the lanes, which start at `left`: today's column in the accent, weekends faintly shaded. */
function backdrop(weekends, left, across, p) {
	const column = (i, color) => div$1().absolute().top(0).bottom(0).left(left + dayLeft(i, across)).w(dayLeft(i + 1, across) - dayLeft(i, across)).bg(color);
	const shaded = weekends.filter((i) => i > 0).map((i) => column(i, alpha(p.foreground, "0a")));
	return [column(0, alpha(p.accent, "26")), ...shaded];
}
/** A day with dates: a dot each, and what they are on hover. */
function mark(m, id, across, p) {
	const color = m.dayOff ? p.accent : alpha(p.foreground, "b3");
	return v_flex().id(`dates-${id}-${m.index}`).absolute().top(0).left(dayLeft(m.index, across)).w(dayLeft(m.index + 1, across) - dayLeft(m.index, across)).h(LANE_H).items_center().justify_center().gap(1).tooltip(hoverText(m.tip)).children(Array.from({ length: Math.min(3, m.count) }, () => div$1().size(DOT).rounded(DOT / 2).bg(color)));
}
function lane(l, labelled, across, p) {
	return h_flex().id(`dates-lane-${l.id}`).flex_none().h(LANE_H).items_center().gap(SPACE.md).child(aloud(l.id, "image", laneSaid(l))).child(div$1().id(`dates-label-${l.id}`).flex_none().w(labelled).truncate().text_size(TEXT.meta).text_color(p.muted).tooltip(l.tip).child(l.label)).child(div$1().relative().flex_none().w(across).h(LANE_H).child(div$1().absolute().left(0).top(LANE_H / 2).w(across).h(1).bg(p.border)).children(l.marks.map((m) => mark(m, l.id, across, p))));
}
function chart(v, width, lines, p) {
	const labelled = Math.max(LABEL_MIN, ...v.lanes.map((l) => l.label.length * LETTER_W));
	const left = labelled + SPACE.md;
	const across = Math.max(DAY_MIN * 28, width - left);
	const lanes = v.lanes.map((l) => lane(l, labelled, across, p));
	return v_flex().id("dates-chart").flex_initial().min_h(0).gap(SPACE.sm).child(sectionTitle("Next four weeks", p).flex_none()).child(v_flex().relative().flex_initial().min_h(0).children(backdrop(v.weekends, left, across, p)).child(lines.rows("dates-lanes", lanes, LANE_H, MOST_LANES))).child(div$1().relative().flex_none().w(width).h(14).text_size(TEXT.micro).text_color(p.dim).children(v.ticks.map((t) => div$1().absolute().top(0).left(left + dayLeft(t.index, across)).whitespace_nowrap().when(t.index === 0, (el) => el.text_color(p.foreground).font_medium()).child(t.label))));
}
/** A date in the list; clicking one looks it up, unless it's one of your own that names no search. */
function row$1(r, i, p, a) {
	const id = `dates-row-${i}`;
	const said = dateSaid(r);
	const line = h_flex().id(id).h(22).gap(SPACE.md).items_center().text_size(TEXT.body).tooltip(hoverText(r.tip)).child(div$1().flex_none().w(DATE_W).text_size(TEXT.meta).text_color(r.today ? p.accent : p.muted).when(r.today, (el) => el.font_medium()).child(r.date)).child(h_flex().flex_1().min_w(0).gap(SPACE.xs).items_center().child(div$1().min_w(0).truncate().text_color(p.foreground).when(r.dayOff, (el) => el.font_medium()).child(r.name)).when(r.about !== null, (el) => el.child(div$1().flex_1().min_w(0).truncate().text_color(p.muted).child(`· ${r.about ?? ""}`)))).child(div$1().flex_none().text_size(TEXT.meta).text_color(p.dim).child(r.aside));
	const url = r.url;
	return url === null ? line.child(aloud(id, "list_item", said)) : control(id, line.hover((st) => st.opacity(.8)), {
		name: `${said} Search the web for it`,
		role: "link",
		group: "dates",
		bare: true
	}, () => a.open(url));
}
/** What to say, and a way to Settings, when there's nothing to show. */
function empty(text, p, a) {
	return v_flex().id("dates-empty").gap(SPACE.lg).items_start().child(div$1().text_size(TEXT.body).text_color(p.muted).whitespace_normal().child(text).child(aloud("empty", "paragraph", text))).child(button("dates-settings", "Open Settings", "solid", p, (cx) => a.settings(cx)));
}
/** The Dates page. */
function renderDates(lines, v, width, p, a) {
	if (v.noCalendars || v.noKinds) {
		const text = v.noCalendars ? "Pick the calendars you follow in Settings → Dates, or add dates of your own there. Birthdays of writers and artists, days off and flag days show here, four weeks ahead." : "Every kind of date is turned off in Settings → Dates.";
		lines.add(empty(text, p, a));
		return;
	}
	lines.give(chart(v, width, lines, p));
	for (const [i, r] of v.list.entries()) {
		const el = row$1(r, i, p, a);
		if (i > 0) lines.add(el, ROW_GAP);
		else lines.add(v_flex().gap(SPACE.xs + ROW_GAP).child(sectionTitle("Next dates", p)).child(el));
	}
}

// src/ui/year.ts
/** Months beside each other. */
const IN_ROW = 4;
/** Between two days, and at the least between two months, px. */
const DAY_GAP = 2;
/** The biggest a day gets, px, in a wide column. */
const MOST$1 = 16;
/** A shade in the legend, px. */
const SHADE = 8;
const SHADES$1 = "The brighter a day, the more you used on it, next to your busiest day of the last 12 months.";
/** One color, more of it for more use, so it reads the same on a dark theme and a light one. */
function lookOf$1(v, width, p, onAsk) {
	const room = width - 42 - 48;
	const days = v.months.flatMap((m) => m.days);
	return {
		size: Math.min(MOST$1, Math.floor(room / 28)),
		steps: [mix(p.popover, p.muted, .18), ...[
			.3,
			.52,
			.76,
			1
		].map((t) => mix(p.popover, p.accent, t))],
		unknown: mix(p.popover, p.muted, .08),
		door: (days.find((d) => d.picked) ?? days.at(-1))?.key,
		p,
		onAsk
	};
}
function day(d, look) {
	const { size, steps, unknown, door, p } = look;
	const id = `log-day-${d.key}`;
	const square = div$1().id(id).size(size).rounded(3).bg((d.known ? steps[d.level] : null) ?? unknown).tooltip(hoverText(d.tip));
	const ringed = d.today || d.picked ? square.border_1().border_color(d.picked ? p.foreground : p.muted) : square;
	return oneOfMany(id, opens(d) ? ringed.cursor_pointer() : ringed, {
		name: d.picked ? `${d.tip} Picked.` : d.tip,
		group: "log-year",
		across: 7,
		door: d.key === door,
		bare: true
	}, (cx) => pick(d, look, cx));
}
/** Whether a click on a day does something: one without use has nothing more to show. */
const opens = (d) => d.level > 0 || d.picked;
function pick(d, { onAsk }, cx) {
	if (opens(d)) onAsk({ day: d.picked ? null : d.key }, cx);
}
/** A month: its name, and its days in weeks. The whole takes the clicks, since a handler for each day is slow. */
function month(m, look) {
	const { size, p } = look;
	const step = size + DAY_GAP;
	const wide = 7 * step - DAY_GAP + 1;
	const high = Math.ceil((m.lead + m.days.length) / 7) * step - DAY_GAP;
	const days = m.days.map((d) => day(d, look));
	if (m.lead > 0) days.unshift(div$1().w(m.lead * step - DAY_GAP).h(size));
	const weeks = h_flex().flex_wrap().w(wide).h(high).gap(DAY_GAP).children(days);
	return v_flex().flex_none().gap(SPACE.xs).child(aloud(m.key, "image", m.sum)).child(div$1().text_size(TEXT.meta).text_color(p.dim).child(m.name)).child(controlAt(`log-month-${m.key}`, weeks, (x, y, cx) => {
		const at = Math.floor(y * high / step) * 7 + Math.floor(x * wide / step) - m.lead;
		const d = m.days[at];
		if (d) pick(d, look, cx);
	}));
}
/** Under the calendars: that a day can be picked, and what its shade means. */
function legend$1({ steps, p }) {
	return h_flex().id("log-legend").items_center().gap(SPACE.xs).text_size(TEXT.micro).text_color(p.dim).child(div$1().flex_1().min_w(0).truncate().child("Click a day to see only that one.")).child(h_flex().id("log-shades").flex_none().items_center().gap(SPACE.xs).tooltip(hoverText(SHADES$1)).child(aloud("shades", "paragraph", SHADES$1)).child("less").child(h_flex().gap(DAY_GAP).children(steps.map((color) => div$1().size(SHADE).rounded(2).bg(color)))).child("more"));
}
/** The calendars under their title, with a button for all twelve months or only four; `whole` is null without that choice. */
function renderYear(lines, v, whole, width, p, onAsk) {
	const look = lookOf$1(v, width, p, onAsk);
	const title = h_flex().pb(SPACE.md).gap(SPACE.md).items_center().child(sectionTitle(v.title, p).flex_1().min_w(0).truncate()).when(whole !== null, (el) => el.child(button("log-whole", whole ? "4 months" : "Whole year", "quiet", p, (cx) => onAsk({ whole: !whole }, cx), whole ? "Show the last 4 months" : "Show the whole year")));
	for (let i = 0; i < v.months.length; i += IN_ROW) {
		const row = h_flex().items_start().justify_between().children(v.months.slice(i, i + IN_ROW).map((m) => month(m, look)));
		if (i === 0) lines.add(v_flex().child(title).child(row));
		else lines.add(row, SPACE.md);
	}
	lines.add(legend$1(look), SPACE.md);
}

// src/ui/logbook.ts
/** A line's bar takes this much of the page's width; its share ("100%") stands beside it. */
const BAR_SHARE = .34;
const LABEL_W = 36;
/** The sign at a line's end, px. */
const SIGN = 12;
/** How far back it looks, or the one day picked in the year: a click lets go of that. */
function spans(v, ask, p, a) {
	if (v.day === null) return segmented("log-span", "Look back", SPAN_CHOICES, ask.span, p, (value, cx) => {
		const span = SPAN_CHOICES.find((c) => c.value === value)?.value;
		if (span) a.ask({
			span,
			all: false
		}, cx);
	});
	const back = SPAN_CHOICES.find((c) => c.value === ask.span)?.label ?? "";
	return control("log-day", h_flex().flex_none().h(28).px(SPACE.lg).gap(SPACE.sm).items_center().rounded(RADIUS.md + 1).bg(p.raised).border_1().border_color(p.border).text_size(TEXT.meta + .5).font_medium().hover((s) => s.bg(p.hover)).tooltip(`Back to "${back}"`).child(v.day).child(icon("close", 11, p.muted)), `Only ${v.day}. Back to "${back}"`, (cx) => a.ask({
		day: null,
		all: false
	}, cx));
}
/** "Where it went", or the way back from one project; and when it looks at. */
function head(v, ask, p, a) {
	const title = v.project === null ? sectionTitle("Where it went", p).id("log-title").flex_1().min_w(0).tooltip(hoverText(HOW_WEIGHED)) : h_flex().flex_1().min_w(0).gap(SPACE.xs).child(control("log-back", titleText("All projects", p).flex_none().text_color(p.accent).hover((s) => s.opacity(.8)), {
		name: "Back to all projects",
		back: true,
		bare: true
	}, (cx) => a.ask({
		project: null,
		all: false
	}, cx))).child(titleText(`› ${v.project}`, p).min_w(0).truncate().child(aloud("title", "heading", v.project)));
	return h_flex().flex_none().gap(SPACE.md).items_center().child(title).child(spans(v, ask, p, a));
}
/** What a click on a line does, at its end: it opens something, or copies. */
function sign(go, p) {
	return go?.kind === "project" || go?.kind === "focus" ? icon("forward", SIGN, p.dim) : go?.kind === "copy" ? icon("copy", SIGN, p.dim) : div$1().flex_none().w(SIGN);
}
/** A project's line, or a conversation's with its second one. The last one has no bar: it shows the rest. */
function line(r, width, p, a) {
	const { go } = r;
	const rest = go?.kind === "all";
	const id = `log-row-${r.id}`;
	const el = h_flex().id(id).flex_none().h(r.note === null ? SIZE.row : SIZE.row2).pl(SPACE.md).pr(SPACE.xs).gap(SPACE.md).items_center().rounded(RADIUS.lg).tooltip(hoverText(r.tip)).child(v_flex().flex_1().min_w(0).child(div$1().truncate().text_size(TEXT.body).text_color(rest ? p.muted : p.foreground).child(r.name)).when(r.note !== null, (it) => it.child(h_flex().gap(SPACE.xs).min_w(0).text_size(TEXT.meta).text_color(p.dim).when(r.note !== "", (note) => note.child(div$1().min_w(0).truncate().child(r.warn === null ? r.note ?? "" : `${r.note ?? ""} ·`))).when(r.warn !== null, (note) => note.child(div$1().flex_none().whitespace_nowrap().text_color(p.warn).child(r.warn ?? "")))))).when(!rest, (it) => it.child(bar(`log-bar-${r.id}`, Math.round(width * BAR_SHARE), 5, r.fraction, p.accent, p))).child(div$1().flex_none().w(LABEL_W).text_right().whitespace_nowrap().text_size(TEXT.body).text_color(rest ? p.muted : p.foreground).child(r.label)).child(sign(go, p));
	return go === null ? el.child(aloud(id, "list_item", logSaid(r))) : control(id, el.hover((s) => s.bg(p.hover)), {
		name: logSaid(r),
		group: "log-rows",
		...go.kind === "focus" && { role: "link" }
	}, (cx) => a.go(go, cx));
}
/** What would save the most, on the fuel saver's ground, and where to begin. */
function advice(tip, p, a) {
	const { act } = tip;
	const words = (text, color = p.foreground) => div$1().text_size(TEXT.meta).text_color(color).whitespace_normal().child(text);
	return h_flex().id("log-tip").flex_none().items_center().gap(SPACE.lg).px(SPACE.lg).py(SPACE.md).rounded(RADIUS.lg).bg(alpha(p.warn, "14")).border_1().border_color(alpha(p.warn, "40")).child(v_flex().flex_1().min_w(0).gap(2).child(aloud("tip", "paragraph", told(tip.save, tip.how, tip.where))).child(div$1().text_size(TEXT.body).font_medium().text_color(p.warn).child(tip.save)).child(words(tip.how)).child(words(tip.where, p.muted))).when(act !== null, (el) => el.child(button("log-act", act?.label ?? "", "quiet", p, (cx) => act && a.go(act.go, cx), act?.said ?? "")));
}
/** The Logbook page. */
function renderLogbook(lines, m, ask, width, p, a) {
	const words = (id, text) => div$1().id(id).text_size(TEXT.body).text_color(p.muted).whitespace_normal().child(text).child(aloud("empty", "paragraph", text));
	if (m.view === null) {
		lines.add(words("log-empty", m.state === "counting" ? "Reading the last month of Claude Code's transcripts, once. That can take a few minutes; where your use went shows here when it's done." : "There's nothing in it yet. Once Claude Code has answered you, it shows here where your use went."));
		return;
	}
	const v = m.view;
	renderYear(lines, v.year, v.wider ? ask.whole : null, width, p, (change, cx) => a.ask(change.day === void 0 ? change : {
		...change,
		all: false
	}, cx));
	const reach = SPACE.md;
	const top = v_flex().px(reach).pb(SPACE.md).gap(SPACE.md).child(head(v, ask, p, a)).when(v.choice, (el) => el.child(h_flex().child(segmented("log-by", "List", BY_CHOICES, ask.by, p, (value, cx) => {
		const by = BY_CHOICES.find((c) => c.value === value)?.value;
		if (by) a.ask({
			by,
			all: false
		}, cx);
	}))));
	const used = v.rows.filter((r) => r.go?.kind !== "all");
	const rest = v.rows.filter((r) => r.go?.kind === "all");
	lines.list({
		id: "log-rows",
		head: top,
		items: used,
		row: (r) => line(r, width, p, a),
		height: used[0]?.note === null ? SIZE.row : SIZE.row2,
		reach
	});
	for (const r of rest) lines.add(line(r, width, p, a), 0, reach);
	if (v.rows.length === 0) lines.add(words("log-none", v.empty), 0);
	if (v.tip !== null) lines.add(advice(v.tip, p, a), SPACE.xl);
}

// src/core/looks.ts
/** One street of houses, that comes again until the picture is full. */
const HOUSES = [
	{
		width: 16,
		height: 12,
		roof: "flat"
	},
	{
		width: 12,
		height: 18,
		roof: "mast"
	},
	{
		width: 20,
		height: 9,
		roof: "tank"
	},
	{
		width: 16,
		height: 22,
		roof: "mast"
	},
	{
		width: 24,
		height: 14,
		roof: "flat"
	},
	{
		width: 12,
		height: 10,
		roof: "tank"
	},
	{
		width: 20,
		height: 19,
		roof: "flat"
	},
	{
		width: 16,
		height: 13,
		roof: "mast"
	},
	{
		width: 28,
		height: 8,
		roof: "tank"
	},
	{
		width: 12,
		height: 16,
		roof: "flat"
	},
	{
		width: 20,
		height: 23,
		roof: "mast"
	},
	{
		width: 16,
		height: 11,
		roof: "tank"
	}
];
/** A window's size, and how far it is from one to the next. */
const PANE = {
	width: 2,
	height: 2.4,
	apart: 4
};
/** Where a house's windows are, from its top left corner. */
function panesOf({ width, height }) {
	const panes = [];
	for (let y = 0; y < height - PANE.apart; y += PANE.apart) for (let x = 0; x < width - PANE.apart; x += PANE.apart) panes.push({
		x: x + 3,
		y: y + 2.4
	});
	return panes;
}
/** Where the houses of a picture this wide stand; `kind` is their place in HOUSES. */
function street(wide) {
	const list = [];
	for (let x = -5, i = 0; x < wide; i++) {
		const kind = i % HOUSES.length;
		list.push({
			x,
			kind
		});
		x += (HOUSES[kind]?.width ?? 0) + 1;
	}
	return list;
}
/** The firework for a finished request, over the lit houses: a bigger one has a rocket more. */
function firework({ id, size }, lit) {
	const chance = dice(id % 2147483e3 + 1);
	chance();
	const over = Math.max(70, lit) - 34;
	const count = size > .7 ? 3 : 2;
	const first = chance();
	return Array.from({ length: count }, (_, i) => ({
		x: 18 + over * ((first + i / count + .12 * chance()) % 1),
		y: 9 + 4 * chance(),
		at: 220 * i,
		color: Math.floor(chance() * 5)
	}));
}
/** How many kinds of fish there are, and how many ways a tail can be: from one side to the other. */
const FISH_KINDS = 5;
/** A tail's ways as it wags, starting `late` steps into it. */
const wag = (late) => Array.from({ length: 8 }, (_, i) => Math.round(2 * (1 + Math.sin(Math.PI * (i + late) / 4))));
/** The fish in a picture this wide, from left to right: they show up one by one as the speed grows. */
function school(wide) {
	const chance = dice(11);
	return Array.from({ length: Math.max(0, Math.floor((wide - 10) / 17)) }, (_, i) => ({
		x: 12 + 17 * i + 7 * (chance() - .5),
		y: 7 + 19 * ((.3 + i * .618) % 1),
		size: .7 + .42 * chance(),
		kind: (i * 2 + (i % 7 === 3 ? 1 : 0)) % 5,
		late: Math.floor(chance() * 48)
	}));
}
function feast({ id, size }, x) {
	const chance = dice(id % 2147483e3 + 1);
	chance();
	const count = 6 + Math.round(6 * size);
	const over = Math.max(30, x - 16);
	return Array.from({ length: count }, (_, i) => ({
		x: 12 + over * ((i + chance()) / count),
		at: Math.round(420 * chance()),
		bubble: i % 3 === 2,
		size: .7 + .5 * chance()
	}));
}
/** The pan's bottom, px from the top; what's in it is above, and the fire below. */
const PAN = 29.6;
/** How high the heap is so far behind its end, at this energy: it slopes down to it. */
function heapAt(behind, energy) {
	if (energy <= 0) return 0;
	const high = 5 + 12 * Math.min(1, energy);
	const slope = clamp((behind + 4) / 50, 0, 1);
	return high * slope * (2 - slope) + (slope > .4 ? 1.5 * Math.sin(behind / 11) : 0);
}
/** What a finished request throws up out of a heap this long, more for a bigger one. */
function pops({ id, size }, long) {
	const chance = dice(id % 2147483e3 + 1);
	chance();
	const count = 5 + Math.round(8 * size);
	const over = Math.max(20, long - 20);
	return Array.from({ length: count }, (_, i) => ({
		behind: 10 + over * ((i + chance()) / count),
		aside: 34 * (chance() - .5),
		high: 19 + 9 * size * chance(),
		at: Math.round(240 * chance()),
		ms: Math.round(300 + 100 * chance())
	}));
}
/** So many different bolts of lightning there are. */
const BOLTS = 5;
/** The lightning for a finished request, up to `end`: one bolt after the other, more for a bigger one. */
function lightning({ id, size }, end) {
	const chance = dice(id % 2147483e3 + 1);
	chance();
	const count = 1 + Math.round(2 * size);
	const first = Math.floor(5 * chance());
	const over = Math.max(20, end - 34);
	return Array.from({ length: count }, (_, i) => ({
		x: 14 + over * (((first + i) % count + chance()) / count),
		kind: (first + i) % 5,
		at: i === 0 ? 0 : Math.round(210 * i + 120 * chance())
	}));
}

// src/core/films.ts
/** The snake's waves: how long one is, and how many poses it takes to move on by as much. */
const SNAKE_WAVE = {
	length: 64,
	poses: 16
};
/** A piece of the snake as long as a wave, and 1 px more at both ends, so that no line shows between two. */
const SNAKE = {
	width: 66,
	height: 36,
	x: 1,
	y: 0,
	poses: SNAKE_WAVE.poses
};
/** The last of them, that ends at its head. */
const NECK = {
	...SNAKE,
	x: 65
};
/** The hamster's wheel, with 0, 0 at its hub. */
const WHEEL = {
	width: 34,
	height: 36,
	x: 17,
	y: 18,
	parts: {
		spokes: "tint",
		body: "own",
		rim: "tint"
	}
};
/** A column of the popcorn, a little wider than the way to the next one, with 0, 0 at its top left. */
const HEAP = {
	width: 17 + 11,
	height: 34 + 8,
	x: 3,
	y: 8,
	poses: 10 * 2,
	parts: { corn: "own" }
};
const FILMS = {
	"snake-body": {
		...SNAKE,
		parts: {
			skin: "tint",
			marks: "own"
		}
	},
	"snake-neck": {
		...NECK,
		parts: {
			skin: "tint",
			marks: "own"
		}
	},
	"snake-head": {
		width: 34,
		height: 24,
		x: 13,
		y: 12,
		poses: 5,
		parts: {
			skin: "tint",
			face: "own"
		}
	},
	"snake-lump": {
		width: 32,
		height: 20,
		x: 16,
		y: 10,
		poses: 1,
		parts: { skin: "tint" }
	},
	"snake-asleep": {
		width: 58,
		height: 36,
		x: 0,
		y: 0,
		poses: 1,
		parts: {
			under: "own",
			skin: "tint",
			marks: "own"
		}
	},
	"dragon-back": {
		...SNAKE,
		parts: { spikes: "tint" }
	},
	"dragon-neck": {
		...NECK,
		parts: { spikes: "tint" }
	},
	"dragon-horns": {
		width: 16,
		height: 10,
		x: 9,
		y: 14,
		poses: 1,
		parts: { horns: "tint" }
	},
	"dragon-wing": {
		width: 30,
		height: 30,
		x: 21,
		y: 20,
		poses: 10,
		parts: {
			skin: "tint",
			ribs: "own"
		}
	},
	flame: {
		width: 58,
		height: 18,
		x: 3,
		y: 9,
		poses: 12,
		parts: { fire: "own" }
	},
	apple: {
		width: 12,
		height: 14,
		x: 6,
		y: 8,
		poses: 1,
		parts: { fruit: "own" }
	},
	"hamster-runs": {
		...WHEEL,
		poses: 8
	},
	"hamster-rides": {
		...WHEEL,
		poses: 20
	},
	"hamster-asleep": {
		...WHEEL,
		poses: 1
	},
	bulb: {
		width: 24,
		height: 24,
		x: 12,
		y: 5,
		poses: 6,
		parts: { light: "tint" }
	},
	"bulb-flash": {
		width: 36,
		height: 36,
		x: 18,
		y: 11,
		poses: 1,
		parts: { light: "tint" }
	},
	snail: {
		width: 36,
		height: 22,
		x: 32,
		y: 20,
		poses: 8,
		parts: {
			body: "own",
			shell: "tint",
			marks: "own"
		}
	},
	turtle: {
		width: 38,
		height: 20,
		x: 36,
		y: 18,
		poses: 10,
		parts: {
			body: "own",
			shell: "tint",
			marks: "own"
		}
	},
	rabbit: {
		width: 34,
		height: 31,
		x: 32,
		y: 29,
		poses: 10,
		parts: { body: "own" }
	},
	cheetah: {
		width: 57,
		height: 27,
		x: 55,
		y: 25,
		poses: 10,
		parts: { body: "own" }
	},
	rocket: {
		width: 84,
		height: 36,
		x: 82,
		y: 32,
		poses: 8,
		parts: {
			back: "own",
			fins: "tint",
			body: "own",
			stripes: "tint",
			window: "own"
		}
	},
	shell: {
		width: 20,
		height: 20,
		x: 10,
		y: 18,
		poses: 1,
		parts: {
			shell: "tint",
			marks: "own"
		}
	},
	dust: {
		width: 44,
		height: 16,
		x: 44,
		y: 14,
		poses: 4,
		parts: { dust: "tint" }
	},
	puff: {
		width: 60,
		height: 36,
		x: 30,
		y: 18,
		poses: 1,
		parts: { smoke: "tint" }
	},
	stone: {
		width: 12,
		height: 8,
		x: 6,
		y: 7,
		poses: 1,
		parts: { stone: "own" }
	},
	windows: {
		width: 29,
		height: 24,
		x: 0,
		y: 0,
		poses: HOUSES.length * 4,
		parts: { light: "tint" }
	},
	moon: {
		width: 14,
		height: 14,
		x: 7,
		y: 7,
		poses: 1,
		parts: { moon: "tint" }
	},
	burst: {
		width: 50,
		height: 40,
		x: 25,
		y: 20,
		poses: 1,
		parts: { sparks: "tint" }
	},
	monster: {
		width: 54,
		height: 38,
		x: 32,
		y: 35,
		poses: 10,
		parts: {
			skin: "tint",
			face: "own"
		}
	},
	engine: {
		width: 52,
		height: 30,
		x: 51,
		y: 28,
		poses: 8,
		parts: {
			skin: "tint",
			iron: "tint",
			brass: "own"
		}
	},
	"engine-up": {
		width: 56,
		height: 37,
		x: 55,
		y: 33,
		poses: 16,
		parts: {
			skin: "tint",
			iron: "tint",
			brass: "own"
		}
	},
	wagon: {
		width: 38,
		height: 34,
		x: 17,
		y: 33,
		poses: 5,
		parts: {
			skin: "tint",
			iron: "tint",
			load: "own"
		}
	},
	wheels: {
		width: 26,
		height: 8,
		x: 13,
		y: 7,
		poses: 8,
		parts: { iron: "own" }
	},
	smoke: {
		width: 190,
		height: 26,
		x: 184,
		y: 15,
		poses: 4,
		parts: { clouds: "tint" }
	},
	sparks: {
		width: 54,
		height: 18,
		x: 52,
		y: 17,
		poses: 8,
		parts: { fire: "own" }
	},
	station: {
		width: 44,
		height: 26,
		x: 22,
		y: 24,
		poses: 1,
		parts: { house: "own" }
	},
	fish: {
		width: 20,
		height: 14,
		x: 12,
		y: 7,
		poses: 5 * 5 * 2,
		parts: { fish: "own" }
	},
	leader: {
		width: 26,
		height: 18,
		x: 16,
		y: 9,
		poses: 5 * 2 + 1,
		parts: {
			fins: "tint",
			skin: "tint",
			marks: "own"
		}
	},
	shark: {
		width: 76,
		height: 34,
		x: 43,
		y: 18,
		poses: 8,
		parts: {
			skin: "tint",
			marks: "own"
		}
	},
	shadow: {
		width: 86,
		height: 34,
		x: 43,
		y: 18,
		poses: 8,
		parts: { shark: "tint" }
	},
	reef: {
		width: 160 + 2,
		height: 24,
		x: 1,
		y: -12,
		poses: 12,
		parts: { bottom: "own" }
	},
	bubbles: {
		width: 10,
		height: 36,
		x: 5,
		y: 34,
		poses: 8,
		parts: { bubbles: "tint" }
	},
	bubble: {
		width: 8,
		height: 8,
		x: 4,
		y: 4,
		poses: 1,
		parts: { bubble: "tint" }
	},
	heap: HEAP,
	"heap-caramel": HEAP,
	"heap-chili": HEAP,
	corn: {
		width: 12,
		height: 12,
		x: 6,
		y: 6,
		poses: 8 * 3,
		parts: { corn: "own" }
	},
	"corn-asleep": {
		width: 18,
		height: 17,
		x: 9,
		y: 9,
		poses: 1,
		parts: { corn: "own" }
	},
	kernels: {
		width: 46,
		height: 11,
		x: 2,
		y: 10,
		poses: 7,
		parts: { corn: "own" }
	},
	burner: {
		width: 48,
		height: 6,
		x: 0,
		y: 6,
		poses: 8,
		parts: { fire: "tint" }
	},
	clouds: {
		width: 160 + 2,
		height: 24,
		x: 1,
		y: 2,
		poses: 1,
		parts: {
			shade: "tint",
			cloud: "tint",
			light: "own"
		}
	},
	rain: {
		width: 108,
		height: 30,
		x: 0,
		y: -5,
		poses: 10,
		parts: { drops: "tint" }
	},
	bolt: {
		width: 44,
		height: 36,
		x: 22,
		y: 0,
		poses: 5,
		parts: {
			glow: "tint",
			bolt: "tint"
		}
	},
	tornado: {
		width: 76,
		height: 36,
		x: 38,
		y: 0,
		poses: 14,
		parts: {
			dark: "tint",
			light: "tint",
			streaks: "own"
		}
	},
	grass: {
		width: 144,
		height: 8,
		x: 0,
		y: -28,
		poses: 7,
		parts: { grass: "own" }
	},
	cow: {
		width: 32,
		height: 18,
		x: 14,
		y: 17,
		poses: 5 * 2,
		parts: { cow: "own" }
	},
	"cow-flies": {
		width: 34,
		height: 34,
		x: 17,
		y: 17,
		poses: 20,
		parts: { cow: "own" }
	},
	"cow-asleep": {
		width: 32,
		height: 16,
		x: 14,
		y: 15,
		poses: 1,
		parts: { cow: "own" }
	},
	zz: {
		width: 14,
		height: 14,
		x: 1,
		y: 12,
		poses: 1,
		parts: { letters: "tint" }
	}
};
/** Where Herdr finds a film's file. */
const filmFile = (name, part) => `${name}-${part}.svg`;

// src/ui/scene-parts.ts
/** What a picture shows that doesn't change with the speed. */
const STILL = {
	pace: 0,
	level: "ok",
	moves: false,
	runner: null
};
/**
* A part of the picture, as large as what it's in. It's drawn again only when
* something in `on` changes, so that has to be all it depends on, next to the
* picture's size and colors. (web/kept.test.ts tells when something's missing.)
*/
function part(s, id, on, draw) {
	return s.keep(id, on, () => div$1().absolute().top(0).left(0).size_full().children([...draw()]));
}
/**
* A long row of the same, in parts of `size` each: so none of them takes long to
* draw, and only those are drawn again in which one of `list` has changed.
*/
function row(s, id, size, list, draw, on = []) {
	const parts = [];
	for (let from = 0; from < list.length; from += size) {
		const some = list.slice(from, from + size);
		parts.push(part(s, `${id}-${from / size}`, [some, ...on], () => draw(some, from)));
	}
	return parts;
}
/** A part for each finished request that's on its way. */
function forEach(s, id, draw, on = []) {
	return s.state.accents.map((a) => part(s, `${id}-${a.slot}`, [a, ...on], () => draw(a)));
}
/** White on the water, and on whatever else shines. */
const SHINE = "#ffffffb0";
/** A picture's color: the accent while all is well, amber near the speed limit, red past it. */
function tint(p, level) {
	return level === "crit" ? p.crit : level === "warn" ? p.warn : p.accent;
}
/** Five colors for what's just pretty: lights and fireworks. */
function party(p) {
	const far = isLight(p) ? "#000000" : "#ffffff";
	return [
		p.accent,
		p.ok,
		mix("#a06be0", far, .25),
		p.warn,
		mix("#e8647f", far, .25)
	];
}
/**
* The four corners outside a rounded box. Herdr clips to rectangles, so they're
* painted over what's in the box, in the color behind it.
*/
function corners(w, h, r) {
	return PathBuilder.fill().move_to(0, 0).line_to(r, 0).arc_to(r, r, 0, false, false, 0, r).close().move_to(w, 0).line_to(w, r).arc_to(r, r, 0, false, false, w - r, 0).close().move_to(w, h).line_to(w - r, h).arc_to(r, r, 0, false, false, w, h - r).close().move_to(0, h).line_to(0, h - r).arc_to(r, r, 0, false, false, r, h).close().build();
}
/** A path that fills whatever box it's drawn in. */
function filled() {
	return PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
}
/** A shape as large as what it's in. */
function painted(path, paint) {
	return window.paint_path(path, paint).absolute().top(0).left(0).size_full();
}
/**
* A box that gets from one strength of a color to another, from left to right:
* between `start` and `end`, 0–1 of its width.
*/
function fade(color, from, to, start = 0, end = 1) {
	return painted(filled(), Background.linear_gradient(90, Background.stop(alpha(color, from), start), Background.stop(alpha(color, to), end)));
}
/** What every picture has: its ground, and round corners. */
function band(s, picture) {
	const { width: w, height: h, p } = s;
	const el = div$1().id(`${s.id}-${w}`).relative().flex_none().w(w).h(h).rounded(RADIUS.md).overflow_hidden().bg(p.hover).children([...picture]);
	return s.behind.length > 7 ? el : el.child(part(s, "corners", [], () => [painted(corners(w, h, RADIUS.md), s.behind)]));
}
/**
* The first `width` px of the picture. Its edge glides along, with whatever
* comes at the end of it: at low speeds that's still in sight while the edge is
* already left of the picture, so `width` can be less than nothing.
*/
function upTo(s, id, width, picture) {
	const { width: w, height: h, p } = s;
	const out = 80 * (h / SIZE.band);
	return follow(div$1().id(id).absolute().top(0).left(-out).w(Math.max(0, out + width)).h(h).overflow_hidden().child(div$1().absolute().top(0).left(out).w(w).h(h).children([...picture])), "width", p);
}
/** How soft an edge at the speed is, px in a picture 36 px high. */
const SOFT = 44;
/** A line or an area in `color` that ends softly at `x`, and glides there. */
function softly(s, id, x, color, strength) {
	const { width: w, height: h, p } = s;
	const soft = SOFT * h / SIZE.band / w;
	return follow(div$1().id(id).absolute().top(0).left(x - w).w(w).h_full().child(fade(color, strength, "00", 1 - soft)), "left", p);
}
/** What's beyond the speed gets paler: a veil in the ground's color, softly from `x` on. */
function veil(s, x, strength = "b0") {
	const { width: w, height: h, p } = s;
	const soft = SOFT * h / SIZE.band;
	return follow(div$1().id(`${s.id}-veil`).absolute().top(0).left(x - soft).w(w + soft).h(h).child(fade(over(s.behind, p.hover), "00", strength, 0, soft / (w + soft))), "left", p);
}
/** How far along the scale the picture has to be drawn: a glide back still shows what's beyond the speed. */
function reachOf(s) {
	return Math.max(s.fraction, s.state.reach);
}
/**
* When the glide to the speed is between two places, for a change of what's
* there: so it comes or goes as the speed passes. Px in a picture 36 px high.
*/
function asItPasses(s, a, b) {
	const wide = s.width * SIZE.band / s.height;
	const glide = {
		from: wide * s.state.from,
		to: wide * s.fraction,
		response: responseOf(s.p)
	};
	const span = passing([a, b], glide);
	return {
		delay: span?.delay ?? 0,
		duration: Math.max(250, span?.duration ?? 500)
	};
}
/** Adds a circle to a path, or an ellipse. */
function round$1(path, x, y, across, down = across) {
	return path.move_to(x - across, y).arc_to(across, down, 0, true, true, x + across, y).arc_to(across, down, 0, true, true, x - across, y).close();
}
/** Adds a box to a path. */
function block(path, x, y, width, height) {
	return path.move_to(x, y).line_to(x + width, y).line_to(x + width, y + height).line_to(x, y + height).close();
}
/** After how many px hills come round again. */
const HILLS = 240;
/** Hills from one end to the other, and one round more; `size` px high at most, and `late` tells them apart. */
function hills(s, base, size, late) {
	const z = s.height / SIZE.band;
	const end = s.width / z + 240;
	let path = PathBuilder.fill().move_to(0, s.height);
	for (let x = 0; x <= end + 6; x += 6) {
		const u = 2 * Math.PI * x / 240 + late;
		path = path.line_to(x * z, (base - size * (.5 + .3 * Math.sin(u) + .2 * Math.sin(3 * u + 1))) * z);
	}
	return path.line_to((end + 6) * z, s.height).close().build();
}
/** Where the stars are, and every third one is as large. */
const STARS = [
	[31, 5],
	[58, 11],
	[83, 3],
	[112, 8],
	[139, 4],
	[166, 13],
	[188, 2],
	[214, 9],
	[243, 5],
	[268, 12],
	[291, 3],
	[322, 8],
	[347, 4],
	[369, 12],
	[388, 3],
	[431, 13],
	[457, 5],
	[480, 9]
];
/** The sky at night, over what sleeps. */
function stars$1(s) {
	const z = s.height / SIZE.band;
	let path = PathBuilder.fill();
	for (const [i, [x, y]] of STARS.entries()) if (x * z < s.width) path = round$1(path, x * z, y * z, (.5 + .2 * (i % 3)) * z);
	return painted(path.build(), alpha(s.p.foreground, isLight(s.p) ? "33" : "66"));
}
/** A layer that's there while `shows`; it fades in and out, with animations off at once. */
function layer(s, id, shows) {
	const el = div$1().id(id).absolute().top(0).left(0).size_full().opacity(shows ? 1 : 0);
	return s.p.glide > 0 ? el.transition("opacity", {
		duration: 450,
		easing: "linear"
	}) : el;
}
/**
* The two layers a change of pace or color fades between. An empty one costs
* nothing. With `on`, what's in them are parts that depend on that, and on their look.
*/
function layers(s, id, draw, on) {
	return s.state.layers.map((look, i) => {
		const el = layer(s, `${id}-${i}`, s.state.front === i);
		if (look === null) return el;
		return on === void 0 ? el.children([...draw(look, i)]) : el.child(part(s, `${id}-${i}`, [look, ...on], () => draw(look, i)));
	});
}
function gridOf(height) {
	const z = height / SIZE.band;
	return {
		font: 14 * z,
		cell: 8.4 * z,
		line: 18.2 * z,
		step: 2.275 * z
	};
}
/** A line of blocks; `list` plays when it moves, and its first frame stands still otherwise. */
function blocks(list, ms, moves, color, top, g) {
	const el = div$1().absolute().left(0).top(top).h(g.line).font_family(MONO).text_size(g.font).line_height(`${g.line}px`).text_color(color).whitespace_nowrap();
	return moves ? el.frames(list, ms) : el.child(list[0] ?? "");
}

// src/ui/films.ts
/** The beat all looks play to, some of it several times as slowly: so everything is drawn at the same moments. */
const BEAT = [
	80,
	60,
	45
];
const slower = (times) => [
	BEAT[0] * times,
	BEAT[1] * times,
	BEAT[2] * times
];
/** The numbers from 0 on, so many of them. */
const numbers = (n) => Array.from({ length: n }, (_, i) => i);
/** An empty box `width` px wide times each of `counts` in turn, at the look's pace; still, times the first one. */
function push(look, beat, width, counts) {
	const box = div$1().flex_none().h(1);
	if (!look.moves || beat === void 0 || counts.length === 1) return box.w(width * (counts[0] ?? 0));
	return box.font_family(MONO).text_size(width / .6).line_height("1px").whitespace_nowrap().frames(counts.map((n) => " ".repeat(n)), beat[look.pace]);
}
/** A part of a film, as Herdr finds it. */
const fileOf = (name, part) => `mods/cockpit/looks/${filmFile(name, part)}`;
/** One of the drawings that art/ makes, playing. */
function film(s, name, spec) {
	const f = FILMS[name];
	const z = s.height / SIZE.band;
	const width = Math.round(f.width * z * (spec.size ?? 1));
	const k = width / f.width;
	const height = f.height * k;
	const last = f.poses - 1;
	const order = spec.order ?? numbers(f.poses);
	const sheet = (look) => div$1().relative().flex_none().w(width * f.poses).h(height).children(Object.entries(f.parts).map(([part, kind]) => {
		const file = fileOf(name, part);
		const color = kind === "tint" ? spec.tint?.(look.level, part) : void 0;
		if (color !== void 0) return svg(file).text_color(color).absolute().top(0).left(0).size_full();
		return image(file).absolute().top(-1).left(0).w(width * f.poses).h(height + 2);
	}));
	const poses = (look) => last === 0 ? sheet(look) : h_flex().absolute().top(0).left(-last * width).w((last + f.poses) * width).h(height).child(push(look, spec.beat, width, order.map((pose) => last - pose))).child(sheet(look));
	return div$1().id(spec.id ?? name).absolute().left(spec.x * z - f.x * k).top(spec.y * z - f.y * k).w(width).h(height).overflow_hidden().children(spec.look === void 0 ? layers(s, "look", (look) => [poses(look)]) : [poses(spec.look)]);
}
/**
* Scenery that goes by: `picture` is as wide as what's to be filled, and a
* period more. It's a part that Herdr keeps, so it can't depend on the speed.
*/
function roll(s, { id, period, beat, step, to = "left" }, picture) {
	const z = s.height / SIZE.band;
	const goes = (look) => {
		const by = step(look);
		if (by === 0) return picture(look).absolute().top(0).left(0);
		const times = period / by;
		const counts = to === "left" ? numbers(times).toReversed() : numbers(times);
		return h_flex().absolute().top(0).left(-(times - 1) * by * z).w(s.width + 2 * period * z).h(s.height).child(push(look, beat, by * z, counts)).child(picture(look).flex_none());
	};
	return layers(s, id, (look) => [goes(look)], []);
}
/**
* Takes what's in it from one place to the next, px to the right and down, at
* the look's pace; still, it stays at the first one. Spaces push it to the
* right as in a film, by steps of `grain`, and lines push it down: a line is a
* whole number of px high, so there it goes by whole ones.
*/
function wander(s, look, { places, beat, grain = 1 }, el) {
	const z = s.height / SIZE.band;
	const line = Math.max(1, Math.round(z));
	const xs = places.map(([x]) => Math.round(x / grain));
	const ys = places.map(([, y]) => Math.round(y * z / line));
	const [left, top] = [Math.min(...xs), Math.min(...ys)];
	const down = div$1().flex_none().w(1);
	return v_flex().absolute().left(left * grain * z).top((top - 1) * line).child(look.moves ? down.font_family(MONO).text_size(1).line_height(`${line}px`).whitespace_nowrap().frames(ys.map((y) => `${"\n".repeat(y - top)} `), beat[look.pace]) : down.h(((ys[0] ?? 0) - top + 1) * line)).child(h_flex().child(push(look, beat, grain * z, xs.map((x) => x - left))).child(div$1().relative().flex_none().w(1).h(1).child(el)));
}
/**
* What an accent shows for a moment. Herdr doesn't draw what's in a box that
* can't be seen, nor move it: so the outer box falls, and the inner one rises.
* A motion belongs to its element's id, so both need one of their own.
*/
function shine(a, id, { at, rise, stay = 0, fall }, el) {
	const box = (part) => div$1().id(`${id}-${a.id}-${part}`).absolute().top(0).left(0).size_full();
	return box("falls").opacity(a.first ? 1 : 0).transition("opacity", {
		delay: at + rise + stay,
		duration: fall
	}).child(box("rises").opacity(a.first ? 0 : 1).transition("opacity", {
		delay: at,
		duration: rise
	}).child(el));
}
/** Lets something jump for an accent: one box takes it there, and the one in it back again. */
function leap(a, id, { at, out, back, left = 0, top = 0 }, el) {
	const goes = {
		delay: at,
		duration: out,
		easing: "ease-out"
	};
	const comes = {
		delay: at + out,
		duration: back,
		easing: "ease-in"
	};
	const box = (part, way, how) => div$1().id(`${id}-${a.id}-${part}`).absolute().left(a.first ? 0 : way * left).top(a.first ? 0 : way * top).size_full().transition("left", how).transition("top", how);
	return box("goes", 1, goes).child(box("comes", -1, comes).child(el));
}
/** A drawing of one pose and one color that grows for an accent, and is gone: smoke, or a firework. */
function grow(s, a, spec, { at, ms, rise = 40, stay = 160 }) {
	const z = s.height / SIZE.band;
	const f = FILMS[spec.name];
	const { x, y, size } = a.first ? spec.from : spec.to;
	const grows = {
		delay: at,
		duration: ms,
		easing: "ease-out"
	};
	return shine(a, spec.id, {
		at,
		rise,
		stay,
		fall: Math.max(0, ms - rise - stay)
	}, div$1().id(`${spec.id}-${a.id}`).absolute().left((x - f.x * size) * z).top((y - f.y * size) * z).w(f.width * size * z).h(f.height * size * z).transition("left", grows).transition("top", grows).transition("width", grows).transition("height", grows).child(svg(fileOf(spec.name, spec.part)).text_color(spec.color).size_full()));
}

// src/ui/looks/aquarium.ts
/** The plants sway, and what's further away goes by, some times as slowly: so all of it moves on the same ticks. */
const [swaying, rocky, sunny] = [
	slower(3),
	slower(2),
	slower(4)
];
/** How many px a tick the bottom goes by. */
const SWIMS = [
	1,
	2,
	4
];
/** The rays of light come again after so many px. */
const RAYS = 64;
const TAU$1 = Math.PI * 2;
const round = (count, place) => Array.from({ length: count }, (_, i) => place(TAU$1 * i / count));
/** How a fish swims about where it is; each one starts somewhere else on it. */
const DRIFT = round(48, (u) => [5 * Math.sin(u), 1.6 * Math.sin(2 * u + .6)]);
const drift = (late) => [...DRIFT.slice(late), ...DRIFT.slice(0, late)];
/** The one in front only bobs. */
const BOBS = round(40, (u) => [0, 2 * Math.sin(u)]);
const HUNTS = round(48, (u) => [6 * Math.sin(u), 2 * Math.sin(2 * u)]);
/** Its mouth opens and closes, and its tail goes with it. */
const BITES = Array.from({ length: 16 }, (_, i) => Math.round(3.5 * (1 - Math.cos(TAU$1 * i / 16))));
/** The shadow goes to and fro; its film has it first to the right, and then to the left. */
const PROWLS = round(160, (u) => [52 * Math.sin(u), 1.5 * Math.sin(3 * u)]);
const PROWLING = PROWLS.map((_, i) => {
	return (Math.cos(TAU$1 * i / PROWLS.length) >= 0 ? 0 : 4) + Math.round(1.5 * (1 - Math.cos(TAU$1 * i / 16)));
});
/** How far the shark's middle is behind the speed, px, and how deep all of them are. */
const SHARK = 62;
const DEEP = 17;
const COMES = {
	duration: 1e3,
	easing: "ease-out"
};
const LEAVES = {
	delay: 600,
	duration: 1
};
function rays(s) {
	const z = s.height / SIZE.band;
	let path = PathBuilder.fill();
	for (let from = 0; from < s.width / z + RAYS + 12; from += RAYS) for (const [x, wide] of [[6, 11], [36, 5]]) {
		const at = (from + x) * z;
		path = path.move_to(at, 0).line_to(at + wide * z, 0).line_to(at + (wide - 11) * z, s.height).line_to(at - 11 * z, s.height).close();
	}
	return path.build();
}
function aquarium(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	/** The nose of the fish in front. */
	const x = clamp(wide * s.fraction, 18, wide - 6);
	const day = isLight(p);
	const chased = state.layers[state.front]?.level === "crit";
	const air = day ? mix(p.accent, "#ffffff", .2) : "#ffffff";
	const goesBy = (id, path, color, spec) => roll(s, {
		id,
		period: 240,
		beat: rocky,
		step: () => 1,
		...spec
	}, (look) => window.paint_path(path(), color(look)).w(w + 240 * z).h(h));
	/** What's on the bottom, one round after the other. */
	const bottom = (id, picture) => roll(s, {
		id,
		period: 160,
		beat: BEAT,
		step: (look) => SWIMS[look.pace]
	}, (look) => div$1().relative().w(w + 160 * z).h(h).children(Array.from({ length: Math.ceil((wide + 160) / 160) }, (_, i) => picture(look, i))));
	const end = Math.max(x, wide * reachOf(s));
	const fishes = school(wide).map((f, i) => {
		const near = chased ? Math.exp(-(((f.x - x + SHARK) / 40) ** 2)) : 0;
		return {
			f,
			i,
			deep: clamp(f.y + near * (f.y > DEEP ? 14 : -14), 5, 31),
			shows: awake ? clamp((x - f.x - 14) / 20, 0, 1) : 0,
			comes: f.x + 14 <= end
		};
	});
	const swims = ({ f, i, comes, deep, shows }) => {
		const el = div$1().id(`fish-at${i}`).absolute().left(f.x * z).top(deep * z).w(z).h(z).opacity(shows).children(comes ? layers(s, `fish${i}`, (look) => [wander(s, look, {
			places: drift(f.late),
			beat: BEAT,
			grain: .5
		}, film(s, "fish", {
			look,
			x: 0,
			y: 0,
			size: f.size,
			beat: BEAT,
			order: wag(f.late).map((way) => (f.kind + (look.level === "crit" ? 5 : 0)) * 5 + way)
		}))], []) : []);
		return p.glide > 0 ? el.transition("opacity", asItPasses(s, f.x + 14, f.x + 34)).transition("top", {
			duration: 600,
			easing: "ease-out"
		}) : el;
	};
	/** They dash for the food, and come back; some are faster than others. */
	const dashing = (group) => {
		const some = fishes.filter(({ i }) => i % 3 === group);
		return state.accents.reduce((inner, a) => leap(a, `dash${group}`, {
			at: 40 * group,
			out: 260,
			back: 900,
			left: (6 + 2.5 * group) * (.6 + .4 * a.size) * z
		}, inner), part(s, `shoal${group}`, [
			some,
			state.from,
			s.fraction,
			state.layers,
			state.front
		], () => some.map(swims)));
	};
	const crumbs = (a) => feast(a, wide * a.fraction).map((c, i) => {
		const [from, to] = c.bubble ? [31, 4] : [-1, 27];
		const size = (c.bubble ? 8 : 2.4) * c.size;
		const el = div$1().id(`crumb${i}-${a.id}`).absolute().left((c.x - size / 2) * z).top(((a.first ? from : to) - size / 2) * z).w(size * z).h((c.bubble ? size : size * .8) * z).transition("top", {
			delay: c.at,
			duration: 1500,
			easing: "linear"
		});
		return shine(a, `crumb${i}`, {
			at: c.at,
			rise: 80,
			stay: 760,
			fall: 620
		}, c.bubble ? el.child(svg(fileOf("bubble", "bubble")).text_color(air).size_full()) : el.rounded(size * z).bg(i % 2 === 0 ? "#ecba78" : "#d99250"));
	});
	const comes = div$1().id("shark-comes").absolute().top(0).left(chased ? 0 : -(x + 40) * z).size_full().children(layers(s, "chase", (look) => look.level === "crit" ? [wander(s, look, {
		places: HUNTS,
		beat: BEAT,
		grain: .5
	}, film(s, "shark", {
		look,
		x: -62,
		y: DEEP,
		beat: BEAT,
		order: BITES,
		tint: () => p.crit
	}))] : [], []));
	const leader = follow(div$1().id("leader").absolute().top(0).left(x * z).w(z).h(h).children([p.glide > 0 ? comes.transition("left", chased ? COMES : LEAVES) : comes]).child(state.accents.reduce((inner, a) => leap(a, "leads", {
		at: 0,
		out: 220,
		back: 700,
		left: 4 * z
	}, inner), div$1().absolute().top(0).left(0).size_full().children(layers(s, "leads", (look) => {
		const scared = look.level === "crit";
		const color = scared ? p.warn : tint(p, look.level);
		return [wander(s, look, {
			places: BOBS,
			beat: BEAT,
			grain: .5
		}, film(s, "leader", {
			look,
			x: -8,
			y: DEEP,
			beat: BEAT,
			order: wag(0).map((way) => way + (scared ? 5 : 0)),
			tint: (_, piece) => piece === "fins" ? mix(color, "#181d24", .28) : color
		}))];
	}, [])))), "left", p);
	return band(s, [
		...layers(s, "water", (look) => [softly(s, "water-lit", (x + 16) * z, tint(p, look.level), day ? "38" : "42")]),
		...goesBy("rays", () => rays(s), () => day ? "#ffffff80" : "#ffffff0d", {
			period: RAYS,
			beat: sunny
		}),
		...goesBy("rocks", () => hills(s, 36, 17, 2), (look) => alpha(tint(p, look.level), "2e"), {}),
		...layers(s, "shadow", (look, side) => look.level === "warn" ? [follow(div$1().id("shadow-at").absolute().top(0).left(x * .5 * z).w(z).h(h).child(part(s, `prowls-${side}`, [look], () => [wander(s, look, {
			places: PROWLS,
			beat: BEAT
		}, film(s, "shadow", {
			look,
			x: 0,
			y: 16,
			size: .86,
			beat: BEAT,
			order: PROWLING,
			tint: () => day ? "#181d2466" : "#0b0e1299"
		}))])), "left", p)] : []),
		...bottom("reef", (look, i) => film(s, "reef", {
			id: `reef${i}`,
			look,
			x: 160 * i,
			y: 0,
			beat: swaying
		})),
		veil(s, awake ? x * z : 0),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [film(s, "leader", {
			look: STILL,
			x: 26,
			y: 28.4,
			size: .85,
			order: [5 * 2],
			tint: (_, piece) => piece === "fins" ? mix(p.accent, "#181d24", .28) : p.accent
		}), film(s, "zz", {
			look: STILL,
			x: 36,
			y: 21,
			tint: () => p.muted
		})])),
		layer(s, "awake", awake).children(bottom("air", (look, i) => film(s, "bubbles", {
			id: `air${i}`,
			look,
			x: 160 * i + 73,
			y: 25,
			beat: BEAT,
			tint: () => alpha(air, "b0")
		}))).children([
			0,
			1,
			2
		].map(dashing)).child(leader).children(forEach(s, "crumbs", crumbs))
	]);
}

// src/ui/looks/city.ts
/** Now and then a light goes on or off: five times as slow. */
const blinks = slower(5);
/** So many blinks an evening lasts. */
const LASTS = 4;
/** So many houses are drawn together. */
const SOME$4 = 6;
/** Where the street is, px from the top. */
const STREET = 33;
/** The cars on it: after how many px they come again, where they are, and how far they get each time. */
const TRAFFIC = 108;
const LANES = [{
	to: "left",
	y: 33.5,
	cars: [
		22,
		70,
		81
	]
}, {
	to: "right",
	y: 34.8,
	cars: [
		6,
		17,
		61
	]
}];
const DRIVES = [
	1,
	2,
	4
];
/** How long a rocket goes up, and how long its stars are to be seen. */
const RISE_MS = 300;
const BURST_MS = 1200;
const step = (look) => DRIVES[look.pace];
function city(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	const x = wide * s.fraction;
	const day = isLight(p);
	const level = state.layers[state.front]?.level ?? "ok";
	const ground = over(s.behind, p.hover);
	const wall = mix(ground, p.foreground, day ? .3 : .17);
	const lamp = day ? "#fff0b8" : "#ffe8aa";
	const glow = (look) => day ? mix(lamp, "#ffffff", .35) : mix(mix(lamp, tint(p, look.level), look.level === "ok" ? .2 : .55), "#ffffff", .3);
	const houses = street(wide).flatMap(({ x: left, kind }) => {
		const house = HOUSES[kind];
		return house === void 0 ? [] : [{
			left,
			kind,
			house,
			top: STREET - house.height
		}];
	});
	const low = houses.findLast(({ house, left }) => house.height === 8 && left < wide - 30);
	const moon = low === void 0 ? wide - 12 : low.left + low.house.width / 2;
	const dark = (some) => {
		let walls = PathBuilder.fill();
		let panes = PathBuilder.fill();
		for (const { left, house, top } of some) {
			const middle = left + house.width / 2;
			walls = block(walls, left * z, top * z, house.width * z, house.height * z);
			if (house.roof === "mast") walls = block(walls, (middle - .5) * z, (top - 5) * z, z, 5 * z);
			if (house.roof === "tank") walls = block(walls, (left + 3) * z, (top - 2.4) * z, (house.width - 6) * z, 2.6 * z);
			for (const { x: dx, y: dy } of panesOf(house)) panes = block(panes, (left + dx) * z, (top + dy) * z, PANE.width * z, PANE.height * z);
		}
		return [painted(walls.build(), wall), painted(panes.build(), alpha(day ? "#ffffff" : p.foreground, day ? "59" : "1f"))];
	};
	/** Somebody is always up. */
	const late = () => {
		let panes = PathBuilder.fill();
		for (const [i, { left, house, top }] of houses.entries()) {
			const at = panesOf(house);
			const up = i % 5 === 1 ? at[i * 3 % at.length] : void 0;
			if (up !== void 0) panes = block(panes, (left + up.x) * z, (top + up.y) * z, PANE.width * z, PANE.height * z);
		}
		return painted(panes.build(), lamp);
	};
	/** The houses with their lights on: one after the other, up to the speed. */
	const lights = houses.map((one) => ({
		...one,
		on: awake ? clamp((x - one.left - one.house.width / 2 + 14) / 28, 0, 1) : 0
	}));
	const lit = (look, some, from) => some.map(({ left, kind, house, top, on }, k) => {
		const i = from + k;
		const evenings = Array.from({ length: LASTS * 4 }, (_, j) => kind * 4 + Math.floor((j + i * 5) / LASTS) % 4);
		const el = div$1().id(`house${i}`).absolute().left(left * z).top(top * z).w(house.width * z).h(house.height * z).bg(mix(wall, tint(p, look.level), day ? .5 : .32)).opacity(on).child(film(s, "windows", {
			id: `windows${i}`,
			look,
			x: 0,
			y: 0,
			beat: blinks,
			order: evenings,
			tint: () => glow(look)
		}));
		return p.glide > 0 ? el.transition("opacity", { duration: 260 + 80 * (i % 4) }) : el;
	});
	const traffic = LANES.flatMap(({ to, y, cars }) => roll(s, {
		id: `lane-${to}`,
		period: TRAFFIC,
		beat: BEAT,
		step,
		to
	}, () => {
		let path = PathBuilder.fill();
		for (let from = 0; from < wide + TRAFFIC; from += TRAFFIC) for (const car of cars) path = block(path, (from + car) * z, y * z, 3.4 * z, 1.1 * z);
		const lamps = to === "right" ? day ? alpha(p.foreground, "a6") : "#fff3c4" : p.crit;
		return window.paint_path(path.build(), lamps).w(w + TRAFFIC * z).h(h);
	}));
	const colors = level === "ok" ? party(p) : [tint(p, level), mix(p.warn, "#ffffff", .25)];
	const fires = (a) => firework(a, wide * a.fraction).flatMap((r, i) => {
		const color = colors[r.color % colors.length] ?? p.accent;
		const size = .55 + .45 * a.size;
		return [
			shine(a, `rocket${i}`, {
				at: r.at,
				rise: 30,
				stay: 210,
				fall: 60
			}, div$1().id(`rocket${i}-${a.id}`).absolute().left((r.x - .7) * z).top((a.first ? 30 : r.y) * z).w(1.4 * z).h(5 * z).bg(mix(color, day ? "#000000" : "#ffffff", .4)).transition("top", {
				delay: r.at,
				duration: RISE_MS,
				easing: "ease-out"
			})),
			grow(s, a, {
				id: `burst${i}`,
				name: "burst",
				part: "sparks",
				color,
				from: {
					x: r.x,
					y: r.y,
					size: .15 * size
				},
				to: {
					x: r.x,
					y: r.y + 4,
					size
				}
			}, {
				at: r.at + RISE_MS,
				ms: BURST_MS
			}),
			shine(a, `flash${i}`, {
				at: r.at + RISE_MS - 20,
				rise: 40,
				fall: 240
			}, painted(round$1(PathBuilder.fill(), r.x * z, r.y * z, 5 * z).build(), day ? alpha(color, "cc") : "#ffffffe0"))
		];
	});
	const comes = level === "crit";
	const rises = div$1().id("monster-rises").absolute().left(0).top(comes ? 0 : h + z).size_full().children(state.layers.some((look) => look?.level === "crit") ? [film(s, "monster", {
		x: 0,
		y: 35,
		beat: BEAT,
		order: Array.from({ length: 30 }, (_, i) => Math.floor(i / 3)),
		tint: () => p.crit
	}), ...state.accents.map((a) => shine(a, "breath", {
		at: 80,
		rise: 120,
		stay: 900,
		fall: 300
	}, film(s, "flame", {
		id: `breath-${a.id}`,
		x: 13,
		y: 8.2,
		size: .85,
		beat: BEAT
	})))] : []);
	const monster = follow(div$1().id("monster").absolute().top(0).left(clamp(x - 24, 22, wide - 24) * z).w(z).h(h).child(p.glide > 0 ? rises.transition("top", {
		duration: 420,
		easing: comes ? "ease-out" : "ease-in"
	}) : rises), "left", p);
	const pavement = (el) => el.absolute().left(0).top(STREET * z).w(w).h(h - STREET * z);
	return band(s, [
		...layers(s, "sky", (look) => [softly(s, "sky-lit", x * z, tint(p, look.level), "1c")]),
		pavement(div$1()).bg(alpha(p.foreground, "1c")),
		...layers(s, "street", (look) => [pavement(div$1()).child(softly(s, "street-lit", x * z, tint(p, look.level), "4d"))]),
		layer(s, "traffic", awake).children(traffic),
		pavement(div$1()).overflow_hidden().child(veil(s, x * z, "e0")),
		part(s, "night", [], () => [stars$1(s), film(s, "moon", {
			look: STILL,
			x: moon,
			y: 9,
			tint: () => day ? mix(p.warn, "#ffffff", .4) : lamp
		})]),
		...forEach(s, "fires", fires, [level]),
		...row(s, "houses", SOME$4, houses, dark),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [late(), film(s, "zz", {
			look: STILL,
			x: 27,
			y: 11,
			tint: () => p.muted
		})])),
		upTo(s, "lit", (x + 16) * z, layers(s, "lights", (look, side) => row(s, `lights-${side}`, SOME$4, lights, (some, from) => lit(look, some, from), [look]))),
		monster
	]);
}

// src/ui/looks/hamster.ts
const HUB = {
	x: 19,
	y: 18
};
/** The string hangs between posts, the first one next to the wheel, with this many bulbs from one to the next. */
const POST = 44;
const SPAN = 64;
const BULBS = 5;
/** How far down the cable is, `u` of the way from one post to the next. */
const hang = (u) => 3 + 40 * u * (1 - u);
/** A bulb's middle, below the cable. */
const GLASS = 6.8;
/** The light flickers a little; past the limit there's too much power in the string. */
const STEADY = [
	0,
	0,
	1,
	1,
	2,
	3,
	2,
	2,
	1,
	0,
	0,
	1
];
const WILD = [
	0,
	1,
	0,
	4,
	0,
	2,
	5,
	1,
	0,
	0,
	3,
	0,
	4,
	5,
	0,
	1
];
/** How fast a flash runs along the string, px/s. */
const RUNS = 430;
/** So many bulbs are drawn together. */
const SOME$3 = 10;
function hamster(s) {
	const { width: w, height: h, p } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	const spans = Math.ceil((wide - POST) / SPAN);
	const bulbs = Array.from({ length: spans * BULBS }, (_, i) => {
		const u = (i % BULBS + .5) / BULBS;
		return {
			x: POST + SPAN * (Math.floor(i / BULBS) + u),
			y: hang(u)
		};
	}).filter((b) => b.x < wide - 2);
	const far = isLight(p) ? "#000000" : "#ffffff";
	const colors = party(p);
	/** What hangs there anyway: posts, the cable, and bulbs that are out. */
	const string = () => {
		let posts = PathBuilder.stroke(1.4 * z);
		let cable = PathBuilder.stroke(.9 * z).move_to(28 * z, 5 * z).line_to(POST * z, 3 * z);
		for (let i = 0; i <= spans; i++) {
			const x = POST + i * SPAN;
			posts = posts.move_to(x * z, 2.4 * z).line_to(x * z, 35 * z);
			for (let k = i < spans ? 1 : 11; k <= 10; k++) cable = cable.line_to((x + SPAN * k / 10) * z, hang(k / 10) * z);
		}
		let glass = PathBuilder.fill();
		for (const { x, y } of bulbs) glass = round$1(glass, x * z, (y + GLASS) * z, 3.5 * z, 4.5 * z);
		return [
			painted(posts.build(), alpha(p.foreground, "33")),
			div$1().absolute().bottom(0).left(0).w(w).h(1.4 * z).bg(alpha(p.foreground, "24")),
			painted(cable.build(), alpha(p.foreground, "66")),
			painted(glass.build(), alpha(p.foreground, "26"))
		];
	};
	const sockets = () => {
		let path = PathBuilder.fill();
		for (const { x, y } of bulbs) path = block(path, (x - 1.4) * z, y * z, 2.8 * z, 3 * z);
		return [painted(path.build(), alpha(p.foreground, "8c"))];
	};
	/** Lit up to the speed: the last ones only a little. */
	const lit = (x) => Math.min(1, Math.max(0, (wide * s.fraction - x + 13) / 26));
	const lights = bulbs.map((b) => ({
		...b,
		on: awake ? lit(b.x) : 0
	}));
	const light = (look, i, { x, y, on }) => {
		const color = look.level === "ok" ? colors[i % colors.length] ?? p.accent : tint(p, look.level);
		const flicker = look.level === "crit" ? WILD : STEADY;
		const el = film(s, "bulb", {
			id: `bulb${i}`,
			look,
			x,
			y,
			beat: BEAT,
			order: flicker.map((_, j) => flicker[(j + i * 5) % flicker.length] ?? 0),
			tint: () => color
		}).opacity(on);
		return p.glide > 0 ? el.transition("opacity", { duration: 300 + 90 * (i % 4) }) : el;
	};
	/** A flash that begins at the wheel: each bulb has its moment. */
	const flash = (a) => row(s, `flash-${a.slot}`, SOME$3, [{
		x: HUB.x,
		y: HUB.y - GLASS
	}, ...bulbs], (some, from) => some.map(({ x, y }, k) => {
		const i = from + k;
		const color = mix(colors[(i + 4) % colors.length] ?? p.accent, far, .45);
		const size = .8 + .35 * a.size;
		return shine(a, `flash${i}`, {
			at: 1e3 * (x - HUB.x) / RUNS,
			rise: 70,
			fall: 320
		}, film(s, "bulb-flash", {
			look: STILL,
			x,
			y,
			size,
			tint: () => color
		}));
	}), [a]);
	const wheel = (level, piece) => piece === "rim" ? mix(p.foreground, tint(p, level), .5) : p.foreground;
	return band(s, [
		part(s, "string", [], string),
		upTo(s, "lit", (wide * s.fraction + 26) * z, layers(s, "lights", (look, side) => row(s, `lights-${side}`, SOME$3, lights, (some, from) => some.map((b, k) => light(look, from + k, b)), [look]))),
		...s.state.accents.flatMap(flash),
		part(s, "sockets", [], sockets),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [film(s, "hamster-asleep", {
			look: STILL,
			...HUB,
			tint: () => p.muted
		}), film(s, "zz", {
			look: STILL,
			x: 35,
			y: 30,
			size: .8,
			tint: () => p.muted
		})])),
		layer(s, "awake", awake).children(layers(s, "wheel", (look) => [film(s, look.level === "crit" ? "hamster-rides" : "hamster-runs", {
			look,
			...HUB,
			beat: BEAT,
			tint: wheel
		})], []))
	]);
}

// src/ui/looks/popcorn.ts
/** The heap at each level, and which color of the flying pieces that is. */
const heapOf = (level) => level === "crit" ? {
	name: "heap-chili",
	tone: 2
} : level === "warn" ? {
	name: "heap-caramel",
	tone: 1
} : {
	name: "heap",
	tone: 0
};
/** The kernels and the flames are in pieces of this many px. */
const KERNELS = 42.5;
const FLAMES = 48;
/** Where a flying piece starts and ends: below the bottom of the pan, where nobody sees it. */
const BELOW = PAN + 6;
/** So many columns are drawn together, and so many of what flies. */
const SOME$2 = 7;
const FEW = 4;
const spinning = (tone, late) => numbers(8).map((i) => tone * 8 + (i + late) % 8);
/** So far apart are the places where something pops now and then, px, and after so many ticks it all comes again. */
const POPPERS = {
	apart: 37,
	round: 48
};
/** How many times each of them pops until then. */
const POPS = [
	1,
	2,
	3
];
/** Where a piece is, tick after tick, when it makes these flights one after the other. */
function flying(flights, late) {
	const places = numbers(POPPERS.round).map(() => [0, 0]);
	for (const [n, { aside, high, ticks }] of flights.entries()) {
		const start = late + Math.round(POPPERS.round * n / flights.length);
		for (let i = 1; i < ticks; i++) {
			const u = i / ticks;
			places[(start + i) % POPPERS.round] = [aside * u, -high * 4 * u * (1 - u)];
		}
	}
	return places;
}
/** Past the speed limit they jump out ahead of the heap, near it hardly. */
const JUMPS = {
	warn: [{
		aside: 26,
		high: 26,
		ticks: 12
	}, {
		aside: 34,
		high: 29,
		ticks: 13
	}],
	crit: [
		{
			aside: 52,
			high: 31,
			ticks: 15
		},
		{
			aside: 76,
			high: 33,
			ticks: 16
		},
		{
			aside: 40,
			high: 28,
			ticks: 14
		}
	]
};
const JUMPERS = {
	idle: 0,
	ok: 0,
	warn: 1,
	crit: 3
};
function popcorn(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	/** Where the heap ends. */
	const x = awake ? wide * s.fraction : -10;
	const long = Math.max(x, wide * reachOf(s));
	const columns = numbers(Math.max(0, Math.ceil(long / 17) + 1)).map((i) => {
		const behind = 17 * (i + .5);
		return {
			i,
			behind,
			top: PAN - heapAt(behind, s.energy)
		};
	});
	const column = ({ i, behind, top }) => follow(div$1().id(`column${i}`).absolute().left(-(behind + 11) * z).top(top * z).w(z).h(z).children(layers(s, "corn", (look) => [film(s, heapOf(look.level).name, {
		id: `heap${i}`,
		look,
		x: 0,
		y: 0,
		beat: BEAT,
		order: numbers(10).map((n) => i % 2 * 10 + (n + 3 * i) % 10)
	})])), "top", p);
	const piece = (look, id, at, late, flights) => wander(s, look, {
		places: flying(flights, late),
		beat: BEAT,
		grain: .5
	}, film(s, "corn", {
		id,
		look,
		x: at,
		y: BELOW,
		beat: BEAT,
		order: spinning(heapOf(look.level).tone, late)
	}));
	const steps = Math.round(20 * s.energy) / 20;
	const places = numbers(Math.max(0, Math.floor((long + 8) / POPPERS.apart))).map((k) => {
		const behind = 22 + POPPERS.apart * k;
		return {
			k,
			behind,
			room: PAN - heapAt(behind, steps) - 11
		};
	});
	const popper = (look, { k, behind, room }) => {
		const hot = look.level === "crit";
		const flights = numbers(hot ? 4 : POPS[look.pace]).map((n) => ({
			aside: [
				11,
				-8,
				15,
				-12
			][(k + 2 * n) % 4] ?? 0,
			high: BELOW - 5 - room * (hot ? .15 : .3) * ((3 * k + 5 * n) % 4),
			ticks: 12
		}));
		return piece(look, `popper${k}`, -behind, 17 * k, flights);
	};
	const poppers = (look, side) => [...row(s, `poppers-${side}`, FEW, places, (some) => some.map((one) => popper(look, one)), [look]), part(s, `jumpers-${side}`, [look], () => numbers(JUMPERS[look.level]).map((k) => piece(look, `jumper${k}`, -12, 7 + 21 * k, JUMPS[look.level] ?? [])))];
	const pop = (look, a, some, from) => some.map((o, k) => {
		const i = from + k;
		return div$1().id(`aside${i}-${a.id}`).absolute().top(BELOW * z).left((-o.behind + (a.first ? 0 : o.aside)) * z).w(z).h(z).transition("left", {
			delay: o.at,
			duration: 2 * o.ms,
			easing: "linear"
		}).child(leap(a, `pop${i}`, {
			at: o.at,
			out: o.ms,
			back: o.ms,
			top: -o.high * z
		}, film(s, "corn", {
			id: `corn${i}`,
			look,
			x: 0,
			y: 0,
			beat: BEAT,
			order: spinning(heapOf(look.level).tone, i)
		})));
	});
	const burst = (look, side, a) => row(s, `pops-${side}-${a.slot}`, FEW, pops(a, wide * a.fraction), (some, from) => pop(look, a, some, from), [look, a]);
	const heap = follow(div$1().id("heap").absolute().top(0).left(x * z).w(z).h(h).children(layers(s, "poppers", poppers)).children(layers(s, "pops", (look, side) => state.accents.flatMap((a) => burst(look, side, a)))).child(state.accents.reduce((inner, a) => leap(a, "heap", {
		at: 0,
		out: 110,
		back: 170,
		top: -2.5 * a.size * z
	}, inner), div$1().absolute().top(0).left(0).size_full().children(row(s, "columns", SOME$2, columns, (some) => some.map(column), [state.layers, state.front])))), "left", p);
	const corn = numbers(Math.ceil(wide / KERNELS)).map((i) => ({
		i,
		hot: awake && Math.abs(KERNELS * (i + .5) - x) < 38
	}));
	const kernels = (look, { i, hot }) => film(s, "kernels", {
		id: `kernels${i}`,
		look,
		x: KERNELS * i,
		y: PAN,
		beat: BEAT,
		order: hot ? [
			1,
			2,
			3,
			4,
			5,
			6
		] : [0]
	});
	const line = (el, top, high) => el.absolute().left(0).top(top * z).w(w).h(high * z);
	return band(s, [
		...layers(s, "glow", (look) => [softly(s, "glow-lit", (x + 10) * z, tint(p, look.level), isLight(p) ? "1c" : "20")]),
		layer(s, "fire", awake).children(layers(s, "burner", (look) => numbers(Math.ceil(wide / FLAMES)).map((i) => film(s, "burner", {
			id: `burner${i}`,
			look,
			x: FLAMES * i,
			y: SIZE.band,
			beat: BEAT,
			tint: (level) => tint(p, level)
		})), [])),
		line(div$1(), PAN + 1.8, SIZE.band - PAN - 1.8).overflow_hidden().child(veil(s, x * z, "ff")),
		line(div$1(), PAN, 1.8).bg(alpha(p.foreground, "40")),
		...layers(s, "pan", (look) => [line(div$1(), PAN, 1.8).child(softly(s, "pan-lit", (x + 6) * z, tint(p, look.level), "ff"))]),
		...layers(s, "kernels", (look, side) => row(s, `kernels-${side}`, SOME$2, corn, (some) => some.map((one) => kernels(look, one)), [look])),
		line(div$1(), 0, PAN).overflow_hidden().child(layer(s, "awake", awake).child(heap)),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [film(s, "corn-asleep", {
			look: STILL,
			x: 25,
			y: PAN - 7
		}), film(s, "zz", {
			look: STILL,
			x: 37,
			y: 16,
			tint: () => p.muted
		})]))
	]);
}

// src/ui/looks/race.ts
/** Where the ground is, px from the top. */
const GROUND$1 = 33;
const WAYS = {
	snail: {
		ground: 1,
		near: 0,
		far: 0,
		jump: 12,
		dust: 0,
		tail: 0
	},
	turtle: {
		ground: 2,
		near: 1,
		far: 0,
		jump: 13,
		dust: .35,
		tail: 30
	},
	rabbit: {
		ground: 4,
		near: 2,
		far: 1,
		jump: 9,
		dust: .8,
		tail: 26
	},
	cheetah: {
		ground: 6,
		near: 3,
		far: 1,
		jump: 10,
		dust: 1,
		tail: 34
	},
	rocket: {
		ground: 8,
		near: 4,
		far: 2,
		jump: 3,
		dust: 1,
		tail: 62
	}
};
const wayOf = (look) => WAYS[look.runner ?? "snail"];
/** Tufts of grass: where they are, and how large. */
const TUFTS = [
	[13, 1],
	[49, .75],
	[97, 1.2],
	[128, .85],
	[181, 1.05],
	[222, .7]
];
/** When the runner jumps, ms after the request, and how long it takes to get up or down. */
const JUMPS_AT = 230;
const JUMP_MS = 270;
/** The stone comes from this far ahead of the speed, and goes on past it. */
const STONE = {
	from: 62,
	to: -118,
	ms: 1200
};
function grass(s) {
	const z = s.height / SIZE.band;
	let path = PathBuilder.fill();
	for (let from = 0; from < s.width / z + 240; from += 240) for (const [x, size] of TUFTS) {
		const at = (dx, dy) => [(from + x + dx * size) * z, (34 + dy * size) * z];
		path = path.move_to(...at(-3.4, 0)).line_to(...at(-4.6, -4)).line_to(...at(-1.4, -1.6)).line_to(...at(0, -6)).line_to(...at(1.4, -1.6)).line_to(...at(4.6, -4)).line_to(...at(3.4, 0)).close();
	}
	return path.build();
}
const box = (id) => div$1().id(id).absolute().left(0).size_full();
function race(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	const running = state.layers[state.front]?.runner ?? "snail";
	/** Its nose. */
	const x = clamp(wide * s.fraction, 34, wide - 4);
	const ground = over(s.behind, p.hover);
	const cloud = mix(ground, p.foreground, isLight(p) ? .35 : .85);
	const scenery = (id, path, strength, speed) => roll(s, {
		id,
		period: 240,
		beat: BEAT,
		step: (look) => wayOf(look)[speed]
	}, (look) => window.paint_path(path(), alpha(tint(p, look.level), strength)).w(w + 240 * z).h(h));
	const stone = (a) => shine(a, "stone", {
		at: 0,
		rise: 120,
		stay: 730,
		fall: 300
	}, div$1().id(`stone-${a.id}`).absolute().top(0).left((a.first ? STONE.from : STONE.to) * z).size_full().transition("left", {
		duration: STONE.ms,
		easing: "linear"
	}).child(film(s, "stone", {
		look: STILL,
		x: 0,
		y: GROUND$1,
		size: .85 + .3 * a.size
	})));
	/** A cloud of smoke when another one takes over: it comes with the one that leaves, and grows. */
	const smoke = [0, 1].map((i) => {
		const leaves = state.front !== i;
		const [one, other] = state.layers;
		const swap = one !== null && other !== null && one.runner !== other.runner;
		const size = leaves ? 1.15 : .5;
		const cell = FILMS.puff;
		return box(`smoke-${i}`).top(0).opacity(leaves ? 0 : 1).transition("opacity", {
			delay: 160,
			duration: 340
		}).child(div$1().id(`puff-${i}`).absolute().left((-16 - cell.width / 2 * size) * z).top((21 - cell.height / 2 * size) * z).w(cell.width * size * z).h(cell.height * size * z).opacity(leaves ? 1 : 0).transition("opacity", { duration: 90 }).transition("left", {
			duration: 420,
			easing: "ease-out"
		}).transition("top", {
			duration: 420,
			easing: "ease-out"
		}).transition("width", {
			duration: 420,
			easing: "ease-out"
		}).transition("height", {
			duration: 420,
			easing: "ease-out"
		}).children(swap ? [svg(fileOf("puff", "smoke")).text_color(cloud).size_full()] : []));
	});
	const runner = follow(div$1().id("runner").absolute().top(0).left(x * z).w(z).h(h).children(layers(s, "dust", (look) => {
		const { dust, tail } = wayOf(look);
		const at = {
			look,
			x: -tail,
			y: GROUND$1,
			beat: BEAT
		};
		return dust > 0 ? [film(s, "dust", {
			...at,
			tint: () => cloud
		}).opacity(dust)] : [];
	}, [])).children(running === "rocket" ? [] : forEach(s, "stone", (a) => [stone(a)])).child(state.accents.reduce((inner, a) => {
		const top = -WAYS[running].jump * (.6 + .4 * a.size) * z;
		return leap(a, "jump", {
			at: JUMPS_AT,
			out: JUMP_MS,
			back: JUMP_MS,
			top
		}, inner);
	}, box("runs").top(0).children(layers(s, "runner", (look) => [film(s, look.runner ?? "snail", {
		look,
		x: 0,
		y: GROUND$1,
		beat: BEAT,
		tint: (level) => tint(p, level)
	})], [])))).children(p.glide > 0 ? smoke : []), "left", p);
	const line = (id, el) => div$1().id(id).absolute().left(0).top(GROUND$1 * z).w(w).h(h - GROUND$1 * z).child(el);
	return band(s, [
		...scenery("far", () => hills(s, 34, 22, 0), "4d", "far"),
		...scenery("near", () => hills(s, 35, 11, 2), "4d", "near"),
		...scenery("grass", () => grass(s), "b0", "ground"),
		veil(s, awake ? x * z : 0),
		line("ground", div$1().size_full().bg(alpha(p.foreground, "24"))),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [film(s, "shell", {
			look: STILL,
			x: 22,
			y: GROUND$1,
			tint: () => p.accent
		}), film(s, "zz", {
			look: STILL,
			x: 34,
			y: 18,
			tint: () => p.muted
		})])),
		layer(s, "awake", awake).children(layers(s, "way", (look) => [line("way", softly(s, "way-lit", (x + 4) * z, tint(p, look.level), "e6"))])).child(runner)
	]);
}

// src/ui/looks/snake.ts
const LONG = SNAKE_WAVE.length;
/** Its middle, px from the top. */
const MIDDLE = 21;
/** From the middle of its head to its nose, and the least that is to be seen of it. */
const NOSE = 11;
const LEAST = 38;
/** The poses of its head: it flicks its tongue now and then. */
const TONGUE$1 = [
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	1,
	2,
	2,
	1,
	0,
	1,
	2,
	1
];
const EATS$1 = [3];
/** An apple flies in, and then a lump goes all the way down. */
const APPLE_MS = 320;
const DOWN_MS = 1900;
/** The dots ahead of it: this far apart. */
const DOTS = 16;
function snake(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	const head = clamp(wide * s.fraction - NOSE, LEAST, wide - NOSE - 1);
	const waves = Math.max(0, Math.ceil((Math.max(head, wide * reachOf(s)) - LONG) / LONG));
	const back = Array.from({ length: waves }, (_, i) => -LONG * (i + 2));
	const skin = (level) => tint(p, level);
	const [dark, light] = [mix(p.crit, "#000000", .38), mix(p.crit, "#ffffff", .3)];
	/** `long` tells what depends on how long it is. */
	const whenDragon = (id, draw, long = 0) => layers(s, id, (look) => look.level === "crit" ? draw(look) : [], [long]);
	/** The far wing beats a little later. */
	const wing = (look, id, x, late, near) => film(s, "dragon-wing", {
		id,
		look,
		x,
		y: 18,
		beat: BEAT,
		order: Array.from({ length: 10 }, (_, i) => (i + 12 - late) % 10),
		tint: () => near ? light : dark
	});
	const meal = (a) => [film(s, "snake-lump", {
		id: `lump-${a.id}`,
		x: a.first ? -10 : -head - 24,
		y: MIDDLE,
		size: .75 + .3 * a.size,
		tint: skin
	}).opacity(a.first ? 0 : 1).transition("opacity", {
		delay: APPLE_MS,
		duration: 80
	}).transition("left", {
		delay: APPLE_MS,
		duration: DOWN_MS,
		easing: "linear"
	})];
	const bite = (a) => [film(s, "snake-head", {
		id: `bite-${a.id}`,
		x: 0,
		y: MIDDLE,
		order: EATS$1,
		tint: skin
	}).opacity(a.first ? 1 : 0).transition("opacity", {
		delay: 380,
		duration: 60
	}), film(s, "apple", {
		id: `apple-${a.id}`,
		x: a.first ? 74 : 10,
		y: MIDDLE
	}).opacity(a.first ? 1 : 0).transition("left", {
		duration: APPLE_MS,
		easing: "linear"
	}).transition("opacity", {
		delay: 300,
		duration: 40
	})];
	const dots = () => {
		let path = PathBuilder.fill();
		for (let x = DOTS / 2; x < wide + DOTS; x += DOTS) path = round$1(path, x * z, MIDDLE * z, 1.4 * z);
		return window.paint_path(path.build(), alpha(p.foreground, "4d")).w(w + DOTS * z).h(h);
	};
	const ahead = div$1().absolute().top(0).left(14 * z).w(w).h(h).overflow_hidden().children(roll(s, {
		id: "dots",
		period: DOTS,
		beat: BEAT,
		step: () => LONG / SNAKE_WAVE.poses
	}, dots)).child(div$1().absolute().top(0).left(0).w(DOTS * z).h(h).child(fade(over(s.behind, p.hover), "ff", "00")));
	const body = follow(div$1().id("snake").absolute().top(0).left(head * z).w(z).h(h).child(ahead).children(whenDragon("far-wing", (look) => [wing(look, "far", -28, 2, false)])).child(part(s, "body", [
		waves,
		state.layers,
		state.front
	], () => [...back.map((x) => film(s, "snake-body", {
		id: `body${x}`,
		x,
		y: 0,
		beat: BEAT,
		tint: skin
	})), film(s, "snake-neck", {
		x: 0,
		y: 0,
		beat: BEAT,
		tint: skin
	})])).children(whenDragon("spikes", (look) => [...back.map((x) => film(s, "dragon-back", {
		id: `back${x}`,
		look,
		x,
		y: 0,
		beat: BEAT,
		tint: () => dark
	})), film(s, "dragon-neck", {
		look,
		x: 0,
		y: 0,
		beat: BEAT,
		tint: () => dark
	})], waves)).children(state.accents.flatMap(meal)).children(whenDragon("dragon", (look) => [
		wing(look, "near", -35, 0, true),
		film(s, "flame", {
			look,
			x: 10,
			y: 22,
			beat: BEAT
		}),
		film(s, "dragon-horns", {
			look,
			x: 0,
			y: MIDDLE,
			tint: () => light
		})
	])).child(film(s, "snake-head", {
		x: 0,
		y: MIDDLE,
		beat: BEAT,
		order: TONGUE$1,
		tint: skin
	})).children(state.accents.flatMap(bite)), "left", p);
	return band(s, [layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [film(s, "snake-asleep", {
		look: STILL,
		x: 4,
		y: 0,
		tint: () => p.accent
	}), film(s, "zz", {
		look: STILL,
		x: 58,
		y: 17,
		tint: () => p.muted
	})])), layer(s, "awake", awake).child(body)]);
}

// src/ui/looks/storm.ts
const [calm, windy] = [slower(2), slower(3)];
/** How many times the rain falls at once: the more of it, the denser. */
const RAINS = [
	1,
	2,
	3
];
const TAU = Math.PI * 2;
const times = (n, ...poses) => numbers(n).flatMap(() => poses);
/** Where the cow stands: so far from the right end, px, and so far down. */
const STANDS = 30;
const GROUND = 34;
/** It swings its tail twice now and then. */
const EATS = [
	...times(6, 4, 4, 4, 3),
	2,
	1,
	...times(22, 0),
	1,
	2,
	3,
	...times(5, 4, 4, 3, 4)
].map((nod, i) => nod * 2 + ([
	0,
	1,
	4,
	5
].includes(i % 24) ? 1 : 0));
/** How far the tornado is behind the speed, and how it sways. */
const TORNADO = 40;
const SWAYS = numbers(96).map((i) => [8 * Math.sin(TAU * i / 96), 0]);
/** Once round it, in so many ticks; half of the way the cow is in front of it, and the other half behind. */
const ROUND = 2 * 20;
const FLIES = numbers(ROUND).map((i) => Math.floor(i / 2));
/** Below the picture. */
const HIDDEN = 44;
const flight$1 = (front) => numbers(ROUND).map((i) => {
	const a = TAU * i / ROUND;
	const here = front ? i < 20 : i >= 20;
	return [40 * Math.cos(a), here ? 6 * Math.sin(a) : HIDDEN];
});
const [IN_FRONT, BEHIND] = [flight$1(true), flight$1(false)];
function storm(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	const x = awake ? wide * s.fraction : 0;
	const day = isLight(p);
	const now = state.layers[state.front] ?? null;
	const mood = now?.level ?? "ok";
	const comes = mood === "crit";
	/** The middle of the tornado. */
	const eye = clamp(x - TORNADO, 26, wide - 26);
	const cover = (one) => numbers(Math.ceil(wide / one) + 1);
	const grey = (level) => mix("#9eacc0", tint(p, level), .3);
	const clouds = (id, back) => roll(s, {
		id,
		period: 160,
		beat: back ? calm : BEAT,
		step: () => 1
	}, (look) => div$1().relative().w(w + 160 * z).h(h).children(cover(160).map((i) => film(s, "clouds", {
		id: `${id}${i}`,
		look,
		x: 160 * i,
		y: back ? -3.4 : 0,
		tint: (level, piece) => {
			const color = grey(level);
			return mix(color, day && back ? "#ffffff" : "#181d24", (piece === "shade" ? .34 : 0) + (back ? .22 : 0));
		}
	}))));
	const rain = (look) => numbers(RAINS[look.pace]).flatMap((k) => cover(108).map((i) => film(s, "rain", {
		id: `rain${k}-${i}`,
		look,
		x: 108 * i - 37 * k,
		y: 0,
		beat: BEAT,
		order: numbers(10).map((n) => (n + 3 * k) % 10),
		tint: (level) => mix(tint(p, level), "#ffffff", day ? 0 : .25)
	})));
	const pale = mood === "crit" ? "#ffd6cc" : mood === "warn" ? "#ffe8aa" : "#e9f0fa";
	const bolts = (a) => lightning(a, wide * a.fraction).flatMap((b, i) => {
		const bolt = (id) => film(s, "bolt", {
			id: `bolt${i}-${id}-${a.id}`,
			x: b.x,
			y: 0,
			order: [b.kind],
			...now === null ? {} : { look: now },
			tint: (level, piece) => piece === "glow" || day ? tint(p, level) : pale
		});
		return [shine(a, `bolt${i}`, {
			at: b.at,
			rise: 1,
			stay: 90,
			fall: 40
		}, bolt("first")), shine(a, `again${i}`, {
			at: b.at + 150,
			rise: 20,
			stay: 40,
			fall: 260
		}, bolt("again"))];
	});
	const flashes = (a) => {
		const lit = () => div$1().absolute().top(0).left(0).w((wide * a.fraction + 40) * z).h(h).child(fade(day ? tint(p, mood) : "#ffffff", day ? "50" : a.size > .5 ? "66" : "48", "00", .4));
		return [shine(a, "flash", {
			at: 0,
			rise: 1,
			stay: 60,
			fall: 70
		}, lit()), shine(a, "flash-again", {
			at: 150,
			rise: 20,
			stay: 20,
			fall: 300
		}, lit())];
	};
	const down = div$1().id("tornado-comes").absolute().left(0).top(comes ? 0 : -(h + z)).size_full().children(layers(s, "twister", (look) => look.level === "crit" ? [wander(s, look, {
		places: SWAYS,
		beat: BEAT,
		grain: .5
	}, film(s, "tornado", {
		look,
		x: 0,
		y: 0,
		beat: BEAT,
		tint: (_, piece) => piece === "light" ? mix(p.crit, "#ffffff", .2) : mix(p.crit, "#181d24", .34)
	}))] : [], []));
	const tornado = follow(div$1().id("tornado").absolute().top(0).left(eye * z).w(z).h(h).child(p.glide > 0 ? down.transition("top", {
		duration: 700,
		easing: comes ? "ease-out" : "ease-in"
	}) : down), "left", p);
	const cow = (front) => {
		const el = div$1().id(front ? "cow-front" : "cow-back").absolute().left((comes ? eye : wide - STANDS) * z).top((comes ? 26.5 : GROUND) * z).w(z).h(z).children(layers(s, front ? "cow-front" : "cow-back", (look) => look.level === "crit" ? [wander(s, look, {
			places: front ? IN_FRONT : BEHIND,
			beat: BEAT,
			grain: .5
		}, film(s, "cow-flies", {
			look,
			x: 0,
			y: -7.5,
			size: front ? 1 : .86,
			beat: BEAT,
			order: FLIES
		}))] : front ? [film(s, "cow", {
			look,
			x: 0,
			y: 0,
			beat: calm,
			order: EATS
		})] : [], []));
		return p.glide > 0 ? follow(el.transition("top", {
			duration: 800,
			easing: "ease-out"
		}), "left", p) : el;
	};
	return band(s, [
		layer(s, "raining", awake).children(clouds("clouds-back", true)).children(layers(s, "rain", rain, [])).children(forEach(s, "bolts", bolts, [now])).children(clouds("clouds", false)),
		veil(s, (awake ? x + 16 : 0) * z, "ff"),
		...layers(s, "sky", (look) => [softly(s, "storm-lit", (awake ? x + 20 : 0) * z, tint(p, look.level), day ? "1c" : "20")]),
		...forEach(s, "flashes", flashes, [mood]),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [
			stars$1(s),
			film(s, "moon", {
				look: STILL,
				x: 30,
				y: 12,
				tint: () => day ? mix(p.warn, "#ffffff", .4) : "#ffe8aa"
			}),
			film(s, "cow-asleep", {
				look: STILL,
				x: wide - STANDS,
				y: GROUND
			}),
			film(s, "zz", {
				look: STILL,
				x: wide - 15,
				y: 19,
				tint: () => p.muted
			})
		])),
		...layers(s, "meadow", (look) => cover(144).map((i) => film(s, "grass", {
			id: `grass${i}`,
			look,
			x: 144 * i,
			y: 0,
			beat: windy,
			order: look.moves ? [
				1,
				2,
				3,
				4,
				5,
				6
			] : [0]
		})), []),
		...layers(s, "wet", (look) => [div$1().absolute().left(0).top(33.8 * z).w(w).h(2.2 * z).child(softly(s, "wet-lit", (awake ? x + 6 : 0) * z, tint(p, look.level), "b0"))]),
		layer(s, "awake", awake).children([
			cow(false),
			tornado,
			cow(true)
		])
	]);
}

// src/ui/looks/train.ts
/** Where the rail is, px from the top. */
const RAIL = 33;
/** The way beside it comes round again after so many px, and goes by as fast as the wheels turn: px a tick. */
const WAY = {
	period: 96,
	step: 4
};
/** From the engine's nose to the middle of the first wagon, from there to the next, and half of one. */
const WAGONS = {
	first: 65,
	apart: 34,
	half: 20
};
/** So many of them are drawn together. */
const SOME$1 = 4;
/** In the station its nose is here. */
const HOME = 56;
/** How high the wagons hop, px, how long up or down, and how much later than the one before, ms. */
const HOP = {
	high: 6,
	ms: 150,
	later: 100
};
const up = (look) => look.level === "crit";
/** Coal first, and then the others in turn. */
const kindOf = (k) => k === 0 ? 0 : 1 + (k - 1) % 4;
/** Past the speed limit the wagons rattle, each a little later than the one before. */
const rattle = (k) => Array.from({ length: 8 }, (_, i) => [0, -1.8 * Math.abs(Math.sin(Math.PI * (i + 3 * k) / 8))]);
/** Sleepers under the rail, and beside it poles with a wire. */
function way(s) {
	const z = s.height / SIZE.band;
	let path = PathBuilder.fill();
	for (let from = 0; from < s.width / z + WAY.period; from += WAY.period) {
		for (let x = from; x < from + WAY.period; x += 12) path = block(path, x * z, 34.4 * z, 6 * z, 1.6 * z);
		const pole = from + 40;
		path = block(path, pole * z, 9 * z, 1.4 * z, 24 * z);
		path = block(path, (pole - 3.3) * z, 11.4 * z, 8 * z, 1.2 * z);
		const wire = Array.from({ length: 13 }, (_, i) => {
			const u = i / 12;
			return [(pole + WAY.period * u) * z, (11.4 + 16 * u * (1 - u)) * z];
		});
		for (const [i, [x, y]] of wire.entries()) path = i === 0 ? path.move_to(x, y) : path.line_to(x, y);
		for (const [x, y] of wire.toReversed()) path = path.line_to(x, y + .7 * z);
		path = path.close();
	}
	return path.build();
}
function train(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const wide = w / z;
	const awake = s.energy > 0;
	/** The engine's nose. */
	const x = clamp(wide * s.fraction, HOME, wide - 4);
	const day = isLight(p);
	const cloud = mix(over(s.behind, p.hover), p.foreground, day ? .45 : .9);
	const light = day ? p.warn : "#ffe8aa";
	const scenery = (id, path, strength, period, by) => roll(s, {
		id,
		period,
		beat: BEAT,
		step: () => by
	}, (look) => window.paint_path(path(), alpha(tint(p, look.level), strength)).w(w + period * z).h(h));
	const end = Math.max(x, wide * reachOf(s));
	const count = Math.max(0, Math.ceil((end - WAGONS.first + WAGONS.half) / WAGONS.apart));
	const { accents } = state;
	const colors = (look, lighter = 0) => (_, piece) => {
		const c = tint(p, look.level);
		return piece === "iron" ? mix(c, "#181d24", .5) : mix(c, "#ffffff", lighter);
	};
	const wagon = (look, k) => {
		const kind = kindOf(k);
		const at = {
			look,
			x: 0,
			y: RAIL
		};
		const parts = div$1().children([film(s, "wagon", {
			...at,
			order: [kind],
			tint: colors(look, kind === 2 ? .25 : 0)
		}), film(s, "wheels", {
			...at,
			beat: BEAT
		})]);
		const hops = accents.reduce((inner, a) => leap(a, `wagon${k}`, {
			at: 80 + HOP.later * k,
			out: HOP.ms,
			back: HOP.ms,
			top: -HOP.high * (.5 + .5 * a.size) * z
		}, inner), up(look) ? wander(s, look, {
			places: rattle(k),
			beat: BEAT,
			grain: .5
		}, parts) : parts);
		return div$1().absolute().top(0).left(-(WAGONS.first + WAGONS.apart * k) * z).w(z).h(h).child(hops);
	};
	const engine = (look) => accents.reduce((inner, a) => leap(a, "engine", {
		at: 0,
		out: 125,
		back: 125,
		top: -3 * z
	}, inner), film(s, up(look) ? "engine-up" : "engine", {
		look,
		x: 0,
		y: RAIL,
		beat: BEAT,
		tint: colors(look)
	}));
	/** The light of its lamp, on the way ahead. */
	const beam = (look) => {
		const [from, near, far] = up(look) ? [
			-7.8,
			[12.4, 14.8],
			[-6.7, 16.3]
		] : [
			-5,
			[18, 20.4],
			[8, 31]
		];
		return div$1().absolute().top(0).left(from * z).w(55 * z).h(h).child(painted(PathBuilder.fill().move_to(0, near[0] * z).line_to(55 * z, far[0] * z).line_to(55 * z, far[1] * z).line_to(0, near[1] * z).close().build(), Background.linear_gradient(90, Background.stop(alpha(light, "70"), 0), Background.stop(alpha(light, "00"), 1))));
	};
	const whole = follow(div$1().id("train").absolute().top(0).left(x * z).w(z).h(h).child(layer(s, "steam", awake).children(layers(s, "smoke", (look) => [beam(look), film(s, "smoke", {
		look,
		x: up(look) ? -18.5 : -14,
		y: up(look) ? 4.6 : 7.6,
		beat: BEAT,
		tint: () => cloud
	})], [])).children(accents.map((a) => grow(s, a, {
		id: "puff",
		name: "puff",
		part: "smoke",
		color: cloud,
		from: {
			x: -14,
			y: 7,
			size: .12
		},
		to: {
			x: -34,
			y: 5,
			size: .4 + .3 * a.size
		}
	}, {
		at: 0,
		ms: 900,
		stay: 300
	})))).children(layers(s, "wagons", (look, side) => [...row(s, `wagons-${side}`, SOME$1, numbers(count), (some) => some.map((k) => wagon(look, k)), [look, accents]), part(s, `engine-${side}`, [look, accents], () => [engine(look), ...up(look) ? [film(s, "sparks", {
		look,
		x: -40,
		y: RAIL,
		beat: BEAT
	})] : []])])), "left", p);
	const rail = (el) => el.absolute().left(0).top(RAIL * z).w(w).h(1.2 * z);
	return band(s, [
		...scenery("far", () => hills(s, 34, 20, 1), "38", 240, 1),
		...scenery("near", () => hills(s, 35, 10, 3), "38", 240, 2),
		...scenery("track", () => way(s), "66", WAY.period, WAY.step),
		veil(s, awake ? (x + 8) * z : 0),
		rail(div$1()).bg(alpha(p.foreground, "38")),
		...layers(s, "rail", (look) => [rail(div$1()).child(softly(s, "rail-lit", (x + 6) * z, tint(p, look.level), "e6"))]),
		layer(s, "asleep", !awake).child(part(s, "asleep", [], () => [film(s, "station", {
			look: STILL,
			x: 92,
			y: RAIL
		}), film(s, "zz", {
			look: STILL,
			x: 46,
			y: 12,
			tint: () => p.muted
		})])),
		whole
	]);
}

// src/ui/scenes.ts
/** How long the big wave takes from one end to the other. */
const CREST_MS = 2e3;
/** Two lines of water, white where it's high, and more water under them for when they're raised. */
function water(f, moves, color, height, g) {
	const low = height - g.line;
	return [
		blocks(f.low, 66, moves, color, low, g),
		blocks(f.high, 66, moves, color, low - g.line, g),
		blocks(f.foam, 66, moves, SHINE, low - g.line, g)
	];
}
function tide(s) {
	const { width: w, height: h, p, state } = s;
	const g = gridOf(h);
	const columns = Math.ceil(w / g.cell) + 1;
	const front = state.layers[state.front];
	const pace = front?.pace ?? 0;
	const level = front?.level ?? "ok";
	const lift = Math.round(seaLift(s.energy, pace)) * g.step;
	/** Water at the height that goes with the speed, which it glides to. */
	const sea = (id, frames) => follow(div$1().id(id).absolute().left(0).top(-lift).size_full().children(layers(s, `${id}-layer`, (look) => [...water(frames(look.pace), look.moves, tint(p, look.level), h, g), div$1().absolute().left(0).top(h).w_full().h(8 * g.step).bg(tint(p, look.level))])), "top", p);
	const last = lastWave(s.fraction, w / g.cell, 11);
	const long = Math.max(2, Math.round(last.to - last.from));
	const from = Math.round(last.to) - long;
	const crest = Math.round(last.crest - last.to + long) + from;
	/** The big wave of a finished request. It goes down as it gets to the last one. */
	const big = (a) => {
		const width = 17 * g.cell;
		const when = (x) => CREST_MS * Math.max(0, (x * g.cell + width / 2) / (w + width));
		const down = when(crest - 17 / 2);
		return div$1().id(`crest-${a.id}`).absolute().top(a.first || s.fraction >= 1 ? -lift : h).left(a.first ? -width : w).w(width).h(h).transition("left", {
			duration: CREST_MS,
			easing: "linear"
		}).transition("top", {
			delay: down,
			duration: Math.max(1, when(last.to - 2) - down),
			easing: "ease-in"
		}).children(water(seaCrest(a.size, pace), false, tint(p, level), h, g));
	};
	return band(s, [
		blocks(lowSea(columns), 66, front?.moves ?? false, alpha(p.accent, "33"), h - g.line, g),
		...state.accents.map(big),
		upTo(s, "tide-lit", crest * g.cell, [sea("tide-sea", (at) => seaFrames(columns, at))]),
		follow(div$1().id("tide-last").absolute().top(0).left(from * g.cell).w(long * g.cell).h(h).child(sea("tide-end", (at) => seaEnd(long, at))), "left", p)
	]);
}
/** The plane, nose to the right, around its middle: its body and tail, then its wings. */
const BODY = [
	[
		-10,
		-2.7,
		5,
		-3.2,
		9,
		-2.7
	],
	[
		12.6,
		-2.2,
		14.6,
		-.8,
		14.6,
		.3
	],
	[
		14.6,
		1.7,
		12,
		2.6,
		9,
		2.7
	]
];
const TAIL = [
	-13,
	-.4,
	-16,
	-7,
	-12.8,
	-7,
	-7.4,
	-1.4
];
const WINGS = [[
	4,
	.9,
	-5,
	7,
	-8.2,
	7,
	-2.8,
	.9
], [
	-10.6,
	0,
	-15.4,
	2.6,
	-13.4,
	2.6,
	-8.4,
	.4
]];
/** The box the plane is drawn in, and how far its nose points up. */
const PLANE = {
	width: 34,
	height: 20,
	tilt: -.05
};
/** The plane's two paths, `z` times its size. */
function planePaths(z) {
	const [cos, sin] = [Math.cos(PLANE.tilt), Math.sin(PLANE.tilt)];
	const at = (x, y) => [z * (PLANE.width / 2 + x * cos - y * sin), z * (PLANE.height / 2 + x * sin + y * cos)];
	const shape = (b, points) => {
		let next = b.move_to(...at(points[0] ?? 0, points[1] ?? 0));
		for (let i = 2; i < points.length; i += 2) next = next.line_to(...at(points[i] ?? 0, points[i + 1] ?? 0));
		return next.close();
	};
	const curve = (b, [ax = 0, ay = 0, bx = 0, by = 0, x = 0, y = 0]) => b.cubic_bezier_to(...at(x, y), ...at(ax, ay), ...at(bx, by));
	let body = PathBuilder.fill().move_to(...at(-13, 0));
	for (const c of BODY) body = curve(body, c);
	body = curve(body.line_to(...at(-8, 2.1)), [
		-11,
		1.9,
		-13,
		1,
		-13,
		0
	]).close();
	let wings = PathBuilder.fill();
	for (const w of WINGS) wings = shape(wings, w);
	return {
		body: shape(body, TAIL).build(),
		wings: wings.build()
	};
}
function flight(s) {
	const { width: w, height: h, p, state } = s;
	const g = gridOf(h);
	const z = h / SIZE.band;
	const land = landscape(Math.ceil(w / g.cell) + 1);
	const level = state.layers[state.front]?.level ?? "ok";
	const color = tint(p, level);
	const nose = Math.min(w - 4 * z, Math.max(33 * z, w * s.fraction));
	const y = h * .36;
	const push = state.accents.at(-1);
	const kick = push?.first === true ? push.size : 0;
	const how = kick > 0 ? {
		duration: 170,
		easing: "ease-out"
	} : {
		duration: 900,
		easing: "ease-in-out"
	};
	const trail = (id, height) => follow(div$1().id(id).absolute().left(-10 * z).top(y - height / 2).h(height).w(nose - 14 * z).child(fade(color, "10", "f0")), "width", p);
	const { body, wings } = planePaths(z);
	const hull = level === "crit" ? p.crit : p.foreground;
	const plane = follow(div$1().id("flight-plane").absolute().left(nose - (PLANE.width / 2 + 14.6) * z).top(y - PLANE.height / 2 * z).w(PLANE.width * z).h(PLANE.height * z).child(painted(body, hull)).child(painted(wings, level === "crit" ? mix(p.crit, "#000000", .25) : mix(p.foreground, p.accent, .5))), "left", p);
	return band(s, [...layers(s, "flight-layer", (look) => {
		const line = (list, paint, bottom) => blocks(list, FLIGHT_MS[look.pace], look.moves, paint, bottom - g.line, g);
		return [
			line(land.clouds, p.border, h * .56),
			line(land.far, alpha(p.accent, "3d"), h),
			line(land.near, alpha(p.accent, "6b"), h)
		];
	}), div$1().id("flight-push").absolute().left(8 * z * kick).top(-4 * z * kick).w(w).h(h).transition("left", how).transition("top", how).child(trail("flight-trail", 2.8 * z)).child(div$1().id("flight-burst").absolute().top(0).left(0).size_full().opacity(kick).transition("opacity", how).child(trail("flight-flame", 6 * z))).child(plane)]);
}
/** One flame, as large as what it's in. */
const TONGUE = PathBuilder.fill().move_to("0%", "100%").cubic_bezier_to("50%", "0%", "0%", "55%", "45%", "45%").cubic_bezier_to("100%", "100%", "62%", "45%", "100%", "55%").close().build();
/** The flames' colors, from the back to the front. Gas burns blue, whatever a theme's accent is. */
function flameColors(p, level) {
	if (level === "crit") return [
		p.crit,
		mix(p.crit, "#ffc84a", .6),
		"#ffe496"
	];
	if (level === "warn") return [
		mix(p.warn, "#c0561a", .5),
		mix(p.warn, "#ffc860", .5),
		"#ffe9b0"
	];
	return [
		"#4276cc",
		"#91b6ee",
		"#dae8ff"
	];
}
/** The burner's holes, along the bottom. */
function burner(w, h, z) {
	let path = PathBuilder.fill();
	for (let x = 5 * z; x < w; x += FLAME_STEP * z) path = path.move_to(x, h - 3 * z).line_to(x + 2 * z, h - 3 * z).line_to(x + 2 * z, h - z).line_to(x, h - z).close();
	return path.build();
}
/** Room for the flames that travel with the fire's end, px in a picture of the full height. */
const LAST = {
	from: 52,
	width: 64
};
/** So many flames, or bars, are drawn together: an even number, as every other one goes the other way. */
const SOME = 16;
/** Flames of a row, `grow` times as tall, `from` px on. */
function drawFlames(s, look, n, list, from = 0, grow = 1) {
	const { height: h, p } = s;
	const z = h / SIZE.band;
	const color = flameColors(p, look.level)[n];
	return list.map((f, i) => {
		const [low, high] = [f.low * grow * h, f.high * grow * h];
		const flame = window.paint_path(TONGUE, color).absolute().left((from + f.x - f.width / 2) * z).bottom(-h * grow * f.sunk).w(f.width * z).h(low + (high - low) * .6);
		const [a, b] = i % 2 === 0 ? [low, high] : [high, low];
		return look.moves ? flame.loop("height", {
			from: a,
			to: b,
			period: f.period
		}) : flame;
	});
}
function fire(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const look = state.layers[state.front] ?? null;
	const pace = look?.pace ?? 0;
	const color = flameColors(p, look?.level ?? "ok")[1];
	const end = fireEnd(w * s.fraction / z);
	const reach = fireEnd(w * reachOf(s) / z);
	const flare = state.accents.at(-1);
	const rises = flare?.first === true;
	const spark = (a, i) => div$1().id(`spark-${a.id}-${i}`).absolute().left(w * a.fraction * (.08 + .1 * i)).top(a.first ? h * .8 : h * .4 - (12 + 8 * (i % 4)) * z).w(2 * z).h(2 * z).bg(color).opacity(a.first ? 1 : 0).transition("top", {
		duration: 900,
		easing: "ease-out"
	}).transition("opacity", {
		duration: 900,
		easing: "ease-in"
	});
	/** Flames in every look there is now, and the flare's. Only those in sight: Herdr has to draw each. */
	const burning = (id, n, list, from = 0) => [...layers(s, "flames", (l, side) => row(s, `${id}-${side}`, SOME, list(l.pace), (some) => drawFlames(s, l, n, some, from), [l])), div$1().id("flare").absolute().top(0).left(0).size_full().opacity(rises ? 1 : 0).transition("opacity", {
		duration: rises ? 170 : 900,
		easing: rises ? "ease-out" : "ease-in-out"
	}).children(flare === void 0 || look === null ? [] : row(s, `${id}-flare`, SOME, list(pace), (some) => drawFlames(s, look, n, some, from, 1 + .7 * flare.size), [look, flare.size]))];
	const rows = [
		0,
		1,
		2
	].map((n) => follow(div$1().id(`fire-${n}`).absolute().left(0).top(h * rowSink(n, s.energy, pace)).w(w).h(h).child(upTo(s, "fire-lit", (end + (lastFlames(n, pace)[0]?.x ?? 0)) * z, burning(`flames-${n}`, n, (at) => flames(n, reach, at)))).child(follow(div$1().id("fire-end").absolute().top(0).left((end - LAST.from) * z).w(LAST.width * z).h(h).children(burning(`last-${n}`, n, (at) => lastFlames(n, at), LAST.from)), "left", p)), "top", p));
	return band(s, [
		part(s, "burner", [], () => [painted(burner(w, h, z), alpha(p.foreground, "22"))]),
		...forEach(s, "sparks", (a) => Array.from({ length: sparksOf(a.size) }, (_, i) => spark(a, i)), [color]),
		...rows
	]);
}
function equalizer(s) {
	const { width: w, height: h, fraction, limitFraction, p, state } = s;
	const z = h / SIZE.band;
	const pace = state.layers[state.front]?.pace ?? 0;
	const color = (at) => {
		if (limitFraction === null || at <= limitFraction * .85) return p.ok;
		return at > limitFraction ? p.crit : p.warn;
	};
	const colored = (b) => ({
		...b,
		color: color(b.at)
	});
	const resting = () => {
		let path = PathBuilder.fill();
		for (const { x, width, rest: high } of dancingBars(w, h, pace)) {
			const r = high / 2;
			path = path.move_to(x + r, h - high).line_to(x + width - r, h - high).arc_to(r, r, 0, false, true, x + width - r, h).line_to(x + r, h).arc_to(r, r, 0, false, true, x + r, h - high).close();
		}
		return [painted(path.build(), alpha(p.foreground, "2e"))];
	};
	const hit = state.accents.at(-1);
	const rises = hit?.first === true;
	const bar = (b, height) => div$1().absolute().left(b.x).bottom(0).w(b.width).h(height).rounded(2 * z).bg(b.color);
	const lit = (look, side) => row(s, `dancing-${side}`, SOME, dancingBars(w, h, look.pace).filter((b) => b.at < reachOf(s)).map(colored), (some) => some.map((b, i) => {
		const el = bar(b, b.low + (b.high - b.low) * .6);
		const [from, to] = i % 2 === 0 ? [b.low, b.high] : [b.high, b.low];
		return look.moves ? el.loop("height", {
			from,
			to,
			period: b.period
		}) : el;
	}), [look]);
	const under = dancingBars(w, h, pace).filter((b) => b.at < fraction);
	const last = under.at(-1);
	return band(s, [
		part(s, "resting", [], resting),
		upTo(s, "eq-lit", last === void 0 ? 0 : Math.ceil(last.x + last.width), layers(s, "eq-layer", lit)),
		div$1().id("eq-jump").absolute().left(0).top(rises ? .6 * (1 - hit.size) * h : h).size_full().transition("top", {
			duration: rises ? 150 : 650,
			easing: rises ? "ease-out" : "ease-in"
		}).children(hit === void 0 ? [] : row(s, "jumping", SOME, under.map(colored), (some) => some.map((b) => bar(b, b.jump))))
	]);
}
/** How bright near and far stars are, and how much a veil takes from those beyond the speed. */
const SHADES = [
	"ff",
	"d0",
	"a0"
];
const VEIL = "ba";
function stars(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const g = {
		font: 3.5 * z,
		cell: 2.1 * z,
		line: 4.55 * z,
		step: .57 * z
	};
	const columns = Math.ceil(w / g.cell) + 1;
	const sky = (look) => starRows(columns, look.pace).map(({ depth, list }, i) => blocks(list, STAR_MS[look.pace], look.moves, alpha(p.foreground, SHADES[depth]), (1.5 + 3.2 * i) * z, g));
	const veil = follow(div$1().id("sky-veil").absolute().top(0).left(Math.round(w * s.fraction)).w(w).h(h).bg(alpha(over(s.behind, p.hover), VEIL)), "left", p);
	const comet = (a) => div$1().id(`comet-${a.id}`).absolute().left(a.first ? -90 * z : w).top(h * (.15 + .5 * a.size)).w(90 * z).h((1.5 + 2 * a.size) * z).transition("left", {
		duration: 900,
		easing: "linear"
	}).child(fade(p.foreground, "00", "f2"));
	return band(s, [
		...layers(s, "sky", sky, []),
		veil,
		follow(div$1().id("sky-lit").absolute().top(0).left(0).w(Math.round(w * s.fraction)).h(h).overflow_hidden().children(layers(s, "sky-light", (look) => {
			const color = tint(p, look.level);
			return [fade(color, "00", "57"), div$1().absolute().right(0).top(0).w(2).h(h).bg(alpha(color, "e6"))];
		})), "width", p),
		...state.accents.map(comet)
	]);
}
const WAVE_LAYERS = [
	0,
	1,
	2
];
/** How long a swell takes from one end to the other. */
const SWELL_MS = 2e3;
/** Water under a surface: `at(x)` px from the top at `x`, down to `depth`. */
function waterShape(width, depth, at) {
	let path = PathBuilder.fill().move_to(0, depth);
	for (let x = 0; x < width + 4; x += 4) path = path.line_to(x, at(x));
	return path.line_to(width + 4, depth).close().build();
}
/** The sea's last wave, as large as what it's in. */
const LAST_WAVE = Array.from({ length: 40 }, (_, i) => (i + 1) / 40).reduce((path, u) => path.line_to(`${100 * u}%`, `${100 * (1 - lastWaveAt(u))}%`), PathBuilder.fill().move_to("0%", "100%")).close().build();
function waves(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const [top, depth] = [24 * z, 24 * z + h];
	/** One layer: wider than the picture, so that it can sway. */
	const layer = (i, pace, moves, color) => {
		const { sway, period } = waveSway(i);
		const width = w + 2 * sway * z;
		const shape = waterShape(width, depth, (x) => top + z * waveAt(i, x / z, pace));
		const el = window.paint_path(shape, color).absolute().top(0).left(-sway * z).w(width + 4).h(depth);
		const [from, to] = i % 2 === 0 ? [-2 * sway * z, 0] : [0, -2 * sway * z];
		return moves ? el.loop("left", {
			from,
			to,
			period
		}) : el;
	};
	const front = state.layers[state.front];
	const pace = front?.pace ?? 0;
	const moves = front?.moves ?? false;
	const ground = over(s.behind, p.hover);
	/** The layers' colors, from the back to the front: solid, so that a layer, its last wave and a swell are one. */
	const colorOf = (i, level) => {
		const color = tint(p, level);
		const back = mix(ground, color, .38);
		return i === 0 ? back : i === 1 ? mix(back, color, .62) : mix(color, "#ffffff", .12);
	};
	const end = lastWave(s.fraction, w, 110 * z);
	const long = end.to - end.from;
	const last = (i) => {
		const { period } = waveSway(i);
		const [from, to] = i % 2 === 0 ? [-3 * z, 3 * z] : [3 * z, -3 * z];
		const el = div$1().id(`last-wave-${i}`).absolute().bottom(-1).left(end.from - 6 * i * z).w(long).h(seaStand(s.energy) * h + waveTop(i, pace) * z + 1).children(layers(s, "last-wave", (look) => {
			const wave = painted(LAST_WAVE, colorOf(i, look.level));
			return [look.moves ? wave.loop("left", {
				from,
				to,
				period
			}) : wave];
		}));
		return follow(follow(el, "left", p), "height", p);
	};
	const swell = (a, i) => {
		const width = 2 * 80 * z;
		const level = front?.level ?? "ok";
		const shape = () => waterShape(width, depth, (x) => top + z * swellAt(i, x / z - 80, pace, a.size));
		const when = (x) => SWELL_MS * Math.max(0, (x + width / 2) / (w + width));
		const down = when(end.crest - .75 * width);
		return div$1().id(`swell-${a.id}-${i}`).absolute().top(a.first || s.fraction >= 1 ? 0 : 24 * z).left(a.first ? -width : w).w(width + 4).h(depth).transition("left", {
			duration: SWELL_MS,
			easing: "linear"
		}).transition("top", {
			delay: down,
			duration: Math.max(1, when(end.crest) - down),
			easing: "ease-in"
		}).child(part(s, `swell-${i}-${a.slot}`, [
			pace,
			level,
			a.size
		], () => [painted(shape(), colorOf(i, level))]));
	};
	const calm = [
		"1f",
		"24",
		"29"
	];
	/** The sea with its middle at this height, which it glides to. */
	const sea = (id, stand, picture) => follow(div$1().id(id).absolute().left(0).top(h * (1 - stand) - top).w(w).h(depth).children([...picture]), "top", p);
	return band(s, [sea("waves-calm", .22, [part(s, "calm", [moves], () => WAVE_LAYERS.map((i) => layer(i, "calm", moves, alpha(p.accent, calm[i]))))]), ...WAVE_LAYERS.flatMap((i) => [upTo(s, `waves-lit-${i}`, end.crest - 6 * i * z, [sea("waves-sea", seaStand(s.energy), [...state.accents.map((a) => swell(a, i)), ...layers(s, `waves-${i}`, (look) => [layer(i, look.pace, look.moves, colorOf(i, look.level))], [])])]), last(i)])]);
}
function heartbeat(s) {
	const { width: w, height: h, p, state } = s;
	const z = h / SIZE.band;
	const color = tint(p, state.layers[state.front]?.level ?? "ok");
	const { line, now } = heartLine(state.beats, w, h);
	const [x, y] = now;
	let grid = PathBuilder.fill();
	for (let k = 0; k < 12; k++) {
		const at = Math.round(x * k / 12);
		grid = grid.move_to(at, 0).line_to(at + 1, 0).line_to(at + 1, h).line_to(at, h).close();
	}
	let trace = PathBuilder.stroke(1.6 * z).move_to(0, y);
	for (const [px, py] of line) trace = trace.line_to(px, py);
	const dot = (id, r, paint) => div$1().id(id).absolute().left(x - r * z).top(y - r * z).size(2 * r * z).rounded(r * z).bg(paint);
	const beats = state.accents.at(-1)?.first === true;
	return band(s, [
		painted(grid.build(), alpha(p.foreground, "14")),
		painted(trace.build(), color),
		dot("heart-beat", 7.5, alpha(color, "66")).opacity(beats ? 1 : 0).transition("opacity", {
			duration: beats ? 100 : 800,
			easing: "ease-out"
		}),
		dot("heart-halo", 4.5, alpha(color, "4d")),
		dot("heart-now", 2.2, p.foreground)
	]);
}
const LOOKS = {
	tide,
	flight,
	fire,
	equalizer,
	stars,
	waves,
	heartbeat,
	snake,
	hamster,
	race,
	city,
	train,
	aquarium,
	popcorn,
	storm
};
/** The moving look `style`, a part of its own; null for the plain bar. */
function scene(style, s, keep) {
	if (style === "bar") return null;
	const { behind, energy, fraction, height, id, limitFraction, p, state, width } = s;
	const same = JSON.stringify([
		width,
		height,
		behind,
		p
	]);
	const inside = (name, on, draw) => keep(`${id} ${style} ${name}`, [same, ...on], draw);
	const beats = style === "heartbeat" ? state.beats : [];
	return inside("", [
		fraction,
		limitFraction,
		energy,
		{
			...state,
			beats
		}
	], () => LOOKS[style]({
		...s,
		keep: inside
	}));
}

// src/ui/panel.ts
/**
* The height an open dropdown needs from the panel's top, so a short panel
* grows for it rather than cutting it off (six choices, a title and a note).
*/
const DROPDOWN_ROOM = 300;
const CHART_HEIGHT = 64;
/** The note toast's height with one line, and the most it grows to for a long note. */
const NOTE_HEIGHT = 30;
const NOTE_MAX = 86;
const EFFORTS = [
	"auto",
	"low",
	"medium",
	"high",
	"xhigh",
	"max"
];
/** An agent with a question: nothing can be typed into it before that's answered. */
const BLOCKED = "blocked";
/** About how wide a run of text is, for placing a dropdown under it. */
function textWidth$1(text, size, em = .56) {
	return Math.ceil(text.length * size * em);
}
/** A word in the top bar that opens a dropdown. */
function chip(id, text, open, tip, said, p, onClick) {
	return control(id, h_flex().flex_none().px(5).py(2).gap(3).items_center().rounded(RADIUS.sm).text_size(TEXT.meta).text_color(open ? p.foreground : p.muted).when(open, (el) => el.bg(p.selected)).hover((s) => s.bg(p.hover).text_color(p.foreground)).tooltip(hoverText(tip)).child(text).child(div$1().text_size(TEXT.micro - 2).text_color(p.dim).child("▼")), said, onClick);
}
/**
* Claude's top bar: whose model and effort these are, then both as dropdowns.
* With no agent to name, the page's name and what the last session ran on.
*/
function claudeBar(m, p, state, a) {
	const t = m.header.target;
	const modelText = m.header.model;
	const effortText = m.header.effort ? `effort ${m.header.effort}` : null;
	const name = t ? t.name : PAGE_NAMES.claude;
	const change = t?.status === BLOCKED ? "It waits for you: answer it first" : "Change it";
	const nameWidth = state.nameWidth ?? textWidth$1(name, TEXT.title);
	const model = SIZE.pad + nameWidth + SPACE.md;
	const effort = model + (modelText ? textWidth$1(modelText, TEXT.meta) + 10 + 3 + 6 + SPACE.xs : 0);
	const title = div$1().id("header-agent").flex_initial().min_w(0).truncate().text_size(TEXT.title).font_semibold().when(t !== null, (el) => el.tooltip(hoverText(`${name}: the agent you're in, or the last to report`))).on_size_change((size, cx) => a.nameWidth(size.width, cx)).child(name).child(aloud("page", "heading", t === null ? name : `${PAGE_NAMES.claude}: ${name}`));
	const rest = [];
	if (t !== null && (modelText !== null || effortText !== null)) rest.push(h_flex().flex_none().items_center().gap(SPACE.xs).when(modelText !== null, (el) => el.child(chip("header-model", modelText ?? "", state.dropdown === "model", `${name}'s model: click to change it`, `${name}'s model: ${modelText ?? ""}. ${change}`, p, (cx) => a.toggleDropdown(state.dropdown === "model" ? null : "model", cx)))).when(effortText !== null, (el) => el.child(chip("header-effort", effortText ?? "", state.dropdown === "effort", `${name}'s effort: click to change it`, `${name}'s effort: ${m.header.effort ?? ""}. ${change}`, p, (cx) => a.toggleDropdown(state.dropdown === "effort" ? null : "effort", cx)))), div$1().flex_1());
	else {
		const sub = [modelText, effortText].filter(Boolean).join(" · ");
		if (sub !== "") rest.push(div$1().min_w(0).truncate().text_size(TEXT.meta).text_color(p.muted).child(sub));
		rest.push(div$1().flex_1());
		if (m.header.updated !== null) rest.push(aside(`updated ${m.header.updated}`, p));
	}
	return {
		el: topBar("panel-header", title, rest, a.close, p),
		spots: {
			model,
			effort
		}
	};
}
/** The Network page's top bar: when it last looked, and ↻. */
function networkBar(checked, p, a) {
	return topBar("panel-header", pageTitle(PAGE_NAMES.network), [
		div$1().flex_1(),
		...checked === null ? [] : [aside(checked, p)],
		iconButton("net-refresh", "refresh", "Check again", p, (cx) => a.refresh(cx), "Check the network again")
	], a.close, p);
}
/** The Dates page's top bar: today. */
function datesBar(today, p, a) {
	return topBar("panel-header", pageTitle(PAGE_NAMES.dates), [div$1().flex_1(), aside(today, p)], a.close, p);
}
/** The CO₂ page's top bar, or the Logbook's: only its name. */
function plainBar(page, p, a) {
	return topBar("panel-header", pageTitle(PAGE_NAMES[page]), [div$1().flex_1()], a.close, p);
}
/** A family of models: its name, for the newest there is, and each of its versions. */
function familyRow(f, p, onPick) {
	const word = (el, value, tip, said, picked) => {
		const id = `model-${f.key}-${value}`;
		const at = el.id(id).flex_none().h(SIZE.row - 6).px(SPACE.sm).items_center().rounded(RADIUS.sm).tooltip(hoverText(`${tip}: /model ${value}`));
		return onPick === null ? at : control(id, at.hover((s) => s.bg(p.hover).text_color(p.foreground)), {
			name: said,
			picked
		}, (cx) => onPick(value, cx));
	};
	const paid = f.credits ? ", on usage credits" : "";
	const name = h_flex().w(56).text_size(TEXT.body).text_color(onPick === null ? p.dim : p.foreground).child(f.label);
	return h_flex().id(`model-${f.key}`).min_h(SIZE.row - 2).px(2).items_center().child(word(name, f.key, `The newest ${f.label}, now and later`, `${f.label}, always the newest${paid}`, false)).child(h_flex().id("versions").flex_1().min_w(0).flex_wrap().gap(2).children(f.versions.map((v) => word(h_flex().text_size(TEXT.section).text_color(onPick === null ? p.dim : v.current ? p.accent : p.muted).when(v.current, (el) => el.bg(p.selected).font_medium()).child(v.label), v.value, `${f.label} ${v.label}`, `${f.label} ${v.label}${paid}`, v.current)))).when(f.credits, (el) => el.child(div$1().id("credits").flex_none().pr(SPACE.sm).text_size(TEXT.micro).text_color(p.dim).tooltip(hoverText(`${f.label} runs on usage credits, billed separately from your plan`)).child("usage credits")));
}
/** The open dropdown, under its word in the top bar. */
function headerDropdown(kind, t, models, spots, width, p, a) {
	boardNow()?.list();
	const disabled = t.status === BLOCKED ? `${t.name} is waiting for you. Answer it first: Enter there would answer its question.` : null;
	const pick = disabled === null ? (value, cx) => a.pick(kind, value, t, cx) : null;
	const types = `Types /${kind} <choice> into ${t.name}, as if you had. It takes effect from its next reply`;
	const [wide, title, rows, footer] = kind === "model" ? [
		SIZE.modelsWidth,
		`Model for ${t.name}`,
		models.map((f) => familyRow(f, p, pick)),
		`${types}, and new sessions start with it.`
	] : [
		SIZE.dropdownWidth,
		`Effort for ${t.name}`,
		EFFORTS.map((e) => dropdownRow(`effort-${e}`, e, t.effort === e, p, pick === null ? null : (cx) => pick(e, cx))),
		`${types}.`
	];
	const left = Math.max(SPACE.md, Math.min(width - wide - SPACE.md, spots[kind]));
	return div$1().absolute().top(SIZE.header - 4).left(left).child(dropdown(`dropdown-${kind}`, wide, title, rows, footer, disabled, p));
}
/** One of the first steps: its number, or a tick once it's done; what it does; and how. */
function setupStep(id, done, n, title, hint, how, p) {
	const mark = h_flex().size(18).flex_none().justify_center().items_center().rounded(9).text_size(TEXT.micro);
	return h_flex().id(id).gap(SPACE.lg).items_start().child(done ? mark.bg(alpha(p.ok, "33")).text_color(p.ok).child("✓") : mark.bg(p.accent).text_color(p.accentForeground).font_semibold().child(String(n))).child(v_flex().flex_1().min_w(0).gap(SPACE.md).child(v_flex().gap(2).child(words(title, TEXT.body, done ? p.muted : p.foreground).when(!done, (el) => el.font_medium())).child(words(hint, TEXT.meta, done ? p.dim : p.muted)).child(aloud(id, "paragraph", told(`Step ${n}${done ? ", done" : ""}: ${title}`, hint)))).children(how));
}
/** How Cockpit gets into the status bar: the button, and what went wrong if it did. */
function addParts(s, p, a) {
	const problem = s.note?.ok === false ? s.note.text : null;
	const add = button("setup-add", s.busy ? "Adding…" : "Add", "solid", p, (cx) => {
		if (!s.busy) a.addToStatusBar(cx);
	}, s.busy ? "Adding Cockpit to your status bar" : "Add Cockpit to your status bar");
	return [h_flex().child(add), ...problem === null ? [] : [words(problem, TEXT.meta, p.crit).child(aloud("setup-note", "paragraph", problem))]];
}
const ADD = "Put Cockpit in your status bar";
function addHint(s) {
	return `Your speed and limits, always in sight. A click on them opens this${s.side ? " at the side" : ""}. Herdr's own layouts stay as they are: Cockpit goes into a copy.`;
}
/** The first start, in one place: what's left to do, and what you get for it. */
function setupSteps(s, p, a) {
	const title = s.placed ? "One step left" : "Two steps left";
	const then = "Then you see here when your limits run out, or what you spend.";
	const added = s.note?.ok === true ? s.note.text : "A click on it opens and closes this.";
	return v_flex().id("panel-setup").gap(SPACE.section).child(v_flex().gap(2).child(aloud("setup", "heading", told(title, then))).child(words(title, TEXT.hero, p.foreground).font_semibold()).child(words(then, TEXT.body, p.muted))).child(s.placed ? setupStep("setup-strip", true, 1, "Cockpit is in your status bar", added, [], p) : setupStep("setup-strip", false, 1, ADD, addHint(s), addParts(s, p, a), p)).child(setupStep("setup-connect", false, 2, "Let Claude Code tell Cockpit your limits", CONNECT_WHY, connectParts(s.connect, s.own, s.placed, p.raised, p, a), p)).child(h_flex().child(control("hide-setup", div$1().text_size(TEXT.meta).text_color(p.dim).hover((st) => st.text_color(p.foreground)).tooltip(hoverText(`Shows your speed and your agents without this. ${BACK}`)).child("Not now"), `Not now: hide the first steps. ${BACK}`, (cx) => a.showSetup(false, cx))));
}
const BACK = "Settings → General → First steps brings it back.";
/** Claude Code is connected, but Cockpit isn't in this layout: a card over the rest of the page. */
function addCard(s, p, a) {
	const hint = addHint(s);
	return v_flex().id("panel-setup").gap(SPACE.md).p(SPACE.lg).rounded(RADIUS.lg).bg(p.raised).child(h_flex().items_center().child(words(ADD, TEXT.body, p.foreground).flex_1().font_medium().child(aloud("setup", "paragraph", told(ADD, hint)))).child(iconButton("hide-setup", "close", `Hide this. ${BACK}`, p, (cx) => a.showSetup(false, cx)))).child(words(hint, TEXT.meta, p.muted)).children(addParts(s, p, a));
}
/** A text that wraps when the panel is narrow. */
function words(text, size, color) {
	return div$1().text_size(size).text_color(color).whitespace_normal().child(text);
}
/** One of today's dates, to read until the limit is back. A click looks it up. */
function dateToRead(r, p, a) {
	const { text, tip, url } = r;
	const el = words(text, TEXT.body, p.dim).tooltip(hoverText(tip));
	if (url === null) return el.child(aloud("reading", "paragraph", text));
	return control("reading", el.hover((s) => s.opacity(.8)), {
		name: `${text} Search the web for it`,
		role: "link",
		bare: true
	}, () => a.act({
		kind: "open",
		url
	}));
}
/** What Cockpit is opened for: whether the limit lasts. */
function headline(o, reading, p, a) {
	const color = o.level === "ok" ? p.foreground : levelColor(p, o.level);
	return v_flex().id("panel-outlook").gap(2).tooltip(hoverText(o.why)).child(aloud("outlook", "paragraph", outlookSaid(o))).child(words(o.title, TEXT.hero, color).font_semibold()).child(words(o.detail, TEXT.body, p.muted)).when(o.more !== null, (el) => el.child(words(o.more?.text ?? "", TEXT.body, levelColor(p, o.more?.level ?? "ok")))).children(reading === null ? [] : [dateToRead(reading, p, a)]);
}
/** The speed bar in its look; null for the plain one. */
function lookOf(t, p, width, state) {
	const { fraction, limitFraction } = t;
	const spec = {
		id: "panel-scene",
		width,
		height: SIZE.band,
		fraction,
		limitFraction,
		energy: energyOf(t),
		state: state.scene,
		behind: p.popover,
		p
	};
	return scene(state.look, spec, state.keep);
}
/** "Tide, look 2 of 16", or "Today's surprise: Tide". */
function lookName(style, cfg) {
	const { name } = styleInfo(style);
	if (cfg.speed.style === SURPRISE.id) return `Today's surprise: ${name}`;
	return `${name}, look ${SPEED_STYLES.findIndex((s) => s.id === style) + 1} of ${SPEED_STYLES.length}`;
}
/** The speed on its scale: the plain bar, or a moving look. A click goes to the next one. */
function speedBar(m, cfg, p, width, state, a) {
	const t = m.tape;
	const style = state.look;
	const { name } = styleInfo(style);
	const { fraction, limitFraction, level } = t;
	const look = lookOf(t, p, width, state) ?? tape({
		id: "panel-tape",
		width,
		height: SIZE.tape,
		fraction,
		level,
		p
	});
	const scale = style === "heartbeat" ? tapeTicks("panel-ticks", width - 8, HEART_TICKS, p) : tapeTicks("panel-ticks", width, t.ticks, p);
	const surprise = cfg.speed.style === SURPRISE.id;
	return v_flex().gap(SPACE.xs).child(control("speed-look", div$1().w(width).h(style === "bar" ? SIZE.tape : SIZE.band).tooltip(surprise ? `Today's surprise: ${name}. Click for the next one.` : `${name}. Click for the next look.`).child(look), `Look of the speed bar: ${surprise ? `today's surprise, ${name}` : name}. Next look`, (cx) => a.nextStyle(cx))).child(limitFraction === null || style === "heartbeat" ? scale : scale.child(limitArrow("panel-limit", width, limitFraction, SIZE.limitArrow, 1 - SPACE.xs, p)));
}
function speed(m, cfg, p, width, state, a) {
	const t = m.tape;
	const color = t.level === "crit" ? p.crit : t.level === "warn" ? p.warn : p.foreground;
	const note = state.newLook ? div$1().text_color(p.accent).child(lookName(state.look, cfg)) : t.perMin === null ? div$1().child("waiting for transcripts") : t.limitLabel ? div$1().tooltip(hoverText("The speed that would use exactly what's left of the 5-hour limit by its reset.")).child(`speed limit ≈ ${t.limitLabel}`) : t.learning ? div$1().tooltip(hoverText("It shows once the transcripts are read back to the start of the 5-hour window.")).child("learning the speed limit") : null;
	return v_flex().id("panel-speed").gap(SPACE.md).child(aloud("speed", "image", speedSaid(t))).child(h_flex().items_end().text_size(TEXT.meta).text_color(p.dim).child(h_flex().id("speed-now").items_end().gap(SPACE.sm).tooltip(hoverText(t.why)).child(div$1().text_size(TEXT.body).font_semibold().text_color(color).child(t.label)).child(div$1().pb(BODY_LIFT).text_color(p.muted).child(t.unit))).child(div$1().flex_1()).when(note !== null, (el) => el.child((note ?? div$1()).flex_none().pb(BODY_LIFT)))).child(speedBar(m, cfg, p, width, state, a));
}
/** Narrower than this, a limit's row has no room for "resets in", only for when. */
const RESET_ROOM = 190;
/** A limit: what's left of it, until when. `noted`: the line at the top says how it goes on. */
function fuelColumn(f, p, width, noted) {
	const color = levelColor(p, f.level);
	const reset = f.reset ?? "";
	return v_flex().id(`panel-${f.id}`).flex_1().min_w(0).gap(SPACE.sm).tooltip(hoverText(f.why)).child(aloud(f.id, "image", limitSaid(f))).child(h_flex().items_end().gap(SPACE.sm).child(div$1().flex_none().text_size(TEXT.body).font_medium().child(f.title)).child(div$1().flex_1().min_w(0).truncate().pb(BODY_LIFT).text_size(TEXT.meta).text_color(p.dim).child(width < RESET_ROOM ? reset.replace(/^resets (in )?| window$/g, "") : reset)).child(mono(f.value, TEXT.body, color).flex_none())).child(bar(`panel-${f.id}-bar`, width, 6, f.fraction, color, p)).when(!noted && f.note !== null, (el) => el.child(div$1().text_size(TEXT.meta).text_color(levelColor(p, f.noteLevel)).truncate().child(f.note ?? "")));
}
const FROM_STATUS_LINE = "Your 5-hour and 7-day limits come from Claude Code's status line.";
function fuel(m, p, width, a, noted) {
	const cols = [m.fiveHour, m.sevenDay].filter((f) => f !== null);
	if (cols.length > 0) {
		const gap = SPACE.xl;
		const colWidth = Math.floor((width - gap * (cols.length - 1)) / cols.length);
		return h_flex().id("panel-fuel").items_start().gap(gap).children(cols.map((f) => fuelColumn(f, p, colWidth, noted)));
	}
	if (m.connected === false) return h_flex().id("panel-fuel").gap(SPACE.lg).items_center().p(SPACE.lg).rounded(RADIUS.lg).bg(p.raised).child(icon("plug", SIZE.icon, p.accent)).child(div$1().flex_1().min_w(0).text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(FROM_STATUS_LINE).child(aloud("limits", "paragraph", FROM_STATUS_LINE))).child(button("panel-connect", "Connect…", "solid", p, (cx) => a.showSetup(true, cx), "Connect Claude Code. Shows what that changes first"));
	const waiting = m.connected === null ? "Looking for Claude Code…" : "Your limits show after Claude Code's next reply, or with an API key what you spend.";
	return div$1().id("panel-fuel").text_size(TEXT.meta).text_color(p.dim).child(waiting).child(aloud("limits", "paragraph", waiting));
}
/** The chart's choices, picked with the switch beside its title. */
/** What you spend, for a page without the line at the top. */
function spentLine({ outlook: o }, p) {
	return h_flex().id("panel-spent").items_end().gap(SPACE.sm).tooltip(hoverText(o.why)).child(aloud("spent", "paragraph", outlookSaid(o))).child(div$1().flex_none().text_size(TEXT.body).font_medium().child(o.title)).child(div$1().flex_1().min_w(0).truncate().pb(BODY_LIFT).text_size(TEXT.meta).text_color(p.dim).child(o.detail));
}
const SPANS = [
	{
		value: "fiveHour",
		label: "5-hour"
	},
	{
		value: "sevenDay",
		label: "Weekly"
	},
	{
		value: "days",
		label: "14 days"
	}
];
/** A lone choice, named where the switch would be. */
const SPAN_NAMES = {
	fiveHour: "5-hour",
	sevenDay: "weekly",
	days: "14 days"
};
/** Room for either title ("Glide path", "Daily use"), so the switch beside it stays put. */
const TITLE_W = 62;
/** From this width on, the chart's row has room for what its lines are. */
const LEGEND_MIN = 400;
/** One of the chart's lines as it looks there, and what it is. */
function lineKey(strokes, color, name) {
	return h_flex().gap(SPACE.xs).items_center().child(h_flex().gap(2).items_center().children(strokes.map((w) => div$1().w(w).h(1).bg(color)))).child(div$1().child(name));
}
/** What the chart's lines are. */
function legend(usual, p) {
	return h_flex().gap(SPACE.md).text_size(TEXT.micro).text_color(p.dim).child(lineKey([
		4,
		4,
		4
	], p.dim, "even pace")).when(usual, (el) => el.child(lineKey([16], alpha(p.muted, "90"), "your usual")));
}
/** A weekly chart's day this narrow (px) goes without its name. */
const DAY_LABEL_MIN = 26;
/**
* The fuel saver: while a limit runs out before its reset, one step down for
* the agent using the most. Each button types into it, as the top bar's dropdowns do.
*/
function saverRow(s, p, a) {
	const { model, effort, target } = s;
	const cheaper = `Types /model ${model?.value ?? ""} into ${target.name}. ${model?.label ?? ""} costs less per token than ${model?.from ?? ""}, so your limit lasts longer. A new model starts its own prompt cache, so its next reply re-reads the whole context once.`;
	const lighter = `Types /effort ${effort?.value ?? ""} into ${target.name} (now ${effort?.from ?? ""}): less thinking in each reply, so fewer tokens. Its next reply may re-read the whole context once.`;
	const label = `Effort ${effort?.value ?? ""}`;
	return h_flex().id("panel-saver").items_center().gap(SPACE.md).pl(SPACE.lg).pr(SPACE.sm).py(SPACE.sm).rounded(RADIUS.lg).bg(alpha(p.warn, "14")).border_1().border_color(alpha(p.warn, "40")).child(h_flex().id("saver-why").flex_1().min_w(0).gap(SPACE.sm).text_size(TEXT.meta).tooltip(hoverText(s.why)).child(aloud("saver", "paragraph", `Make it last: ${target.name}. ${s.why}`)).child(div$1().flex_none().text_color(p.warn).child("Make it last:")).child(div$1().min_w(0).truncate().text_color(p.foreground).child(target.name))).when(model !== null, (el) => el.child(button("saver-model", model?.label ?? "", "quiet", p, (cx) => a.pick("model", model?.value ?? "", target, cx), `${model?.label ?? ""}. ${cheaper}`).tooltip(hoverText(cheaper)))).when(effort !== null, (el) => el.child(button("saver-effort", label, "quiet", p, (cx) => a.pick("effort", effort?.value ?? "", target, cx), `${label}. ${lighter}`).tooltip(hoverText(lighter)))).child(iconButton("saver-hide", "close", `Hide until the ${s.limit} limit resets`, p, (cx) => a.hideSaver(s.key, cx)));
}
/** The chart's title row: the title, the switch (or the lone choice's name), and its mark on the right. */
function spanHead(title, spans, span, p, a, mark) {
	const many = spans.length > 1;
	return h_flex().when(many, (el) => el.items_center()).when(!many, (el) => el.items_end()).justify_between().gap(SPACE.sm).child(h_flex().flex_1().min_w(0).when(many, (el) => el.items_center()).when(!many, (el) => el.items_end()).gap(SPACE.sm).child(div$1().flex_none().when(many, (el) => el.min_w(TITLE_W)).child(sectionTitle(title, p))).when(many, (el) => el.child(segmented("glide-span", "Chart", spans, span, p, (v, cx) => a.glideSpan(v === "sevenDay" || v === "days" ? v : "fiveHour", cx)))).when(!many, (el) => el.child(div$1().flex_none().text_size(TEXT.meta).text_color(p.dim).child(SPAN_NAMES[span])))).child(mark);
}
/** Daily use: a bar a day for the last two weeks, today's brightest, each day's numbers on hover. */
function daily(d, p, width, spans, a) {
	return v_flex().id("panel-glide").gap(SPACE.sm).child(spanHead("Daily use", spans, "days", p, a, div$1().id("daily-mark").flex_none().text_size(TEXT.meta).text_color(p.muted).tooltip(hoverText(d.detail)).child(d.label).child(aloud("daily", "paragraph", `${d.label}. ${d.detail}`)))).child(dayBars("daily", d.bars.map((b) => ({
		...b,
		fraction: b.tokens / d.max
	})), width, CHART_HEIGHT, p));
}
/** The charts there's something to show in, and the one to show now: the one picked, or the first. */
function charts(m, cfg, pick) {
	const has = (v) => v === "days" ? m.daily !== null : cfg.panel.glide && (v === "sevenDay" ? m.weekGlide : m.glide) !== null;
	const spans = SPANS.filter((s) => has(s.value));
	return {
		spans,
		picked: (spans.find((s) => s.value === pick) ?? spans[0])?.value
	};
}
/** The glide chart itself, without what's around it. */
function curve(g, p, width, keep) {
	const { level } = g.glide;
	const chart = {
		id: g.span === "sevenDay" ? "glide-chart-week" : "glide-chart",
		width,
		height: CHART_HEIGHT,
		opened: g.opened,
		resetsAt: g.resetsAt,
		now: g.now,
		usedPct: g.usedPct,
		curve: g.curve,
		projection: g.projection,
		ghost: g.ghost,
		days: (g.days ?? []).slice(1).map((d) => d.from),
		color: level === "warn" || level === "crit" ? levelColor(p, level) : level === "ok" ? p.ok : p.accent,
		ahead: g.projectionLevel === "crit" ? p.crit : p.muted,
		p
	};
	return keep("glide", [chart], () => glideChart(chart));
}
function glide(m, p, width, pick, a, cfg, keep) {
	const { spans, picked } = charts(m, cfg, pick);
	if (picked === void 0) return null;
	if (picked === "days") return m.daily ? daily(m.daily, p, width, spans, a) : null;
	const g = picked === "sevenDay" ? m.weekGlide : m.glide;
	if (!g) return null;
	const weekly = g.span === "sevenDay";
	const span = Math.max(1, g.resetsAt - g.opened);
	const xOf = (t) => Math.round((t - g.opened) / span * width);
	const nowX = xOf(g.now);
	const showNow = nowX > 56 && nowX < width - 56;
	const explain = weekly ? [`The even pace runs straight from nothing used when the week opens (${g.openedLabel}) to everything used at its reset (${g.resetLabel}). Above it you use more than that, below it less. The bright dashed line is where you get if you go on like this.`, g.curveNote].filter(Boolean).join(" ") : ["The even pace runs straight from nothing used when the window opens to everything used at its reset. Above it you use more than that, below it less. The bright dashed line is where you get if you go on like this.", g.usual?.detail].filter(Boolean).join(" ");
	const days = g.days ?? [];
	return v_flex().id("panel-glide").gap(SPACE.sm).child(spanHead("Glide path", spans, g.span, p, a, div$1().id("glide-mark").flex_none().tooltip(hoverText(explain)).when(width >= LEGEND_MIN, (el) => el.child(legend(g.ghost !== null, p))).child(aloud("glide", "image", `${glideSaid(g)} ${explain}`)))).child(div$1().w(width).h(CHART_HEIGHT).tooltip(hoverText(explain)).child(curve(g, p, width, keep))).child(weekly ? div$1().relative().w(width).h(14).text_size(TEXT.micro).text_color(p.dim).children(days.filter((d) => xOf(d.to) - xOf(d.from) >= DAY_LABEL_MIN).map((d) => div$1().absolute().top(0).left(xOf(d.from)).w(xOf(d.to) - xOf(d.from)).text_center().when(d.today, (el) => el.text_color(p.foreground).font_medium()).child(d.label))) : div$1().relative().w(width).h(14).text_size(TEXT.micro).text_color(p.dim).child(div$1().absolute().left(0).top(0).child(g.openedLabel)).when(showNow, (el) => el.child(div$1().absolute().left(nowX - 30).w(60).top(0).text_center().child("now"))).child(div$1().absolute().right(0).top(0).child(g.resetLabel)));
}
const CTX_BAR = 48;
const PCT_W = 34;
const SHARE_W = 52;
function count(n) {
	return n < 1e3 ? String(Math.round(n)) : formatTokens(n);
}
/** A right-aligned cell `w` wide. */
function right(w) {
	return div$1().w(w).flex_none().text_right().text_size(TEXT.meta);
}
/** `byUse`: there's no 5-hour window to have a share of, but each agent costs money. */
function columns(cfg, p, byUse) {
	const c = byUse ? {
		...cfg.agents,
		share: false,
		cost: cfg.agents.share || cfg.agents.cost
	} : cfg.agents;
	const out = [];
	if (c.context) out.push({
		key: "context",
		said: COLUMNS_SAID.context,
		head: "context",
		tip: "How full each agent's context window is.",
		width: CTX_BAR + SPACE.md + PCT_W,
		cell: (r) => {
			const color = r.ctxLevel === "idle" ? p.dim : r.ctxLevel === "ok" ? p.accent : levelColor(p, r.ctxLevel);
			return h_flex().flex_none().gap(SPACE.md).items_center().child(bar(`agent-${r.address}-ctx`, CTX_BAR, 4, (r.ctxPct ?? 0) / 100, color, p)).child(right(PCT_W).font_family(MONO).text_color(r.ctxLevel === "ok" || r.ctxLevel === "idle" ? p.muted : color).child(r.ctxPct === null ? "–" : `${Math.round(r.ctxPct)}%`));
		}
	});
	if (c.speed) out.push({
		key: "speed",
		said: COLUMNS_SAID.speed,
		head: "speed",
		tip: "Each agent's own tokens per minute.",
		width: 46,
		cell: (r) => right(46).font_family(MONO).text_color(r.speedPerMin !== null && r.speedPerMin >= 1 ? p.foreground : p.dim).child(r.speedPerMin === null ? "–" : count(r.speedPerMin))
	});
	if (c.share) out.push({
		key: "share",
		said: COLUMNS_SAID.share,
		head: "5h share",
		tip: "Each agent's share of the tokens used in this 5-hour window so far. Closed sessions and Claude Code outside Herdr count in the total but have no row.",
		width: SHARE_W,
		cell: (r) => right(SHARE_W).id(`agent-${r.address}-share`).font_family(MONO).text_color(r.shareTop ? p.foreground : r.share === null ? p.dim : p.muted).when(r.shareDetail !== null, (el) => el.tooltip(hoverText(r.shareDetail ?? ""))).child(r.shareLabel)
	});
	if (c.cost) out.push({
		key: "cost",
		said: COLUMNS_SAID.cost,
		head: "cost",
		tip: byUse ? "What each agent's conversation has cost so far (Claude Code's estimate)." : "What each session would cost at API prices (Claude Code's estimate).",
		width: 52,
		cell: (r) => right(52).font_family(MONO).text_color(p.muted).child(r.costUsd === null ? "–" : formatUsd(r.costUsd))
	});
	if (c.lines) out.push({
		key: "lines",
		said: COLUMNS_SAID.lines,
		head: "lines",
		tip: "Lines each session added and removed.",
		width: 80,
		cell: (r) => r.linesAdded === null && r.linesRemoved === null ? right(80).text_color(p.dim).child("–") : h_flex().w(80).flex_none().justify_end().gap(4).font_family(MONO).text_size(TEXT.meta).child(div$1().text_color(p.ok).child(`+${count(r.linesAdded ?? 0)}`)).child(div$1().text_color(p.crit).child(`−${count(r.linesRemoved ?? 0)}`))
	});
	if (c.time) out.push({
		key: "time",
		said: (r) => r.apiMs !== null && `${formatDuration(r.apiMs / 1e3)} of work`,
		head: "time",
		tip: "How long Claude has spent generating in each session.",
		width: 44,
		cell: (r) => right(44).font_family(MONO).text_color(p.muted).child(r.apiMs === null ? "–" : formatDuration(r.apiMs / 1e3))
	});
	if (c.cache) out.push({
		key: "cache",
		said: COLUMNS_SAID.cache,
		head: "cache",
		tip: `How long each agent's prompt cache stays warm. ${byUse ? "\"cold ≈ $0.45\": your next message there costs about $0.45" : "\"cold ≈ 3%\": your next message there costs about 3% of your 5-hour limit"}, because it reads the whole conversation again.`,
		width: 74,
		cell: (r) => {
			const color = r.cacheLevel === "warn" ? p.warn : r.coldIn === null ? p.muted : p.dim;
			const [cold = "", usd] = r.cache?.split("$") ?? [];
			return usd === void 0 ? right(74).truncate().text_color(color).child(r.cache ?? (r.silent ? "not reporting" : "–")) : h_flex().w(74).flex_none().justify_end().gap(3).text_size(TEXT.meta).text_color(color).child(cold.trim()).child(div$1().font_family(MONO).child(`$${usd}`));
		}
	});
	return out;
}
const NO_COLUMNS = {
	context: false,
	speed: false,
	share: false,
	cost: false,
	lines: false,
	time: false,
	cache: false
};
function statusDot(status, p) {
	const dot = div$1().size(7).flex_none().rounded(4);
	if (status === "idle") return dot.border(1.5).border_color(p.idle);
	if (status === "working") {
		const busy = dot.bg(p.working);
		return p.glide > 0 ? busy.loop("opacity", {
			from: .45,
			to: 1,
			period: 1400
		}) : busy;
	}
	return dot.bg(status === "blocked" ? p.crit : p.done);
}
/** An agent's pull request. A click on it opens its page. */
function pullRequest(id, pr, p, a) {
	const { label, level, detail, url } = pr;
	const el = div$1().flex_none().text_color(levelColor(p, level)).child(label);
	if (url === null) return el.tooltip(hoverText(detail));
	return control(`pr-${id}`, el.hover((s) => s.opacity(.8)).tooltip(hoverText(`${detail} A click opens it.`)), {
		name: `${detail} Open it`,
		role: "link",
		group: "agents",
		bare: true
	}, () => a.act({
		kind: "open",
		url
	}));
}
function agentRow(r, cols, connected, p, a) {
	const quiet = r.status === "idle" && !r.focused;
	const doing = r.doing;
	const name = div$1().min_w(0).truncate().text_size(TEXT.body).text_color(quiet ? p.muted : p.foreground).child(r.name);
	const tip = [
		r.space,
		r.name,
		r.model,
		r.ask,
		r.hold ? `${r.hold.landed ? "landed before" : "stopped at"} the ${r.hold.limit} limit: ${r.hold.label.replace("landed, ", "")}` : r.landing ? "asked to finish its step before the limit" : null,
		doing === null && r.pr?.label
	].filter(Boolean).join(" · ");
	const note = !r.reported && connected ? "Its numbers come with its next reply." : r.cacheDetail;
	const said = agentSaid(r, cols.map((c) => c.said(r)));
	return control(`agent-${r.address}`, h_flex().flex_none().h(doing ? SIZE.row2 : SIZE.row).px(SPACE.md).gap(SPACE.md).items_center().rounded(RADIUS.lg).when(r.focused, (el) => el.bg(p.selected)).hover((s) => s.bg(p.hover)).tooltip(hoverText(note === null ? tip : `${tip}. ${note}`)), {
		name: `${said} Go to it`,
		role: "link",
		group: "agents"
	}, () => a.focusAgent(r.pane)).child(statusDot(r.status, p)).child(doing ? v_flex().flex_1().min_w(0).child(h_flex().gap(SPACE.md).items_center().child(name.flex_1()).children(cols.map((c) => c.cell(r)))).child(h_flex().gap(SPACE.xs).text_size(TEXT.meta).text_color(doing.level === "idle" ? p.muted : levelColor(p, doing.level)).child(div$1().min_w(0).truncate().child(doing.text)).when(doing.time !== null, (el) => el.child(div$1().flex_none().child(`· ${doing.time}`))).children(r.pr === null ? [] : [div$1().flex_1().min_w(SPACE.md), pullRequest(r.address, r.pr, p, a)])) : name.flex_1()).when(!doing && (r.hold !== null || r.landing), (el) => el.child(div$1().flex_none().text_size(TEXT.meta).text_color(p.warn).child(r.hold?.label ?? "landing"))).when(!doing, (el) => el.children(cols.map((c) => c.cell(r))));
}
const NO_AGENTS = "No Claude Code agent is running in Herdr.";
function agents(lines, m, cfg, p, a) {
	const rows = m.agents;
	const some = rows.length > 0;
	const cols = columns(cfg, p, m.spent !== null);
	const head = (c) => div$1().w(c.width).flex_none().text_right().text_size(TEXT.meta).text_color(p.dim).tooltip(hoverText(c.tip)).child(c.head);
	const reach = SPACE.md;
	lines.list({
		id: "agents-rows",
		head: h_flex().px(reach).pb(SPACE.xs).gap(SPACE.md).items_end().child(h_flex().flex_1().min_w(0).items_end().gap(SPACE.sm).child(sectionTitle("Agents", p)).when(some, (el) => el.child(div$1().text_size(TEXT.meta).text_color(p.dim).child(String(rows.length))))).when(some, (el) => el.children(cols.map(head))),
		items: rows,
		row: (r) => agentRow(r, cols, m.connected === true, p, a),
		height: cfg.agents.doing ? SIZE.row2 : SIZE.row,
		reach
	});
	if (some) return;
	lines.add(h_flex().h(SIZE.row).items_center().text_size(TEXT.body).text_color(p.dim).child(NO_AGENTS).child(aloud("agents", "paragraph", NO_AGENTS)), 0);
}
/**
* For a few seconds after typing into an agent: what was typed, or why it
* couldn't be. A toast floating just above the menu, so the panel keeps its
* height; only the toast itself takes clicks.
*/
function noteToast(note, p) {
	return h_flex().absolute().left(0).bottom(SIZE.menu + SPACE.md).w_full().px(SIZE.pad).justify_center().child(h_flex().id("agent-note").min_w(0).min_h(NOTE_HEIGHT).max_h(NOTE_MAX).overflow_hidden().px(SPACE.lg).py(SPACE.sm).items_center().rounded(RADIUS.lg).bg(p.popover).border_1().border_color(note.error ? alpha(p.crit, "99") : p.border).shadow_lg().tooltip(hoverText(note.text)).child(div$1().min_w(0).whitespace_normal().text_size(TEXT.meta).text_color(note.error ? p.crit : p.foreground).child(note.text).child(aloud("note", "paragraph", note.text))));
}
/** The warnings that are on; without any, there's no row for them. */
function lightsFooter(lights, p, a) {
	return h_flex().id("panel-lights").flex_none().flex_wrap().gap(SPACE.sm).px(SIZE.pad).py(SPACE.md + 2).border_t(1).border_color(p.border).children(lights.map((l) => {
		const action = l.action;
		return lightPill(l, p, action ? () => a.act(action) : void 0);
	}));
}
/** Claude's page: what's left to set up, or each thing that's on in Settings. */
function claudePage(lines, m, cfg, warnings, width, p, state, a) {
	if (state.setup !== null) {
		if (m.connected !== true) {
			lines.add(setupSteps(state.setup, p, a));
			const bare = {
				...cfg.agents,
				...NO_COLUMNS
			};
			if (cfg.panel.agents) agents(lines, m, {
				...cfg,
				agents: bare
			}, p, a);
			return;
		}
		lines.add(addCard(state.setup, p, a));
	}
	const top = cfg.panel.range ? m.outlook : null;
	if (top !== null) lines.add(headline(top, state.reading, p, a));
	if (cfg.panel.speed) lines.add(speed(m, cfg, p, width, state, a));
	if (cfg.panel.fuel && m.spent !== null && top === null) lines.add(spentLine(m.spent, p));
	if (cfg.panel.fuel && m.spent === null) lines.add(fuel(m, p, width, a, top !== null));
	if (m.saver !== null && m.saver.key !== state.hiddenSaver) lines.add(saverRow(m.saver, p, a));
	const chart = glide(m, p, width, state.glideSpan, a, cfg, state.keep);
	if (chart !== null) lines.add(chart);
	if (cfg.panel.agents) agents(lines, m, cfg, p, a);
	if (warnings.length === 0) return;
	const problem = `config.json has ${warnings.length === 1 ? "a problem" : `${warnings.length} problems`}: see Settings`;
	lines.add(control("panel-warnings", div$1().self_start().text_size(TEXT.meta).text_color(p.warn).hover((s) => s.opacity(.8)).child(problem), {
		name: problem,
		role: "link",
		bare: true
	}, (cx) => a.go("settings", cx)));
}
/** How wide the page is inside its padding. */
const innerWidth = (width) => Math.max(240, (width || SIZE.panelWidth) - SIZE.pad * 2);
/** The parts of the panel, without the rest of it: for `Kept.ahead`. */
function panelParts(m, cfg, p, state) {
	if (state.page !== "claude") return;
	const width = innerWidth(state.width);
	if (cfg.panel.speed) lookOf(m.tape, p, width, state);
	const { picked } = charts(m, cfg, state.glideSpan);
	const g = picked === "sevenDay" ? m.weekGlide : picked === "fiveHour" ? m.glide : null;
	if (g !== null) curve(g, p, width, state.keep);
}
function renderPanel(m, cfg, warnings, p, state, a) {
	const width = state.width || SIZE.panelWidth;
	const inner = innerWidth(width);
	const claude = state.page === "claude";
	const { network, dates, logbook } = state;
	const lights = cfg.panel.lights && claude ? m.lights.filter((l) => l.on) : [];
	const target = m.header.target;
	const top = claude ? claudeBar(m, p, state, a) : null;
	const head = network ? networkBar(network.checked, p, a) : dates ? datesBar(dates.view.today, p, a) : top?.el ?? plainBar(state.page, p, a);
	const lines = new Lines({
		scrolls: state.fills,
		pad: SIZE.pad
	});
	if (network) renderNetwork(lines, network.info, inner, p, network.actions);
	else if (dates) renderDates(lines, dates.view, inner, p, dates.actions);
	else if (logbook) renderLogbook(lines, logbook.model, logbook.ask, inner, p, logbook.actions);
	else if (claude) claudePage(lines, m, cfg, warnings, inner, p, state, a);
	else renderCo2(lines, m.co2, inner, p, (pane) => a.focusAgent(pane));
	return pageBox("cockpit-panel", state.fills, p).relative().when(!state.fills, (el) => el.max_h(state.maxHeight)).when(state.dropdown !== null, (el) => el.min_h(Math.min(DROPDOWN_ROOM, state.maxHeight))).child(head).child(lines.into(v_flex().id(`panel-body-${state.page}`).when(!state.fills, (el) => el.flex_initial().overflow_hidden()).when(state.fills, (el) => el.flex_1().overflow_y_scrollbar()).min_h(0))).when(lights.length > 0, (el) => el.child(lightsFooter(lights, p, a))).child(pageMenu(state.page, state.updateWaiting, p, (page, cx) => a.go(page, cx))).when(state.note !== null, (el) => el.child(noteToast(state.note ?? {
		text: "",
		error: false
	}, p))).when(top !== null && state.dropdown !== null && target !== null, (el) => el.on_mouse_down_out((_e, cx) => a.toggleDropdown(null, cx)).child(catches(div$1().id("dropdown-backdrop").absolute().top(0).left(0).size_full(), (cx) => a.toggleDropdown(null, cx))).child(headerDropdown(state.dropdown ?? "model", target ?? NO_TARGET, m.header.models, top?.spots ?? {
		model: 0,
		effort: 0
	}, width, p, a)));
}
const NO_TARGET = {
	terminal: "",
	name: "",
	status: "idle",
	effort: null
};

// src/core/fit.ts
function totalWidth(items, o) {
	return items.reduce((w, i) => w + i.width, 0) + o.gap * Math.max(0, items.length - 1) + o.padding * 2;
}
/**
* The items that fit in `available`, dropping the highest priority numbers
* first; at least one stays. One with a `minWidth` shrinks to it before it's
* dropped (`overflow` then says by how much the shown items are too wide).
* Then the dropped ones come back, most important first, if they fit after
* all: dropping a wide item (the dates dot) can leave room for a narrower one
* dropped before it (the 7-day gauge).
*/
function fitByPriority(items, available, o) {
	if (available <= 0) return [...items];
	let shown = [...items];
	const order = items.toSorted((a, b) => b.priority - a.priority);
	const shrunk = /* @__PURE__ */ new Set();
	const least = (list) => totalWidth(list.map((i) => shrunk.has(i) ? {
		...i,
		width: i.minWidth ?? i.width
	} : i), o);
	const dropped = [];
	while (shown.length > 1 && least(shown) > available) {
		const next = order[0];
		if (next === void 0) break;
		if (next.minWidth !== void 0 && next.minWidth < next.width && !shrunk.has(next)) {
			shrunk.add(next);
			continue;
		}
		order.shift();
		dropped.unshift(next);
		shown = shown.filter((i) => i !== next);
	}
	for (const back of dropped) {
		const tried = items.filter((i) => i === back || shown.includes(i));
		if (least(tried) <= available) shown = tried;
	}
	return shown;
}
/** How much wider than `available` the items are: what one that shrinks has to give. */
function overflow(items, available, o) {
	return available <= 0 ? 0 : Math.max(0, totalWidth(items, o) - available);
}
/** All but the extras; those too when there's nothing else. */
function withoutExtras(items) {
	const rest = items.filter((i) => i.extra !== true);
	return rest.length > 0 ? rest : [...items];
}
/**
* Tries the full layout, then the one without its extras, then the compact one
* (no reset times either), then drops items.
*/
function fitStrip(full, compact, available, o) {
	if (available <= 0 || totalWidth(full, o) <= available) return [...full];
	for (const list of [withoutExtras(full), withoutExtras(compact)]) if (totalWidth(list, o) <= available) return list;
	return fitByPriority(withoutExtras(compact), available, o);
}
/** About how wide a row of choices is in Settings: labels at 11.5px, padding and gaps. */
function choicesWidth(labels) {
	return labels.reduce((w, l) => w + l.length * 6.4 + 20, 4);
}
/** Beside the choices, a hint that's longer than this wraps. */
const HINT_WIDTH = 240;
/**
* Whether a row of choices goes under its label in Settings: beside it, the
* label would get less room than it needs, or a hint would wrap into a column
* of short lines.
*/
function stackChoices(label, hint, labels, available) {
	return available - choicesWidth(labels) - 12 < Math.max(label.length * 7, Math.min(HINT_WIDTH, (hint ?? "").length * 6));
}
/**
* fitStrip, minding warnings that repeat a gauge: fit without them first, so
* they take no room while their gauge shows; only if a gauge has to go does
* its warning come back in its place.
*/
function fitWithRepeats(full, compact, available, o) {
	const plain = (list) => list.filter((i) => i.repeats === void 0);
	const first = fitStrip(plain(full), plain(compact), available, o);
	const shown = new Set(first.map((i) => i.key));
	if (!full.some((i) => i.repeats !== void 0 && !shown.has(i.repeats))) return first;
	const second = fitStrip(full, compact, available, o);
	const keys = new Set(second.map((i) => i.key));
	return second.filter((i) => i.repeats === void 0 || !keys.has(i.repeats));
}

// src/ui/bar.ts
const HIDES = "A right click on something in the bar hides it.";
/** About as wide as everything in it together. */
const FULL = 860;
const LINE = 18;
const GAP$1 = 10;
/** As tall as the picture ever gets, so that nothing under it moves with a click on a switch. */
function pictureHeight(bar, room) {
	const lines = Math.ceil(Math.min(bar, FULL) / room + .3);
	return lines * LINE + (lines - 1) * GAP$1 + 2 * SPACE.md + 2;
}
function barCard(info, inner, p, pick) {
	const names = info.shown.left.flatMap((path) => fieldFor(path)?.label ?? []);
	const left = names.length > 0 ? `No room in the bar for: ${names.join(", ")}.` : null;
	return v_flex().id("bar-card").gap(SPACE.md).child(v_flex().id("bar-picture").min_h(pictureHeight(info.width, inner - 2 * SPACE.lg - 2)).justify_center().px(SPACE.lg).py(SPACE.md).rounded(RADIUS.md).border_1().border_color(p.border).bg(p.chrome).text_size(TEXT.strip).text_color(p.muted).child(h_flex().flex_wrap().gap(GAP$1).items_center().children(info.shown.items))).child(h_flex().gap(SPACE.md).items_center().child(div$1().flex_1().min_w(0).text_size(TEXT.body).text_color(p.foreground).child("How much")).child(segmented("bar-size", "How much the status bar shows", [...BAR_SIZES, ...info.own ? [{
		value: "own",
		label: "My own"
	}] : []], info.picked, p, (value, cx) => {
		pick(BAR_SIZES.find((s) => s.value === value)?.value ?? "own", cx);
	}))).child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(left ?? HIDES).child(aloud("bar", "paragraph", told(HIDES, left))));
}

// src/ui/settings.ts
function label(f, p) {
	return v_flex().flex_1().min_w(0).gap(2).child(div$1().text_size(TEXT.body).text_color(p.foreground).child(f.label)).when(f.hint !== void 0, (el) => el.child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(f.hint ?? "")));
}
/** What a tile's picture shows: a speed that's fine, and the limit further on. */
const SAMPLE = {
	fraction: .62,
	limitFraction: .82,
	energy: .62
};
const TILES_A_ROW = 4;
const TILE_HEIGHT = 32;
/** The line around something to pick: stronger around the picked one. */
function ring(picked, p) {
	return div$1().absolute().inset_0().rounded(RADIUS.md).when(picked, (el) => el.border_2().border_color(p.accent)).when(!picked, (el) => el.border_1().border_color(p.border));
}
/** A look of the speed bar: a small picture of it, its name under it, and a ring around the picked one. */
/** How wide a tile is on a page this wide inside its padding. */
const tileWidth = (inner) => Math.floor((inner - SPACE.md * 3) / TILES_A_ROW);
/** What a look is like; null for the plain bar. Only the picked one moves. */
function tilePicture(id, moves, width, p, keep) {
	const at = {
		id: `style-${id}-scene`,
		width,
		height: TILE_HEIGHT,
		behind: p.popover,
		p
	};
	return scene(id, {
		...SAMPLE,
		...at,
		state: sampleState(moves)
	}, keep);
}
/** The parts of Settings, without the rest of it: for `Kept.ahead`. */
function settingsParts(cfg, width, p, keep) {
	const tile = tileWidth(width - SIZE.pad * 2);
	for (const { id } of SPEED_STYLES) tilePicture(id, id === cfg.speed.style && cfg.animation !== "off", tile, p, keep);
}
function styleTile(look, picked, moves, width, p, keep, onPick) {
	const id = `style-${look.id}`;
	const picture = tilePicture(look.id, picked && moves, width, p, keep) ?? h_flex().size_full().rounded(RADIUS.md).bg(p.hover).items_center().justify_center().child(tape({
		id: `${id}-tape`,
		fraction: SAMPLE.fraction,
		width: width - SPACE.md * 2,
		height: SIZE.tape - 2,
		level: "ok",
		p
	}));
	return control(id, v_flex().w(width).gap(SPACE.xs).items_center().tooltip(hoverText(look.about)).text_size(TEXT.meta).text_color(picked ? p.foreground : p.muted).when(picked, (el) => el.font_medium()).hover((s) => s.text_color(p.foreground)).child(div$1().relative().w(width).h(TILE_HEIGHT).child(picture).child(ring(picked, p))).child(look.name), {
		name: `Speed bar: ${told(look.name, look.about)}`,
		picked,
		group: "styles",
		across: TILES_A_ROW
	}, onPick);
}
/** Another look every day: a row under the looks, as wide as one of theirs. */
function surpriseRow(today, picked, width, p, onPick) {
	const { id, name, about } = SURPRISE;
	const note = picked ? `today it's ${styleInfo(today).name}` : "another look every day";
	return control(`style-${id}`, h_flex().w(width).h(TILE_HEIGHT).gap(SPACE.md).items_center().justify_center().rounded(RADIUS.md).bg(p.hover).tooltip(hoverText(about)).text_size(TEXT.meta).text_color(picked ? p.foreground : p.muted).hover((s) => s.text_color(p.foreground)).child(icon("question", SIZE.icon, picked ? p.accent : p.muted)).child(h_flex().gap(SPACE.xs).child(div$1().when(picked, (el) => el.font_medium()).child(name)).child(div$1().text_color(p.dim).child(`· ${note}`))).child(ring(picked, p)), {
		name: `Speed bar: ${told(listed(name, note), about)}`,
		picked,
		group: "styles",
		across: TILES_A_ROW
	}, onPick);
}
/** The calendars: a small button each, since a row for each would be a very long page. */
function calendarButtons(paths, cfg, p, a) {
	const on = (path) => getAt(cfg, path) === true;
	const picked = paths.filter(on).length;
	const sum = `${picked === 0 ? "None" : picked} picked.`;
	return v_flex().id("calendars").py(SPACE.sm).gap(SPACE.md).child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(`${sum} Hover one to see what's in it.`).child(aloud("calendars", "paragraph", sum))).child(h_flex().flex_wrap().gap(SPACE.sm).children(paths.flatMap((path) => {
		const f = fieldFor(path);
		return f ? [calendarButton(f, on(path), p, (cx) => a.set(cx, path, !on(path)))] : [];
	})));
}
/** One of them: tinted, with a line in the accent around it, while its calendar shows. */
function calendarButton(f, on, p, onPick) {
	return control(`set-${f.path}`, div$1().flex_none().px(SPACE.md + 2).py(SPACE.xs - 1).rounded(RADIUS.md).border_1().border_color(on ? p.accent : p.border).bg(on ? alpha(p.accent, "26") : p.raised).text_size(TEXT.meta + .5).text_color(on ? p.foreground : p.muted).whitespace_nowrap().tooltip(hoverText(f.help)).hover((s) => s.text_color(p.foreground)).child(f.label), {
		name: `${f.label} calendar: ${f.help}`,
		ticked: on,
		group: "calendars"
	}, onPick);
}
function fieldRow(f, info, inner, p, a) {
	const cfg = info.config;
	const value = getAt(cfg, f.path);
	const row = h_flex().id(`row-${f.path}`).min_h(36).py(SPACE.sm).gap(SPACE.lg).items_center().tooltip(hoverText(f.help)).child(label(f, p));
	if (f.control.kind === "switch") return row.child(toggle(`set-${f.path}`, `${f.label}: ${f.hint ?? f.help}`, value === true, p, (cx) => a.set(cx, f.path, value !== true)));
	if (f.control.kind === "choice") {
		const choices = segmented(`set-${f.path}`, f.label, f.control.choices, value, p, (v, cx) => a.set(cx, f.path, v));
		const labels = f.control.choices.map((c) => c.label);
		const hint = f.hint === void 0 ? [] : [aloud(f.path, "paragraph", `${f.label}: ${f.hint}`)];
		if (stackChoices(f.label, f.hint, labels, inner)) return v_flex().id(`row-${f.path}`).py(SPACE.sm).gap(SPACE.md).tooltip(hoverText(f.help)).children(hint).child(label(f, p)).child(h_flex().child(choices));
		return row.children(hint).child(choices);
	}
	if (f.control.kind === "styles") {
		const moves = cfg.animation !== "off";
		const width = tileWidth(inner);
		const whole = TILES_A_ROW * width + SPACE.md * 3;
		return v_flex().id(`row-${f.path}`).py(SPACE.sm).gap(SPACE.md).child(h_flex().id(`about-${f.path}`).tooltip(hoverText(f.help)).child(label(f, p))).child(h_flex().flex_wrap().gap(SPACE.md).children(SPEED_STYLES.map((look) => styleTile(look, look.id === value, moves, width, p, info.keep, (cx) => a.set(cx, f.path, look.id))))).child(surpriseRow(info.surprise, value === SURPRISE.id, whole, p, (cx) => a.set(cx, f.path, SURPRISE.id)));
	}
	return null;
}
function claudeCard(info, p, a) {
	const { connect: c, connected, ownLine } = info;
	const status = connected === true ? "Claude Code is connected" : connected === false ? "Claude Code isn't connected" : "Looking for Claude Code…";
	const explain = connected === true ? "Its status line goes through cockpit-tap, a small script that saves your limits and your agents' numbers for Cockpit and then prints exactly what yours prints." : `Claude Code tells your limits only to its status line. ${CONNECT_WHY}`;
	const leaving = c.shown && c.pending?.action === "disconnect";
	return v_flex().id("claude-card").gap(SPACE.md).p(SPACE.lg).rounded(RADIUS.lg).bg(p.raised).child(h_flex().min_h(SIZE.button).gap(SPACE.md).items_center().child(div$1().size(8).flex_none().rounded(4).bg(connected === true ? p.ok : p.dim)).child(div$1().flex_1().min_w(0).text_size(TEXT.body).font_medium().child(status).child(aloud("claude", "paragraph", told(status, explain)))).when(connected === true && !leaving && !c.busy, (el) => el.child(button("disconnect", "Disconnect…", "quiet", p, (cx) => a.prepare(cx, "disconnect"), "Disconnect Claude Code. Shows the change first")))).child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(explain)).when(connected === false, (el) => el.children(connectParts(c, ownLine, true, p.popover, p, a))).when(leaving, (el) => el.child(changeBox(c, ownLine, p.popover, p)).child(h_flex().gap(SPACE.md).justify_end().child(button("cancel", "Cancel", "quiet", p, (cx) => a.cancel(cx), "Cancel this change")).child(button("apply", "Disconnect", "danger", p, (cx) => a.apply(cx), "Disconnect Claude Code now")))).when(c.message !== null && (connected !== false || !c.error), (el) => el.child(connectMessage(c, p)));
}
function statusBarCard(s, p, a) {
	const status = s.placed ? "Cockpit is in your status bar" : "Cockpit isn't in your status bar";
	const explain = s.placed ? `In the layout "${s.layout}". Remove puts its status bar back as it was; the panel still opens from the palette.` : "At its right end, next to Herdr's own status. On one of Herdr's own layouts, Cockpit goes into a copy of it.";
	return v_flex().id("status-bar-card").gap(SPACE.md).p(SPACE.lg).rounded(RADIUS.lg).bg(p.raised).child(h_flex().min_h(SIZE.button).gap(SPACE.md).items_center().child(div$1().size(8).flex_none().rounded(4).bg(s.placed ? p.ok : p.dim)).child(div$1().flex_1().min_w(0).text_size(TEXT.body).font_medium().child(status).child(aloud("strip", "paragraph", told(status, explain)))).child(s.placed ? button("remove-strip", "Remove", "quiet", p, (cx) => a.removeFromStatusBar(cx), "Remove Cockpit from the status bar") : button("add-strip", s.busy ? "Adding…" : "Add to status bar", "solid", p, (cx) => {
		if (!s.busy) a.addToStatusBar(cx);
	}, s.busy ? "Adding Cockpit to the status bar" : "Add Cockpit to the status bar"))).child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(explain)).when(s.note !== null, (el) => el.child(div$1().text_size(TEXT.meta).text_color(s.note?.ok ? p.ok : p.crit).whitespace_normal().child(s.note?.text ?? "").child(aloud("strip-note", "paragraph", s.note?.text ?? ""))));
}
/** What the update card says, and its dot, for the updater's state. */
function updateWords(u, cfg) {
	const title = u.version ? `Cockpit ${u.version}` : "Cockpit";
	const now = Date.now() / 1e3;
	const checked = u.checkedAt ? ` · checked ${formatMoment(u.checkedAt / 1e3, now, cfg.display.clock)}` : "";
	const latest = u.latest;
	if (u.dev) return {
		title,
		line: latest ? `${latest.version} is out. This copy is linked for development, so it doesn't update itself.` : `This copy is linked for development, so it doesn't update itself${checked}.`,
		level: latest ? "warn" : "idle"
	};
	switch (u.status) {
		case "starting": return {
			title,
			line: "Looking at this copy…",
			level: "idle"
		};
		case "checking": return {
			title,
			line: "Asking GitHub for a newer version…",
			level: "idle"
		};
		case "none": return {
			title,
			line: `No releases yet${checked}.`,
			level: "idle"
		};
		case "available": return {
			title,
			line: `${latest?.version ?? "A newer version"} is out${latest?.summary ? `: ${latest.summary}` : "."}`,
			level: "warn"
		};
		case "installing": return {
			title,
			line: `Installing ${latest?.version ?? "the new version"}…`,
			level: "idle"
		};
		case "updated": return {
			title,
			line: u.updatedFrom ? `Updated from ${u.updatedFrom}${checked}.` : `Up to date${checked}.`,
			level: "ok"
		};
		case "failed": return {
			title,
			line: `Couldn't update to ${u.failedVersion ?? "the new version"}: ${u.error ?? "it failed"}.`,
			level: "crit"
		};
		case "unreachable": return {
			title,
			line: "Couldn't reach GitHub; it tries again in an hour.",
			level: "idle"
		};
		default: return {
			title,
			line: `Up to date${checked}.`,
			level: "ok"
		};
	}
}
function updateCard(u, cfg, p, a) {
	const words = updateWords(u, cfg);
	const busy = u.status === "checking" || u.status === "installing" || u.status === "starting";
	const install = !u.dev && (u.status === "available" || u.status === "failed");
	const notes = u.notesUrl !== null || u.latest !== null;
	const dot = words.level === "ok" ? p.ok : words.level === "warn" ? p.warn : words.level === "crit" ? p.crit : p.dim;
	return v_flex().id("update-card").gap(SPACE.md).p(SPACE.lg).rounded(RADIUS.lg).bg(p.raised).child(h_flex().min_h(SIZE.button).gap(SPACE.md).items_center().child(div$1().size(8).flex_none().rounded(4).bg(dot)).child(div$1().flex_1().min_w(0).text_size(TEXT.body).font_medium().child(words.title).child(aloud("update", "paragraph", told(words.title, words.line)))).when(notes && !busy, (el) => el.child(button("whats-new", "What's new", "quiet", p, (cx) => a.whatsNew(cx), "What's new: opens the release notes in your browser"))).when(!busy, (el) => el.child(install ? button("update-now", u.status === "failed" ? "Try again" : "Update now", "solid", p, (cx) => a.checkUpdates(cx, true), u.status === "failed" ? "Try the update again" : "Update Cockpit now") : button("check-updates", "Check now", "quiet", p, (cx) => a.checkUpdates(cx, false), "Check for updates now")))).child(div$1().text_size(TEXT.meta).text_color(words.level === "crit" ? p.crit : p.muted).whitespace_normal().child(words.line));
}
/** Settings → Dates: where your own dates go, and what's wrong with them. */
function ownDatesCard(o, p, a) {
	const count = o.count === 0 ? "No dates in it that work yet." : o.count === 1 ? "One date in it." : `${o.count} dates in it.`;
	const about = "Birthdays and other days of your own go in dates.json, next to config.json, and show as a lane called Mine. They stay on this computer, and edits apply at once.";
	const note = (id, text) => div$1().id(id).text_size(TEXT.meta).text_color(p.warn).whitespace_normal().child(text).child(aloud(id, "list_item", text));
	return v_flex().id("own-dates").gap(SPACE.md).child(sectionTitle("Your own dates", p)).child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(about).child(aloud("own-dates", "paragraph", told(about, o.exists && `${count} ${o.file}`)))).when(o.exists, (el) => el.child(mono(o.file, TEXT.meta, p.dim).truncate().tooltip(o.file)).child(h_flex().gap(SPACE.md).items_center().child(div$1().flex_1().min_w(0).text_size(TEXT.meta).text_color(p.muted).child(count)).child(button("copy-dates-path", o.copied ? "Copied" : "Copy path", "quiet", p, (cx) => a.copyDatesPath(cx), o.copied ? "Copied" : "Copy the path of dates.json")))).when(!o.exists, (el) => el.child(h_flex().child(button("create-dates", "Create dates.json", "quiet", p, (cx) => a.createDates(cx))))).when(o.problems.length > 0, (el) => el.child(v_flex().id("own-dates-problems").gap(SPACE.xs).child(div$1().text_size(TEXT.section).font_medium().text_color(p.warn).child("Problems in dates.json").child(aloud("title", "heading", "Problems in dates.json"))).children(o.problems.map((w, i) => note(`own-dates-problem-${i}`, w)))));
}
/** What's wrong in config.json: on the list, where the line about it on Claude's page leads, and on General. */
function problems(warnings, p) {
	return v_flex().id("warnings").gap(SPACE.xs).child(div$1().text_size(TEXT.section).font_medium().text_color(p.warn).child("Problems in config.json").child(aloud("title", "heading", "Problems in config.json"))).children(warnings.map((w, i) => div$1().id(`warning-${i}`).text_size(TEXT.meta).text_color(p.warn).whitespace_normal().child(w).child(aloud(`warning-${i}`, "list_item", w))));
}
/** General's foot: where the file is, what only it has, and Reset. */
function fileNote(info, p, a) {
	const about = "A few settings are only in config.json: Claude Code's folder, and how Cockpit learns the speed limit. Edits there apply at once. Reset keeps the old file as config.old.json.";
	return v_flex().id("file-note").gap(SPACE.md).pt(SPACE.md).border_t(1).border_color(p.border).child(div$1().text_size(TEXT.meta).text_color(p.muted).whitespace_normal().child(about).child(aloud("file", "paragraph", told(about, info.configFile)))).child(mono(info.configFile, TEXT.meta, p.dim).truncate().tooltip(info.configFile)).child(h_flex().child(button("reset", "Reset to defaults", "quiet", p, (cx) => a.reset(cx), "Reset all settings to their defaults")));
}
/** Settings' first page: its groups, each with a line on what's in it. */
function groupList(lines, info, p, a) {
	const reach = SIZE.pad;
	for (const [i, g] of SETTINGS_GROUPS.entries()) {
		const dot = g.id === "general" && info.updateWaiting;
		lines.add(control(`group-${g.id}`, h_flex().px(SIZE.pad).py(SPACE.md).gap(SPACE.md).items_center().when(i > 0, (el) => el.border_t(1).border_color(p.border)).hover((s) => s.bg(p.hover)).when(dot, (el) => el.tooltip(hoverText(UPDATE_WAITS))).child(v_flex().flex_1().min_w(0).gap(2).child(div$1().text_size(TEXT.body).font_medium().child(g.label)).child(div$1().text_size(TEXT.meta).text_color(p.muted).child(g.about))).when(dot, (el) => el.child(updateDot(p))).child(icon("forward", SIZE.icon, p.dim)), told(listed(g.label, g.about), dot && "A Cockpit update is waiting"), (cx) => a.go(`settings/${g.id}`, cx)), 0, reach);
	}
	if (info.warnings.length > 0) lines.add(div$1().px(SIZE.pad).py(SIZE.pad).border_t(1).border_color(p.border).child(problems(info.warnings, p)), 0, reach);
}
/** One group: its settings by where they show, with the cards that belong there. */
function groupPage(lines, group, info, inner, p, a) {
	const general = group.id === "general";
	if (info.bar !== null) lines.add(barCard(info.bar, inner, p, (size, cx) => a.setBar(cx, size)));
	if (general) {
		lines.add(claudeCard(info, p, a));
		lines.add(statusBarCard(info.placement, p, a));
	}
	for (const part of group.parts) {
		const rows = part.title === "Calendars" ? [() => calendarButtons(part.settings, info.config, p, a)] : part.settings.map((path) => () => {
			const field = fieldFor(path);
			return field ? fieldRow(field, info, inner, p, a) : null;
		});
		if (part.title === "Updates") rows.unshift(() => div$1().pt(SPACE.xs).pb(SPACE.sm).child(updateCard(info.update, info.config, p, a)));
		let title = sectionTitle(part.title, p);
		for (const row of rows) {
			const el = row();
			if (el === null) continue;
			if (title === null) lines.add(el, 0);
			else lines.add(v_flex().child(title).child(el));
			title = null;
		}
	}
	if (group.id === "dates") lines.add(ownDatesCard(info.ownDates, p, a));
	if (!general) return;
	if (info.warnings.length > 0) lines.add(problems(info.warnings, p));
	lines.add(fileNote(info, p, a));
}
/** Settings: the list of its groups, or one of them with an arrow back to the list. */
function renderSettings(info, p, a, size) {
	const { fills, height } = size;
	const scrollable = fills || height !== null;
	const group = SETTINGS_GROUPS.find((g) => g.id === info.group);
	const title = group ? h_flex().gap(SPACE.xs).items_center().ml(-SPACE.sm).child(iconButton("back", "back", "All settings", p, (cx) => a.go("settings", cx), {
		name: "All settings",
		back: true
	})).child(pageTitle(group.label)) : pageTitle(PAGE_NAMES.settings);
	const top = topBar("settings-header", title, [div$1().flex_1()], a.close, p);
	const id = `settings-body-${group?.id ?? "groups"}`;
	const lines = new Lines({
		scrolls: scrollable,
		pad: group ? SIZE.pad : 0,
		sized: {
			id,
			told: size.measured
		}
	});
	if (group) groupPage(lines, group, info, size.width - SIZE.pad * 2, p, a);
	else groupList(lines, info, p, a);
	return pageBox("cockpit-settings", fills, p).when(!scrollable, (el) => el.max_h(size.room)).when(!fills && height !== null, (el) => el.h(height ?? size.room)).child(top).child(scrollable ? v_flex().relative().min_h(0).flex_1().child(lines.into(v_flex().id(id).size_full().overflow_y_scroll())).when(size.scrolls, (el) => el.child(Scrollbar.vertical(id).mode("always").absolute().inset_0())) : lines.into(v_flex().min_h(0).flex_initial().overflow_hidden())).child(pageMenu("settings", info.updateWaiting, p, (page, cx) => a.go(page, cx)));
}

// src/ui/strip.ts
const idOf = (key, a) => `${a ? "strip" : "picture"}-${key}`;
/** The end of a tooltip, where a click does something. */
const clickTo = (what, a) => a ? ` Click ${what}.` : "";
/** What's drawn for an item, with its name, what a click on it does, and a right click, which hides it. */
function touch(key, el, said, setting, a, onClick) {
	const id = idOf(key, a);
	if (a === null) return el.id(id);
	const aside = (cx) => {
		if (setting !== null) a.hide(setting, cx);
	};
	if (onClick) return control(id, el.hover((st) => st.opacity(.8)), {
		name: said,
		aside
	}, (cx) => onClick(a, cx));
	return el.id(id).child(aloud(id, "paragraph", said)).on_mouse_down("right", (_e, cx) => {
		cx.stop_propagation();
		aside(cx);
	});
}
const GAP = 14;
const PAD = 12;
const INNER = 6;
const PRIORITY = {
	speed: 0,
	fiveHour: 1,
	connect: 1,
	light: 2,
	context: 3,
	dates: 3.5,
	sevenDay: 4,
	co2: 5
};
/** About how wide text is at the strip's size: Geist Mono is 0.6em a glyph, Geist about 0.56em. */
function textWidth(text, isMono = false) {
	return Math.ceil(text.length * TEXT.strip * (isMono ? .6 : .56));
}
/**
* The calendars' dot: today's dates bright, tomorrow's dim. In a full strip it
* gives one name and the rest ("Juldagen +2 today"); squeezed into less, the
* name alone, cut short if need be.
*/
function dotItem(dot, full, p, a) {
	const color = dot.today ? p.accent : p.dim;
	const draw = (text, width) => {
		let el = h_flex().flex_none().gap(5).items_center().text_color(color).tooltip(hoverText(dot.tip)).child(div$1().flex_none().size(6).rounded(3).bg(color)).child(text);
		if (width !== null) el = el.w(width);
		return touch("dates", el, dot.tip, setting, a, (on, cx) => on.open("dates", cx));
	};
	const key = "light-dates";
	const setting = "dates.dot";
	const priority = PRIORITY.dates;
	if (full) return {
		key,
		setting,
		priority,
		width: 11 + textWidth(dot.word),
		el: draw(div$1().child(dot.word), null)
	};
	const { name, rest } = dot.short;
	const least = 11 + textWidth(name.length > 7 ? `${name.slice(0, 6)}…` : name);
	return {
		key,
		setting,
		priority,
		width: 11 + textWidth(`${name} ${rest}`),
		minWidth: least,
		el: draw(div$1().child(`${name} ${rest}`), null),
		shrink: (w) => draw(div$1().min_w(0).truncate().child(name), Math.min(w, 11 + textWidth(name)))
	};
}
/** Dim when all is well, the level's color otherwise. */
function quietColor(p, level) {
	return level === "ok" || level === "idle" ? p.dim : levelColor(p, level);
}
function fuelItem(f, p, cfg, withReset, a) {
	const color = levelColor(p, f.level);
	const pct = formatPercent(f.shownPct);
	const glide = cfg.strip.glide && !f.usedUp ? f.glide : null;
	const ends = cfg.strip.range ? f.ends : null;
	const back = f.usedUp && ends !== null;
	const reset = withReset && f.resetShort !== null && !back ? `↻${f.resetShort}` : null;
	const tip = limitSaid(f);
	const setting = `strip.${f.id}`;
	const gauge = h_flex().flex_none().gap(INNER).items_center().tooltip(hoverText(tip)).child(div$1().child(f.short)).child(bar(`${idOf(f.id, a)}-bar`, 34, 4, f.fraction, color, p)).child(h_flex().gap(4).items_center().child(mono(pct, TEXT.strip, f.level === "ok" ? p.foreground : color)).when(glide !== null, (el) => el.child(div$1().text_size(TEXT.strip - 2).text_color(glide?.mark === "on" ? p.ok : quietColor(p, glide?.level ?? "idle")).child(glide?.symbol ?? "")))).when(ends !== null, (el) => el.child(mono(ends?.text ?? "", TEXT.strip, ends?.level === "idle" ? p.foreground : levelColor(p, ends?.level ?? "ok")))).when(reset !== null, (el) => el.child(div$1().text_color(p.dim).child(reset ?? "")));
	return {
		key: f.id,
		setting,
		resets: reset !== null,
		priority: f.id === "fiveHour" ? PRIORITY.fiveHour : PRIORITY.sevenDay,
		width: textWidth(f.short) + INNER + 34 + INNER + textWidth(pct, true) + (glide ? 4 + textWidth("▲") : 0) + (ends ? INNER + textWidth(ends.text, true) : 0) + (reset ? INNER + textWidth(reset) : 0),
		el: touch(f.id, gauge, tip, setting, a)
	};
}
/** The gauge that says what a light says, if it shows. */
function repeats(l, m, cfg) {
	const s = cfg.strip;
	if (l.id === "context") return { repeats: "context" };
	const gauge = [s.fiveHour ? m.fiveHour : null, s.sevenDay ? m.sevenDay : null].find((f) => l.id === "pace" ? runsOut(f) : l.id === "hold" && f?.ends?.text === l.word);
	return gauge && s.range ? { repeats: gauge.id } : {};
}
function items(m, cfg, p, withResets, a, net, dot) {
	const out = [];
	const s = cfg.strip;
	if (s.speed) {
		const t = m.tape;
		const tip = speedSaid(t);
		const color = t.level === "crit" ? p.crit : t.level === "warn" ? p.warn : p.foreground;
		const gauge = tape({
			id: idOf("tape", a),
			width: 46,
			height: 5,
			fraction: t.fraction,
			level: t.level,
			p
		});
		const setting = "strip.speed";
		const drawn = h_flex().flex_none().gap(INNER).items_center().tooltip(hoverText(tip)).child(icon("gauge", 13, p.muted)).child(t.limitFraction === null ? gauge : gauge.child(limitArrow(idOf("limit", a), 46, t.limitFraction, SIZE.limitArrowSmall, 6, p))).child(h_flex().items_center().child(mono(t.label, TEXT.strip, color)).child(div$1().child(t.shortUnit)));
		out.push({
			key: "speed",
			setting,
			priority: PRIORITY.speed,
			width: 71 + textWidth(t.label, true) + textWidth(t.shortUnit),
			el: touch("speed", drawn, tip, setting, a)
		});
	}
	if (s.fiveHour && m.fiveHour) out.push(fuelItem(m.fiveHour, p, cfg, withResets && s.resetTimes, a));
	if (s.fiveHour && m.spent) {
		const { today, outlook } = m.spent;
		const tip = outlookSaid(outlook);
		const setting = "strip.fiveHour";
		const drawn = h_flex().flex_none().gap(5).items_center().tooltip(hoverText(tip)).child(mono(today, TEXT.strip, p.foreground)).child(div$1().child("today"));
		out.push({
			key: "fiveHour",
			setting,
			priority: PRIORITY.fiveHour,
			width: textWidth(today, true) + 5 + textWidth("today"),
			el: touch("spent", drawn, tip, setting, a)
		});
	}
	if ((s.fiveHour || s.sevenDay) && !m.fiveHour && !m.sevenDay && m.connected === false) out.push({
		key: "connect",
		setting: null,
		priority: PRIORITY.connect,
		width: 17 + textWidth("connect Claude"),
		el: touch("connect", h_flex().flex_none().gap(5).items_center().text_color(p.accent).tooltip("See your 5-hour and 7-day limits: connect Claude Code's status line").child(icon("plug", 12, p.accent)).child("connect Claude"), "Connect Claude Code, to see your limits", null, a, (on, cx) => on.open(cfg.panel.setup ? "claude" : "settings/general", cx))
	});
	if (s.sevenDay && m.sevenDay) out.push(fuelItem(m.sevenDay, p, cfg, withResets && s.resetTimes, a));
	if (s.context && m.context) {
		const c = m.context;
		const pct = formatPercent(c.pct);
		const tip = `Context${c.of ? ` of ${c.of}` : ""}: ${pct} full`;
		const setting = "strip.context";
		const drawn = h_flex().flex_none().gap(5).items_center().tooltip(tip).child(div$1().child("ctx")).child(mono(pct, TEXT.strip, c.level === "ok" ? p.foreground : levelColor(p, c.level)));
		out.push({
			key: "context",
			setting,
			priority: PRIORITY.context,
			width: textWidth("ctx") + 5 + textWidth(pct, true),
			el: touch("context", drawn, tip, setting, a)
		});
	}
	const co2 = cfg.co2.strip ? m.co2.view : null;
	if (co2) {
		const setting = "co2.strip";
		out.push({
			key: "co2",
			setting,
			priority: PRIORITY.co2,
			extra: true,
			width: textWidth("CO₂") + 5 + textWidth(co2.today, true),
			el: touch("co2", h_flex().flex_none().gap(5).items_center().tooltip(hoverText(`An estimate: ${co2.todayTip}${clickTo("for the CO₂ page", a)}`)).child(div$1().child("CO₂")).child(h_flex().gap(3).children(co2.today.split(" ").map((t) => mono(t, TEXT.strip, p.foreground)))), `CO₂ today: ${co2.today}. Opens the CO₂ page`, setting, a, (on, cx) => on.open("co2", cx))
		});
	}
	if (m.spare) {
		const word = m.spare.label;
		const setting = "fuel.spare";
		const drawn = h_flex().flex_none().gap(5).items_center().tooltip(hoverText(m.spare.detail)).child(div$1().size(6).rounded(3).bg(p.ok)).child(div$1().text_color(p.ok).child(word));
		out.push({
			key: "light-spare",
			setting,
			priority: PRIORITY.light,
			width: 11 + textWidth(word),
			el: touch("spare", drawn, m.spare.detail, setting, a)
		});
	}
	if (net) {
		const color = levelColor(p, net.level);
		const { word } = net;
		const setting = "net.light";
		out.push({
			key: "light-net",
			setting,
			priority: PRIORITY.light,
			width: 11 + textWidth(word),
			el: touch("light-net", h_flex().flex_none().gap(5).items_center().tooltip(hoverText(`${net.detail}${clickTo("for the Network page", a)}`)).child(div$1().size(6).rounded(3).bg(color)).child(div$1().text_color(color).child(word)), `Network: ${net.detail} Opens the Network page`, setting, a, (on, cx) => on.open("network", cx))
		});
	}
	if (dot) out.push(dotItem(dot, withResets, p, a));
	if (s.lights) for (const l of m.lights.filter((x) => x.on)) {
		const color = levelColor(p, l.level);
		const { word, action } = l;
		const setting = `lights.${l.id}`;
		const then = action ? clickTo(action.kind === "open" ? "to open the page" : "to go there", a) : "";
		const pill = h_flex().flex_none().gap(5).items_center().tooltip(hoverText(`${l.detail}${then}`)).child(div$1().size(6).rounded(3).bg(color)).child(div$1().text_color(color).child(word));
		out.push({
			key: `light-${l.id}`,
			setting,
			priority: PRIORITY.light,
			width: 11 + textWidth(word),
			...repeats(l, m, cfg),
			el: touch(`light-${l.id}`, pill, lightSaid(l), setting, a, action ? (on) => on.act(action) : void 0)
		});
	}
	return out;
}
/** The instruments to show: all of them, the smart one, or none while quiet. */
function pickItems(all, m, cfg) {
	const isLight = (i) => i.key.startsWith("light-") || i.key === "connect";
	if (m.quiet) return all.filter((i) => i.key.startsWith("light-"));
	if (cfg.strip.smart) return all.filter((i) => isLight(i) || i.key === m.smart);
	return all;
}
/** What's in the bar when it's this wide; for a picture of it without what takes the clicks. */
function barItems(m, cfg, p, width, a, net = null, dot = null) {
	const fit = {
		gap: GAP,
		padding: PAD
	};
	const full = pickItems(items(m, cfg, p, true, a, net, dot), m, cfg);
	const compact = pickItems(items(m, cfg, p, false, a, net, dot), m, cfg);
	const shown = fitWithRepeats(full, compact, width, fit);
	const over = overflow(shown, width, fit);
	const has = new Set(shown.map((i) => i.key));
	const noRoom = full.filter((i) => i.repeats === void 0 && !has.has(i.key));
	const noResets = full.some((i) => i.resets && has.has(i.key)) && !shown.some((i) => i.resets);
	return {
		items: [
			...shown.length === 0 || m.quiet ? [icon("gauge", 13, p.muted)] : [],
			...shown.length === 0 && !m.quiet ? [div$1().child("Cockpit")] : [],
			...shown.map((i) => over > 0 && i.shrink ? i.shrink(Math.max(i.minWidth ?? 0, i.width - over)) : i.el)
		],
		left: [...noRoom.flatMap((i) => i.setting === null ? [] : [i.setting]), ...noResets ? ["strip.resetTimes"] : []]
	};
}
function renderStrip(m, cfg, p, width, a, net = null, dot = null) {
	const { items: content } = barItems(m, cfg, p, width, a, net, dot);
	return h_flex().id("cockpit-strip").size_full().justify_end().items_center().overflow_hidden().bg(p.chrome).border_t(1).border_color(p.border).text_size(TEXT.strip).text_color(p.muted).child(h_flex().id("cockpit-instruments").h_full().flex_none().pl(PAD).pr(PAD).gap(GAP).items_center().border_l(1).border_color(p.border).cursor_pointer().hover((st) => st.bg(p.hover)).on_click((_e, cx) => a.open("claude", cx)).child(unseen$1("cockpit", "Open Cockpit", (cx) => a.open("claude", cx))).children(content));
}

// src/ui/kept.ts
/** For a copy that nobody sees: its parts stay empty. */
const unseen = () => div$1();
/** So many times a drawing that was stopped is tried again at once. */
const TRIES = 3;
const ASKS = 5;
/** So many views wait to become parts, and there are never more than that of them in all. */
const STORE = 300;
const MOST = 2e3;
/** A view that's being drawn, or was. */
var Drawing = class {
	/** False while Herdr has stopped it halfway. */
	complete = true;
	tries = 0;
	/** Draws it; `again` asks for another drawing, if this one is stopped. */
	draw(body, again) {
		this.complete = false;
		Promise.resolve().then(() => {
			if (this.complete) this.tries = 0;
			else if (this.tries++ < TRIES) again();
		});
		try {
			return body();
		} finally {
			this.complete = true;
		}
	}
};
/** Herdr's types take `cx.new` for something to call as `new cx(…)`. */
const isMaker = (cx) => "new" in cx && typeof cx.new === "function";
/** How each view draws itself. They only get a copy of their props, so that waits here for them. */
const waiting = /* @__PURE__ */ new Map();
let last = 0;
var Picture = class extends View {
	draw = () => div$1();
	init(props) {
		const n = props?.part ?? 0;
		this.draw = waiting.get(n) ?? this.draw;
		waiting.delete(n);
	}
	render() {
		return this.draw();
	}
};
/** The parts of one copy of the panel. */
var Kept = class {
	cx;
	parts = /* @__PURE__ */ new Map();
	store = [];
	/** The part that's being drawn; null for the panel itself. */
	now = null;
	/** Nothing is drawn: it only goes through the parts, and asks for those that change. */
	asking = false;
	/** The parts on the panel itself. It takes them from one of two sets. */
	inside = [];
	set = 0;
	/** How many ticks ago anything was drawn. */
	idle = 0;
	/** `cx` is the one of `init`. */
	constructor(cx) {
		this.cx = cx;
		this.fill();
	}
	/** The panel is drawn. `again`: for the second time in one drawing, where the same view can't be. */
	start(again = false) {
		this.idle = 0;
		this.asking = false;
		this.now = null;
		this.inside = [];
		if (again) this.set = 1 - this.set;
	}
	keep = (id, on, draw) => {
		const { now } = this;
		const name = now === null ? `${this.set} ${id}` : id;
		const part = this.parts.get(name) ?? (this.asking ? void 0 : this.store.pop());
		if (part === void 0) return this.asking ? div$1() : draw();
		const key = JSON.stringify(on);
		if (part.key !== key) Object.assign(part, {
			key,
			draw
		});
		if (this.asking) {
			if (part.drawn !== key) this.ask(part);
			return div$1();
		}
		this.parts.set(name, part);
		(now === null ? this.inside : now.inside).push(part);
		return part.view;
	};
	/** Asks for the parts that change with the panel's next drawing: `build` makes them as that will. */
	ahead(build) {
		this.now = null;
		this.asking = true;
		build();
		this.asking = false;
	}
	/** Every `TICK_MS`, by the panel's timer: asks for what isn't drawn yet, and makes new views. */
	tick() {
		this.fill();
		this.idle += 1;
		if (this.idle > ASKS) return;
		this.asking = true;
		const look = (parts) => {
			for (const part of parts) {
				if (part.drawn !== part.key) this.ask(part);
				look(part.inside);
			}
		};
		look(this.inside);
		this.asking = false;
	}
	/** Asks for this part, and for those in it that change with that. */
	ask(part) {
		if (!this.told(part) || part.inside.length === 0) return;
		const around = this.now;
		this.now = part;
		part.draw();
		this.now = around;
	}
	/** Has Herdr draw this part again. False when it doesn't take that from here. */
	told(part) {
		try {
			this.cx.notify(part.view);
			return true;
		} catch {
			return false;
		}
	}
	show(part) {
		const { key } = part;
		const around = this.now;
		this.idle = 0;
		this.asking = false;
		this.now = part;
		part.inside = [];
		try {
			return part.draw();
		} finally {
			part.drawn = key;
			this.now = around;
		}
	}
	fill() {
		const { cx } = this;
		const count = Math.min(STORE, MOST - this.parts.size);
		while (isMaker(cx) && this.store.length < count) {
			const drawing = new Drawing();
			last += 1;
			waiting.set(last, () => {
				part.drawn = null;
				return drawing.draw(() => this.show(part), () => this.told(part));
			});
			const part = {
				view: cx.new(Picture, { part: last }),
				key: null,
				draw: () => div$1(),
				drawn: null,
				inside: []
			};
			this.store.push(part);
		}
	}
};

// src/main.ts
const PANEL_WIDTH = SIZE.panelWidth;
/** Gaps between the panel window and the edges of Herdr's window: room for the status bar below it. */
const PANEL_MARGIN = {
	right: 10,
	bottom: 40,
	top: 8
};
/** The top bar and the menu, which Settings' content scrolls between. */
const BARS = SIZE.header + SIZE.menu;
/** Herdr's own frame around a window, on each side. */
const FRAME = 1;
/** How tall a window must be for the Logbook's whole year, and some lines under it. */
const WHOLE_YEAR_ROOM = 800;
/** A window this far off its place opens again in it, once a second at most. */
const REFIT_PX = 4;
const REFIT_MS = 1e3;
/** A window that another took over from closes after this long, even if that one never showed. */
const HANDOVER_MS = 1e3;
/**
* How long the column keeps its place after a click on its ×. A terminal takes
* that place, with its own × right there, and that one ends what runs in it
* without asking: the second click of a double one mustn't get to it.
*/
const DOUBLE_CLICK_MS = 400;
/** A dialog can't take the keyboard before it shows, this long after it opened. */
const DIALOG_MS = 60;
/** How long the panel says what it typed into an agent, or where it opens now. */
const NOTE_MS = 8e3;
/** How long the first steps and Settings say what adding or removing did. */
const SETUP_NOTE_MS = 6e4;
/** How long "Copied …" shows. */
const FLASH_MS = 2500;
/** For how long a new look of the speed bar shows its name. */
const NAME_MS = 3500;
/**
* The page the panel showed last, the limit its glide chart shows, how many days
* "Surprise me" is ahead, and the Logbook's switches, shared by every copy and
* kept across restarts (ui.json).
*/
let lastPage = "claude";
let glideSpan = "fiveHour";
let surprises = 0;
let logAsk = FIRST_ASK;
/** The fuel saver hidden with its ×: the limit and reset it was for. */
let hiddenSaver = null;
/** How wide the strip is, for its picture in Settings. */
let stripWidth = 580;
/** The status bar as the person had set it before they picked a ready size. */
let ownBar = null;
/** What right clicks hid, by setting, for the notes that bring it back. */
const hidden = /* @__PURE__ */ new Set();
/** The command in such a note: "show.strip.sevenDay". */
const SHOW = "show.";
let uiRead = false;
/** Null while it's closed. */
let panel = null;
/**
* The column at the side, where the panel opens unless a window was picked.
* Its copy starts the first time it shows, and stays while the column is hidden.
*/
const side = {
	copy: null,
	page: null,
	by: null,
	leaving: false,
	failed: false
};
/** The keyboard, for the panel that shows next: it takes over from one that had it, or opened for it. */
let handed = null;
/** The copies that are running, to find one that a reload has stopped. */
const copies = new Copies();
/** When the panel's window last moved back into its place. */
let refitAt = 0;
/** Windows another has taken over from, and since when: they close once that one shows. */
const replaced = /* @__PURE__ */ new Map();
/** The Dates page's view, worked out again when the day or its settings change. */
let datesMemo = null;
/** The same for the status bar's dot. */
let dotMemo = null;
/** And for what there is to read today. */
let readMemo = null;
/** The Logbook's page, worked out again when it was counted or something else is asked. */
let logMemo = null;
/** Reads what the panel showed last, once per start; meanwhile tidies what the old way left. */
function readUi(cx, then) {
	if (uiRead) return;
	cx.spawn(async () => {
		const ui = await loadUi();
		if (uiRead) return;
		uiRead = true;
		({panelTab: lastPage, glideSpan, surprises, ownBar} = ui);
		logAsk = {
			...logAsk,
			span: ui.logSpan,
			by: ui.logBy,
			whole: ui.logWhole
		};
		then();
		await removeOldTabStores();
	});
}
/**
* Today, and the calendars and kinds of date picked in Settings, with your
* own dates last. Demo mode has made-up dates of your own.
*/
function datePicks(cfg) {
	const today = localDay(Date.now() / 1e3);
	const own = hub.demo ? demoOwnDates(today) : hub.ownDates.calendar;
	const calendars = [...CALENDARS.filter((c) => cfg.calendars[c.id] === true), ...own === null ? [] : [own]];
	const kinds = DATE_KINDS.filter((k) => cfg.dates[k]);
	const ownKey = hub.demo ? "demo" : String(hub.ownDates.version);
	return {
		today,
		calendars,
		kinds,
		key: `${today} ${calendars.map((c) => c.id).join(",")} ${kinds.join(",")} ${ownKey}`
	};
}
/** The status bar's dot, when it's on and today or tomorrow has a date. */
function dotFor(cfg) {
	if (!cfg.dates.dot) return null;
	const { today, calendars, kinds, key } = datePicks(cfg);
	if (dotMemo?.key !== key) dotMemo = {
		key,
		dot: datesDot(calendars, kinds, today)
	};
	return dotMemo.dot;
}
/** One of today's dates, to read while there's nothing to do but wait for a limit's reset. */
function readingFor(cfg) {
	if (!cfg.dates.wait || hub.model().outlook?.waiting !== true) return null;
	const { today, calendars, kinds, key } = datePicks(cfg);
	if (readMemo?.key !== key) readMemo = {
		key,
		all: toRead(calendars, kinds, today)
	};
	return readingAt(readMemo.all, Date.now() / 1e3);
}
/** Today's surprise, or a later one that a click asked for. */
function surpriseNow() {
	return surpriseOf(localDay(Date.now() / 1e3) + surprises);
}
/** The speed bar's look now: the one picked in Settings, or a surprise. */
function lookNow(cfg) {
	const { style } = cfg.speed;
	return style === SURPRISE.id ? surpriseNow() : style;
}
/** Opens the panel on `page` next time too; Settings isn't one it opens on by itself. */
function remember(page) {
	if (!isHomePage(page) || page === lastPage) return;
	lastPage = page;
	saveUi({ panelTab: page });
}
/** Closes the windows another has taken over from: all, or those that wait longer than `ms`. */
function closeReplaced(ms = 0) {
	const now = Date.now();
	for (const [id, since] of replaced) {
		if (now - since < ms) continue;
		replaced.delete(id);
		closeOverlay(id);
	}
}
/** Closes the panel's window. If it had the keyboard, Herdr gives it back to the terminal. */
function closeWindow() {
	if (panel !== null) closeOverlay(panel.id);
	panel = null;
	handed = null;
	closeReplaced();
}
/** Gives the keyboard back to the terminal it came from, if there is one. */
function toTerminal() {
	const pane = focused()?.pane;
	if (pane) run("pane.focus", { pane });
}
/** Goes to an agent's pane. The sample's agents have none. */
function jumpTo(pane) {
	if (!hub.demo) run("pane.focus", { pane });
}
/** Whether two asks have the switches ui.json keeps set the same way. */
function sameSwitches(a, b) {
	return a.span === b.span && a.by === b.by && a.whole === b.whole;
}
/** The Logbook shows all projects and no single day the next time it opens. */
function leaveLogbook() {
	logAsk = {
		...logAsk,
		project: null,
		day: null,
		all: false
	};
}
/** Does the panel open in the column at the side? Else it's a window. */
function opensAtSide() {
	return hub.config.panel.place === "side" && (!side.failed || sideColumn(modName()) !== null);
}
/** Is the column at the side open? */
function sideOpen() {
	return sideColumn(modName())?.hidden === false;
}
/** What Cockpit shows now, in the column at the side or in a window; null while it's closed. */
function shown() {
	return sideOpen() ? {
		page: side.page ?? lastPage,
		by: side.by
	} : panel;
}
function isRecord(v) {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** This mod's folder name: "cockpit", unless an installer had to rename it. */
function modName() {
	const dir = paths().modDir;
	return dir.slice(dir.lastIndexOf("/") + 1) || "cockpit";
}
/** Where the page's top left corner is in Herdr's window, from a mouse event on it. */
function cornerOf(e) {
	const inside = e.local_position;
	return inside ? {
		x: e.position.x - inside.x,
		y: e.position.y - inside.y
	} : null;
}
let serials = 0;
var Cockpit = class extends View {
	role = "panel";
	serial = ++serials;
	/** The page picked for this panel; without one it shows the page shown last. */
	picked = null;
	width = 0;
	overlay = null;
	/** Opened from the strip as a window, which needs its own close button. */
	inWindow = false;
	/** In the column at the side, which it fills. */
	atSide = false;
	/** At the side, its × was clicked: gone from sight, and in a moment from its place too. */
	closing = false;
	/** Where this window opened; null when it opened unseen, to be measured. */
	at = null;
	/** How tall a page it opened there for, logical px. */
	opened = null;
	/** How tall the page was drawn, logical px; the same goes for `width`. */
	height = null;
	/** How tall Settings is with all of its content on screen; null until that was drawn. */
	natural = null;
	/** How tall each of its lines was drawn, window px. */
	lines = [];
	/**
	* The keyboard, when it's in this panel: after its key, and in a window after
	* a click. It opens without taking your keys from the terminal.
	*/
	board = null;
	/** The parts of the panel that take long to draw; null in the status bar, and while nobody sees this one. */
	kept = null;
	drawing = new Drawing();
	/** Has this copy drawn again, as it is: after a drawing that was stopped. */
	again = () => {};
	/** Where the page's corner was when a press that may drag the window began. */
	pressedFrom = null;
	/** The top bar's open dropdown, if any, and how wide the agent's name before them was drawn. */
	dropdown = null;
	nameWidth = null;
	/** Herdr's window's drawable size when last looked at, to place and size the panel. */
	windowSize = {
		width: 1280,
		height: 800
	};
	/** The external IP was clicked to show, in this panel. */
	revealed = false;
	/** A word above the menu for a moment: "Copied 192.168.1.24". */
	flash = null;
	/** When Settings copied the path of dates.json, for its button's "Copied". */
	copiedAt = 0;
	/** When a click changed the speed bar's look, for its name. */
	newLookAt = 0;
	/** What the speed bar's moving look is in the middle of, and that as of the last `redraw`. */
	scene = new SceneMemory();
	shown = null;
	init(_props, cx) {
		const p = props();
		const given = isRecord(p) ? p : {};
		this.role = given.role === "strip" ? "strip" : "panel";
		this.atSide = given.role === "side";
		this.picked = isPage(given.page) ? given.page : null;
		this.inWindow = given.window === true;
		this.at = cornerFrom(given.at);
		this.opened = typeof given.height === "number" ? given.height : null;
		this.natural = this.opened;
		this.overlay = typeof given.overlay === "string" ? given.overlay : null;
		if (this.toSide()) return;
		if (this.overlay !== null) {
			if (!this.inWindow && panel !== null) {
				closeOverlay(panel.id);
				panel = null;
			}
			panel ??= {
				id: this.overlay,
				page: this.page,
				by: null,
				spot: null,
				copy: null
			};
		}
		if (checking()) return;
		this.again = () => cx.notify();
		cx.timer.every(this.role === "strip" ? 1e3 : 200, (cx) => {
			this.kept?.tick();
			if (!this.drawing.complete) cx.notify();
		});
		cx.timer.every(1e3, makeRoom);
		if (this.unseen) return;
		if (this.role === "panel") {
			const board = new Board(cx, this.inWindow, (cx) => this.escape(cx), toTerminal);
			this.board = board;
			this.kept = new Kept(cx);
			if (this.atSide) this.takeOver();
			else if (!this.inWindow) cx.spawn(async (cx) => {
				await cx.sleep(DIALOG_MS);
				board.come(this.door);
			});
		}
		readUi(cx, () => this.redraw(cx));
		cx.spawn(async (cx) => {
			for (;;) {
				await hub.changed();
				this.redraw(cx);
			}
		});
		if (this.role === "panel") cx.spawn(async (cx) => {
			for (;;) {
				await updater.changed();
				this.redraw(cx);
			}
		});
		cx.spawn(async (cx) => {
			for (;;) {
				const light = JSON.stringify(net.light(hub.config.net.light));
				await net.changed();
				if (this.role === "strip" ? JSON.stringify(net.light(hub.config.net.light)) !== light : this.page === "network") this.redraw(cx);
			}
		});
		cx.spawn(async (cx) => {
			for (;;) {
				this.command(await nextCommand(), cx);
				this.redraw(cx);
			}
		});
		const tick = (cx) => {
			if (this.atSide) side.copy = this;
			if (this.role === "strip") hub.strips.add(this);
			for (const gone of copies.tick(this)) gone.release();
			hub.tick(this, cx);
			const n = hub.config.net;
			net.tick(this, cx, {
				ping: n.ping,
				light: n.light
			});
			const u = hub.config.updates;
			updater.tick(this, cx, {
				check: u.check,
				auto: u.auto
			}, modName());
			tickUi(this, cx);
		};
		tick(cx);
		cx.timer.every(1e3, (cx) => {
			tick(cx);
			this.lookForRequests(cx);
			closeReplaced(HANDOVER_MS);
			this.closeLost();
			this.refit();
			this.board?.tick(window$1()?.active !== false);
		});
		cx.timer.every(this.role === "strip" ? 3e4 : 5e3, (cx) => this.redraw(cx));
	}
	close() {
		this.board?.close();
		this.release();
		if (this.overlay === null || this.left) return;
		hub.clearMessage();
		panel = null;
	}
	/** Hands on what this copy does for all of them: it closes, or a reload has stopped it. */
	release() {
		copies.leave(this);
		hub.strips.delete(this);
		hub.detach(this);
		net.detach(this);
		updater.detach(this);
		detachUi(this);
		if (side.copy === this) side.copy = null;
	}
	/** The page this copy shows. */
	get page() {
		return (this.atSide ? side.page : this.picked) ?? lastPage;
	}
	/** In a window that opened unseen, to be measured. */
	get unseen() {
		return this.inWindow && this.at === null;
	}
	/** Another window has taken over from this one, which is about to close. */
	get left() {
		return this.overlay !== null && panel !== null && panel.id !== this.overlay;
	}
	/** Commands from keys.json, the palette or `herdr-app do cockpit.<command>`. */
	command(c, cx) {
		if (c === "focus") {
			if (this.board === null) toTerminal();
			else this.board.come(this.door);
			return;
		}
		if (c === "setup" || c === "remove") {
			if (c === "setup") this.addToStatusBar(cx);
			else this.takeOut(removeFromLayout, cx);
			return;
		}
		if (this.role === "panel" && hub.strips.size > 0) return;
		if (c === "speedtest" && !hub.demo) net.startTest();
		const page = c === "speedtest" ? "network" : c;
		if (isPage(page)) {
			if (this.role === "panel") this.go(page, cx);
			else this.show(page, cx);
		} else if (c === "panel") {
			if (this.role === "strip" || this.atSide) this.toggle(cx);
		} else if (c === "keys") this.toggleKeys(cx);
		else if (c === "waiting") this.toWaiting();
		else if (c === "demo") hub.toggleDemo();
		else if (c === "update") updater.checkNow(true);
		else if (c === "whatsnew") this.whatsNew();
		else if (c === "connect" || c === "disconnect") hub.job(this, cx, () => hub.now(c), () => hub.connectEnded());
		else if (c === "debug") hub.job(this, cx, async () => {
			await hub.writeDiagnostics();
		});
		else if (c.startsWith(SHOW) && hidden.delete(c.slice(5))) hub.job(this, cx, () => hub.setConfig(c.slice(5), true));
	}
	/** A right click in the status bar hides what it's on. A click on the note about it brings that back. */
	hide(setting, cx) {
		const label = fieldFor(setting)?.label;
		const group = SETTINGS_GROUPS.find((g) => g.parts.some((x) => x.settings.includes(setting)));
		if (!(hub.shownConfig() === hub.config) || label === void 0 || group === void 0) return;
		const spent = setting === "strip.fiveHour" && hub.model().spent !== null;
		hidden.add(setting);
		hub.job(this, cx, () => hub.setConfig(setting, false));
		notify({
			title: `Hidden: ${spent ? "What you spent" : label}`,
			body: `Click here to bring it back. Later, it's in Settings → ${group.label}${spent ? ` → ${label}` : ""}.`,
			timeout: 7e3,
			action: { name: `${modName()}.${SHOW}${setting}` }
		});
	}
	/** Opens the panel on the page it showed last, or closes it when it's open. */
	toggle(cx) {
		if (shown() !== null) this.shut();
		else this.show(lastPage, cx);
	}
	/** The open panel; this one where no other is known. */
	get openCopy() {
		return (sideOpen() ? side.copy : panel?.copy) ?? (this.role === "panel" ? this : null);
	}
	/** Takes the keyboard into the panel, which opens for it, or back to the terminal. */
	toggleKeys(cx) {
		const open = this.openCopy;
		if (open?.board?.memory) open.leaveKeys();
		else if (open !== null) open.board?.come(open.door);
		else {
			if (shown() === null) this.show(lastPage, cx);
			const place = {
				at: menuItem(lastPage),
				trail: []
			};
			if (side.copy === null || !opensAtSide()) handed = {
				place,
				last: null,
				stops: []
			};
			else side.copy.board?.come(place.at);
		}
	}
	/** Where the keyboard comes in: at its page's name in the menu. */
	get door() {
		const { page } = this;
		return menuItem(isHomePage(page) ? page : "settings");
	}
	/** Takes over the keyboard from the panel before this one, if that had it. */
	takeOver() {
		if (handed !== null) this.board?.take(handed);
		handed = null;
	}
	/** Gives the keyboard back to the terminal, if this panel has it. An open dropdown closes: it needs Escape. */
	leaveKeys() {
		if (!this.board?.memory) return;
		this.dropdown = null;
		this.board.leave();
	}
	/** Escape closes an open dropdown, or the window; at the side it goes back to the terminal. Herdr closes its dialogs by itself. */
	escape(cx) {
		if (this.dropdown !== null) {
			this.dropdown = null;
			this.redraw(cx);
		} else if (this.inWindow) closeWindow();
		else if (this.atSide) this.leaveKeys();
		else return false;
		return true;
	}
	/** A click on the status bar item for `page`. */
	clicked(page, cx) {
		if (clickCloses(page, shown())) this.shut();
		else this.show(page, cx, page);
	}
	/** Opens the panel on `page`, or turns the open one to it; `by` is the status bar item's page. */
	show(page, cx, by = null) {
		if (shown()?.page === page) return;
		const column = sideColumn(modName());
		if (!opensAtSide()) {
			remember(page);
			side.leaving = column !== null;
			this.open(page, null, by);
			return;
		}
		closeWindow();
		if (side.copy === null) {
			remember(page);
			side.page = page;
		} else side.copy.go(page, cx);
		side.by = by;
		if (column?.hidden) run("layout.show", { id: column.id });
		hub.publish();
		if (column !== null) return;
		this.addSide(cx, (ok) => {
			if (!ok) this.open(page, null, by);
			else if (this.setupState() === null) hub.say("Cockpit opens at the side now. For a window: Settings → General.");
		});
	}
	/** Puts the column at the side in the layout, open; `then` hears whether that worked. */
	addSide(cx, then) {
		const width = this.sideWidth();
		this.setup((mod, cx) => openAtSide(mod, cx, width), cx, (ok) => {
			side.failed = !ok;
			then(ok);
		});
	}
	/** How wide the column at the side starts in this Herdr window, logical px. */
	sideWidth() {
		this.lookAround();
		return sideWidth(this.windowSize.width / this.zoom());
	}
	/**
	* The palette's "Cockpit" opens this mod in a dialog. Once Cockpit is in the
	* layout it shows at the side instead, and the dialog closes unseen.
	*/
	toSide() {
		if (this.overlay === null || this.inWindow || !opensAtSide()) return false;
		const column = sideColumn(modName());
		if (column === null && hub.strips.size === 0) return false;
		if (column === null) run(`${modName()}.${lastPage}`);
		else if (column.hidden) run("layout.show", { id: column.id });
		closeOverlay(this.overlay);
		this.closing = true;
		return true;
	}
	/** Closes the panel, or hides the column it's in. */
	shut() {
		leaveLogbook();
		const column = sideColumn(modName());
		if (column !== null && !column.hidden) {
			const had = Boolean(side.copy?.board?.memory);
			run("layout.hide", { id: column.id });
			if (had) toTerminal();
			hub.clearMessage();
			side.copy?.forget();
		}
		closeWindow();
	}
	/**
	* Lets go of what a window loses by closing: the column's copy lives on while it's hidden.
	* Not private: the copy that hides the column asks the one that's in it.
	*/
	forget() {
		this.dropdown = null;
		this.revealed = false;
		this.flash = null;
	}
	/** The column's ×: the panel is gone from sight at once, and a moment later from its place. */
	dismiss(cx) {
		if (this.closing) return;
		this.closing = true;
		this.leaveKeys();
		this.redraw(cx);
		cx.spawn(async (cx) => {
			await cx.sleep(DOUBLE_CLICK_MS);
			if (this.closing) this.shut();
			this.closing = false;
		});
	}
	/** Turns this panel to another page, from the menu or a link. */
	go(page, cx) {
		const from = this.page;
		this.closing = false;
		if (this.left || page === from) return;
		if (from === "settings/general") hub.clearMessage();
		this.dropdown = null;
		leaveLogbook();
		remember(page);
		if (this.inWindow) {
			this.open(page);
			return;
		}
		if (this.atSide) side.page = page;
		else this.picked = page;
		this.natural = null;
		this.lines = [];
		this.board?.turn();
		this.redraw(cx);
	}
	/**
	* Opens a window with `page`. Herdr makes a window as tall as what's in it
	* and keeps its top edge, but it's the bottom edge, with the menu on it, that
	* should stay in place. So each page opens twice: first without a height, to
	* be measured unseen, then where that height puts it. A window it takes over
	* from stays until this one shows, so there's always one to see.
	*
	* A window, unlike a popup, opens where it's told even when a key or the
	* palette opened it. It has no window `key`: that would remember where it
	* was dropped, and its top edge with it, leaving a panel that changed height
	* hanging off that.
	*/
	open(page, height = null, by = panel?.by ?? null) {
		const at = height === null ? null : this.placeFor(height);
		const id = openOverlay({
			mod: modName(),
			kind: "window",
			...at === null ? {
				width: PANEL_WIDTH - 2,
				frame: "none",
				at: {
					x: 0,
					y: this.windowSize.height
				}
			} : {
				width: PANEL_WIDTH,
				at
			},
			props: {
				role: "panel",
				page,
				window: true,
				at,
				height
			}
		});
		const spot = panel?.spot ?? null;
		handed = (panel?.copy ?? this).board?.memory ?? handed;
		if (panel !== null) replaced.set(panel.id, Date.now());
		panel = {
			id,
			page,
			by,
			spot,
			copy: null
		};
	}
	/** Where a panel this tall, if there's room, belongs: just above the status bar, or where it was dragged. */
	placeFor(height) {
		const size = {
			width: PANEL_WIDTH,
			height: Math.min(height, this.room())
		};
		return windowCorner(size, this.windowSize, this.zoom(), PANEL_MARGIN, panel?.spot ?? null);
	}
	lookAround() {
		try {
			this.windowSize = window.viewport_size();
		} catch {}
	}
	zoom() {
		const z = settings().zoom;
		return typeof z === "number" && z > 0 ? z : 1;
	}
	/** The tallest the panel may be on this screen, logical px; at the side, as tall as the column. */
	room() {
		const { height } = this.windowSize;
		if (this.atSide && this.height !== null) return this.height;
		return this.role === "panel" && !this.inWindow ? dialogRoom(height, this.zoom(), FRAME) : roomFor(height, this.zoom(), PANEL_MARGIN);
	}
	/** How tall the page is, logical px: a home page as it was drawn, Settings as its content. */
	get tall() {
		return isHomePage(this.page) ? this.height : this.natural;
	}
	/**
	* How tall to draw Settings: as its content, if there's room. Null draws it
	* without a set height, to find out. A window that has to move for another
	* height keeps its own until it opened again: grown where it is, it would
	* hang over the status bar.
	*/
	settingsHeight() {
		const { at, opened, natural } = this;
		if (natural === null) return null;
		const moves = at !== null && Math.abs(this.placeFor(natural).y - at.y) > REFIT_PX;
		return Math.min(moves && opened !== null ? opened : natural, this.room());
	}
	/**
	* The mod was loaded again while one window took over from another: both are
	* there again, and nothing knows that this one was about to close.
	*/
	closeLost() {
		if (this.overlay !== null && this.left && !replaced.has(this.overlay)) closeOverlay(this.overlay);
	}
	/** The page was laid out: puts its window in its place, now that its height is known. */
	measured(cx) {
		const height = this.tall;
		if (this.unseen) this.closeLost();
		if (height === null || this.dropdown !== null || this.left || !this.inWindow) return;
		if (this.unseen) {
			this.open(this.page, height);
			return;
		}
		closeReplaced();
		if (panel !== null && panel.copy === null) {
			panel.copy = this;
			this.takeOver();
		}
		if (side.leaving) {
			side.leaving = false;
			this.setup(openInWindow, cx);
		}
		this.refit();
	}
	/**
	* Opens the window again in its place when that has changed: its page grew
	* or shrank (agents came or went), or Herdr's window or zoom did. A window
	* can't move itself. Asked every second as well, for what this left undone.
	*/
	refit() {
		if (this.at === null || this.left) return;
		if (this.dropdown !== null || this.pressedFrom !== null) return;
		this.lookAround();
		const height = this.tall;
		if (height === null) return;
		const to = this.placeFor(height);
		if (Math.max(Math.abs(to.x - this.at.x), Math.abs(to.y - this.at.y)) <= REFIT_PX) return;
		const now = Date.now();
		if (now - refitAt < REFIT_MS) return;
		refitAt = now;
		this.open(this.page, height);
	}
	/** Opens the notes of the version just installed, or of the newest one out. */
	whatsNew() {
		const url = updater.notesUrl();
		if (url !== null) hub.openUrl(url);
	}
	/** Whether this copy shows the speed bar in another look than the plain one. */
	showsScene(cfg) {
		return this.role === "panel" && this.page === "claude" && cfg.panel.speed && cfg.speed.style !== "bar";
	}
	/** A request that finished gets an accent on the speed bar, in two steps: its first moment, and the rest. */
	lookForRequests(cx) {
		const cfg = hub.shownConfig();
		if (!this.showsScene(cfg)) return;
		const look = lookNow(cfg);
		const requests = hub.requests();
		const fresh = this.scene.see(requests, cfg.speed.count, Date.now());
		const passes = look === "heartbeat" && requests.length > 0;
		if (cfg.animation === "off" || !(fresh || passes)) return;
		this.redraw(cx);
		if (!fresh) return;
		cx.spawn(async (cx) => {
			await cx.sleep(holdMs(look));
			this.scene.start();
			this.redraw(cx);
		});
	}
	/** What a warning does when clicked: jump to the agent it's about, or open its page. */
	act(action) {
		if (hub.demo) return;
		if (action.kind === "focus") jumpTo(action.pane);
		else if (action.kind === "waiting") this.toWaiting();
		else hub.openUrl(action.url);
	}
	/** Goes to the agent that has waited for you the longest, or from there to the next one that waits. */
	toWaiting() {
		if (hub.demo) return;
		const waiting = hub.waitingPanes();
		const at = this.openCopy?.board?.memory ? null : focused()?.pane ?? null;
		const next = nextWaiting(waiting, at);
		if (next !== null) jumpTo(next);
		else notify({
			title: waiting.length === 0 ? "No agent needs you right now" : "No other agent needs you",
			timeout: 3e3
		});
	}
	panelActions() {
		return {
			go: (page, cx) => this.go(page, cx),
			nextStyle: (cx) => hub.job(this, cx, async (cx) => {
				const { style } = hub.config.speed;
				let saved = null;
				if (style === SURPRISE.id) {
					surprises += 1;
					saveUi({ surprises });
				} else saved = hub.setConfig("speed.style", nextStyle(style));
				this.newLookAt = Date.now();
				this.showFor(NAME_MS, cx);
				await saved;
			}),
			hideSaver: (key, cx) => {
				hiddenSaver = key;
				this.redraw(cx);
			},
			glideSpan: (span, cx) => {
				if (span === glideSpan) return;
				glideSpan = span;
				saveUi({ glideSpan: span });
				this.redraw(cx);
			},
			refresh: (cx) => {
				net.refresh();
				this.redraw(cx);
			},
			close: this.closes,
			focusAgent: jumpTo,
			toggleDropdown: (kind, cx) => {
				this.dropdown = kind;
				this.redraw(cx);
			},
			nameWidth: (width) => {
				this.nameWidth = width / this.zoom();
			},
			pick: (kind, value, target, cx) => {
				this.dropdown = null;
				this.redraw(cx);
				if (hub.demo) return;
				hub.job(this, cx, () => hub.typeInto(target.terminal, `/${kind} ${value}`, target.name));
			},
			act: (action) => this.act(action),
			addToStatusBar: (cx) => this.addToStatusBar(cx),
			showSetup: (on, cx) => {
				hub.job(this, cx, () => hub.setConfig("panel.setup", on));
			},
			...this.connecting()
		};
	}
	/** Connecting Claude Code, and disconnecting it. */
	connecting() {
		const job = (cx, work) => hub.job(this, cx, work, () => hub.connectEnded());
		return {
			connect: (cx) => job(cx, async () => {
				await hub.now("connect");
				if (hub.connected) hub.say("Connected. Your limits come with Claude Code's next reply.");
			}),
			prepare: (cx, action) => job(cx, () => hub.prepare(action)),
			apply: (cx) => job(cx, () => hub.apply()),
			cancel: () => hub.cancel()
		};
	}
	/** What the panel's × does; null in a dialog, which closes with Esc. */
	get closes() {
		if (this.inWindow) return closeWindow;
		return this.atSide ? (cx) => this.dismiss(cx) : null;
	}
	/**
	* Changes the layout, and then tells how that went. Adding to one of Herdr's
	* own layouts switches to a copy, which can close this window: the hub keeps
	* the outcome for whichever copy shows next.
	*/
	setup(change, cx, then = () => {}) {
		if (!hub.beginSetup()) return;
		let result = null;
		hub.job(this, cx, async (cx) => {
			try {
				result = await change(modName(), cx);
			} catch (e) {
				result = {
					ok: false,
					text: e instanceof Error ? e.message : String(e)
				};
			}
			hub.endSetup(result);
			await then(result.ok, cx);
		}, () => {
			if (result === null) hub.endSetup(null);
		});
	}
	/** Puts Cockpit in the status bar, and its column at the side when it opens there, on the page this shows. */
	addToStatusBar(cx) {
		if (hub.demo) return;
		const width = opensAtSide() ? this.sideWidth() : null;
		if (this.overlay !== null) side.page = this.page;
		this.setup((mod, cx) => addToStatusBar(mod, cx, width), cx, async (ok, cx) => {
			if (ok && width !== null && await until(cx, sideOpen)) closeWindow();
		});
	}
	/** Takes Cockpit's strip out of the layout, or all of Cockpit. */
	takeOut(part, cx) {
		if (!hub.demo) this.setup(part, cx);
	}
	/** Changes the settings. If that changes where the panel opens, this one moves there. */
	save(change, cx) {
		const before = hub.config.panel.place;
		hub.job(this, cx, async (cx) => {
			await change();
			const { place } = hub.config.panel;
			if (place !== before) this.moveTo(place, cx);
		});
	}
	/** Goes on at the side, or in a window, with the page it's on; the old place closes once the new one shows. */
	moveTo(place, cx) {
		side.failed = false;
		const column = sideColumn(modName());
		if (place === "side") {
			if (column === null && !inStatusBar(modName())) return;
			Object.assign(side, {
				page: this.page,
				by: null,
				leaving: false
			});
			handed = this.board?.memory ?? null;
			this.addSide(cx, (ok) => {
				if (ok) closeWindow();
			});
		} else if (this.atSide) {
			side.leaving = true;
			this.open(this.page);
		} else if (column !== null) this.setup(openInWindow, cx);
	}
	/** The first steps on Claude's page while one is left, or null. */
	setupState() {
		if (hub.demo || !hub.config.panel.setup) return null;
		const placed = inStatusBar(modName());
		if (placed && hub.connected !== false) return null;
		const n = hub.setupNote;
		return {
			placed,
			side: opensAtSide(),
			note: n && Date.now() - n.at < SETUP_NOTE_MS ? {
				text: n.text,
				ok: n.ok
			} : null,
			busy: hub.setupBusy,
			connect: hub.connect,
			own: hub.ownLine
		};
	}
	/** The note over the panel's foot: what was typed into an agent, or "Copied …". */
	note() {
		const now = Date.now();
		const n = hub.note && now - hub.note.at < NOTE_MS ? hub.note : null;
		const f = this.flash && now - this.flash.at < FLASH_MS ? this.flash : null;
		const newest = n && f ? n.at > f.at ? n : f : n ?? f;
		return newest ? {
			text: newest.text,
			error: newest.error
		} : null;
	}
	/** The Network page's facts (the sample's in demo mode) and what its controls do. */
	network(cfg) {
		const sample = hub.demo ? demoNetwork(Date.now()) : null;
		if (!sample) net.looking();
		let series = net.ping;
		if (sample) {
			series = new PingSeries();
			for (const s of sample.samples) series.add(s);
		}
		const check = sample ? sample.check : net.check;
		return {
			info: {
				supported: sample !== null || net.supported,
				connection: sample ? sample.connection : net.connection,
				check,
				verdict: verdict(check),
				run: sample ? sample.run : net.run,
				testing: sample === null && net.busy,
				noCurl: sample === null && net.noCurl,
				ping: {
					on: cfg.net.ping,
					unavailable: sample === null && net.pingUnavailable,
					samples: series.samples,
					router: series.stats("router"),
					internet: series.stats("internet")
				},
				hideIp: cfg.net.hideIp,
				revealed: this.revealed,
				clock: cfg.display.clock
			},
			actions: {
				runTest: (cx) => {
					if (!hub.demo) net.startTest();
					this.redraw(cx);
				},
				reveal: (cx) => {
					this.revealed = !this.revealed;
					this.redraw(cx);
				},
				copy: (text, cx) => this.copy(text, `Copied ${text}`, cx)
			},
			checked: checkedWords(check, cfg.display.clock)
		};
	}
	/** Copies a text, and says so above the menu for a moment. */
	copy(text, said, cx) {
		cx.write_to_clipboard(text);
		this.flash = {
			text: said,
			error: false,
			at: Date.now()
		};
		this.showFor(FLASH_MS, cx);
	}
	/** Draws now, and again once what shows only for a moment is over. */
	showFor(ms, cx) {
		this.redraw(cx);
		cx.spawn(async (cx) => {
			await cx.sleep(ms + 100);
			this.redraw(cx);
		});
	}
	/** The Dates page: the calendars and kinds picked in Settings. */
	dates(cfg) {
		const { today, calendars, kinds, key } = datePicks(cfg);
		if (datesMemo?.key !== key) datesMemo = {
			key,
			view: datesView(calendars, kinds, today)
		};
		return {
			view: datesMemo.view,
			actions: {
				open: (url) => {
					if (!hub.demo) hub.openUrl(url);
				},
				settings: (cx) => this.go("settings/dates", cx)
			}
		};
	}
	/** The Logbook: the page as it was asked for, of the last count (the sample's in demo mode). */
	logbook(cfg) {
		const now = Date.now() / 1e3;
		const book = hub.demo ? demoLogbook(now) : hub.logbook;
		const open = hub.demo ? DEMO_OPEN : hub.openSessions();
		const { privacy } = cfg.display;
		const tall = this.atSide || this.room() >= WHOLE_YEAR_ROOM;
		const key = JSON.stringify([
			logAsk,
			dayKey(now),
			privacy,
			tall,
			[...open]
		]);
		if (logMemo === null || logMemo.book !== book || logMemo.key !== key) {
			const around = {
				now,
				home: paths().home,
				privacy,
				open,
				tall
			};
			logMemo = {
				book,
				key,
				model: logbookModel(book, logAsk, around)
			};
		}
		const ask = (change, cx) => {
			const was = logAsk;
			logAsk = {
				...logAsk,
				...change
			};
			const { span, by, whole } = logAsk;
			if (!sameSwitches(logAsk, was)) saveUi({
				logSpan: span,
				logBy: by,
				logWhole: whole
			});
			this.redraw(cx);
		};
		const actions = {
			ask,
			go: (go, cx) => {
				if (go.kind === "project") ask({
					project: go.project,
					all: false
				}, cx);
				else if (go.kind === "all") ask({ all: go.all }, cx);
				else if (go.kind === "conversations") ask({
					by: "conversations",
					all: false
				}, cx);
				else if (go.kind === "copy") this.copy(go.command, "Copied the command that opens it again", cx);
				else jumpTo(go.pane);
			}
		};
		return {
			model: logMemo.model,
			ask: logAsk,
			actions
		};
	}
	settingsActions() {
		return {
			createDates: (cx) => hub.job(this, cx, (acx) => hub.createOwnDates(acx)),
			copyDatesPath: (cx) => {
				cx.write_to_clipboard(paths().datesFile);
				this.copiedAt = Date.now();
				this.showFor(FLASH_MS, cx);
			},
			close: this.closes,
			go: (page, cx) => this.go(page, cx),
			set: (cx, path, value) => this.save(() => hub.setConfig(path, value), cx),
			setBar: (cx, size) => {
				const now = barNow(hub.config);
				const next = size === "own" ? ownBar : barOf(size);
				if (next === null) return;
				if (sizeOf(now) === null) {
					ownBar = now;
					saveUi({ ownBar });
				}
				hub.job(this, cx, () => hub.setConfigs(next));
			},
			reset: (cx) => this.save(() => hub.resetConfig(), cx),
			...this.connecting(),
			addToStatusBar: (cx) => this.addToStatusBar(cx),
			removeFromStatusBar: (cx) => this.takeOut(removeFromStatusBar, cx),
			checkUpdates: (cx, install) => {
				updater.checkNow(install);
				this.redraw(cx);
			},
			whatsNew: () => this.whatsNew()
		};
	}
	/**
	* Has this copy drawn again. A drawing gets 50 ms, so what there is to show is
	* worked out here, and the parts that changed are asked for with it.
	*/
	redraw(cx) {
		try {
			this.prepare();
		} catch {}
		cx.notify();
	}
	prepare() {
		hub.freshen();
		const cfg = hub.shownConfig();
		const { page, kept } = this;
		if (this.role === "strip") dotFor(cfg);
		else if (page === "dates") this.dates(cfg);
		else if (page === "logbook") this.logbook(cfg);
		else if (kept !== null) {
			if (page === "claude") readingFor(cfg);
			this.shown = this.look(cfg);
			kept.ahead(() => this.parts(cfg, kept.keep));
		}
	}
	/** The parts of the page, for `Kept.ahead`. */
	parts(cfg, keep) {
		const { page, width } = this;
		const p = this.colors(cfg);
		if (isHomePage(page)) {
			const { look, scene } = this.shown ?? this.look(cfg);
			panelParts(hub.model(), cfg, p, {
				page,
				width,
				look,
				scene,
				glideSpan,
				keep
			});
		} else settingsParts(hub.config, this.settingsWidth, p, keep);
	}
	/** The speed bar's look now, and what it's in the middle of. */
	look(cfg) {
		const { tape } = hub.model();
		const moves = tape.moves && this.showsScene(cfg) && cfg.animation !== "off";
		const look = lookNow(cfg);
		const speed = {
			...tape,
			energy: energyOf(tape)
		};
		return {
			look,
			scene: this.scene.show(speed, moves, Date.now(), look)
		};
	}
	colors(cfg) {
		const p = palette(glideMs(cfg.animation), cfg.display.colorBlind);
		if (this.atSide && readable(p.background, p.foreground)) p.popover = p.chrome = p.background;
		return p;
	}
	get settingsWidth() {
		return this.width || SIZE.panelWidth - 2;
	}
	/** As little as possible is done in here: see `redraw`, and src/ui/kept.ts for what takes long to draw. */
	render(_cx) {
		return this.drawing.draw(() => this.picture(), this.again);
	}
	picture() {
		drawFor(this.board);
		if (hub.outdated) hub.freshen();
		const cfg = hub.shownConfig();
		const p = this.colors(cfg);
		if (this.closing) {
			const el = calm$1(div$1().relative().size_full().bg(p.popover));
			return this.board?.held(el) ?? el;
		}
		this.lookAround();
		const zoom = this.zoom();
		const onSize = (size, cx) => {
			const width = size.width / zoom;
			if (Math.round(width) === Math.round(this.width)) return;
			this.width = width;
			this.redraw(cx);
		};
		if (this.role === "strip") {
			if (this.width > 0) stripWidth = this.width;
			const strip = renderStrip(hub.model(), cfg, p, this.width, {
				open: (page, cx) => this.clicked(page, cx),
				act: (action) => this.act(action),
				hide: (setting, cx) => this.hide(setting, cx)
			}, net.light(hub.config.net.light), dotFor(cfg));
			return calm$1(strip).on_size_change(onSize);
		}
		if (panel?.id === this.overlay) panel.page = this.page;
		const { page, board } = this;
		const build = (again = false) => {
			this.kept?.start(again);
			return isHomePage(page) ? this.homePage(page, cfg, p) : this.settingsPage(page, p);
		};
		const el = board?.draw({
			ring: p.accent,
			ground: p.popover
		}, build) ?? build();
		return (this.inWindow ? this.dragged(el, FRAME * zoom) : calm$1(el)).when(this.unseen, (it) => it.invisible()).on_size_change((size, cx) => {
			onSize(size, cx);
			const height = size.height / zoom;
			if (this.atSide) {
				if (height !== this.height) this.redraw(cx);
				this.height = height;
				return;
			}
			if (this.dropdown === null) this.height = height;
			this.measured(cx);
		});
	}
	/** Finds out where the window went when it's dragged by `el`; `frame` is what's around that, window px. */
	dragged(el, frame) {
		return el.on_mouse_down("left", (e) => {
			this.pressedFrom = cornerOf(e);
		}).on_mouse_up("left", () => {
			this.pressedFrom = null;
		}).on_mouse_move((e) => {
			const from = this.pressedFrom;
			if (from === null || e.pressed_button === "left") return;
			this.pressedFrom = null;
			const at = cornerOf(e);
			if (at === null || Math.abs(at.x - from.x) + Math.abs(at.y - from.y) <= 2) return;
			this.at = {
				x: at.x - frame,
				y: at.y - frame
			};
			if (panel !== null) panel.spot = {
				x: this.at.x,
				bottom: this.at.y + e.bounds.height
			};
		});
	}
	/** Settings' list, or one of its groups. */
	settingsPage(page, p) {
		const zoom = this.zoom();
		return renderSettings({
			config: hub.config,
			warnings: hub.warnings,
			connect: hub.connect,
			connected: hub.connected,
			ownLine: hub.ownLine,
			configFile: paths().configFile,
			placement: {
				placed: inStatusBar(modName()),
				layout: shownLayout(),
				note: hub.setupNote && Date.now() - hub.setupNote.at < SETUP_NOTE_MS ? {
					text: hub.setupNote.text,
					ok: hub.setupNote.ok
				} : null,
				busy: hub.setupBusy
			},
			bar: page === "settings/bar" ? this.bar(p) : null,
			group: groupOf(page),
			update: updater.state,
			updateWaiting: updater.waiting,
			surprise: surpriseNow(),
			keep: this.kept?.keep ?? unseen,
			ownDates: {
				file: paths().datesFile,
				exists: hub.ownDates.exists,
				count: hub.ownDates.calendar?.dates.length ?? 0,
				problems: hub.ownDates.problems,
				copied: Date.now() - this.copiedAt < FLASH_MS
			}
		}, p, this.settingsActions(), {
			width: this.settingsWidth,
			fills: this.atSide,
			height: this.settingsHeight(),
			room: this.room(),
			scrolls: this.natural !== null && this.natural > this.room(),
			measured: (line, height, count, cx) => {
				const { lines } = this;
				lines.length = count;
				lines[line] = height;
				if (lines.includes(void 0)) return;
				const content = lines.reduce((sum, h) => sum + (h ?? 0), 0);
				const natural = Math.ceil(content / zoom - .01) + BARS;
				if (natural === this.natural) return;
				this.natural = natural;
				this.redraw(cx);
				this.measured(cx);
			}
		});
	}
	/** The status bar's picture, for its page in Settings. */
	bar(p) {
		const cfg = hub.config;
		const size = sizeOf(barNow(cfg));
		const light = net.light(cfg.net.light);
		return {
			shown: barItems(hub.model(), cfg, p, stripWidth, null, light, dotFor(cfg)),
			width: stripWidth,
			picked: size ?? "own",
			own: size === null || ownBar !== null
		};
	}
	/** Any page but Settings. */
	homePage(page, cfg, p) {
		if (page === "co2" || page === "logbook") hub.watchingUse();
		const m = hub.model();
		if (m.header.target === null) this.dropdown = null;
		this.shown ??= this.look(cfg);
		return renderPanel(m, cfg, hub.warnings, p, {
			width: this.width,
			maxHeight: this.room(),
			fills: this.atSide,
			dropdown: this.dropdown,
			nameWidth: this.nameWidth,
			note: this.note(),
			setup: this.setupState(),
			page,
			...this.shown,
			newLook: Date.now() - this.newLookAt < NAME_MS,
			glideSpan,
			hiddenSaver,
			reading: page === "claude" ? readingFor(cfg) : null,
			network: page === "network" ? this.network(cfg) : null,
			dates: page === "dates" ? this.dates(cfg) : null,
			logbook: page === "logbook" ? this.logbook(cfg) : null,
			updateWaiting: updater.waiting,
			keep: this.kept?.keep ?? unseen
		}, this.panelActions());
	}
};

export { Cockpit as default };