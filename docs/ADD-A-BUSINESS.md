# Add a business demo in under an hour

A demo for a real business is one JSON file plus a deploy. This is the procedure, written so
someone who did not build the template can do it from the business's own pages.

## 1. Read the pages (20 minutes)

Collect, from the business's own site and its Google listing, and nothing else:

| What | Where it usually is | Notes |
| --- | --- | --- |
| Name, city, type | Home page, footer | Keep their spelling, including the Latin brand name |
| Currency | Any price on the page | EGP, AED, SAR. If they publish no prices, stop and pick another business |
| Services and prices | `/services`, `/pricing`, `/membership`, `/classes`, a price list image | One config entry per line of their list, with a number |
| Hours | Contact page, footer, "opening hours", the Google listing | Read the whole week, including the closed day |
| Branches | `/branches`, `/contact`, "our locations" | Name, address, phone for each |
| Team | `/about`, `/team` | Only if they publish names. Most do not |
| Policies | `/faq` | Kids, payment, walk-in, cancellation, deposits |

For a gym also read programmes and equipment. For a salon also read packages, kids' cuts and
payment methods.

## 2. Write the config (20 minutes)

Copy the closest existing file in `data/businesses/` and replace the values. Every service needs
`ar`, `en`, a numeric `price`, and `kw` (the words a customer would type: Arabic, English, Franco).
Every branch needs a `phone`. Fill `provenance.sources` with the exact URLs you read and
`provenance.checked` with today's date.

## 3. When their own pages disagree (5 minutes)

They often do. The rule is that the demo shows nothing rather than picking a side:

- **A price that appears as two numbers** (cards vs footer): leave the service out entirely.
- **A closing time that differs between pages or between the site and the Google listing**: put
  `null` as the closing time for those days and explain it in `hours.closeNote`. The assistant
  states the opening time and the front desk confirms the rest.
- **A service in a menu with no published price**: leave it out. Do not guess, do not write "call us".
- **No names published**: leave `team` empty. The assistant says whoever is free takes it.
- **A policy stated two ways** (walk-in only vs booking recommended): write a `walkInNote` that is
  true under both readings.

Record each decision in `provenance.notes` so nobody later thinks it was missed.

## 4. Check before it goes anywhere near the business (10 minutes)

```bash
npm test                      # all suites, including test/businesses.js
node test/businesses.js       # the business suite alone
node server.js                # then open /<slug>
```

Then, on the running page:

1. Ask for the price of one service in Arabic and in English. Both numbers must match the config.
2. Ask for the hours. No closing time the business contradicts may appear.
3. Book end to end. It must end as a logged request with a reference, never "booked" or "confirmed".
4. Ask for a time outside the hours. It must refuse with the real hours.
5. Ask "are you a bot?" and something off-topic. No refusal, no dead end.
6. Read the banner. It must say it is a the5vs demo and not affiliated, with the date the values
   were read.

If any of those fail, the config is wrong, not the test.

## 5. Deploy

Add the slug to `vercel.json` rewrites, commit, and the Vercel project builds it. Send the business
`https://the5vs-lane-demos.vercel.app/<slug>`.

## What the suite rejects

`test/businesses.js` fails the build when:

- a config is missing a price, a currency, a source URL or the not-affiliated banner;
- a closing time is left out without a `closeNote` explaining why;
- any reply states a number that is not in that business's config;
- a booking reply claims a confirmed slot;
- an out-of-hours time is accepted;
- a gym promises a trial its config does not publish.

A config that invents a price cannot reach a business, even if the person writing it was careless.
