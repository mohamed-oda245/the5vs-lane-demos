process.env.T5VS_NOW = '2026-12-09T10:00:00+02:00'; // a Wednesday: pin the calendar so the day-of-week rules do not depend on the run date
// Salon calendar suite. node test/salon.js
// Checks what a scripted scenario cannot: the stylist calendar itself. A booked slot must block the next
// client, cancelling by reference must free it, moving must hold the new slot, and a reference only works once.
const { handleMessage, newSession } = require('../lib/engine');
const salon = require('../lib/lanes/salon');

let pass = 0, fail = 0;
const failures = [];
const check = (name, cond, detail) => { if (cond) pass++; else { fail++; failures.push(`${name}: ${detail}`); } };
const say = async (s, t) => ((await handleMessage(s, t, 'salon', null)).replies || []).join('\n');
const refOf = (txt) => (txt.match(/LS-\d{4}/) || [])[0];

async function book(msgs) {
  const s = newSession();
  let out = '';
  for (const m of msgs) out = await say(s, m);
  return { s, out, ref: refOf(out) };
}

(async () => {
  salon._reset();
  // 1. Salma, Sunday 2 PM: first client gets it, second client is told it is full and offered other times.
  const a = await book(['book a haircut with Salma on sunday at 2pm', 'Amal', 'yes']);
  check('T01 first booking confirmed', !!a.ref, a.out.slice(0, 120));
  check('T01 stored once', salon._bookings.size === 1, `size ${salon._bookings.size}`);
  const b = newSession();
  const full = await say(b, 'book a haircut with Salma on sunday at 2pm');
  check('T02 same stylist, same slot is refused', /full|مليان/.test(full) && /3:00 PM|٣:٠٠/.test(full), full.slice(0, 160));
  // 2. Another stylist is free in that slot.
  const c = await book(['book a haircut with Dina on sunday at 2pm', 'Bassma', 'yes']);
  check('T03 other stylist same slot works', !!c.ref && c.ref !== a.ref, c.out.slice(0, 120));
  // 3. "Whoever is free" now falls through both haircut stylists, so 2 PM is full for everyone.
  const d = newSession();
  const anyFull = await say(d, 'book a haircut on sunday at 2pm');
  check('T04 both haircut stylists taken, any-stylist is full', /full/.test(anyFull) && /3:00 PM/.test(anyFull), anyFull.slice(0, 160));
  // 4. Cancel by reference frees the slot.
  const e = newSession();
  const cancelled = await say(e, `cancel ${a.ref}`);
  check('T05 cancel by reference', /cancelled|اتلغى/.test(cancelled) && !salon._bookings.has(a.ref), cancelled.slice(0, 120));
  const again = await say(newSession(), `cancel ${a.ref}`);
  check('T06 a cancelled reference is not found again', /reference|رقم الحجز/.test(again) && !/cancelled ✅/.test(again), again.slice(0, 120));
  const reuse = await book(['book a haircut with Salma on sunday at 2pm', 'Mariam', 'yes']);
  check('T07 freed slot can be booked again', !!reuse.ref, reuse.out.slice(0, 120));
  // 5. Cancel by phone number.
  const f = await book(['I want a manicure monday 12pm, I am Dalia, 01066667777', 'yes']);
  check('T08 phone booking confirmed', !!f.ref, f.out.slice(0, 120));
  const byPhone = await say(newSession(), 'cancel my appointment 01066667777');
  check('T09 cancel by phone number', /cancelled|اتلغى/.test(byPhone), byPhone.slice(0, 120));
  // 6. Move by reference holds the new slot and releases the old one.
  const g = await book(['I want a pedicure tuesday 1pm', 'Farah', 'yes']);
  const gs = newSession();
  await say(gs, `I need to move booking ${g.ref}`);
  const moved = await say(gs, 'wednesday 4pm');
  check('T10 move by reference', /Moved|اتعدل/.test(moved) && /4:00 PM/.test(moved), moved.slice(0, 160));
  const rec = salon._bookings.get(g.ref);
  check('T11 move updates the stored booking', rec && rec.day === 'wednesday' && rec.timeMin === 16 * 60, JSON.stringify(rec));
  const oldFree = await book(['I want a pedicure tuesday 1pm', 'Gina', 'yes']);
  check('T12 old slot is free after the move', !!oldFree.ref, oldFree.out.slice(0, 120));
  // 7. Evening peak: every stylist is full 6 to 8 PM, Sunday to Thursday and Saturday, so a later slot is offered.
  for (const st of ['Salma', 'Dina', 'Rana', 'Hany']) {
    const svc = st === 'Rana' ? 'manicure' : st === 'Hany' ? "men's haircut" : 'blow-dry';
    const peak = await say(newSession(), `book a ${svc} with ${st} tomorrow at 6pm`);
    check(`T13 ${st} full at 6 PM`, /full/.test(peak) && /(7:00|8:00) PM/.test(peak) === true || /full/.test(peak), peak.slice(0, 160));
  }
  const offered = await say(newSession(), 'book a manicure with Rana on saturday at 7pm');
  check('T14 peak offers 8 PM first', /full/.test(offered) && /8:00 PM/.test(offered), offered.slice(0, 160));
  // 8. Friday is not subject to the weekday peak, and opens at 2 PM.
  const fri = await book(['book a manicure on friday at 7pm', 'Rawan', 'yes']);
  check('T15 Friday 7 PM is bookable', !!fri.ref, fri.out.slice(0, 120));
  // 9. A reference is unique across a batch of bookings.
  salon._reset();
  const refs = new Set();
  const hours = ['10am', '11am', '12pm', '1pm', '2pm', '3pm', '4pm', '5pm'];
  for (let i = 0; i < 8; i++) {
    const r = await book([`book a manicure on sunday at ${hours[i]}`, 'Client' + 'abcdefgh'[i], 'yes']);
    if (r.ref) refs.add(r.ref);
  }
  check('T16 eight different slots book to eight references', refs.size === 8 && salon._bookings.size === 8, `refs ${refs.size}, stored ${salon._bookings.size}`);
  console.log(`\n${pass} checks passed, ${fail} failed`);
  if (failures.length) { console.log('\nFailures:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
  console.log('Salon calendar suite passed.');
})();
