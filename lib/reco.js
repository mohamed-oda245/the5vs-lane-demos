// Ranking for the real-estate lane: the two towers trained in the Python
// package (see data/reco-bundle.json), ported so the lane can score listings
// without a Python process. Criteria are filtered first, then ordered by the
// model, and every match carries the fit terms behind its position.
//
// The port is checked against Python's own user vectors and top ids in
// test/reco.js, so a drift between the two implementations fails a test.

const bundle = require('../data/reco-bundle.json');

const SPEC = bundle.spec;
const LISTINGS = bundle.listings;
const ITEM_MATRIX = bundle.item_matrix;
const DELIVERY_ORDER = { ready: 0, '2026': 1, '2027': 2 };

function tanh(x) {
  return Math.tanh(x);
}

function matVec(W, v) {
  // W is row-major [in][out]
  const out = new Array(W[0].length).fill(0);
  for (let i = 0; i < v.length; i++) {
    const vi = v[i];
    if (vi === 0) continue;
    const row = W[i];
    for (let j = 0; j < row.length; j++) out[j] += vi * row[j];
  }
  return out;
}

function forward(tower, x) {
  const h = matVec(tower.W1, x).map((z, j) => tanh(z + tower.b1[j]));
  const y = matVec(tower.W2, h).map((z, j) => z + tower.b2[j]);
  let norm = 0;
  for (const v of y) norm += v * v;
  norm = Math.max(Math.sqrt(norm), 1e-9);
  return y.map((v) => v / norm);
}

function scaledLogPrice(price) {
  return (Math.log10(Math.max(price, 1)) - SPEC.price_log_lo) / SPEC.price_log_span;
}

function encodeUser(criteria) {
  const v = new Array(SPEC.user_dim).fill(0);
  const budget = criteria.budget;
  v[0] = budget ? scaledLogPrice(budget) : 0;
  v[1] = (criteria.beds || 0) / 6;
  v[2] = (criteria.min_size || 0) / 400;
  let i = 3;
  const areas = criteria.neighbourhoods || [];
  for (const a of areas) {
    const k = SPEC.neighbourhoods.indexOf(a);
    if (k < 0) throw new Error(`unknown neighbourhood: ${a}`);
    v[i + k] = 1;
  }
  i += SPEC.neighbourhoods.length;
  if (criteria.type == null) v[i + SPEC.types.length] = 1;
  else {
    const k = SPEC.types.indexOf(criteria.type);
    if (k < 0) throw new Error(`unknown type: ${criteria.type}`);
    v[i + k] = 1;
  }
  i += SPEC.types.length + 1;
  for (const f of criteria.must_haves || []) {
    const k = SPEC.features.indexOf(f);
    if (k < 0) throw new Error(`unknown feature: ${f}`);
    v[i + k] = 1;
  }
  i += SPEC.features.length;
  v[i] = criteria.finishing_min ? SPEC.finishing.indexOf(criteria.finishing_min) / 3 : 0;
  i += 1;
  v[i] = criteria.delivery_max ? DELIVERY_ORDER[criteria.delivery_max] / 2 : 0;
  return v;
}

const ITEM_EMBEDDINGS = ITEM_MATRIX.map((row) => forward(bundle.item_tower, row));

function score(criteria) {
  const u = forward(bundle.user_tower, encodeUser(criteria));
  return ITEM_EMBEDDINGS.map((e) => {
    let s = 0;
    for (let k = 0; k < e.length; k++) s += u[k] * e[k];
    return s;
  });
}

function meetsRequirements(listing, criteria) {
  if (criteria.budget && listing.price_egp > criteria.budget) return false;
  if (criteria.beds && Math.abs(listing.beds - criteria.beds) > 1) return false;
  if (criteria.type && listing.type !== criteria.type) return false;
  if (criteria.neighbourhoods && criteria.neighbourhoods.length
      && !criteria.neighbourhoods.includes(listing.neighbourhood)) return false;
  for (const f of criteria.must_haves || []) {
    if (!listing.features.includes(f)) return false;
  }
  if (criteria.delivery_max) {
    if (DELIVERY_ORDER[listing.delivery] > DELIVERY_ORDER[criteria.delivery_max]) return false;
  }
  return true;
}

function fitTerms(listing, criteria) {
  const out = [];
  if (criteria.budget) {
    if (listing.price_egp <= criteria.budget) {
      out.push([1, `${(listing.price_egp / 1e6).toFixed(2)}M, inside the ${(criteria.budget / 1e6).toFixed(2)}M budget`]);
    } else {
      const over = (listing.price_egp - criteria.budget) / criteria.budget;
      const said = over >= 0.5
        ? `${(listing.price_egp / 1e6).toFixed(2)}M, ${(1 + over).toFixed(1)}x the ${(criteria.budget / 1e6).toFixed(2)}M budget`
        : `${(listing.price_egp / 1e6).toFixed(2)}M, ${Math.round(over * 100)}% over the ${(criteria.budget / 1e6).toFixed(2)}M budget`;
      out.push([Math.max(0, 1 - 4 * over), said]);
    }
  }
  if (criteria.beds) {
    const gap = Math.abs(listing.beds - criteria.beds);
    out.push([Math.max(0, 1 - 0.5 * gap), `${listing.beds} bedrooms, asked for ${criteria.beds}`]);
  }
  if (criteria.min_size) {
    const ok = listing.size_m2 >= criteria.min_size;
    out.push([ok ? 1 : Math.max(0, 1 - 2 * (criteria.min_size - listing.size_m2) / criteria.min_size),
      `${listing.size_m2} m2, asked for ${criteria.min_size}+`]);
  }
  const areas = criteria.neighbourhoods || [];
  if (areas.length) {
    const hit = areas.includes(listing.neighbourhood);
    out.push([hit ? 1 : 0, `in ${listing.neighbourhood}${hit ? '' : `, asked for ${areas.join(', ')}`}`]);
  }
  if (criteria.type) {
    out.push([listing.type === criteria.type ? 1 : 0, `${listing.type}, asked for ${criteria.type}`]);
  }
  const must = criteria.must_haves || [];
  if (must.length) {
    const have = must.filter((f) => listing.features.includes(f));
    out.push([have.length / must.length, have.length ? `has ${have.join(', ')}` : 'none of the must-haves']);
    const missing = must.filter((f) => !listing.features.includes(f));
    if (missing.length) out.push([-missing.length / must.length, `missing ${missing.join(', ')}`]);
  }
  return out;
}

const NEIGHBOURHOOD_AR = {
  'New Cairo': 'التجمع الخامس', 'Sheikh Zayed': 'الشيخ زايد', '6th of October': 'السادس من أكتوبر',
  Maadi: 'المعادي', 'Nasr City': 'مدينة نصر', Zamalek: 'الزمالك', Rehab: 'الرحاب', Madinaty: 'مدينتي',
};
const TYPE_AR = {
  apartment: 'شقة', duplex: 'دوبلكس', townhouse: 'تاون هاوس', villa: 'فيلا',
  penthouse: 'بنتهاوس', studio: 'استوديو',
};
const FEATURE_AR = {
  garden: 'حديقة', roof: 'روف', pool: 'حمام سباحة', elevator: 'أسانسير', parking: 'جراج',
  security: 'أمن', gym: 'جيم', balcony: 'بلكونة', furnished: 'مفروشة', maid_room: 'غرفة خادمة',
};
const arNum = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
// Two decimals, trailing zeros trimmed: "٠٠٠" at phone width reads as "...",
// so a price never ends in a run of Arabic zeros.
function trimMoney(v) {
  return (v / 1e6).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}
const arMoney = (v) => arNum(trimMoney(v)) + ' مليون';

// The same fit terms in Arabic, so an Arabic reply does not switch language
// halfway through. Built from the same facts as fitTerms above.
function fitTermsAr(listing, criteria) {
  const out = [];
  if (criteria.budget) {
    if (listing.price_egp <= criteria.budget) {
      out.push([1, `${arMoney(listing.price_egp)} ج.م، داخل ميزانية ${arMoney(criteria.budget)} ج.م`]);
    } else {
      const over = (listing.price_egp - criteria.budget) / criteria.budget;
      out.push([Math.max(0, 1 - 4 * over),
        `${arMoney(listing.price_egp)} ج.م، ${arNum((1 + over).toFixed(1))} ضعف الميزانية`]);
    }
  }
  if (criteria.beds) {
    const gap = Math.abs(listing.beds - criteria.beds);
    out.push([Math.max(0, 1 - 0.5 * gap),
      `${arNum(listing.beds)} غرف، طلبت ${arNum(criteria.beds)}`]);
  }
  if (criteria.min_size) {
    const ok = listing.size_m2 >= criteria.min_size;
    out.push([ok ? 1 : Math.max(0, 1 - 2 * (criteria.min_size - listing.size_m2) / criteria.min_size),
      `${arNum(listing.size_m2)}م، طلبت ${arNum(criteria.min_size)}م أو أكتر`]);
  }
  const areas = criteria.neighbourhoods || [];
  if (areas.length) {
    const hit = areas.includes(listing.neighbourhood);
    out.push([hit ? 1 : 0, hit
      ? `في ${NEIGHBOURHOOD_AR[listing.neighbourhood]}`
      : `في ${NEIGHBOURHOOD_AR[listing.neighbourhood]}، طلبت ${areas.map((a) => NEIGHBOURHOOD_AR[a]).join(' أو ')}`]);
  }
  if (criteria.type) {
    out.push([listing.type === criteria.type ? 1 : 0,
      `${TYPE_AR[listing.type]}، طلبت ${TYPE_AR[criteria.type]}`]);
  }
  const must = criteria.must_haves || [];
  if (must.length) {
    const have = must.filter((f) => listing.features.includes(f));
    out.push([have.length / must.length,
      have.length ? `فيها ${have.map((f) => FEATURE_AR[f]).join('، ')}` : 'مفيش ولا شرط من اللي طلبته']);
    const missing = must.filter((f) => !listing.features.includes(f));
    if (missing.length) out.push([-missing.length / must.length,
      `ناقص ${missing.map((f) => FEATURE_AR[f]).join('، ')}`]);
  }
  return out;
}

function reasonsAr(listing, criteria, limit = 3) {
  return fitTermsAr(listing, criteria)
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([, text]) => text);
}

function reasons(listing, criteria, limit = 3) {
  return fitTerms(listing, criteria)
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([, text]) => text);
}

function rank(criteria, k = 5) {
  const scores = score(criteria);
  const order = LISTINGS.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  const good = order.filter((i) => meetsRequirements(LISTINGS[i], criteria));
  if (good.length) {
    return {
      fits: true,
      results: good.slice(0, k).map((i) => ({
        id: LISTINGS[i].id,
        listing: LISTINGS[i],
        score: Number(scores[i].toFixed(4)),
        why: reasons(LISTINGS[i], criteria),
        whyAr: reasonsAr(LISTINGS[i], criteria),
      })),
      closest: [],
    };
  }
  return {
    fits: false,
    results: [],
    closest: order.slice(0, 2).map((i) => ({
      id: LISTINGS[i].id,
      listing: LISTINGS[i],
      score: Number(scores[i].toFixed(4)),
      why: reasons(LISTINGS[i], criteria, 2),
      whyAr: reasonsAr(LISTINGS[i], criteria, 2),
    })),
  };
}

module.exports = { rank, encodeUser, score, reasons, reasonsAr, LISTINGS, SPEC, meetsRequirements };
