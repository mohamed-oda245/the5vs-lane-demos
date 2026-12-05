# the5vs lane demos: WhatsApp assistants for restaurants, real estate and gyms

Three working WhatsApp-style assistants on one engine, for the trades the5vs sells into. Each one is bilingual (Egyptian Arabic, English, and Franco-Arab written in Latin letters), answers the questions that trade actually gets, and finishes a real job: a confirmed table, a booked viewing, a booked trial session.

**Live demos** (fictional businesses, simulated chat):

| Lane | Demo | What it closes |
| --- | --- | --- |
| Restaurant / café | https://the5vs-lane-demos.vercel.app/restaurant | A table reservation with a reference, or the nearest free slot when the one asked for is full |
| Real estate office | https://the5vs-lane-demos.vercel.app/realestate | A viewing appointment after qualifying budget, area and bedrooms |
| Gym | https://the5vs-lane-demos.vercel.app/gym | A free trial session with a coach |

The clinic demo that came before this one is a separate repo: [clinic-whatsapp-assistant](https://github.com/mohamed-oda245/clinic-whatsapp-assistant).

> Every business here is invented. Prices, addresses, listings, coaches and doctors do not exist. The chat page imitates WhatsApp; nothing is sent to a real WhatsApp number, and no message reaches a real business.

## What each lane actually does

**Restaurant (كافيه ليمون / Laymoun Café).** Takes a reservation: party size, day, time, inside or terrace, name, optional phone. It runs a table inventory per 30-minute slot, so Friday and Saturday evenings come back as full and it offers the nearest free times instead of promising a table it does not have. Parties of 9+ go to an events team with a callback. Holds a table 15 minutes, explains the 12% service charge and the terrace minimum on weekend nights, answers the menu with prices, and cancels or moves a booking by reference.

**Real estate (دار للعقارات / Dar Real Estate).** Qualifies the lead (buy or rent, area, budget, bedrooms), then ranks a 240-listing sale catalogue with a trained two-tower model (`lib/reco.js`, weights in `data/reco-bundle.json`) and shows the top matches with size, delivery, features and the reason each one placed where it did. Rentals come from the smaller rent list in the lane file, since the catalogue holds sale prices only. Books a viewing slot (Saturday to Thursday, 11 AM to 6 PM, closed Friday, two viewings per hour) and gives a reference. When nothing meets the stated requirements it logs the criteria and takes a name and number for the consultant instead of inventing a listing or offering a near miss as a match.

**Gym (جيم بلس / Plus Gym).** Books a free 30-minute trial with a coach, on a calendar with three slots an hour and the 7-8 PM peak already full, so it offers the next open time. Answers membership and personal-training prices, the class schedule, women-only hours, freezing, cancellation notice and student pricing.

## Stack

Node.js 18+, zero runtime dependencies. One conversation engine (`lib/engine.js`), one module per lane (`lib/lanes/*.js`), a static chat page (`public/index.html`), Vercel serverless functions (`api/`), and a plain `http` server (`server.js`) for local use.

## Run it

```bash
git clone https://github.com/mohamed-oda245/the5vs-lane-demos
cd the5vs-lane-demos
node server.js       # http://localhost:3000/restaurant , /realestate , /gym
npm test             # conversation suite, no network needed
```

Optional free LLM fallback: set `GROQ_API_KEY` (free tier at console.groq.com) or `GEMINI_API_KEY`. Without a key the lanes answer off-topic messages from their own scripted replies, which is the path the tests cover.

## Tests

```bash
npm test                                  # 814 checks across 104 conversation scenarios
node server.js & node test/matrix.js      # 32 HTTP checks against the local server
```

`test/lanes.js` drives the engine directly through each lane: full bookings in both languages, one-message bookings, Franco-Arab and typo-heavy input, full-slot handling, party-size policy, cancellation by reference, off-topic and adversarial input, and a check on every single reply that it is never empty and never contains refusal language ("I can't", "I don't know", "مش عارف").

`test/matrix.js` repeats the important paths over HTTP against a running server, and fails on the error placeholder or on two identical replies in a row.

Both suites pass with no LLM key set: 814/814 and 32/32.

## What is stubbed, and what it does not do

- **No LLM key means no LLM.** The scripted paths are what is tested. With a key set, off-script questions go to the model; if the model refuses, errors or returns nothing, the lane's own reply is used instead.
- **Sessions are in memory** per server instance, so a cold start forgets an open conversation. Swapping the `Map` in `api/chat.js` for Redis fixes it.
- **Reservations, viewings and trials live in server memory**, not a calendar or a booking system. Nothing is written to Google Calendar, a CRM or a real WhatsApp number yet.
- **No payments, no deposits, no card details** anywhere in the flow.
- **The WhatsApp Cloud API webhook is not included in this repo.** The clinic repo has one that reuses its engine; adding it here is the same shape and would need a real number and a Meta app.
- **The menu, listings and prices are examples**, not a live feed. A real client's prices go in the lane config file. The real-estate sale catalogue is generated from a fixed seed, and the ranker was trained on hand-ranked pairs, not on client data: `github.com/mohamed-oda245/realestate-reco` has the model, its metrics and the method behind them.
- **The page is a simulation of WhatsApp**, not the WhatsApp app.

## Make it a specific business

All of a lane's content lives in its own file: `lib/lanes/restaurant.js` (menu, hours, policies, table counts), `lib/lanes/realestate.js` (rent listings, commission, viewing hours), `lib/reco.js` (the sale ranker), `lib/lanes/gym.js` (plans, classes, trial hours). Change the config, keep the engine, and the assistant becomes that business's.

## License

MIT
