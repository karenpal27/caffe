/**
 * Seed data from AGENTS.md §7 — real shops within 15 mi of Oxy, verbatim.
 * Do not add or invent shops without asking (AGENTS.md §2).
 * The deliberate low-count entries exercise the Bayesian prior.
 */

export interface SeedShop {
  name: string;
  lat: number;
  lng: number;
  rating: number;
  rating_count: number;
  price: "$" | "$$" | "$$$";
  attrs: string[];
}

export const SEED_SHOPS: SeedShop[] = [
  // --- Eagle Rock (closest to Oxy) ---
  { name: "Klatch Coffee (Eagle Rock)", lat: 34.1357599, lng: -118.2165692, rating: 5.0, rating_count: 2,   price: "$$", attrs: ["specialty","grab_and_go","roaster"] },              // low-count: prior test case
  { name: "Found Coffee",               lat: 34.1398703, lng: -118.1947032, rating: 4.6, rating_count: 339, price: "$$", attrs: ["specialty","neighborhood","some_work","closes_early"] },
  { name: "PDA Coffee",                 lat: 34.126838,  lng: -118.2188370, rating: 4.6, rating_count: 47,  price: "$",  attrs: ["specialty","tiny","grab_and_go","espresso_focus"] },
  { name: "Loop Espresso Club",         lat: 34.1391647, lng: -118.2041875, rating: 4.4, rating_count: 110, price: "$$", attrs: ["espresso_focus","speakeasy_vibe","work_friendly","matcha"] },

  // --- Highland Park ---
  { name: "Lumen Coffee",               lat: 34.1055902, lng: -118.2013578, rating: 4.8, rating_count: 96,  price: "$$", attrs: ["specialty","outdoor_patio","matcha","cozy"] },
  { name: "Modu Cafe",                  lat: 34.1187288, lng: -118.191963,  rating: 4.5, rating_count: 162, price: "$$", attrs: ["work_friendly","wifi","bakery","spacious"] },
  { name: "Obet & Del's Coffee",        lat: 34.0962255, lng: -118.2073619, rating: 4.8, rating_count: 38,  price: "$$", attrs: ["specialty","filipino","outdoor_patio","food"] },
  { name: "Vänskap Coffee",             lat: 34.1111023, lng: -118.1904288, rating: 5.0, rating_count: 11,  price: "$$", attrs: ["specialty","purist","grab_and_go"] },                  // low-count: prior test case

  // --- Silver Lake / Los Feliz ---
  { name: "Loquat Silver Lake",         lat: 34.0863784, lng: -118.2757240, rating: 4.8, rating_count: 33,  price: "$$$", attrs: ["specialty","aesthetic","roaster","matcha"] },
  { name: "rōk Coffee and Tea (SL)",    lat: 34.089355,  lng: -118.2769980, rating: 4.6, rating_count: 11,  price: "$$", attrs: ["matcha","tea","grab_and_go","open_late"] },
  { name: "Intelligentsia (Silver Lake)", lat: 34.0920642, lng: -118.2802477, rating: 4.4, rating_count: 1118, price: "$$", attrs: ["specialty","work_friendly","landmark","food"] },  // high-count anchor
  { name: "Olive and James (SL)",       lat: 34.0887496, lng: -118.2768253, rating: 4.4, rating_count: 25,  price: "$$$", attrs: ["matcha","tea","small","aesthetic"] },
  { name: "Maru Coffee (Los Feliz)",    lat: 34.1065841, lng: -118.2872865, rating: 4.6, rating_count: 703, price: "$$", attrs: ["specialty","signature","tiny","grab_and_go"] },
  { name: "15 Love Coffee",             lat: 34.1163897, lng: -118.2713795, rating: 5.0, rating_count: 6,   price: "$$", attrs: ["specialty","themed","limited_hours"] },                // low-count: prior test case
  { name: "MUD coffee",                 lat: 34.1060161, lng: -118.2728363, rating: 4.7, rating_count: 25,  price: "$$", attrs: ["specialty","airy","cozy","pastry"] },

  // --- Pasadena ---
  { name: "Criterion Coffee",           lat: 34.1466234, lng: -118.1478274, rating: 4.8, rating_count: 385, price: "$$", attrs: ["specialty","work_friendly","upstairs_seating","food"] },
  { name: "Milk Brew",                  lat: 34.1460993, lng: -118.1449828, rating: 4.8, rating_count: 30,  price: "$$", attrs: ["specialty","pour_over","signature"] },
  { name: "Copa Vida",                  lat: 34.1447129, lng: -118.1486833, rating: 4.5, rating_count: 1229, price: "$$", attrs: ["work_friendly","spacious","food","tea"] },
  { name: "mandarin coffee stand",      lat: 34.139309,  lng: -118.1318308, rating: 4.6, rating_count: 326, price: "$$", attrs: ["specialty","chinese","grab_and_go","no_seating"] },

  // --- Seattle (TEST DATA — added at user request while based in Seattle
  // for the summer). Shops are real and well-documented; ratings/counts are
  // APPROXIMATE (round numbers) pending the Google Places integration.
  // Sources: Seattle Met / The Infatuation 2026 coffee guides. ---
  { name: "Espresso Vivace (Capitol Hill)", lat: 47.6235, lng: -122.3210, rating: 4.6, rating_count: 2000, price: "$$", attrs: ["espresso_focus","specialty","landmark","signature"] },
  { name: "Victrola Coffee Roasters",       lat: 47.6140, lng: -122.3270, rating: 4.5, rating_count: 1500, price: "$$", attrs: ["specialty","roaster","work_friendly","neighborhood"] },
  { name: "Analog Coffee",                  lat: 47.6205, lng: -122.3253, rating: 4.7, rating_count: 700,  price: "$",  attrs: ["specialty","cozy","neighborhood","pastry"] },
  { name: "Anchorhead Coffee (Downtown)",   lat: 47.6135, lng: -122.3339, rating: 4.7, rating_count: 2000, price: "$$", attrs: ["specialty","aesthetic","cold_brew","food","grab_and_go"] },
  { name: "Milstead & Co.",                 lat: 47.6491, lng: -122.3475, rating: 4.6, rating_count: 1500, price: "$$", attrs: ["specialty","pour_over","purist","work_friendly"] },
  { name: "Storyville Coffee (Pike Place)", lat: 47.6086, lng: -122.3402, rating: 4.7, rating_count: 3000, price: "$$$", attrs: ["specialty","aesthetic","landmark","food"] },

  // --- Downtown LA ---
  { name: "Dalian's Café",              lat: 34.0493399, lng: -118.2544607, rating: 4.8, rating_count: 328, price: "$$", attrs: ["cafe","pastry","outdoor_seating","oat_milk"] },
  { name: "Enchanted Coffee LA",        lat: 34.0348419, lng: -118.2310951, rating: 4.9, rating_count: 29,  price: "$$", attrs: ["specialty","spacious","wifi","work_friendly"] },
  { name: "Awesome Coffee DTLA",        lat: 34.0399715, lng: -118.2632712, rating: 4.3, rating_count: 110, price: "$$", attrs: ["work_friendly","open_late","wifi","patio"] },
  { name: "Nice Coffee",                lat: 34.0509019, lng: -118.2572413, rating: 4.6, rating_count: 268, price: "$$$", attrs: ["aesthetic","work_friendly","expensive","dessert"] },
];
