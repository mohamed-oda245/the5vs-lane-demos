# the5vs lane demos: WhatsApp assistants for restaurants, real estate offices, gyms and salons

Four WhatsApp-style assistants on one engine, for the trades the5vs sells into. Each one is bilingual (Egyptian Arabic, English and Franco-Arab written in Latin letters) and finishes a real job instead of answering questions: a confirmed table, a booked viewing, a booked trial session, a booked appointment with a stylist.

Everything here is a demo. The businesses are invented, the menus, listings, coaches and stylists do not exist, the chat page only imitates WhatsApp, and no message ever reaches a real business or a real WhatsApp number.

## Live demos

| Lane | Demo | What the conversation ends with |
| --- | --- | --- |
| Restaurant / café (Laymoun Café) | https://the5vs-lane-demos.vercel.app/restaurant | A table reservation with a reference, or the nearest free slot when the one asked for is full |
| Real estate office (Dar Real Estate) | https://the5vs-lane-demos.vercel.app/realestate | A viewing appointment after qualifying budget, area and bedrooms |
| Gym (Plus Gym) | https://the5vs-lane-demos.vercel.app/gym | A free trial session with a coach |
| Salon (Lamsa Salon) | https://the5vs-lane-demos.vercel.app/salon | An appointment with a named stylist and a booking reference, or the nearest free time when that stylist is booked |

| Real gym (Binous Gym, Dubai) | https://the5vs-lane-demos.vercel.app/binous-gym | A visit or coach-session request with a reference, for the front desk to confirm |
| Real barbershop (Hesham Rabea, Cairo) | https://the5vs-lane-demos.vercel.app/hesham-rabea | A service-and-time request at a chosen branch, for the branch to confirm |

`https://the5vs-lane-demos.vercel.app/` opens the restaurant lane.

The last two are not invented businesses. They are built from a JSON config of what each business publishes on its own site, and the page says plainly that it is a the5vs demo and not affiliated with them. See [Demos for a real business](#demos-for-a-real-business).

The clinic demo that came before this one is a separate repo: [clinic-whatsapp-assistant](https://github.com/mohamed-oda245/clinic-whatsapp-assistant).

## What each lane does

1. **Restaurant (كافيه ليمون / Laymoun Café)** → a table reservation with a reference, or the nearest free times when the slot asked for is full.
   - Table inventory per 30-minute slot, so Friday and Saturday evenings come back full instead of promising a table the café does not have.
   - Parties of 9 or more go to an events team with a callback. A table is held 15 minutes.
   - Explains the 12% service charge and the weekend terrace minimum, answers the menu with prices, and cancels or moves a booking by reference.
2. **Real estate (دار للعقارات / Dar Real Estate)** → a viewing appointment after qualifying budget, area and bedrooms.
   - Ranks a 240-listing sale catalogue with a trained two-tower model (`lib/reco.js`, weights in `data/reco-bundle.json`) and shows size, delivery, features and the reason each match placed where it did.
   - Viewing slots run Saturday to Thursday, 11 AM to 6 PM, two per hour, closed Friday.
   - Rentals come from the smaller rent list in the lane file, because the catalogue holds sale prices only. When nothing meets the stated requirements it logs the criteria and takes a name and number for the consultant, instead of inventing a listing or passing off a near miss as a match.
3. **Gym (جيم بلس / Plus Gym)** → a free 30-minute trial with a coach, on a calendar whose evening peak is already full, so it offers the next open time.
   - Answers membership and personal-training prices, the class schedule, women-only hours, freezing, cancellation notice and student pricing.
4. **Salon (صالون لمسة / Lamsa Salon)** → an appointment with a named stylist and a reference, or the nearest free time when the one asked for is taken.
   - The service picks the stylists who can do it (a men's cut only goes to Hany), so the calendar is per stylist, not one shop-wide diary.
   - 6 to 8 PM is already full with every stylist, so an evening request comes back with the next open time instead of a slot the salon cannot honour. Friday opens at 2 PM.
   - Answers the service list with prices and durations, the team, hours, address, deposit and cancellation rules, kids' cuts and bridal packages, and cancels or moves an appointment by reference or phone number.

## What the four share

- **Language.** Detects Arabic, English and Franco-Arab, and follows the user when they switch mid-conversation.
- **No dead ends.** Every reply is checked: never empty, never a refusal ("I can't", "I don't know", "مش عارف"), never the error placeholder. With no LLM key, off-script questions get the lane's own scripted replies, and that is the path the tests cover.
- **One engine, four configs.** A lane is one file under `lib/lanes/`; the engine and the language handling in `lib/core.js` are shared.

## What is in the repo

```
api/chat.js          Vercel serverless handler: GET lane meta, POST a message
server.js            Plain Node http server with the same routes, for local use
lib/engine.js        Conversation engine: turns a message into replies for a lane
lib/core.js          Shared helpers: Arabic/English language detection, numbers, dates, refusals
lib/llm.js           Optional free-tier LLM fallback for off-script questions
lib/page.js          Serves the chat page with the lane's name, chips and footer
lib/lanes/*.js       One invented lane per file: all of that demo business's content and flows
lib/templates/       Config-driven templates for a real business: business.js (shared engine),
                     gym.js and salon.js (what a gym or a salon is asked about)
lib/businesses.js    Loads data/businesses/*.json, validates it, builds one lane per business
data/businesses/     One JSON config per real business: services, prices, hours, branches, sources
test/businesses.js   Business suite: facts, the request-not-a-slot booking, and no invented numbers
lib/reco.js          JS port of the real-estate sale ranker
data/reco-bundle.json    Trained ranker weights and the 240-listing catalogue
data/reco-reference.json  Python output the port is checked against
public/index.html    The chat page (WhatsApp-style, no build step)
test/lanes.js        Conversation suite, drives the engine directly
test/salon.js        Salon calendar suite: double bookings, cancels, moves, the evening peak
test/matrix.js       HTTP suite, drives a running server
test/reco.js         Ranker parity suite, JS against Python's output
.github/workflows/ci.yml  Runs all four suites on every push
```

Stack: Node.js 18 or newer, zero runtime dependencies, no build step. The same code runs as a Vercel function (`api/`) and as a local `http` server (`server.js`).

## Run it

```bash
git clone https://github.com/mohamed-oda245/the5vs-lane-demos
cd the5vs-lane-demos
node server.js       # http://localhost:3000/restaurant , /realestate , /gym , /salon
```

`PORT` changes the port. No `npm install` is needed: there are no dependencies.

Optional LLM fallback for questions outside the scripted intents: set `GROQ_API_KEY`, `GEMINI_API_KEY` or `OPENAI_API_KEY` (any OpenAI-compatible endpoint works, see `lib/llm.js`). Without a key the lanes answer off-topic messages from their own scripted replies, and that is the path the tests cover.

## Tests

```bash
npm test                 # conversation suite: node test/lanes.js
node test/salon.js       # salon calendar suite
node test/reco.js        # ranker parity with the Python output
node server.js &         # the HTTP suite needs a server
npm run test:server      # node test/matrix.js, defaults to http://localhost:3000
```

The calendar is pinned in the suites, not left to the day you run them. Several rules depend on the weekday (Friday opens at 2 PM for the salon, the 6 to 8 PM stylist peak runs Saturday and Sunday to Thursday, Friday is closed for viewings), so a scenario that says "tomorrow" means a different day depending on when you run it. `test/lanes.js` and `test/salon.js` set `T5VS_NOW=2026-12-09T10:00:00+02:00`, a Wednesday, before they load the engine, so "tomorrow" is always a Thursday. The HTTP suite talks to a server it does not control, so it names its days outright ("on thursday at 7pm") instead of saying "tomorrow", and needs no pin:

```bash
node server.js &
npm run test:server
```

Unset, the live demo uses the real date, which is what a visitor should get. Set, every run is the same run, whatever day it is.

Run with Node 22.23.5 and no LLM key set, on the commit that added the salon lane:

| Suite | What it ran | What it covers |
| --- | --- | --- |
| `test/lanes.js` | 1,079 checks over 122 conversation scenarios | Full bookings in both languages, one-message bookings, Franco-Arab and typo-heavy input, full-slot handling, party-size policy, cancellation by reference, off-topic and adversarial input, and on every single reply: never empty, never a refusal ("I can't", "I don't know", "مش عارف"), never the error placeholder |
| `test/salon.js` | 20 checks | The stylist calendar itself: a booked slot refuses the next client, "whoever is free" falls through the stylists who can do the service, cancelling by reference or phone frees the slot and a cancelled reference is not found twice, moving holds the new slot and releases the old one, 6 to 8 PM is full for every stylist, Friday 7 PM is bookable |
| `test/reco.js` | 20 checks | The JS ranker matches the Python implementation's user vectors and scores, listing by listing |
| `test/matrix.js` | 47 HTTP checks over 25 scenarios | The important paths over HTTP against a running server; fails on the error placeholder or on two identical replies in a row |

`test/matrix.js` takes a base URL as its argument (`node test/matrix.js http://localhost:3000`). It needs the server up; the other three do not.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and every pull request: it starts a Node 20 runner, runs `test/lanes.js`, `test/salon.js` and `test/reco.js`, boots `server.js`, waits for it to answer, runs `test/matrix.js` against it, and stops the server. A red run means one of the four suites failed.

Nothing is skipped in CI. The suites are the same commands you run locally, they need no secrets, and the server the HTTP suite talks to is the same `server.js`. The one path CI does not exercise is the LLM fallback, because that needs a key; it is off by default and the scripted replies are what the suites assert on.

The counts in the table above are from a run on that commit, not estimates. If a lane change moves them, the README needs the new numbers; CI tells you when a suite fails but it cannot tell you that this file is stale.

## Demos for a real business

A real business is a config entry and a deploy, not a build. `data/businesses/<slug>.json` holds
everything the assistant is allowed to say about that business, and `lib/templates/` holds the
conversation. Two are live:

| Config | Business | Lane | Currency |
| --- | --- | --- | --- |
| `data/businesses/binous-gym.json` | Binous Gym, Al Quoz, Dubai | gym | AED |
| `data/businesses/hesham-rabea.json` | Hesham Rabea barbershops, Cairo | salon | EGP |

### What a config holds

`name`, `currency`, `hours` (per weekday, with a `closeNote` when the business's own pages disagree
about a closing time), `services` (each with an Arabic and English name, a numeric price, optional
`priceFrom`, and the keywords that match it), `programs` and `facilities` for gyms, `packages`,
`kidsNote`, `paymentNote` and `walkInNote` for salons, `branches` (name, address, phone), `team`
(named stylists or coaches, empty when the business publishes none), and `provenance`, which records
the date every value was read and the exact URLs it came from.

`lib/businesses.js` refuses to load a config that is missing a price, a source, a currency or the
not-affiliated banner, so a half-filled config cannot reach a page.

### The rules the template enforces

- **Only published values.** The assistant cannot say a price, a service, an hour or a branch that
  is not in the config, because the config is the only place those strings exist.
- **Where the business contradicts itself, the number is left out.** Binous publishes one closing
  time in its page data and another on its Google listing, and its one-year personal-training price
  appears as AED 50,000 on the cards and AED 30,000 in the footer. Hesham Rabea's services page and
  FAQ say 12 AM while its branches page says 1 AM. In each case the config carries no number, the
  assistant states what is consistent, and the front desk confirms the rest.
- **A request, never a promised slot.** These businesses book on a sheet, a phone or a system we do
  not control, so a booking ends as a logged request with a reference that the branch confirms. An
  assistant that promises a slot it cannot confirm fails in front of the owner.
- **No invented people.** Hesham Rabea publishes no barber names, so `team` is empty and the
  assistant says whoever is free takes it. Where a business does publish stylists, they go in
  `team` and the flow offers them by name.
- **Hours are checked, not just quoted.** A requested time outside that weekday's published hours
  is refused with the real hours, never accepted.

### Add another business

The one-page procedure is [docs/ADD-A-BUSINESS.md](docs/ADD-A-BUSINESS.md): where the values come
from on a typical gym or salon site, what to do when their pages disagree, and what to check before
a demo goes to a business.

In short:

1. Copy an existing config, change the slug, the names, the currency and the facts.
2. Fill `provenance.sources` with the pages you read and `provenance.checked` with the date.
3. Add a rewrite to `vercel.json` for the new slug.
4. `npm test` runs `test/businesses.js`, which fails if any reply states a number that is not in
   that business's config.

## What is stubbed, and what it does not do

- **No LLM key means no LLM.** The scripted paths are what is tested. With a key set, off-script questions go to the model; if the model refuses, errors or returns nothing, the lane's own reply is used instead.
- **Sessions are in memory** per server instance, so a cold start forgets an open conversation. Swapping the `Map` in `api/chat.js` for Redis fixes it.
- **Reservations, viewings, trials and salon appointments live in server memory**, not in a calendar or a booking system. Nothing is written to Google Calendar, a CRM or a real WhatsApp number.
- **No payments, no deposits, no card details** anywhere in the flow.
- **The WhatsApp Cloud API webhook is not in this repo.** The clinic repo has one that reuses its engine; adding it here is the same shape and would need a real number and a Meta app.
- **The menu, listings and prices are examples**, not a live feed. A real client's prices go in that lane's config file. The real-estate sale catalogue is generated from a fixed seed and the ranker was trained on hand-ranked pairs, not on client data: [realestate-reco](https://github.com/mohamed-oda245/realestate-reco) has the model, its metrics and the method.
- **The page imitates WhatsApp**; it is not the WhatsApp app and is not connected to it.

## Make it a specific business

All of a lane's content lives in its own file: `lib/lanes/restaurant.js` (menu, hours, policies, table counts), `lib/lanes/realestate.js` (rent listings, commission, viewing hours), `lib/lanes/gym.js` (plans, classes, trial hours), `lib/lanes/salon.js` (services, stylists, the per-stylist calendar), plus `lib/reco.js` for the sale ranker. Change the config, keep the engine, and the assistant becomes that business's. `lib/core.js` holds the language and number handling the lanes share, so a change there affects all four.

## Try it

Open https://the5vs-lane-demos.vercel.app/restaurant and ask for a table for four on Friday at 8 PM. Then ask the same thing in Arabic, in one message. No install, no key.

For the salon, open https://the5vs-lane-demos.vercel.app/salon and say "I want a manicure tomorrow at 7pm" — 7 PM is peak, so it offers the next open time. In Arabic: "عايزة أحجز صبغة السبت ١١ الصبح". The whole booking takes six short messages and ends with a reference you can use to cancel or move it.

## License

MIT
