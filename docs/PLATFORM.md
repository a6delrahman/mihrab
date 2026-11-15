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

### Still open

- **The umbrella name.** "Noor" (نور) is a working title, set in one place: `PLATFORM` in `apps/web/src/platform/config.ts`. Check the `.ch` domain and the Swiss trademark before settling.
- **The legal form** (association, company or both). It needs a Swiss advisor, and can wait until there is money to handle.
- **The production stack and hosting.**

## PoC steps

| Step | What                                              | State               |
| ---- | ------------------------------------------------- | ------------------- |
| 0    | Knowledge (Mihrab), prayer times, Swiss directory | Done                |
| 1    | Welcome, mock sign-in and register, Home          | Done (15 Nov 2026)  |
| 2    | Find: halal places, and a page for mosques        | Next                |
| 3    | Reviews                                           |                     |
| 4    | Gather: events                                    |                     |
| 5    | Learn, and Qur'an memorization                    |                     |
| 6    | Connect: teachers                                 |                     |
| 7    | Nikah, with sample profiles only                  |                     |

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

## Notes for the production build

- **Privacy.** Using the platform reveals a person's religion, which Swiss data protection law and the EU's GDPR treat as sensitive data. No ad trackers, no sale of data, and collect as little as possible. Take legal advice before launch.
- **Halal claims.** There is no single standard. Each listing must show what its claim rests on: a certificate and its issuer, the owner's declaration, or a community report.
- **Children.** Live teaching of children needs vetted tutors, parent accounts, and lessons that are recorded or attended by a parent.
- **Nikah.** The riskiest area: scams, identity checks, wali involvement, women's safety and heavy moderation. Build it last, and consider a separate brand.
- **Religious authority.** The platform shows sources and connects people with scholars. It does not issue fatwas.
- **Languages.** Albanian, Bosnian and Turkish matter as much as Arabic for Swiss Muslims, alongside German, French, Italian and English.
- **Mobile.** Prayer notifications and the adhan need a phone app, or at least an installable web app.
- **Order of launch.** Start with what helps one person alone (prayer times, mosques, knowledge, halal places). Tutoring, paid events and nikah need both sides present, so they come after there is an audience.
