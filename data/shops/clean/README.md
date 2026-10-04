# Cleaned shop data

**Use `shops_model_all.csv`.** It is the catalog the recommender and the offline
simulation read: 115 shops across Eagle Rock, Highland Park, Glassell Park and Pasadena
(65 core coffee shops, 50 fallback), 24 columns. `shops_model_er_hp.csv` is the
Eagle Rock + Highland Park slice (37 shops), kept for comparison with earlier results. Unknown values
are written as `unknown`, never guessed.

| File | What it is |
|---|---|
| `shops_model_all.csv` | Model-ready catalog, all four neighborhoods (the dataset) |
| `shops_model_er_hp.csv` | Eagle Rock + Highland Park slice |
| `verify_all.csv` | Review-inferred values to confirm by hand (seating, noise, vibe); ER + HP all checked, Pasadena + Glassell Park not yet |
| `verify_er_hp.csv` | Eagle Rock + Highland Park slice of the checklist |
| `shops_clean_all.csv` | All 132 kept shops, every column, with provenance and the original wording (audit file) |
| `removed_shops.csv` | The 73 shops removed by hand (chains, closed, non-coffee, out of scope); `clean_shops.py` keeps them out on rebuild |
| `shops_comps_er_hp.csv`, `shops_expansion_pas_gp.csv` | Subsets of `shops_clean_all.csv` by neighborhood |
| `shops_master.csv` | Merged Google + Yelp data before cleaning |
| `data_dictionary.csv` | Column meanings for `shops_clean_all.csv` |

Rebuild: `python3 clean_shops.py` (from `shops_master.csv`), then `python3 build_model.py`.

Where values come from: price, rating, wifi, outdoor seating, pets, parking and hours are
Google or Yelp structured attributes. Noise is a Yelp attribute for most shops. Seating
capacity, vibe tags and drink tags are inferred from Yelp review text and menus, so treat
them as medium confidence until checked in `verify_er_hp.csv`.
