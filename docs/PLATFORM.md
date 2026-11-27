# Platform: vision, decisions and proof of concept

This file is the record to rebuild from. It holds the vision, every decision taken and why, what the proof of concept (PoC) really does and what it only pretends to do, and what the production build must do differently. Update it at every PoC step.

The PoC lives in this repository on Helix Foundry. Mihrab, the knowledge area, is documented in [MIHRAB.md](MIHRAB.md).

## Vision

One platform for everything in a Muslim's daily life, open to Muslims and to anyone curious about Islam. The owner's original list (14 November 2026):

- a guide to halal restaurants, butchers and shops
- a nikah portal for finding a spouse
- getting in touch with a teacher, a sheikh or a student
- a learning centre for children and adults, Muslim and non-Muslim
- Qur'an memorization with a live tutor, AI or human
- events: health, fitness, religion, social activities and trips, all halal
- finding the nearest mosque
- reviews of services, people and places

## Areas

The features are grouped into six areas, plus one layer that crosses them all.

| Area      | Holds                                                                       |
| --------- | --------------------------------------------------------------------------- |
| Knowledge | Mihrab: grounded questions and answers, the Library, the Notebook           |
| Find      | Mosques, halal restaurants, butchers, shops, prayer times                   |
| Learn     | Learning paths for kids, adults, new Muslims and the curious; memorization  |
| Connect   | Teachers, sheikhs, students, imams                                          |
| Gather    | Events and trips                                                            |
| Nikah     | Finding a spouse                                                            |
| Trust     | Crosses every area: reviews, verification, reporting, moderation            |

Reviews work differently for each kind of thing: anyone may review a place, only attendees an event, only a student who booked a lesson a tutor. Scholars get endorsements ("teaches at institution X"), not star ratings.

## Shared model

Every area is built from the same six kinds of record, so the platform is one product and not eight apps:

- **Place**: a mosque, restaurant, butcher or shop
- **Person**: holds one or more roles (teacher, student, organizer, reviewer)
- **Organization**: a mosque association, school or business
- **Event**
- **Content**: a verse, hadith, lesson or learning path
- **Review**: attaches to any of the above

Example: a mosque association is an Organization that runs a Place, hosts Events and employs Teachers, and is the "local expert" Mihrab already refers people to.

## Decisions

| Date       | Decision                                                                 | Why                                                                                                   |
| ---------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 2026-11-14 | Pilot region: all of Switzerland                                         | The mosque directory and prayer times already cover the country.                                       |
| 2026-11-14 | Business model: a mix of commercial and non-profit                       | The daily core stays free, with no ads and no sale of data. Income later from listings and commission. |
| 2026-11-14 | Mihrab is the knowledge area inside a bigger brand                       | The platform is wider than knowledge. The umbrella name is not chosen yet.                             |
| 2026-11-14 | One person builds it for now; a team comes later                         | So nothing may depend on daily moderation until there are people to do it.                             |
| 2026-11-15 | Build a proof of concept first, with every area, on Helix Foundry        | To see and show the whole vision before paying for a production build.                                 |
| 2026-11-15 | Production is a separate build on a proper web stack                     | Foundry serves one person on one computer, with no sign-in, and must not be exposed to the internet.   |
| 2026-11-15 | The PoC has a mock sign-in, a welcome page and Home                      | To show the journey of a new visitor from the first page onward.                                       |
| 2026-11-15 | Register asks "What brings you here?", not for the person's religion     | Religion is sensitive personal data. Interests are enough to arrange Home.                             |
| 2026-11-15 | Halal places come from OpenStreetMap only; none are invented or guessed  | A wrong halal claim does harm. A kebab shop is not listed as halal unless a mapper tagged it so.       |
| 2026-11-15 | Each halal listing shows what its claim rests on                         | There is no single halal standard, so the person must be able to judge the claim.                      |
| 2026-11-16 | Members can add a missing place, and must say what its halal claim rests on | OpenStreetMap misses most of what local Muslims know. Three places the owner uses were absent.      |
| 2026-11-16 | No sample reviews on real places                                         | An invented review of a real business misleads, even when it is labelled as a sample.                  |
| 2026-11-16 | Reviews are stars from 1 to 5 with optional text, for places and mosques | Scholars and teachers will get endorsements, not stars, when their areas are built.                    |
| 2026-11-16 | Sample events name a city but no real organisation, venue or address     | An invented event must not look as if a real mosque or business is holding it.                         |
| 2026-11-16 | Only someone who marked "I attended" can review an event, after it starts | A review of an event should come from a person who was there. The server enforces it.                  |
| 2026-11-16 | A lesson is one sentence of ours plus the verses and hadith, word for word | The teaching comes from the sources, not from text we wrote. It keeps the platform out of giving rulings. |
| 2026-11-16 | Recitation audio comes from the Islamic Network CDN, reciter Mishary Alafasy | A free, widely used source, from the same organisation as the prayer times. One reciter keeps it simple. |
| 2026-11-16 | Memorization is self-checked; the app does not judge a recitation        | Judging recitation needs a qualified teacher. Automatic feedback is hard to get right and stays planned. |
| 2026-11-27 | Teachers, imams and students get endorsements, not star ratings          | Rating scholars invites defamation and clashes with adab. An endorsement says how someone knows them.  |
| 2026-11-27 | Sample profiles have a first name, an initial and a city; no contact     | An invented profile must not resemble or reach a real person.                                          |
| 2026-11-27 | A profile shows postcode and city only, never a street address           | People's homes stay private. The postcode is enough for distance.                                      |
| 2026-11-27 | Contact happens by the person's own email or phone; the platform sends nothing | No messaging system to moderate while the team is one person.                                     |
| 2026-11-27 | Nikah shows sample profiles only; a member's own profile is never shown to anyone | The riskiest area. A proof of concept must not become a real matchmaking service by accident.     |
| 2026-11-27 | No photos and no names in Nikah; others see age, canton and what is written | Privacy and modesty, and less material for scams.                                                      |
| 2026-11-27 | A woman names her wali; every introduction request confirms the family knows | Introductions go through the family, as the principles promise.                                       |
| 2026-11-27 | Introductions instead of chat; contact is shared only when both sides agree | No private messaging between strangers to moderate.                                                    |
| 2026-11-27 | Nikah is for people of 18 and over, and is entered through a page of its rules | Adults only, and everyone sees what the area is for before using it.                                   |

### Still open

- **The umbrella name.** "Noor" (نور) is a working title, set in one place: `PLATFORM` in `apps/web/src/platform/config.ts`. Check the `.ch` domain and the Swiss trademark before settling.
- **The legal form** (association, company or both). It needs a Swiss advisor, and can wait until there is money to handle.
- **The production stack and hosting.**

## PoC steps

| Step | What                                              | State               |
| ---- | ------------------------------------------------- | ------------------- |
| 0    | Knowledge (Mihrab), prayer times, Swiss directory | Done                |
| 1    | Welcome, mock sign-in and register, Home          | Done (15 Nov 2026)  |
| 2    | Find: halal places, and a page for mosques        | Done (15 Nov 2026)  |
| 3    | Reviews, and adding a place                       | Done (16 Nov 2026)  |
| 4    | Gather: events                                    | Done (16 Nov 2026)  |
| 5    | Learn, and Qur'an memorization                    | Done (16 Nov 2026)  |
| 6    | Connect: teachers                                 | Done (27 Nov 2026)  |
| 7    | Nikah, with sample profiles only                  | Done (27 Nov 2026)  |

Rules for every step:

- Anything invented is labelled "sample" on screen.
- No real people appear in Nikah.
- The AI recitation tutor and live human lessons stay placeholders: both are too large for a PoC.

## What is real and what is mock

| Part                           | In the PoC                                                                                                              | In production                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Sign-in and register           | Mock. Any details work. The password field is never read. Name, email and interests stay in the browser's local storage. | Real accounts: verified email, hashed passwords or passkeys, sessions on the server.             |
| The sign-in gate               | Checked in the browser only. The API is open to anyone on this computer.                                                | Checked on the server for every request.                                                         |
| Users                          | One person on one computer.                                                                                             | Many users, with roles and permissions.                                                          |
| Prayer times                   | Real, from AlAdhan.com through the API.                                                                                 | The same, plus mosque timetables where a mosque publishes one.                                   |
| Knowledge (Mihrab)             | Real.                                                                                                                   | The same, with a daily limit per visitor, since each question costs money.                       |
| Halal places                   | Real: 57 places from OpenStreetMap (15 November 2026) and 5 added by hand as member reports. None is a certificate.              | The same as a seed, plus places added and claimed by owners and users, and certificates where a certifier confirms them. |
| Reviews                        | Real and stored, but only the one person on this computer writes them. The author is the mock sign-in's name. Anyone using the app can add or remove them. | Tied to a verified account. One review per person and place. Reporting, moderation, and the owner's right to reply. |
| Places added by members        | Real and stored. Shown at once, labelled "Member report". The address is checked against OpenStreetMap; nothing else is. | A review queue before a place goes public, duplicate detection, and owners who can claim their listing. |
| Events                         | Ten invented events, labelled "Sample", dated from today so some are always ahead and two behind. Events a member adds are real and stored. | Events posted by organisations with an account, checked before they go public. |
| "I'm interested" and "I attended" | Stored under the mock sign-in's name. Anyone can say they attended.                                               | Real sign-ups, with places limited where needed, and attendance confirmed by the organiser.      |
| Paid events                    | The price is shown as text. Nothing is sold.                                                                            | Tickets and payment, with the organiser paid out and refunds handled.                            |
| Learning paths                 | Real: 19 lessons in three paths, in three languages, each citing verses and hadith from the corpus. Written by the builder, not reviewed by a scholar. | Reviewed and signed off by qualified teachers. More paths, with levels, quizzes and material made for children. |
| Qur'an memorization            | Real: every surah, with audio, marking verses as memorized, and a review schedule kept for each person.                 | A choice of reciters, offline audio, reminders on the phone, and a teacher who can follow a student's progress. |
| Tutor, AI or human             | Not built. The Learn page says so.                                                                                      | Human tutors come with Connect and booking. AI feedback on recitation only if it proves reliable. |
| Teacher and student profiles   | Eight invented samples, labelled and not contactable. Profiles a member makes are real and stored, with the contact they choose to give. Anyone on this computer can make one. | Verified identity. Teachers of children checked (a Swiss criminal record extract for work with children, references). Profiles reviewed before they go public. |
| Endorsements                   | Stored under the mock sign-in's name. One per member and profile.                                                       | Tied to verified accounts; endorsements from institutions, which carry more weight.               |
| Booking and paying a teacher   | Not built.                                                                                                              | Scheduling, payment, and reviews after a booked lesson.                                           |
| Nikah profiles                 | Ten invented samples, labelled. A member's own profile is stored but shown to nobody.                                    | Verified identity and age, checked by a person before a profile goes live. Women's profiles visible only to verified men, and the reverse. |
| Introduction requests          | Stored, never answered. Samples cannot reply.                                                                           | Sent to the wali or family first; accepted or declined; contact shared only after both agree.      |
| Safety in Nikah                | A list of warning signs.                                                                                                | Reporting and blocking, a moderation team, scam detection, and the option to hide a profile at once. |
| Mosque and expert directory    | Real Swiss data.                                                                                                        | The same, with listings that mosques can claim and correct.                                      |
| Areas marked "Planned"         | A page that says what the area will hold.                                                                               | Built.                                                                                           |

## Step 1: what was built

Code is in `apps/web/src/platform/`:

| File           | Holds                                                                                |
| -------------- | ------------------------------------------------------------------------------------ |
| `config.ts`    | The platform name, the list of areas and the mock session                            |
| `Platform.tsx` | The welcome page, sign-in, register, Home and the pages for planned areas            |
| `i18n.ts`      | Every string, in English, German and Arabic                                          |
| `platform.css` | Styles. Colours come from `styles/mihrab-theme.css`.                                 |

Routes, registered in `apps/web/src/main.tsx`:

| Address      | Page                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------- |
| `/welcome`   | What the platform is, its areas, its promises, and the Register and Sign in buttons       |
| `/register`  | Name, email, password and "What brings you here?"                                         |
| `/login`     | Email and password                                                                        |
| `/home`      | Greeting, today's prayer times, shortcuts into Knowledge, and a card for each area        |
| `/areas/:id` | A planned area: what it will hold and which step builds it                                |
| `/mihrab/*`  | Knowledge. It now sits behind the same sign-in and has a link back to Home.               |

Behaviour worth keeping in the rebuild:

- A visitor who is not signed in is sent to `/welcome`, and after signing in or registering lands on the page they first asked for.
- "Look around as a guest" signs in without any details.
- Home lists the areas chosen at registration first.
- Language and theme are shared by every area. The city chosen for prayer times on Home is the one Mihrab's prayer clock uses.
- Foundry's own screens stay at `/`. They are the back office, not part of the platform.

## Step 2: what was built

The Find area, at `/find/mosques` and `/find/halal`. Code is in `apps/web/src/platform/Find.tsx`, `apps/api/src/routes/places.ts` and `scripts/ingest_halal_places.py`.

- **Search** by postcode, city, canton, name or cuisine. Every word typed must match.
- **Sorting.** Nearest first, measured from the city chosen for prayer times or from the person's own position, or alphabetical.
- **Halal filters.** Restaurants, butchers or shops, and the halal status.
- **Map.** Choosing a place shows it on an OpenStreetMap map, with links for directions and to the map entry. The map loads only after a place is chosen, and is given the place's position, never the person's.
- **Mosques** come from the Swiss directory that Mihrab's "Ask a Local Expert" already uses (`GET /api/experts/switzerland?type=mosque`).

Halal status, as shown on each listing:

| Status        | Means                                                                 | From the OpenStreetMap tags                    |
| ------------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| Halal only    | Mappers report that everything served or sold is halal                | `diet:halal=only`, or a butcher tagged halal   |
| Halal options | Mappers report that halal food is offered alongside other food        | `diet:halal=yes`, or a halal cuisine tag       |
| Halal by name | Only the place's own name says halal                                  | No halal tag; "halal" in the name              |
| Member report | A member of the platform reports the place as halal                   | Not from OpenStreetMap: `MEMBER_PLACES` in the script |

The API is `GET /api/places/halal?q=&category=&status=&lat=&lon=`. It returns up to 100 places and the total number that match.

To refresh the data, stop the app, run `python3 scripts/ingest_halal_places.py`, and start the app again. The script asks OpenStreetMap's Overpass service for the places and Nominatim for missing cantons and postcodes.

What the 57 places tell us: OpenStreetMap alone is too thin for a real halal guide (Bern 16, Vaud 14, Zürich 10, and many cantons none). It is a starting seed. Production needs listings from owners, mosques and users, which is why the corrections queue and reviews matter.

Three places the owner knows were missing, which shows the gap (16 November 2026):

- **Islamisches Zentrum Zürich, Glattbrugg** was not in OpenStreetMap at all. It was added by hand to the curated list in `scripts/ingest_swiss_directory.py`, with details from its own website.
- **Optimal Food, Rümlang** and **AKSA Food** (four branches) are in OpenStreetMap as shops, but nobody tagged them halal, and their websites do not say halal. They were added to `MEMBER_PLACES` in `scripts/ingest_halal_places.py` and show as "Member report".

A form for adding a place came in step 3. The six entries above stay in the two scripts.

## Step 3: what was built

Reviews and member places, both in the Find area. Code is in `apps/web/src/platform/Community.tsx`, `apps/web/src/platform/api.ts`, `apps/api/src/services/platformCommunity.ts`, `apps/api/src/routes/platform.ts` and `packages/shared/src/platform.ts`.

- **Reviews.** Choosing a place shows its reviews under the map, with a form: one to five stars and optional text. Each card in the list shows the average and the number of reviews. A person can remove a review written under their own name.
- **Add a place.** The **Add a place** button opens a form for a mosque, restaurant, butcher or shop: name, street, postcode, city, and optional phone, website and email. For anything but a mosque, the member must say what the halal claim rests on: the owner or staff said so, they saw a certificate (and may name the certifier), or it is known in the community.
- **Where it shows.** A member's place appears in Find at once, beside the others, labelled "Member report" (or "Member" for a mosque) with the name of who added it and what they said the claim rests on. A member's mosque also appears in Mihrab's "Ask a Local Expert".
- **The address** is looked up with OpenStreetMap's Nominatim service, which gives the map position and the canton. An address it does not know is refused. Only the address is sent.
- **Removing.** A member's place can be removed in the app, and its reviews go with it. Places from OpenStreetMap and from the scripts cannot be removed there.

Storage: both live in Foundry's store (HelixDB), in a scope named `platform`, as records of kind `platformReview` and `platformPlace`. A review points at what it is about by id (`place:…` or `inst:…`), so the same reviews can attach to events and teachers later.

| API                                            | Does                                               |
| ---------------------------------------------- | -------------------------------------------------- |
| `GET /api/platform/reviews?subject=ID`         | Reviews of one place, newest first, with the average |
| `GET /api/platform/reviews/summary?ids=A,B`    | Count and average for many places                  |
| `POST /api/platform/reviews`                   | Add a review                                       |
| `DELETE /api/platform/reviews/:id`             | Remove a review                                    |
| `POST /api/platform/places`                    | Add a place                                        |
| `DELETE /api/platform/places/:id`              | Remove a member's place and its reviews            |

Not built: correcting an existing place, replying to a review, and reporting a review or place. Production needs all three.

## Step 4: what was built

The Gather area, at `/gather` (upcoming) and `/gather/past`. Code is in `apps/web/src/platform/Gather.tsx`, `apps/api/src/services/platformEvents.ts` and `apps/api/src/services/sampleEvents.ts`.

- **The list.** Events in date order, with search by title, city, canton or postcode, and a filter by kind: faith, learning, health, fitness, social, trips.
- **Sample events.** Ten invented events show how the area works. Each is labelled "Sample", is in the three languages, and names only a city. Their dates are counted from today.
- **Interest.** Before an event, **I'm interested**; after it, **I attended**. The card shows how many people did.
- **Reviews.** Reviews of an event are open only after it has started, and only to someone who marked that they attended. The same reviews as for places are used.
- **Add an event.** A form for a real event: title, kind, date and times, venue and address, organiser, price and description. The address is looked up on OpenStreetMap, as for places. A member's event shows a map and can be removed, with its reviews.
- **Home** shows the next three events.

Dates and times are wall-clock times in Switzerland, kept as text (`2026-11-18`, `19:00`), so they do not shift with the viewer's own timezone.

Storage: member events are records of kind `platformEvent`, and who is interested is one `platformInterest` record for each event, both in the `platform` scope.

| API                                             | Does                                                         |
| ----------------------------------------------- | ------------------------------------------------------------ |
| `GET /api/platform/events?when=&q=&category=`   | Events, upcoming (the default) or past, with `lang` and `viewer` |
| `POST /api/platform/events`                     | Add an event                                                 |
| `DELETE /api/platform/events/:id`               | Remove a member's event, with its interest and reviews       |
| `POST /api/platform/events/interest`            | Turn "I'm interested" or "I attended" on or off              |

Not built: editing an event, repeating events, a limit on places, events tied to a mosque in the directory, a calendar export, and trips as bookable packages (which need a licensed travel partner).

## Step 5: what was built

The Learn area, at `/learn`. Code is in `apps/web/src/platform/Learn.tsx`, `packages/shared/src/learning.ts` and `apps/api/src/services/platformLearning.ts`.

**Learning paths** (`/learn/path/:id`)

| Path                          | For                                             | Lessons |
| ----------------------------- | ----------------------------------------------- | ------- |
| Islam for the curious         | Anyone who wants to know what Muslims believe   | 6       |
| First steps for new Muslims   | People who have just embraced Islam             | 7       |
| For children                  | A parent or teacher reading with a child        | 6       |

A lesson has a title, one sentence on what it is about, and a list of verses and hadith by their ids in the corpus. Opening a lesson shows those sources word for word, each with a link into Mihrab's Library. A lesson can be marked as done. The lessons are defined in `LEARNING_PATHS`; all 62 sources they cite were checked against the corpus on 16 November 2026.

**Qur'an memorization** (`/learn/quran`)

- **Surahs.** All 114, with a search by name or number and a short list of good ones to start with. Each shows how many of its verses are memorized.
- **A surah** (`/learn/quran/:number`). Each verse in Arabic with its English or German translation, a button to listen, and **I know this by heart**. The whole surah can be played, with each verse repeated one, three or five times. The text can be hidden for self-testing.
- **Review** (`/learn/quran/review`). Verses due today come up one at a time, hidden. The person recites from memory, shows the verse, and answers **I knew it** or **I need more practice**. Home shows a reminder when verses are due.
- **The schedule.** A verse comes back after 1, 3, 7, 14, 30, 60 and then 120 days while it is still known. One that slipped comes back the next day.

Things to know:

- **Audio** plays in the browser straight from `cdn.islamic.network`, one file for each verse. The request shows that service which verse was played, and nothing else.
- **Verse 1 includes the Basmala.** The corpus holds the Basmala joined to the first verse of each surah, and the audio matches it.
- **Arabic.** The corpus has English and German translations only, so the Arabic interface shows the Arabic text alone.

Storage: one record of kind `platformLearning` for each person, in the `platform` scope, holding the lessons done and each memorized verse with its stage and due date.

| API                                  | Does                                                    |
| ------------------------------------ | ------------------------------------------------------- |
| `GET /api/platform/learn?viewer=`    | Lessons done, memorized verses, and today's date        |
| `POST /api/platform/learn/lesson`    | Mark a lesson done, or not                              |
| `POST /api/platform/learn/ayah`      | `memorize`, `knew`, `again` or `forget` for one verse   |

Not built: quizzes, a child's own account under a parent, a choice of reciter, word-by-word highlighting, and any check of the recitation itself.

## Step 6: what was built

The Connect area, at `/connect` (people) and `/connect/organisations`. Code is in `apps/web/src/platform/Connect.tsx`, `apps/api/src/services/platformPeople.ts` and `apps/api/src/services/samplePeople.ts`.

- **People.** Profiles of teachers, imams or scholars, and students. Each has a one-line headline, subjects, who they teach (women, men, children), languages, in person or online, and a postcode and city. Nearest first, from the city chosen for prayer times.
- **Filters.** Role, subject, language, women or men teachers, who they teach, and online.
- **Sample profiles.** Eight invented ones, in three languages, labelled "Sample". They cannot be contacted.
- **Make my profile.** A member makes their own profile. The postcode is looked up on OpenStreetMap, without a street. Contact details are optional. Only the member who made a profile can remove it.
- **Contact.** An email draft in Gmail or the mail app (the choice made in Mihrab's expert finder), or a phone call. Nothing is sent from the platform.
- **Endorsements.** Instead of stars, a member says how they know the person: studied with them, teaches or works with them, or knows them from the community, with an optional note. One per member and profile; a member cannot endorse their own.
- **Teachers of children** show a note: they are not checked in this preview, meet in a public place, and a parent should be present.
- **Organisations.** The federations, chaplaincies, academic institutes and cultural centres from the Swiss directory, with their contact details. Mosques stay in Find.

Storage: records of kind `platformPerson` and `platformEndorsement` in the `platform` scope.

| API                                                | Does                                             |
| -------------------------------------------------- | ------------------------------------------------ |
| `GET /api/platform/people?role=&subject=&audience=&language=&gender=&online=&q=` | Profiles, with `lang`, `viewer`, `lat` and `lon` |
| `POST /api/platform/people`                        | Make a profile                                   |
| `DELETE /api/platform/people/:id?viewer=`          | Remove one's own profile and its endorsements    |
| `GET /api/platform/endorsements?person=`           | Endorsements of a profile                        |
| `POST /api/platform/endorsements`                  | Endorse a profile (replaces one's earlier one)   |
| `DELETE /api/platform/endorsements/:id?viewer=`    | Remove one's own endorsement                     |

Not built: editing a profile, a photo, messaging inside the platform, booking and paying for lessons, linking a teacher to an organisation in the directory, and any check of who a person is.

## Step 7: what was built

The Nikah area, at `/nikah`. Code is in `apps/web/src/platform/Nikah.tsx`, `packages/shared/src/nikah.ts`, `apps/api/src/services/platformNikah.ts` and `apps/api/src/services/sampleNikah.ts`.

- **The rules first.** The area opens on a page that says what it is for and how it works: for marriage only, with the family involved, private, introductions instead of chat. To continue, a person ticks that they are 18 or older, that they seek marriage and will involve their family, and that every profile here is a sample. The choice is kept in the browser.
- **My profile.** Gender, year of birth (adults only), canton, marital status, children, languages, about me, what I am looking for, and who they hope to meet (age range and cantons). A woman names her wali (father, brother, uncle and so on); for a man it is optional. The wali's name is never shown. The profile can be changed or deleted; deleting it also deletes every request sent.
- **Suggestions.** Only sample profiles of the other gender, within the age range and cantons chosen, those sharing a language first. Each shows "Sister in ZH, 28" or "Brother in BE, 31", marital status, children, the wali's relation, languages, and what the person wrote. No names and no photos.
- **Introduction requests.** A short message, and a box confirming that the wali or family knows. One request for each profile. Requests are listed under My requests, where they can be withdrawn; samples never answer.
- **Safety.** Every page lists warning signs: never send money or documents, meet first with the family in a public place, beware of pressure or secrecy.

Storage: one record of kind `platformNikahProfile` for each person and one `platformNikahIntro` for each request, in the `platform` scope.

| API                                                    | Does                                                |
| ------------------------------------------------------ | --------------------------------------------------- |
| `GET /api/platform/nikah/profile?viewer=`              | One's own profile, or null                          |
| `PUT /api/platform/nikah/profile`                      | Make or change it                                   |
| `DELETE /api/platform/nikah/profile?viewer=`           | Delete it, with every request sent                  |
| `GET /api/platform/nikah/suggestions?viewer=&anyCanton=&sharedLanguage=` | Sample profiles that fit one's wishes |
| `GET /api/platform/nikah/introductions?viewer=`        | Requests sent                                       |
| `POST /api/platform/nikah/introductions`               | Ask for an introduction                             |
| `DELETE /api/platform/nikah/introductions/:id?viewer=` | Withdraw a request                                  |

Not built, and needed before any real use: identity and age checks, a review of every profile by a person, answering requests, involving the wali by contact, reporting and blocking, and moderation. The production plan keeps Nikah last, and possibly under its own brand.

## The proof of concept is complete

All seven steps are built: Knowledge (Mihrab), Home and sign-in, Find, reviews and member places, Gather, Learn, Connect and Nikah. Everything runs on one computer in Helix Foundry, for one person. The next decisions are in the open questions above: the umbrella name, the legal form, and the stack and hosting for the production build.

## Notes for the production build

- **Privacy.** Using the platform reveals a person's religion, which Swiss data protection law and the EU's GDPR treat as sensitive data. No ad trackers, no sale of data, and collect as little as possible. Take legal advice before launch.
- **Halal claims.** There is no single standard. Each listing must show what its claim rests on: a certificate and its issuer, the owner's declaration, or a community report.
- **Children.** Live teaching of children needs vetted tutors, parent accounts, and lessons that are recorded or attended by a parent.
- **Nikah.** The riskiest area: scams, identity checks, wali involvement, women's safety and heavy moderation. Build it last, and consider a separate brand.
- **Religious authority.** The platform shows sources and connects people with scholars. It does not issue fatwas.
- **Languages.** Albanian, Bosnian and Turkish matter as much as Arabic for Swiss Muslims, alongside German, French, Italian and English.
- **Mobile.** Prayer notifications and the adhan need a phone app, or at least an installable web app.
- **Order of launch.** Start with what helps one person alone (prayer times, mosques, knowledge, halal places). Tutoring, paid events and nikah need both sides present, so they come after there is an audience.
