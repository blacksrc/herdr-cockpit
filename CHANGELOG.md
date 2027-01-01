# Changelog

## [0.16.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.15.0...v0.16.0) (2027-01-01)


### Features

* a command, and a key if you like, that goes to the agent that needs you, and on to the next one ([4252940](https://github.com/blacksrc/herdr-cockpit/commit/425294017097deb61a767ed9e7055ec697ccf91d))
* an agent's row shows its pull request and how the review goes, and a click opens it ([9f394c1](https://github.com/blacksrc/herdr-cockpit/commit/9f394c1c2e14f4956ab8340bbc29f30fc68248c5))
* point at the speed, a limit or the chart and Cockpit explains it, and a new look of the speed bar says its name ([f5cebf5](https://github.com/blacksrc/herdr-cockpit/commit/f5cebf56f18b27bec7c7cb509ed3ef277ba6cff2))
* something to read while a limit is used up: who was born on this day, from your calendars ([f76c473](https://github.com/blacksrc/herdr-cockpit/commit/f76c4734d1138957a5fc6f74c10b4e0305fd75cf))
* the Logbook explains its shades, shows what a click does, and names the conversation that would save the most ([8f7d06f](https://github.com/blacksrc/herdr-cockpit/commit/8f7d06f24ceb6ff25b9406069eb144642c5cd942))
* the note after an update also tells what skipped versions brought ([0adb054](https://github.com/blacksrc/herdr-cockpit/commit/0adb054539626cecb74377396b3ace6e0e479eb2))
* with an API key Cockpit shows what you spend: today at the top and in the status bar, each agent's cost, and a break's price in dollars ([e155245](https://github.com/blacksrc/herdr-cockpit/commit/e155245a98ebe9c458c3a083fa9200985b4d1f1b))


### Bug Fixes

* one or two lost pings are no reason for amber ([d43819a](https://github.com/blacksrc/herdr-cockpit/commit/d43819a70ce81191cbfa0aa639538c0f3e54ed98))
* the error bar can't flash any more when the engine cleans up its memory, since that now happens between two drawings ([0ea8260](https://github.com/blacksrc/herdr-cockpit/commit/0ea8260f1086ebd61db9ed767449cff8c2ccc63e))

## [0.15.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.14.0...v0.15.0) (2027-01-01)


### Features

* an agent that waits for you comes first, with what it wants ([b856315](https://github.com/blacksrc/herdr-cockpit/commit/b856315182750df72ffd9b2f63118d973c5b5a5a))
* Cockpit says at the top when your limit runs out, and the same time everywhere ([f76d3d9](https://github.com/blacksrc/herdr-cockpit/commit/f76d3d9b009da63ddc7b022f8307c9091addf6c9))
* once a limit is used up, Cockpit says when you can go on, and who goes on by itself ([ab01476](https://github.com/blacksrc/herdr-cockpit/commit/ab01476ee931fafdab0955995ae406ec9bce10b0))
* one page in Settings for the status bar, with ready sizes, and a right click hides what you don't want there ([475ee77](https://github.com/blacksrc/herdr-cockpit/commit/475ee77347fc2c6f336e294a70f92a9f9f3bce6c))
* the first start in one place: what's left to do, in plain words, and Connect right there ([afc96ee](https://github.com/blacksrc/herdr-cockpit/commit/afc96ee14bab0ccd3e73881a9ed9d9704552a681))
* warnings in words, and only those that are on ([3bb2ce3](https://github.com/blacksrc/herdr-cockpit/commit/3bb2ce35ba0802f28994b8d530cc5a7ea6e1fc05))
* what a break costs: the price of going on with an agent whose cache is cold ([b44449e](https://github.com/blacksrc/herdr-cockpit/commit/b44449e01142c4cb6f3769261aaa097ab56ea5db))


### Bug Fixes

* a list opened right after another one has the keyboard too ([cb4884c](https://github.com/blacksrc/herdr-cockpit/commit/cb4884c5de48c07ba5f1b301203933a26390928f))
* an agent is stale only when it works on for 10 minutes without reporting ([c07bf60](https://github.com/blacksrc/herdr-cockpit/commit/c07bf608660c34331c2b1dbd7376e8bc82df49b5))
* Escape or a click anywhere else closes the lists of models and efforts ([d86180f](https://github.com/blacksrc/herdr-cockpit/commit/d86180fc48c55cf3b2ddf81ac93ffefa1efe31bf))
* no more error bar over the panel when the computer is busy, and no second window after an update ([bf72ebf](https://github.com/blacksrc/herdr-cockpit/commit/bf72ebf3072f8c801dc1ec4dbb585381f634fff0))
* switches in Settings that are on look on again ([ca3bc42](https://github.com/blacksrc/herdr-cockpit/commit/ca3bc4293dce47cbf4c404c3a4c2716a49fd5365))

## [0.14.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.13.0...v0.14.0) (2026-12-31)


### Features

* Cockpit works with the keyboard: Alt+L goes in, then Tab, arrows, Enter and Escape ([3349a35](https://github.com/blacksrc/herdr-cockpit/commit/3349a3555e801ff0f1ab23c4395790a721f96682))
* every button, switch and chart has a name for screen readers ([65e8ef6](https://github.com/blacksrc/herdr-cockpit/commit/65e8ef61623baeffaea443a36984106e8aa5809e))


### Bug Fixes

* Settings → Speed opens on a busy computer too, and follows the keys at once ([4e49dba](https://github.com/blacksrc/herdr-cockpit/commit/4e49dba80d9fa9b411ce5e69ff39115ce4cc995a))
* with Bar animation off a working agent's dot stands still too ([bad1ab0](https://github.com/blacksrc/herdr-cockpit/commit/bad1ab05c65500416acbb2950a705d208fe1e301))

## [0.13.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.12.1...v0.13.0) (2026-12-30)


### Features

* Settings is a gear in the panel's menu ([dc4d47f](https://github.com/blacksrc/herdr-cockpit/commit/dc4d47fb9787a2d1bd8e34d6b47cd75d37b270a2))
* the tabs are in a meaningful order, what's about Claude first ([adb8d8e](https://github.com/blacksrc/herdr-cockpit/commit/adb8d8e0a2b8e31928a5ebb1e2ed6e7d88fb7138))


### Bug Fixes

* a network that blocks 1.1.1.1 no longer counts as no internet ([6efd152](https://github.com/blacksrc/herdr-cockpit/commit/6efd1527268518acac7167b1fabf4389a2ec56a2))
* a projects folder that's a link is read too ([a20b6dc](https://github.com/blacksrc/herdr-cockpit/commit/a20b6dc915af2742c0bcf85f1e2a13c458eff639))
* a typo in config.json, or Reset, no longer loses your settings ([f6b59b5](https://github.com/blacksrc/herdr-cockpit/commit/f6b59b587cce1ba35121d0d17d1ae87139081491))
* an open dropdown closes when its agent goes away ([b09460e](https://github.com/blacksrc/herdr-cockpit/commit/b09460e159fdc0e2429b154cd808c788900ee8b5))
* an update that waits for a click is still offered after a restart ([873790d](https://github.com/blacksrc/herdr-cockpit/commit/873790dc3308a160e3515f72400f209819f719ee))
* Cockpit looks in the right Claude Code folder from the start ([bf10ecc](https://github.com/blacksrc/herdr-cockpit/commit/bf10eccef10cf4aba5b1c7b786dd9e347c63a65a))
* Cockpit no longer reads everything again and again when it can't save its counts ([03cd195](https://github.com/blacksrc/herdr-cockpit/commit/03cd195f424b8a52855ffe24abe74bf5d25a4e2c))
* half-written readings are cleaned up after a week too ([67934a3](https://github.com/blacksrc/herdr-cockpit/commit/67934a307fe5dd563e84c45ebe0f63425029310e))
* no real speed test while Cockpit shows sample data ([f071bea](https://github.com/blacksrc/herdr-cockpit/commit/f071bea91a8ffe32894eb780496a47624ccaa759))
* the gauges follow a limit that goes down before its reset ([a6cc1e1](https://github.com/blacksrc/herdr-cockpit/commit/a6cc1e1f607173d906ea20574bcdcd03972f14c0))
* the Network page notices at once that the network changed ([0b0626b](https://github.com/blacksrc/herdr-cockpit/commit/0b0626bdf3e38fed1b849a65f5387810a08e5122))
* the ping chart comes back after the network was away ([4f4ff29](https://github.com/blacksrc/herdr-cockpit/commit/4f4ff29f058127a36c5a072fc9c6dba4a3f1b862))
* the ping chart works on a system in another language ([141d654](https://github.com/blacksrc/herdr-cockpit/commit/141d654070f4c5ddcc7e3b8540aecde60479af21))
* the web demo shows hover texts in lines, and knows only its own themes ([ed3f972](https://github.com/blacksrc/herdr-cockpit/commit/ed3f972126e5cdae7063238264e6cbf6f38023b7))
* what an agent does keeps its capitals, and whole emoji ([70bfd9e](https://github.com/blacksrc/herdr-cockpit/commit/70bfd9ef9f3d404ced8cee48885a62a174d526b1))
* What's new shows the notes of the update that waits ([6827dbf](https://github.com/blacksrc/herdr-cockpit/commit/6827dbf71c480515771f59fa5baea97f7d67704a))

## [0.12.1](https://github.com/blacksrc/herdr-cockpit/compare/v0.12.0...v0.12.1) (2026-12-30)


### Bug Fixes

* the Logbook reads the past month also when Claude Code's folder is set later ([954e72f](https://github.com/blacksrc/herdr-cockpit/commit/954e72f1112b16c360c61a1157117654989dbb0f))

## [0.12.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.11.0...v0.12.0) (2026-12-30)


### Features

* 33 more calendars, with the birthdays of 1,300 writers, artists and thinkers ([7a95bfe](https://github.com/blacksrc/herdr-cockpit/commit/7a95bfe5a7dd41e0f29d5419fc5a4d70dc1abd7d))
* a Logbook page, with where your use went by project and by conversation ([090f795](https://github.com/blacksrc/herdr-cockpit/commit/090f7954e398a38c5b00c544098c3fe78f8a9246))
* Soft landing, agents finish their step before a limit stops them ([cb9a5a0](https://github.com/blacksrc/herdr-cockpit/commit/cb9a5a0a38d32c08891c3ed28ca17ad3edbdb7dd))
* your last months or the whole year on the Logbook page, a square for each day ([7fcf71e](https://github.com/blacksrc/herdr-cockpit/commit/7fcf71eb6c227bff3f01a9787d92d6484ef80188))


### Bug Fixes

* Cockpit keeps counting after an update ([a8c0f48](https://github.com/blacksrc/herdr-cockpit/commit/a8c0f48bdeb4a3a4dd63f2766b73c82a66ad02aa))
* long hover texts show in lines instead of running off the screen ([323c11b](https://github.com/blacksrc/herdr-cockpit/commit/323c11b831082d02e940bacb2b6a4f67dbe56cd7))

## [0.11.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.10.0...v0.11.0) (2026-12-29)


### Features

* Surprise me, another look for the speed bar every day ([5e51d14](https://github.com/blacksrc/herdr-cockpit/commit/5e51d147dd2313f02967b144623f386c69d4c898))

## [0.10.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.9.0...v0.10.0) (2026-12-29)


### Features

* Aquarium, a look for the speed bar with a fish more for every bit of speed, and a shark past the limit ([2127ac1](https://github.com/blacksrc/herdr-cockpit/commit/2127ac1cd24f2dc329df1597685cbf65b14825ae))
* City, a look for the speed bar with lights up to your speed, fireworks and a monster ([2fe41fa](https://github.com/blacksrc/herdr-cockpit/commit/2fe41fa3be40ac99af39003acb85ae6080beb3d0))
* Hamster, a look for the speed bar where a hamster's wheel powers a string of lights ([981b50e](https://github.com/blacksrc/herdr-cockpit/commit/981b50e3b93442c1adb0722b7bbf44824e0c50cd))
* Popcorn, a heap in a hot pan that pops for every finished request ([7ba8de0](https://github.com/blacksrc/herdr-cockpit/commit/7ba8de0d92f1088128af1aee045db7123825434c))
* Race, a look for the speed bar with a snail, a turtle, a rabbit, a cheetah and a rocket ([7e038dd](https://github.com/blacksrc/herdr-cockpit/commit/7e038dd43da8fb48210b2bf721ad2c923c26052f))
* Snake, a new look for the speed bar: as long as your speed, it eats apples and turns into a dragon past the limit ([89e434d](https://github.com/blacksrc/herdr-cockpit/commit/89e434d421688cf7311a0f963d25f532a29631db))
* Storm, rain up to your speed, lightning, and a tornado that takes the cow along ([7ea1bb5](https://github.com/blacksrc/herdr-cockpit/commit/7ea1bb5e990f6d88264e95f386bebbd7f64a9e75))
* Train, a look for the speed bar with a wagon more for every bit of speed, and a wheelie past the limit ([ddc7e5d](https://github.com/blacksrc/herdr-cockpit/commit/ddc7e5db229511c8c8a27fe8b2fa69620213148b))


### Bug Fixes

* the sample shows your color-blind palette too ([36327fa](https://github.com/blacksrc/herdr-cockpit/commit/36327fac9e520f166c3d4d91aadc0f092e44a44c))

## [0.9.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.8.0...v0.9.0) (2026-12-28)


### Features

* a small arrow for the speed limit, and a speed bar that ends softly and glides ([960e55a](https://github.com/blacksrc/herdr-cockpit/commit/960e55a1364245bc06ee45eebae4094caddc8b5c))
* Cockpit opens at the side, next to your terminals; a window over them is a choice in Settings ([96c77cc](https://github.com/blacksrc/herdr-cockpit/commit/96c77ccfb93cba3d3612b22d4b826ca1ec0ffaac))
* every version your account can use in the model dropdown, not only the newest ([535cbe2](https://github.com/blacksrc/herdr-cockpit/commit/535cbe2e2142181cf93d5f2a86408fa3016ccf81))


### Bug Fixes

* a new 5-hour window's first points don't throw off the speed in percent, the speed limit and the range ([da94798](https://github.com/blacksrc/herdr-cockpit/commit/da947985f8d9f45f718dde3352365152cdf15735))
* the speed test's arrows follow Herdr's zoom ([1b4257b](https://github.com/blacksrc/herdr-cockpit/commit/1b4257b6a701d0ec3aa60f55b9f00368ce953f94))

## [0.8.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.7.0...v0.8.0) (2026-12-28)


### Features

* a speed bar that moves: Tide, a sea that rises and rolls faster with your speed ([5e687e2](https://github.com/blacksrc/herdr-cockpit/commit/5e687e23dd882c4e1fc11efb6195f2f91028bd07))
* Equalizer for the speed bar, slim bars that dance in green, amber and red ([f5f453e](https://github.com/blacksrc/herdr-cockpit/commit/f5f453e2582473f1e6ae19293b533378b25d7a5e))
* Fire for the speed bar, a gas flame that turns amber near your speed limit and red past it ([e106d41](https://github.com/blacksrc/herdr-cockpit/commit/e106d41283e8745f7a55eeca7f6dddcbf44f279c))
* Flight for the speed bar, a small plane that flies to your speed over the hills ([0be7d24](https://github.com/blacksrc/herdr-cockpit/commit/0be7d245da849eadc9452e304cd33d31463f5738))
* Heartbeat for the speed bar, a beat for every finished request of the last minute ([356d61d](https://github.com/blacksrc/herdr-cockpit/commit/356d61ddcdf7f9dab13827543c5ab8eb711e7fcd))
* Stars for the speed bar, a flight through space where the stars stretch the faster you go ([751753f](https://github.com/blacksrc/herdr-cockpit/commit/751753ff9b62fc8a8d1b9d43ee6418ad35a50669))
* Waves for the speed bar, a calm sea in soft layers that rises with your speed ([f4f42a5](https://github.com/blacksrc/herdr-cockpit/commit/f4f42a54747e1b3fec09519fbf5a678d3b369535))

## [0.7.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.6.0...v0.7.0) (2026-12-27)


### Features

* a CO₂ page, an estimate of what your Claude Code use puts out ([89c13fc](https://github.com/blacksrc/herdr-cockpit/commit/89c13fc8eb3fe607727954fe6ee3da029d41d26e))
* days.json keeps a month, with how much each size of model used, for the CO₂ page to come ([be8e7eb](https://github.com/blacksrc/herdr-cockpit/commit/be8e7ebc0f3d4c09fae84c01c3217ae34648c6c5))
* today's CO₂ in the status bar, off until you switch it on ([f499c12](https://github.com/blacksrc/herdr-cockpit/commit/f499c121713081770cf00de8da955eefddbe5ef6))

## [0.6.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.5.0...v0.6.0) (2026-12-27)


### Features

* a menu along the panel's bottom edge that stays in place, with Settings in it and the agent's name on top ([2734ab6](https://github.com/blacksrc/herdr-cockpit/commit/2734ab6159bcc644bfc4f40160f38234c61e01af))
* an entry for Claude's page in the command palette ([7dc75d5](https://github.com/blacksrc/herdr-cockpit/commit/7dc75d51ea3856aabaab5baee64f1ea6dfd65940))
* Esc closes the panel once you've clicked in it ([54922a0](https://github.com/blacksrc/herdr-cockpit/commit/54922a0632d20de911219a74914ce361333eba0a))
* Settings as a list of groups, one for each thing, with a page for each ([0e29768](https://github.com/blacksrc/herdr-cockpit/commit/0e2976855dc28fe45dec3c90b3a3c70a77ba0ae2))
* the gauges always open Claude's page, and a second click on any item in the status bar closes the panel ([b1c6669](https://github.com/blacksrc/herdr-cockpit/commit/b1c6669f42cac97010eabb763b9e26e256d9666c))


### Bug Fixes

* the palette's dialog keeps its menu when a page is taller than Herdr lets a dialog be ([b2bf89a](https://github.com/blacksrc/herdr-cockpit/commit/b2bf89a31dbe8e446e4c929926519c61ff9798a8))
* the panel always reopens on the page it showed last ([cc608bb](https://github.com/blacksrc/herdr-cockpit/commit/cc608bb87918f48f3a265ee5d8443bb6bb430ec9))
* the panel finds its place again when Herdr's window or zoom changes, and its charts fit when zoomed in ([6c7640f](https://github.com/blacksrc/herdr-cockpit/commit/6c7640f4fe27435c369b2945188ca99f9a62d5d3))
* three help texts in Settings that had gone out of date ([57e1a98](https://github.com/blacksrc/herdr-cockpit/commit/57e1a98d60024d0b509d1ef18b956134b862a58a))

## [0.5.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.4.0...v0.5.0) (2026-12-25)


### Features

* a dates dot in the status bar for today's or tomorrow's dates ([64fbdf5](https://github.com/blacksrc/herdr-cockpit/commit/64fbdf5c0bcb15caff4ec77ab8adc4e006aee22f))
* a Dates tab with a lane per calendar and the next dates, set up in Settings ([4d3bde2](https://github.com/blacksrc/herdr-cockpit/commit/4d3bde2520c1e828e4a3c7cfa92e47a155720bcc))
* date rules and the Persian, Swedish and UK calendars, for a Dates tab ([b8d396c](https://github.com/blacksrc/herdr-cockpit/commit/b8d396c94fb08d92a08a10f4415c41ef93fa1da1))
* your own dates from dates.json as a Mine lane, with a Create button in Settings ([f2a4341](https://github.com/blacksrc/herdr-cockpit/commit/f2a4341536a436d8a860bf1b2094a0948fdcc939))

## [0.4.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.3.0...v0.4.0) (2026-12-24)


### Features

* a 14-day daily use chart, the third choice beside the glide paths ([760bd6e](https://github.com/blacksrc/herdr-cockpit/commit/760bd6e243f0c4432a09bcc60c65d6ca465cbcee))
* a fuel saver that offers to step the busiest agent down a model or effort level ([36cb8ad](https://github.com/blacksrc/herdr-cockpit/commit/36cb8ad9d5496a6938032577c4f69b724bcc1f11))
* each agent's share of the 5-hour window, in the agent list ([2a06b22](https://github.com/blacksrc/herdr-cockpit/commit/2a06b220941caa96c73a6dd490271726b731b38e))

## [0.3.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.2.0...v0.3.0) (2026-12-24)


### Features

* a weekly glide path chart, picked with a switch beside the 5-hour one ([41f0056](https://github.com/blacksrc/herdr-cockpit/commit/41f005633da46236df7a12e75b9d950db226fc47))

## [0.2.0](https://github.com/blacksrc/herdr-cockpit/compare/v0.1.0...v0.2.0) (2026-12-19)


### Features

* draw your usual 5-hour window faintly on the glide chart ([408af53](https://github.com/blacksrc/herdr-cockpit/commit/408af53df710cd4a481b0dabdd602760a2855379))
* install with one command and set up from inside Herdr ([b916b71](https://github.com/blacksrc/herdr-cockpit/commit/b916b7157e1f69f4f1618ea3cf6ca540aa31ea74))
* let's start ([e6be2a8](https://github.com/blacksrc/herdr-cockpit/commit/e6be2a821c143e04c86a4b6d3714840b588693d0))
* network tab and settings tabs, with fixes from the code review ([95a02de](https://github.com/blacksrc/herdr-cockpit/commit/95a02deb3ae92414251f8dcc33152142605110ac))
* panel sizes to what it shows, up to six agent rows then scroll ([caa2eef](https://github.com/blacksrc/herdr-cockpit/commit/caa2eefd663cb875499451cc8420264ce41bfe7f))
* resume agents with continue when a usage limit resets ([a849ab4](https://github.com/blacksrc/herdr-cockpit/commit/a849ab4b7680716d4417a66427ff8a50782f6c7c))
* show what each agent is doing right now under its name ([e88b994](https://github.com/blacksrc/herdr-cockpit/commit/e88b994e567f89e675195c9e94a586d563147c11))
* spare fuel nudge when a limit would go unused before its reset ([71be959](https://github.com/blacksrc/herdr-cockpit/commit/71be959991ad0b0bd55a449ae7dc9c72a842810f))
* update itself from GitHub releases, which release-please versions ([0e3efc2](https://github.com/blacksrc/herdr-cockpit/commit/0e3efc283b60b130b8554637ac72b518d77b62da))


### Bug Fixes

* harden privacy, connect without settings.json, shorter readme ([96f9cb6](https://github.com/blacksrc/herdr-cockpit/commit/96f9cb6d4773f69f75e6f0fd58488023df1839f6))
* remember the panel's tab in one file, not one per panel height ([30b6a67](https://github.com/blacksrc/herdr-cockpit/commit/30b6a676c470938a26d457dd5bd7495baeccfdf4))
