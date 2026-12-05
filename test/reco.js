// The JavaScript port of the ranker, checked against Python's own output.
// Run: node test/reco.js
const reco = require('../lib/reco');
const reference = require('../data/reco-reference.json');

let passed = 0;
const failures = [];
function check(name, ok) {
  if (ok) passed += 1;
  else failures.push(name);
}
function close(a, b, tol = 1e-6) {
  return Math.abs(a - b) <= tol;
}

// --- parity with the Python implementation
reference.forEach((ref, n) => {
  const v = reco.encodeUser(ref.criteria);
  check(`user vector ${n} length`, v.length === ref.user_vector.length);
  check(`user vector ${n} matches Python`,
    v.every((x, i) => close(x, ref.user_vector[i], 1e-6)));
  const scores = reco.score(ref.criteria);
  const order = reco.LISTINGS.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  const top = order.slice(0, 5).map((i) => reco.LISTINGS[i].id);
  check(`top five for case ${n} match Python`, top.join(',') === ref.top_ids.join(','));
});

// --- behaviour
const crit = { budget: 4000000, beds: 3, neighbourhoods: ['New Cairo'],
               must_haves: ['parking'], delivery_max: 'ready' };
const out = reco.rank(crit, 5);
check('a normal ask returns matches', out.fits && out.results.length >= 1);
check('every match is inside the budget', out.results.every((r) => r.listing.price_egp <= 4000000));
check('every match is in the asked area', out.results.every((r) => r.listing.neighbourhood === 'New Cairo'));
check('every match has the must-have', out.results.every((r) => r.listing.features.includes('parking')));
check('every match carries reasons', out.results.every((r) => r.why.length >= 2));
check('matches are ordered by score',
  out.results.every((r, i) => i === 0 || out.results[i - 1].score >= r.score));

const miss = reco.rank({ budget: 300000, type: 'studio', neighbourhoods: ['Zamalek'] });
check('an impossible ask reports nothing fits', miss.fits === false);
check('nothing-fits returns no matches', miss.results.length === 0);
check('nothing-fits offers two near misses', miss.closest.length === 2);
check('near misses say what they miss', miss.closest.every((c) => c.why.length >= 1));

check('an unknown area is rejected', (() => {
  try { reco.encodeUser({ neighbourhoods: ['Atlantis'] }); return false; } catch (e) { return true; }
})());

console.log(`${passed} checks passed, ${failures.length} failed`);
if (failures.length) {
  console.log('\nfailures:');
  failures.forEach((f) => console.log('  -', f));
  process.exit(1);
}
