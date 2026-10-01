# Caffe — Presentation Script

Progress update, September 2026. About 14–16 minutes at a comfortable pace.

**How to use this.** Each slide has a **Say** block — that is the spoken script, in
plain first-person language, and it is also loaded into the deck's speaker notes.
**If asked** gives you a short answer to the most likely question. Part 2 is
background for *you* — read it once so you understand the "why" behind every
sentence — and is not meant to be read aloud. Part 4 is your reading list.

To shorten the talk, the easiest cuts are slides 5 (sources) and 11 (three rules):
summarize each in one sentence.

---

## Part 1 — Slide by slide

### 1. Cover · `cover`

**Say:**
Hi everyone. I'm [your name], and my project is Caffe — a coffee-shop recommender for Eagle Rock and Highland Park that always tells you why it is recommending something.

Today I'll remind you what the project is, show what I did with the feedback from last time and what I've built since, walk through one concept that took me a while to understand — the mapping layer — and finish with where I'd like your input and my plan for the next two weeks.

### 2. The project · `recap`

**Say:**
A quick reminder of what Caffe is. You open the app and answer a few questions — how you like your coffee, whether you're going to work or to hang out, your budget, and how far you'll walk — and it recommends cafés near you.

Three ideas drive it. First, cold start. Most recommenders learn from your history, so a brand-new user gets bad recommendations. Caffe has to be useful in your very first session, when all it knows is your answers.

Second, transparency. Every card tells you why it is there, and how confident the app is. The dark bar at the bottom is a real reason the app produced this week.

Third, trust, which is my research question: if the app knows whose taste you trust, can it recommend better? I'm testing that with an algorithm from my literature review called TECosRA, which I'll explain in a few slides.

**If asked** *"What does 'cold start' mean exactly?"* — A recommender that learns from behavior has nothing to learn from when a user, a café, or the whole app is new. Caffe has all three right now. (Part 2, section G.)

### 3. Feedback from last time · `feedback`

**Say:**
Last time, my professor's feedback was: before you write your user survey, find out what your data is missing, so the survey asks about the gaps.

So I did a gap analysis. My schema — the list of things I want to know about every café — has 28 fields. After collecting the cafés from Google, 12 of those 28 fields were empty for every single shop. Not partly empty — empty everywhere.

And they had something in common: seating, noise, vibe, power outlets, speed of service. Everything about what it feels like to be there. Google knows a café's hours, price and rating. It doesn't know whether you can find an outlet at two in the afternoon. That is the gap my research and my survey now focus on.

[Add any classmate feedback here, and one sentence on what you did about it.]

### 4. Since last time · `work`

**Say:**
Since then I've done four pieces of work.

One: a real catalog. I wrote a script that finds every coffee shop in the two neighborhoods. It draws a box around each neighborhood on the map and runs four Google searches inside each box — "coffee shop", "cafe", "espresso bar" and "tea house". That returned 93 unique places. For each one it pulls the full details — address, hours, price, rating — and keeps only places that are open, actually serve coffee or tea, and have an Eagle Rock or Highland Park ZIP code. That left 58. I decided to focus on independent cafés, so I removed the five Starbucks, leaving 53.

Two: research by hand. I researched every café myself — menus, listings, reviews — and wrote 988 notes. Then I turned those notes into structured values the app can use.

Three: the trust algorithm. I implemented CosRA and TECosRA from the papers, and checked them against numbers I worked out by hand.

Four: an evaluation plan — how I'll measure whether the recommendations are any good, first with standard offline metrics and then with real people.

**If asked** *"How do you know you found every café?"* — I don't, yet. Google limits how many results one search returns, so a few could be missing. I can check coverage against an independent 2019 list of LA coffee shops. That's on my list.

### 5. No one sells what a café feels like · `sources`

**Say:**
Google gave me the list of cafés and their basic facts, but I still needed the experience data, so I checked every source I could find.

Yelp's API has wifi, noise and ambience — but it costs hundreds of dollars a month. Yelp's research product doesn't accept student accounts. Scraping Yelp is against its terms, and it would make my data impossible to cite. OpenStreetMap is free and does have wifi and diet tags, but volunteers had tagged only 11 of my 58 shops.

The pattern is the finding: nobody collects what a café feels like. So I read the pages, menus and reviews myself and wrote down what I found. And that is also my justification for site visits — the data doesn't exist anywhere else.

**If asked** *"Didn't you use Yelp?"* — I read Yelp pages myself, the way any customer would, and wrote my own notes. I didn't use their API and I didn't scrape. Yelp didn't add any cafés to the list — only Google did.

### 6. What the research changed · `numbers`

**Say:**
Here's what that research did — the same 53 cafés, before and after my notes went in.

Tags are what the recommender actually reads: words like "wifi", "cozy", "grab-and-go". On average, a café went from about two tags to six and a half.

Before, zero cafés could be described as having wifi, and zero as work-friendly. That means the app literally could not serve someone looking for a place to study. Now it's 36 and 6.

And none of the 12 fields is empty everywhere anymore. One caveat: these numbers come from a first pass I'm still reviewing, so they may shift a little.

### 7. Baselines, and how each one works · `baselines`

**Say:**
Now the models. In recommender research you never report one algorithm on its own. You compare it with simpler ones, called baselines, so you know whether the complicated one actually helps.

The simplest are random and most-popular. I haven't built those yet — they're an afternoon of work, and they're the floor anything else has to beat.

Then the three I have built and tested. Content-based compares your onboarding answers with each café's tags. Collaborative looks at other people: "people who saved this café also saved that one." And the hybrid — which is Caffe today — blends the two.

The formula at the bottom, in words: a café's score is its distance fit, times the sum of four things — how well it matches your answers, how well it matches people like you, its rating, and whether it meets needs like wifi or oat milk.

The important part is the handoff. It's your number of interactions divided by that number plus ten. A new user has zero interactions, so the handoff is zero and your answers decide everything. After ten interactions it's half and half. The more you use the app, the more weight goes to what people like you did.

Below those are the trust models, CosRA and TECosRA, which are built and tested, and the dynamic version, which is my own contribution. Let me explain those.

**If asked** *"Is the collaborative part really working if there are no users?"* — It's implemented and passes tests with example interaction data. It hasn't learned from real people yet, which is exactly why the handoff starts at zero.

### 8. TECosRA — borrowing taste from people you trust · `trust`

**Say:**
TECosRA comes from a 2025 paper by Chen and colleagues, and it builds on an earlier method called CosRA.

Picture a network: people on one side, cafés on the other, and a line wherever someone visited a café. CosRA gives every café you've visited one unit of credit. That credit flows along the lines to the other people who visited those cafés, and then on to the cafés they visited. The cafés that collect the most credit become your recommendations. There's a correction so that very popular cafés don't swallow all the credit.

TECosRA adds trust. It looks at the people you trust, takes the average credit their cafés received, and adds it to yours — turned up or down by a dial called lambda. At zero it's plain CosRA, which makes CosRA my built-in comparison.

In the paper, trust is static: you either trust someone or you don't, and the dial is the same for everyone. My contribution is dynamic trust. Trust becomes a number that learns from evidence. If a café you got because of someone's taste turns out to be great — you save it — you trust them a little more. If you dismiss it, a little less.

Here's why this matters for my project. A brand-new user has no visits, so plain CosRA has nothing to spread. But if they trust even one person, TECosRA hands them that person's picks — a full list on day one. That's a cold-start solution.

One open question: Caffe doesn't have a friends feature yet, so I still have to decide where trust comes from — for example, people whose reviews tend to agree with yours.

**If asked** *"What's the best lambda?"* — In the paper it ranged from 0.05 to 0.375 depending on the dataset, so it has to be tuned for my data rather than copied.

### 9. The mapping layer · `concept`

**Say:**
The concept I want to spend real time on is the mapping layer.

My recommender compares numbers. My research is sentences. The mapping layer is everything in between, and it decides what the app can know and what it's allowed to say.

If it's sloppy, the app either says nothing useful, or says things that aren't true. Both break Caffe's promise of honest reasons.

### 10. From a note to a reason, in five steps · `pipeline`

**Say:**
Let's follow one note through the five steps.

Step one, the note. I wrote: "free wifi, listed amenity."

Step two, the code. A set of written rules — my codebook — turns that sentence into a fixed value: wifi equals yes. It also records where the value came from — a listing, not my own visit — and so how much to trust it: medium.

Step three, the tag. The adapter turns values into tags the recommender understands. But it only produces "wifi" if the evidence is medium or better. A single review that mentions wifi doesn't count.

Step four, the vector. The recommender describes each café as a list of numbers, one per tag: 1 if the café has it, 0 if it doesn't. It builds the same kind of list for you from your onboarding answers, but with weights — saying you need wifi gives wifi a weight of 1.9. Then it measures how closely the two lists line up. That measurement is called cosine similarity: multiply the matching entries, add them up, and adjust for length, so a café with twenty tags doesn't win just by having more of them.

Step five, the reason. The tags that matched become the sentence on the card: "Because you like wifi…"

### 11. Three rules keep it honest · `rules`

**Say:**
Three rules keep this honest, and they're why this was harder than it sounds.

Rule one: blank is not "no." The math treats a missing tag as zero, so it can't tell "no wifi" from "we don't know." If I had coded all my "not confirmed" notes as "no," I'd have invented 216 facts. So they stay blank.

Rule two: no guessing. If a note is hedged — "likely," "I assume" — or two sources disagree, it gets no code. My first automated pass got five of these wrong. For example, "Yelp says wifi, but the owner said no wifi" was coded as "no." It's actually a conflict, so now it stays blank until I visit. Each of those mistakes is now an automatic test.

Rule three: the source matters. Every value remembers where it came from. My own site visit beats Google, Google beats a listing, and weak evidence never appears in a reason on screen.

### 12. Rock Coffee House, for someone who wants to study · `example`

**Say:**
Here's one café, with real numbers from the actual app code. The user wants to study: they like espresso, they're going somewhere to work, and they need wifi and outlets.

The table on the left is the comparison. "User wants" is how much this user cares about each tag — wifi 1.9, work-friendly 1.8, espresso 1, and so on. "Before" and "After" show whether Rock Coffee House has that tag — 1 for yes, 0 for no.

Before my research it matched almost nothing — only its price. Its only wifi evidence was a single review that mentioned wifi, which is low confidence, so the adapter correctly refused to call it a wifi café. Its match score was 0.09, on a scale from 0 to 1, and it ranked 35th out of 40.

After: wifi, work-friendly, espresso, spacious and specialty all match. The match score is 0.62. It's now number one, and the card says "Because you like wifi and work-friendly space."

Nothing about the algorithm changed. Only the data did. That's the whole point of the mapping layer.

**If asked** *"Why only 40 cafés?"* — The app requires a price for every café, and 13 still don't have one. Filling those is on next week's list.

### 13. Same algorithm, same cafés, different data · `results`

**Say:**
Now four made-up first-time users, each defined only by their onboarding answers, run through the real recommender twice — once on the old data, once on the new.

The middle columns count how many of the 40 recommended cafés get a personal reason — a card that starts "Because you like…" — instead of a generic line like "A well-loved spot near you."

The study user went from 1 personal reason to 34. The coffee-on-the-way user went from zero to 31. Before, with nothing to match, the app fell back on star ratings — so for someone who just wanted a quick coffee, a café with only 12 reviews came first.

The friends and matcha users already worked, because Google does know about outdoor seating, food and tea.

One honest caveat: these are simulated users. This shows my data now reaches the algorithm. It doesn't yet show that real people like the picks — that's what user testing is for.

**If asked** *"So how will you know if people like the recommendations?"* — Two ways. The app already records every save, tap and dismiss, labeled with which algorithm that person saw, so I can compare save rates between versions. And I'll ask directly, with a short survey about whether the picks and the reasons made sense. (Part 2, section F.)

### 14. Where I'd like your input · `asks`

**Say:**
Three things I'd love your opinion on, as potential users.

One: most of the new wifi information comes from listings and reviews, not from my own eyes. Should the card say "Because you like wifi" on that evidence, or should it only nudge the ranking until I've checked in person?

Two: what counts as a café? I removed chains. Should tea shops and coffee counters inside grocery stores stay?

Three: for nine cafés, Google says one dollar sign and Yelp says two. Which feels closer to what you'd actually pay?

### 15. The next two weeks · `next`

**Say:**
Over the next two weeks, three things.

First, finish the data: review the coded notes, fill in the 13 missing prices, and visit cafés for the things nothing else can tell me — power outlets, and the 15 places where my notes disagree with Google.

Second, turn today's mapping-layer prototype into real, tested code, and load the 53 cafés into the app.

Third, start measuring: build the evaluation metrics and the two missing baselines, and design the user test — including exactly how I'll tell whether someone liked a recommendation.

Thank you — I'm happy to take questions.

---

## Part 2 — Background for you (not read aloud)

### A. How the café list was built — *which* cafés exist

This is the part that decides what is in the catalog. Only Google did this step.

1. **Draw a box.** The collector has a rough rectangle around Eagle Rock and one around Highland Park (they overlap a little).
2. **Search inside each box.** Four Google Places searches per box: "coffee shop", "cafe", "espresso bar", "tea house". Google returns up to 20 results per page and up to 3 pages, so at most 24 searches.
3. **Keep coffee-type places.** Only results Google labels as a café, coffee shop, coffee roaster, coffee stand, tea house or bakery. That gave **93 unique candidates**.
4. **Get details for each.** One more request per place: address, coordinates, hours, price level, rating, parking, and so on.
5. **Filter.** Drop anything permanently closed, anything that doesn't serve coffee, and anything whose ZIP code isn't 90041 (Eagle Rock) or 90042 (Highland Park). That left **58**.
6. **Narrow the scope.** You chose independent cafés, so the five Starbucks are listed in `data/shops/excluded.csv` with the reason. That leaves **53**. The exclusion list means re-running the collector can't bring them back.

Honest limitations: the neighborhood label comes from the ZIP code (90042 also covers parts of Mt. Washington), and Google caps results per search, so a few cafés could be missing.

### B. Where each piece of information about a café comes from — *what we know* about them

| Source | What it provides | Confidence recorded |
|---|---|---|
| Google Places | Hours, price, rating, number of reviews, parking, outdoor seating, dogs | High (it's the business listing) |
| OpenStreetMap | Wifi, diet options, outdoor seating — for 11 shops | Medium (volunteer-tagged) |
| Your research | Everything experiential: wifi, noise, vibe, seating, drinks, milks… | Medium (listings and reviews you read) |
| Your future site visits | Anything you observe in person | High (you were there) |

So: Google decides **which** cafés are in the catalog; Google, OpenStreetMap and your research describe **what they're like**. Yelp contributed only through what you read yourself.

### C. The mapping layer, in plain words

A recommender can't read sentences. It can only compare lists of numbers. The mapping layer is the chain that turns one into the other:

- **Codebook** (`data/shops/code_annotations.py`): written rules that turn prose into fixed values. "Moderate noise, gets crowded on weekends" → noise level 3. "$$ (drinks can run ~$7+)" → price 2. Anything uncertain stays blank.
- **Merge** (`collect_shops.py merge`): combines Google, OpenStreetMap and your notes into one record per café, keeping the more trusted source when they disagree, and recording where every value came from.
- **Adapter** (prototype now, real code next): turns each record into **tags**. For example, wifi = yes with medium-or-better confidence → the tag `wifi`; seating 4 or more → `spacious`; offering pastries → `bakery`.
- **Recommender**: turns the tags into a vector and scores it.

### D. How each recommender works

**Content-based.** Your onboarding answers become a list of weights. Choosing "focus work" adds work-friendly 1.0, wifi 0.9, spacious 0.6; saying you need wifi adds another 1.0 to wifi and 0.8 to work-friendly. That's why the study user's wifi weight is 1.9. Each café is a list of 1s for the tags it has. The score is the **cosine similarity** between the two lists. Think of each list as an arrow: cosine measures whether the arrows point the same way, from 0 (nothing in common) to 1 (identical direction). It doesn't care how long the arrow is, so a café can't win just by having many tags. File: `server/src/recommender/contentBased.ts`.

**Collaborative (item-item).** It ignores tags and looks only at behavior. For two cafés, count the people who interacted with both, then divide by the square root of (people who used café A × people who used café B). That gives a similarity from 0 to 1 — "people who saved this also saved that." Your collaborative score for a café is its highest similarity to any café you've already saved or visited. It needs other people's data, so it's zero for a new user. File: `server/src/recommender/collaborative.ts`.

**Hybrid (Caffe today).** Blends the two with the handoff described in section E, plus rating, context and distance. File: `server/src/recommender/index.ts`. **Status: implemented and covered by 14 automated tests** (for example: the collaborative part contributes nothing at zero interactions, and its weight grows with history). It hasn't yet learned from real users — say "implemented and tested", not "proven".

**CosRA.** A network method rather than a tag method. Everyone and every café are dots, with a line for each visit. Each café you visited gets 1 unit of credit. Credit spreads to the other people who visited those cafés, then to the cafés they visited. Along the way it is divided by how many connections each dot has, so a hugely popular café can't hog it. The cafés with the most credit are recommended. It has no settings to tune. Paper: Chen et al., *Physica A*, 2017. File: `server/src/recommender/cosra.ts`.

**TECosRA, static trust.** CosRA plus: take the average credit the people you trust collected, multiply by the dial lambda (λ, between 0 and 1), and add it on. Trust is yes/no and fixed, and λ is the same for everyone. At λ = 0 it is exactly CosRA. Paper: Chen et al., *Applied Sciences*, 2025. Same file, same 25 tests.

Three places where the 2025 paper is ambiguous, all resolved in favor of the original 2017 paper and documented in the code: a symbol in its first equation (k_j) is never defined; one symbol (k_i) means two different things; and one index in the final equation is left unbound. Worth a sentence in your methods chapter.

**TECosRA, dynamic trust (your contribution, not built yet).** Trust becomes a number that updates with evidence. One design you're considering keeps two counts per pair of people — times their influence worked for you (you saved the café) and times it didn't (you dismissed it) — and sets trust = (successes + 1) ÷ (successes + failures + 2). It starts at 0.5, moves with evidence, and the number of observations tells you how sure the app is, which fits Caffe's confidence signal. Open question: where trust links come from without a friends feature.

### E. The "Caffe today" formula, symbol by symbol

As written in the code:

> score = distance × [ (1 − α) · content + α · collab + 0.25 · quality + 0.15 · context ]

In words:

> **score = distance fit × ( (1 − handoff) × content match + handoff × collaborative match + 0.25 × rating + 0.15 × needs met )**

| Symbol | Read it as | What it means |
|---|---|---|
| `α` (alpha) | "the handoff" | your interactions ÷ (your interactions + 10). 0 for a new user; 0.5 after 10; 0.9 after 90. |
| `1 − α` | "one minus the handoff" | how much weight your onboarding answers get. All of it for a new user. |
| `·` | "times" | multiplication |
| `content` | content match | the cosine similarity from section D, from 0 to 1 |
| `collab` | collaborative match | "people who liked what you liked", from 0 to 1 |
| `quality` | adjusted rating | the rating pulled toward the average when there are few reviews: (reviews × rating + 50 × average) ÷ (reviews + 50). So a 5.0★ café with 12 reviews doesn't automatically beat a 4.6★ café with 339. Rescaled to 0–1. |
| `context` | needs met | does the café meet your wifi/outlet or dietary needs? 0.5 (neutral) when there's nothing to check. |
| `0.25`, `0.15` | fixed weights | rating and needs are added on, at a quarter and 15% strength |
| `distance` | distance fit | 1 right next to you, fading smoothly with distance (a bell curve about 5 miles wide), and 0 beyond your maximum distance — so it can remove a café entirely |

The confidence label on each card flips from "Getting to know you" to "High confidence" when the handoff reaches 0.5, which is 10 interactions.

### F. Evaluation: how will we know if the user liked it?

Two stages, and you need both.

**Offline (before real users).** Take people whose likes you already know, hide some of them, ask the recommender to rank, and check whether the hidden ones come out near the top.
- **Precision at 5:** of the top 5 cafés, how many did the person actually like?
- **Recall at 10:** of everything they liked, how much showed up in the top 10?
- **NDCG:** like precision, but gives more credit when a liked café is ranked higher.
- **Coverage:** how many of the 53 cafés ever get recommended to anyone. A recommender that shows everyone the same 8 cafés scores well on precision and is useless.
- **Diversity / novelty:** are the lists varied, and do they surface lesser-known places?
This needs a dataset with real users and trust links. You haven't chosen one yet, so don't name one in the talk.

**User testing (the real answer to "did they like it").** The app is already instrumented for this:
- **What they do.** Every view, tap, save, dismiss and review is recorded, together with **which algorithm version** that person saw (`interactions.variant`). Save rate, dismiss rate, and taps on the top 3 can be compared between versions directly.
- **Automatic A/B groups.** `server/src/recommender/strategies.ts` already splits users into groups by algorithm (for example, 90% current and 10% experimental), and a person always stays in the same group.
- **What they say.** In-app reviews (1–10) and the feedback form, plus a short survey after a week of use: did the picks suit you? Did the reasons make sense? Do you trust them? The ResQue framework (reading list) has tested question wording.
- **Watching people use it.** A 20-minute think-aloud session with 5–8 people shows where the reasons confuse or convince.

Accuracy and trust often disagree: a list can be accurate and still not trusted. Measuring both is a finding in itself. Before running any study with people, check with your advisor whether Occidental's review board (IRB) needs to approve it.

### G. The cold start problem, and how Caffe addresses it

**What it is.** A recommender that learns from behavior has nothing to learn from when something is new. There are three kinds:
- **New user:** no history, so no idea what they like.
- **New café:** no visits yet, so collaborative filtering never recommends it.
- **New system:** no users at all, so there's no behavior to learn from. Caffe is here right now.

**How Caffe handles each one:**
1. **Onboarding questions** give a new user a profile immediately, so the content-based match works from the first screen.
2. **The handoff** starts at zero, so a new user is ranked entirely on content. The weight shifts to collaborative only as real history builds up.
3. **Rating and distance** give sensible defaults even when preferences match weakly.
4. **The confidence label** is honest about it: "Getting to know you."
5. **The mapping layer solves the new-café problem.** A café with rich tags can be recommended on day one, before anyone has visited it. That's why your research matters so much.
6. **Trust (research).** A new user who trusts even one person gets that person's picks through TECosRA.

---

## Part 3 — Likely questions

**"53 cafés seems small."** It's everything in two neighborhoods, which is the app's scope. The evaluation of the algorithms themselves will use a larger dataset with real users.

**"Why not just scrape Yelp?"** It breaks Yelp's terms, and data I can't legally cite can't support a thesis.

**"Where does trust come from if there's no friends feature?"** That's my biggest open design decision. The leading option is deriving it from agreement: people whose saves and reviews match yours. The honest trade-off is that this is closer to behavioral similarity than to social trust.

**"Why cosine similarity?"** It measures whether two lists point the same direction, not how long they are, so a café can't win by having more tags.

**"Isn't 0.62 low?"** Scores are relative. What matters is the order. And cosine similarity rarely reaches 1 unless a café matches every weight exactly.

**"How is this different from Google Maps?"** Google ranks by popularity and proximity, and doesn't know if you can work there. Caffe matches what you need and tells you why.

---

## Part 4 — Reading list

I'm citing these from memory, so check each one on Google Scholar before you cite it.

**The cold start problem**
- Schein, Popescul, Ungar & Pennock (2002). *Methods and metrics for cold-start recommendations.* SIGIR. The classic definition of the problem and how to measure it.
- Rashid et al. (2002). *Getting to know you: learning new user preferences in recommender systems.* IUI. Which onboarding questions to ask a new user — directly relevant to Caffe's first screen, and the name of your confidence label.
- Lika, Kolomvatsos & Hadjiefthymiades (2014). *Facing the cold start problem in recommender systems.* Expert Systems with Applications. A readable overview of the approaches.
- Fernández-Tobías et al. (2016) — already in your bibliography. Solves cold start with personality; your contrast case.

**Content-based, collaborative and hybrid**
- Pazzani & Billsus (2007). *Content-based recommendation systems.* In *The Adaptive Web.* The standard introduction.
- Sarwar, Karypis, Konstan & Riedl (2001). *Item-based collaborative filtering recommendation algorithms.* WWW. The basis of your collaborative module.
- Linden, Smith & York (2003). *Amazon.com recommendations: item-to-item collaborative filtering.* IEEE Internet Computing. Short, practical, famous.
- Burke (2002). *Hybrid recommender systems: survey and experiments.* User Modeling and User-Adapted Interaction. The reference for hybrid designs like yours.

**Trust and network methods**
- Massa & Avesani (2007). *Trust-aware recommender systems.* RecSys. Why trust helps new users, and why to measure coverage.
- Zhou, Ren, Medo & Zhang (2007). *Bipartite network projection and personal recommendation.* Physical Review E. The "spreading credit" idea behind CosRA.
- Chen et al. (2017). *A vertex similarity index for better personalized recommendation.* Physica A. CosRA itself.
- Chen et al. (2025). *Research on trust-enhanced recommender algorithm based on weighting approach.* Applied Sciences. TECosRA.

**Evaluation and user testing**
- Herlocker, Konstan, Terveen & Riedl (2004). *Evaluating collaborative filtering recommender systems.* ACM TOIS.
- Shani & Gunawardana (2011). *Evaluating recommendation systems.* Recommender Systems Handbook — already in your bibliography; the best single chapter for your methods section.
- Pu, Chen & Hu (2011). *A user-centric evaluation framework for recommender systems* (ResQue). RecSys. Survey questions for perceived accuracy and trust.
- Knijnenburg et al. (2012). *Explaining the user experience of recommender systems.* User Modeling and User-Adapted Interaction. Why accuracy and user satisfaction diverge.
- Kohavi et al. (2009). *Controlled experiments on the web: survey and practical guide.* Data Mining and Knowledge Discovery. How to run A/B tests properly.

**Explanations and transparency**
- Tintarev & Masthoff (2007). *A survey of explanations in recommender systems.* ICDE Workshops. The foundation for Caffe's "because you like…" reasons.
