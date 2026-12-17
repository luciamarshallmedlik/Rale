# RALE — MVP Specification

RALE is a secondhand fashion app launching in London. It is one platform with three functions that work together:

1. **Create** — anyone can post photos and videos of any length, linked to pieces for sale.
2. **Style** — the Fitting and your Wardrobe help you understand your style through rules you control.
3. **Shop** — buy and sell secondhand pieces, with checkout, CitySprint delivery and disputes handled in the app.

The clickable prototype (`RALE-prototype/index.html`) is the reference for screens, layout and copy. Where this spec and the prototype disagree, this spec wins.

- **Platforms:** iOS, Android and web, launching on the same day.
- **Stack:** one TypeScript codebase built with Expo (React Native, with web), Supabase (Postgres, Auth, Storage, Edge Functions), Stripe Connect and CitySprint.
- **Users at launch:** about 5,000 in London.
- **Builder:** solo founder working with Claude, full time.

---

## 1. Milestones

Every feature in M0 to M3 is built by **31 December 2026**, with some outside services stood in (see below). They're built in this order, and each milestone is finished and tested before the next one starts. If time runs short, the end of M3 is what slips, never a half-finished earlier milestone.

| Milestone | Target | Contents |
|---|---|---|
| **M0 Foundations and capture** | 31 Dec 2026 | Sign-up, profiles, guided capture into AI-drafted listings, Shop with filters and search, listing pages, saving. |
| **M1 Marketplace** | 31 Dec 2026 | Checkout, fees, payouts, delivery, offers, messages, returns, disputes, notifications, admin tools, brand verification, banned brands, HMRC seller data. |
| **M2 Create** | 31 Dec 2026 | Every post type, follows, likes, comments, References, For you feed, campaigns, content moderation. |
| **M3 Style** | 31 Dec 2026 | Fitting, wardrobe capture, AI-suggested rules, occasions, "Does this fit my wardrobe?", outfits, wardrobe value. |
| **M4 Go live** | January 2027 | Connect the real outside services, outside security review of payments and data, solicitor's review, Online Safety Act risk assessment, App Store and Google Play submission. |
| **Launch** | After M4 | Public launch on iOS, Android and web on the same day. |

### Stand-ins until M4

Each outside service sits behind one module in the codebase, so going live in M4 means changing that module, not the features that use it.

| Service | Until M4 | In M4 |
|---|---|---|
| AI (capture drafts, wardrobe, rules) | Real from the start | No change |
| Stripe | Test mode: test cards, no real money | Live keys |
| CitySprint | A simulator in the admin app that moves an order through collection, delivery and failed delivery. Until the admin app exists (T2), a script sends the same signed updates (`scripts/courier-update.sh`). | Real API and tracking updates |
| Email | Not sent. In-app notifications only. Supabase "Confirm email" is off. | Real emails, and "Confirm email" back on |
| Push notifications | Real on test builds | No change |
| Automated content checks (P3) | Off. All reported content goes to the manual queue. | Real checks before publishing |

Until M4, RALE is used only by invited testers, on iPhone test builds (TestFlight), Android test builds and the web.

Stories are tagged with the milestone they belong to, for example **[M1]**.

---

## 2. Users and roles

Everyone signs up with **one type of profile**. Any user can browse, buy, sell, post and follow. Extra status is added on top of the profile:

| Status | How you get it | What it changes |
|---|---|---|
| **Individual seller** | Declared when you first set up selling | Change-of-mind returns don't apply to your sales. |
| **Business seller** | Declared when you first set up selling | Buyers get the legal 14-day right to cancel. You're labelled "Business" on listings. |
| **Verified seller** | Requested by any seller, approved by an Admin | Can offer same day delivery. |
| **Verified brand** | Requested by the user, approved by an Admin | "Brand" badge, appears under the Brands filter, can use the Archive, Sample and Unworn return tags. Always a business seller. |
| **Moderator** | Given by an Admin | Uses the admin app to review reports and verification requests. |
| **Admin** | Given by an Admin | Everything a Moderator can do, plus disputes, refunds, bans, the banned-brands list, campaigns, feed weights and team management. |

Every seller has the same seller dashboard, whatever their status.

---

## 3. Business rules

These values are stored as server-side settings so they can change without an app release. Values marked *placeholder* need your confirmation.

| Rule | Value |
|---|---|
| Minimum age | 18 |
| RALE service fee | 5% of item price + 70p, per order (*placeholder*) |
| Seller commission | None. The seller keeps 100% of the item price. |
| Currency | GBP only. Every amount is stored as integer pence. |
| Checkout | One seller per checkout. Items from the same seller share postage. |
| Delivery provider | CitySprint only |
| Delivery speeds | Same day (London only), next day and standard (all UK) |
| UK postage | Same day £7.99, next day £4.99, standard £3.50 (*placeholder* until CitySprint confirms rates) |
| Confirm hours | Same-day and next-day response times count only the hours between 8am and 8pm, London time |
| Same-day ordering | Until 2pm, London time. Only verified sellers and verified brands can offer same day. |
| Same-day request | The seller has 2 hours (in confirm hours), and no later than 2pm, to accept or decline |
| Next-day request | The seller has 5 hours (in confirm hours) to accept or decline. Only for pieces the seller has switched next day on for. |
| Paying for an accepted request | 1 hour after the seller accepts (same day: and before 2pm) |
| Standard confirm deadline | 72 hours after the order |
| Collection windows | 2 hours, starting between 8am and 6pm, at least an hour ahead. Same day: today, starting by 4pm. Next day: today or tomorrow. Standard: the next 3 days. (*placeholder* until CitySprint confirms) |
| Drop off | At a CitySprint service centre, by the end of today for same day, or tomorrow otherwise (*placeholder* until CitySprint confirms) |
| Arrival date | Counted from the day the parcel is collected or due to be dropped off, and updated when the seller confirms |
| Unanswered request | The request lapses, the buyer is notified and can check out with standard instead, and it's recorded on the seller's account |
| No seller response (standard) | Order cancelled 72 hours after it was placed, the buyer gets a full refund and is notified, and it's recorded on the seller's account |
| Offer expiry | 48 hours |
| Accepted offer hold | 24 hours |
| Dispute window | 2 days after delivery |
| Seller response to dispute | 2 days |
| Admin decision on escalated dispute | 3 working days |
| Payout release | 2 days after delivery, or when an open dispute is settled |
| Business seller cancellation window | 14 days after delivery |
| Capture safety limit | 200 pieces per user per day, for listings and wardrobe combined (*placeholder*) |
| HMRC reporting | Sellers with 30 or more sales or about £1,700 or more a year, per HMRC's current thresholds |

---

## 4. User stories

Acceptance criteria are written as behaviour that can be tested. "The user sees a clear error" means a plain-English message on screen, with the details logged on the server.

### 4.1 Accounts and profiles

**A1 [M0] Sign up**
As a new user, I want to create an account with Apple, Google or email, so that I can use RALE.
- I can sign up with Apple, Google, or an email and password.
- I must enter my date of birth. If I'm under 18, I can't create an account, and I see a message saying RALE is for people aged 18 and over.
- I must accept the Terms and Privacy policy before my account is created.
- After sign-up, I choose a unique username and display name.
- Signing up with an email that's already registered shows a clear error and a link to log in.

**A2 [M0] Log in and out**
As a user, I want to log in and out securely.
- I can log in with the method I signed up with.
- I can reset a forgotten password by email.
- Logging out ends my session on that device.

**A3 [M0] Profile**
As a user, I want a profile that shows who I am.
- My profile shows my photo, display name, username, a short bio, and my style tags (for example "Knitwear").
- It shows my listings for sale, and once M2 is built, my public posts.
- Once M3 is built, it shows my rules, outfits and wardrobe pieces that I've made public.
- I can edit my photo, name, username, bio and tags.

**A4 [M1] Settings**
As a user, I want to manage my account.
- Settings includes: Account (name, email, password), Sizes, Addresses, Payouts, Payment methods, Privacy (who can see my wardrobe, private pieces, blocked accounts), Notifications, Your Fitting, Help centre, Terms and privacy, and Log out.

**A5 [M1] Delete my account**
As a user, I want to delete my account and my data.
- I can delete my account from Settings, after confirming.
- I can't delete my account while I have an open order, open dispute or unpaid payout. I see a message explaining what needs to finish first.
- After deletion, my profile, posts, wardrobe and photos are removed. Order and payment records are kept only for as long as the law requires.

**A6 [M1] Download my data**
As a user, I want a copy of my data.
- I can download an export of my data straight from Settings, as one file.

**A7 [M1] Block a user**
As a user, I want to block someone.
- A blocked user can't see my profile, posts or listings, can't message me or make offers, and can't comment on my posts.
- I can unblock them from Settings → Privacy → Blocked accounts.

### 4.2 Selling: guided capture and listings

**S1 [M0] Start a capture session**
As a seller, I want to list many pieces in one session by holding them up to my phone.
- On iOS and Android, Sell → "Sell in one upload" opens the guided camera.
- On the web, the same button shows a QR code and the text "Open the app on your phone to film your pieces."
- The app asks for camera and microphone permission and explains why. If I refuse, I see how to turn it on in my phone settings.

**S2 [M0] Capture each piece**
As a seller, I want the app to guide me through each piece.
- For each piece, the app asks me to hold up the front, then takes a full-resolution photo. It then does the same for the back.
- I can retake either photo before moving on.
- While each piece is on screen, I say its details out loud. The app shows which details to mention: brand, size, condition, colour, fabric and price. Each one is crossed out once I seem to have said it.
- Saying "Photo" or tapping the button takes each photo.
- Saying "Next" or tapping Next moves to the next piece. If a detail seems missing, the app tells me which ones first; saying "Next" again carries on anyway.
- Saying "Finished" or tapping Finished ends the session and takes me to my drafts (S4).
- The camera feed is never recorded as a video, and no video is stored.
- What I say is turned into text on the phone, using the phone's own speech recognition. My voice is never recorded or uploaded; only the text is kept, on the draft.
- Each piece's photos and text upload as soon as I move on. Photos are compressed on the phone to about 500 KB each before upload.
- If the app closes, loses signal or the phone locks, every piece already captured is kept, and I can carry on from the next one.
- There's no limit per session. After 200 pieces in a day, I see a message saying I've reached today's limit.

**S3 [M0] AI drafts a listing for each piece**
As a seller, I want each piece to become a filled-in draft.
- Each captured piece becomes one draft listing.
- The AI fills in: title, brand, category, size, colours, fabric, condition, a short description and a suggested price, using the photos and what I said.
- If the AI can't work out a field, the field is left empty and marked "Add this", never guessed.
- If the AI fails completely for a piece, the draft is still created with its photos, and every field is marked "Add this".
- No draft is ever published without my confirmation.

**S4 [M0] Review and confirm drafts**
As a seller, I want to check every draft before it goes live.
- After capture, I see all my drafts in one list, with a count of how many are left to review.
- For each draft, I can edit every field, confirm it, or delete it.
- I can't confirm a draft until title, brand, category, size, condition, price and at least one delivery speed are filled in.
- The brand must be chosen from RALE's brand list, or "Other / unbranded". A banned brand can't be chosen, and I see a message explaining why.
- If the AI filled in a banned brand, the draft is marked and can't be confirmed until I change the brand.
- Price must be a whole number of pounds and pence, from £1 to £10,000.
- Drafts stay saved until I confirm or delete them.

**S5 [M0] Delivery speeds on a listing**
As a seller, I want to choose which delivery speeds I offer.
- I can offer next day and standard on any listing.
- I can offer same day only if my collection address is in London.
- My choices are saved as my defaults for future listings.

**S6 [M0] Manage my listings**
As a seller, I want to edit and remove my listings.
- I can edit any field of a live listing, except while it's in someone's bag at checkout or in an open order.
- I can mark a listing as unavailable or delete it.
- A sold listing can't be edited, and it shows as "Sold".

**S7 [M1] Business seller labels**
As a business seller, I want buyers to see that I'm a business.
- When I first set up selling, I declare whether I'm an individual or a business. I see a short explanation of what counts as a business.
- Business sellers' listings show "Business" and the 14-day cancellation terms.
- Verified brands can tag a listing as Archive, Sample or Unworn return. Nobody else can use those tags.

**S8 [M1] Seller dashboard**
As a seller, I want to see how I'm doing.
- The Sell tab shows: total earnings, listings for sale with view counts, sales with their status (To post, Shipped, Delivered), and payouts pending and paid.
- Once M3 is built, it also shows my wardrobe value (see W8).
- "In demand now" shows the four categories people across RALE saved and bought most in the last 14 days, the change on the 14 days before ("New" if there was nothing before), and the range they sell for. Only totals are shown, never who saved or bought what. My wardrobe pieces in those categories are marked "High demand".
- Before I've listed, sold or filmed anything, each section shows faded examples marked "Example", with one clear next step. Examples never show numbers about me.
- Changed 15 December 2026: In demand now and faded examples added, at the founder's request, to match the prototype.

### 4.3 Shopping and discovery

**D1 [M0] Shop**
As a buyer, I want to browse listings.
- The Shop shows live listings, newest first, as photo tiles with price, size and delivery speed.
- I can filter by: sold by (everyone, individuals, brands), size, price range, colour, brand, condition and delivery speed. Filters can be combined.
- Sold, unavailable and deleted listings don't appear.
- Listings from banned brands and from suspended sellers don't appear.

**D2 [M0] Search**
As a buyer, I want to search.
- I can search listings by title, brand, colour, fabric and category. The search bar sits on the right, beside Delivery speed and Filters, and narrows the feed without changing anything. It's a search for the feed only: nothing I type is saved with an occasion. If nothing matches exactly, I see the closest pieces instead (any of my words, else the whole feed), with a line saying so. (Changed 16 December 2026.)
- From M2, search also covers posts. The Shop searches listings; Inspiration searches posts. (Creator search was removed with Popular creators on 14 December 2026.)
- No results shows "Nothing matches that yet" and a link to clear my filters.

**D3 [M0] Listing page**
As a buyer, I want to see everything about a piece.
- The listing page shows the front and back photos, title, price, size, brand, condition, colours, fabric, description, seller, delivery speeds and UK postage.
- It shows "More like this": other live listings in the same category and colours.

**D4 [M0] Save a listing**
As a buyer, I want to save pieces for later.
- I can save and unsave any listing. Saved listings appear in Wardrobe → Saved.

**D5 [M3] Occasions**
As a buyer, I want personal feeds for moments in my life, like "Work" or "Bella's 30th".
- I can create, rename and delete occasions.
- A new occasion starts with its name (its box shows "Office Outfits") and "What are you looking for?" (optional, up to 200 characters). Its box shows "Tailored fits in neutrals", and I can tap Tops, Bottoms, Outerwear and Shoes to add or remove them (changed 16 December 2026). Claude turns these into a few search terms, and the occasion shows pieces that match any of them. If that fails, the occasion still opens and says it shows everything in its filters.
- A new occasion's filters start from my Fitting answers for that kind of occasion: colours, shapes, fabrics and patterns.
- I can change the filters, and also set size, price, sold by, condition and delivery speed.
- The occasion shows live listings that match, best match first. Each occasion learns only from what I do inside it: opening a piece, saving it, and More like this or Not for this under each piece. Not for this hides that piece. Until it has learned anything, newest first. (Changed 14 December 2026; scrolling past and buying aren't signals yet.)
- When new pieces match an occasion, I'm notified (see N1).

**D6 [M1] Price drop on saved items**
As a buyer, I want to know when something I saved gets cheaper.
- When a seller lowers the price of a listing I've saved, I get a notification.

### 4.4 Bag, checkout and payments

**C1 [M1] Bag**
As a buyer, I want to collect pieces before paying.
- I can add live listings to my bag. Pieces are grouped by seller.
- I check out one seller at a time. Pieces from the same seller share one postage charge.
- I can move a piece to Saved.
- If a piece sells or becomes unavailable while it's in my bag, it's marked "No longer available" and can't be bought.
- An empty bag shows faded example sellers and pieces from the prototype, marked Example, and on a wide screen an example summary beside them. None of it can be tapped. (Changed 16 December 2026.)

**C2 [M1] Checkout**
As a buyer, I want to pay quickly and safely.
- I choose a delivery address and a delivery speed that the seller offers for every piece in this checkout.
- Standard: I pay straight away.
- Same day and next day: I send the seller a request instead of paying. The pieces are held for me while they decide. When the seller accepts (and books the collection or drop off at the same time), I'm notified and pay within 1 hour. If they decline or don't answer in time, I'm notified and can check out with standard instead.
- I see the items total, postage, RALE service fee and order total before paying.
- I can pay with Apple Pay, Google Pay or card, through Stripe.
- The server calculates every price, fee and total. The app never sends the price to charge.
- If a piece sold since I opened checkout, payment doesn't go through and I see which piece is no longer available.
- After payment, I see "Order placed" with the order number and estimated arrival, and I get an order confirmation email.

**C3 [M1] Fees**
As RALE, we want to charge the RALE service fee correctly.
- The fee is 5% of the items total, plus 70p, rounded to the nearest penny. Rounding is covered by tests.
- The fee isn't charged on postage.
- The seller receives 100% of the item prices.
- Receipts show items, postage, fee and total separately.

**C4 [M1] Payouts**
As a seller, I want to get paid.
- Before my first sale can complete, I set up payouts through Stripe, including ID checks and a bank account.
- When I set up payouts, I give the tax details RALE has to report to HMRC.
- My payout for an order is released 2 days after CitySprint confirms delivery, or when any dispute is settled, whichever is later.
- I can see pending and paid payouts in the Sell tab.
- I'm notified when a payout is sent.

**C5 [M1] Stripe webhooks**
As RALE, we want payment events handled safely.
- Every Stripe webhook has its signature checked. Webhooks that fail the check are rejected and logged.
- Receiving the same webhook twice never creates a second order, refund or payout.
- Order status, payments and payouts change only in Edge Functions.

### 4.5 Delivery and order tracking

**O1 [M1] Seller is told about a sale**
As a seller, I want to know straight away when something sells, or when a buyer asks for same day or next day.
- I get a push notification, an in-app notification and an email with the order details and my deadline.
- For a same-day or next-day request, I accept by booking the collection or choosing drop off (O2), or I decline.

**O2 [M1] Seller arranges collection or drop-off**
As a seller, I want to choose how my parcel goes.
- I choose either a CitySprint collection time when I'm available, or to drop the parcel off myself, for any delivery speed.
- For collection, RALE books the CitySprint courier for my chosen time.
- I see the shipping label or QR code in the app.
- I get a reminder push before my confirm deadline.

**O3 [M1] Missed deadlines**
As a buyer, I want RALE to step in if a seller is slow.
- If a same-day or next-day request isn't answered in time, it lapses, the pieces go back on sale, and I'm notified so I can check out with standard instead.
- If an accepted request isn't paid for in time, it lapses and the pieces go back on sale.
- If a standard order isn't confirmed 72 hours after it was placed, it's cancelled automatically. I'm refunded in full (items, postage and fee) and notified.
- Each unanswered request and missed deadline is recorded on the seller's account and is visible to Admins. Declined requests aren't.

**O4 [M1] Tracking**
As a buyer and seller, I want to see where the order is.
- Order status moves through: Paid → Collection booked or Awaiting drop-off → Collected → Out for delivery → Delivered, or Cancelled.
- Status changes come from CitySprint tracking updates, not from the app.
- CitySprint updates are checked to be genuine, and receiving the same update twice has no extra effect.
- The buyer and seller each get a notification at Collected, Out for delivery and Delivered.
- If delivery fails, both are notified, and the order is shown to Admins.

**O5 [M1] Purchases list**
As a buyer, I want to see my orders.
- I can see all my orders, their status and tracking.
- From M3, pieces I buy on RALE are added to my wardrobe automatically, as private pieces.

### 4.6 Offers and messages

**M1 [M1] Make an offer**
As a buyer, I want to offer a lower price.
- I can offer a price on any live listing.
- Sellers can set a lowest offer they'll accept. Offers below it are blocked, and I see a message saying so.
- The seller can accept, counter or decline. I can accept or decline a counter.
- An offer or counter expires after 48 hours.
- An accepted offer holds the piece at that price for me for 24 hours. After that, the hold ends and the listing returns to its normal price.
- I can have one open offer on a piece at a time. The seller can counter once, between my offer and the price.
- The seller's lowest offer is never shown to buyers.
- While a piece is held for someone else, no one else's offer on it can be accepted.

**M2 [M1] Messages**
As a buyer or seller, I want to ask and answer questions.
- Every conversation is linked to a listing or an order. There are no messages profile to profile.
- When a message seems to include a phone number, email or payment link, the sender sees a warning that paying outside RALE isn't protected.
- I can report a message or block the sender.
- Admins can read a conversation when it's linked to a report or dispute.
- Blocking someone from a conversation stops messages both ways and stops their offers on my pieces. The rest of blocking comes with A7.
- Until I have a conversation, Inbox → Messages shows faded example conversations from the prototype, marked Example, and on a wide screen an example offer thread beside them. They can't be opened. (Changed 16 December 2026.)
- Inbox → Notifications has two lists: Offers received (offers on my pieces and counters to my offers) and Everything else. Each empty list shows faded examples from the prototype, marked Example. (Changed 16 December 2026.)

### 4.7 Returns and disputes

**R1 [M1] Change-of-mind return from a business seller**
As a buyer, I want to use my legal right to cancel when I buy from a business.
- For orders from business sellers, I can request a return within 14 days of delivery without giving a reason.
- I pay the return postage.
- The seller has 14 days from receiving the return to refund me. The item price and original standard postage are refunded.
- Pieces excluded by law, such as pierced earrings with a broken hygiene seal, are marked on the listing and can't be returned for a change of mind.

**R2 [M1] Open a dispute**
As a buyer, I want help when a piece isn't as described.
- I can open a dispute within 2 days of delivery, on any order.
- I choose a reason (wrong item, wrong size, undisclosed damage, not authentic, didn't arrive, other), write a description and upload at least one photo. Photos are required for every reason except "didn't arrive".
- The seller's payout is held as soon as the dispute opens.

**R3 [M1] Seller responds**
As a seller, I want to resolve a dispute myself.
- I have 2 days to accept a return, offer a partial refund, or reply with my side and photos.
- If I don't respond in 2 days, the buyer wins automatically, and the buyer can return the piece for a full refund.
- A return after a dispute goes by a courier the buyer books in the app, collected from the buyer and taken to the seller's address. Once it's delivered back, the buyer gets the item price and the original postage back. The RALE service fee (5% + 70p) is never refunded and stays with RALE. The seller isn't paid for the piece and is charged the original postage, taken off their next payouts. Until RALE decides otherwise, RALE pays the return postage. If the buyer doesn't book the return within 10 days, the dispute closes and the seller is paid.

**R4 [M1] Escalate to RALE**
As a buyer or seller, I want a person to decide when we disagree.
- Either of us can escalate the dispute after the seller responds.
- A person on the admin team decides within 3 working days. Nothing is decided automatically, apart from a seller not responding in time.
- The decision is one of: full refund, partial refund, return required, or claim rejected. Both of us get it in the app and by email, with the reason.
- The payout is released or refunded according to the decision.

### 4.8 Creating content

**P1 [M2] Post content**
As any user, I want to post content.
- I can post photos (one or more) or a video of any length (changed 17 December 2026: audio, articles and guides were removed, and existing ones taken down). Videos up to a minute show as shorts.
- Every post can link to listings. Linked listings that sell or become unavailable show as "Sold".
- I can add a caption and style tags.
- Videos are converted for streaming after upload. The post shows "Processing" until they're ready.

**P2 Guides** (removed 17 December 2026: posts are only photos and videos.)

**P3 [M2] Automated checks before posting**
As RALE, we want harmful content stopped before it's public.
- Every photo and video is checked automatically before it's published.
- Content that fails the check isn't published. The poster sees a message, and the content goes to the moderation queue.
- Content that passes is published straight away and can still be reported.

**P4 [M2] Follow**
As a user, I want to follow people.
- I can follow and unfollow anyone. Their new posts appear in my Following feed.
- They're notified when I follow them.

**P5 [M2] Like, comment and save**
As a user, I want to respond to posts.
- I can like and unlike any post.
- I can comment and reply. I can delete my own comments, and post authors can delete comments on their posts.
- I can report any comment.

**P6 [M2] Save to References**
As a user, I want to save what inspires me.
- When I save a post, I'm asked what I like about it: colour, material or texture, or silhouette, with options for each.
- The saved post appears in Wardrobe → References.
- From M3, my answers create a suggested rule (see W5).

**P7 [M2] Inspiration and For you**
As a user, I want a feed of content and pieces I'll like.
- There is no Home screen: the app opens on Shop, the first tab, with Inspiration second (changed 16 December 2026). The Fitting invitation is at the top of the Wardrobe (changed 16 December 2026). The Shop starts with All and my occasions as photo tiles of pieces they match, each with an arrow to open it in my wardrobe, then the chosen occasion's name, a search, and Delivery speed, Filters and Saved (changed 17 December 2026, from the prototype).
- Inspiration is made only of posts: photos, long form videos and short form videos. Pieces for sale stay in the Shop.
- Inspiration, as in the prototype (changed 17 December 2026): a Sell your wardrobe in one upload button, my occasions as photo tiles, then For you and Saved. For you is a row per creator of their posts, with cards of their shared wardrobe pieces; choosing an occasion brings the creators who suit it to the top. No search, Following tab or type filters.
- For you ranks posts with a scoring formula that uses: matches with my accepted rules, tags of things I've liked, saved, watched to the end or bought, people I follow, popularity this week, and how recent it is.
- Content I skip quickly counts less for me in future.
  - For now, a quick skip is opening a post and leaving within 3 seconds. Matches with accepted rules join the formula with rules (M3), and watched to the end with video posts.
- Reported content that's under review, hidden content, and content from blocked or suspended users never appears.
- Admins can change the weights in the formula without an app release.
- Behaviour tests cover the formula, for example "a user who saved two linen pieces sees more linen".

**P8 [M2] Campaigns**
As RALE, we want to feature campaigns.
- Admins can pin a campaign (title, image and linked listings or posts) to the top of Inspiration, with a start and end date.

**P9 [M2] Creator pages**
As a creator, I want my profile to show my style.
- My profile shows my posts, public rules, public outfits and public wardrobe pieces, as on Hattie Blake's page in the prototype.
- Other users can follow me from my page.

### 4.9 Style: Fitting, wardrobe and rules

**W1 [M3] The Fitting**
As a new user, I want a short quiz that helps RALE understand my style.
- The Fitting has the prototype's chapters: style challenge, how I want to be seen, comfort versus aesthetic, looks I like, patterns and textures, colour, palettes, shapes, fabrics, occasions and nevers.
- Every question allows "None of these" or "Not sure yet".
- I can skip the Fitting and come back to it from Settings → Your Fitting.
- I can change my answers at any time.
- Shapes, fabrics, occasions and nevers are picked from pictures, as are patterns and looks. Fabrics use the prototype's photos and colours are swatches. Until the founder supplies photos, shapes, occasions and the other nevers show plain tiles with their names. (Changed 15 December 2026.)

**W2 [M3] Film my wardrobe**
As a user, I want to add my wardrobe quickly.
- During the Fitting, I'm invited to film my wardrobe. It's optional but recommended, and I can do it later.
- It uses the same guided capture as selling (S1 and S2): front and back photo for each piece, details said out loud, saved as I go, no video stored, no limit per session, a daily safety limit.
- The AI creates a draft wardrobe piece for each item: photo, category, colours, fabric, pattern and brand.
- I confirm, edit or delete each draft piece before it's saved.
- I can film more pieces later, in as many sessions as I like.

**W3 [M3] Wardrobe**
As a user, I want to see everything I own.
- My wardrobe has tabs: Rules, Pieces, Outfits, References, Uploads, Creators and Purchases.
- I can sort pieces into categories and favourites, archive them, and delete them, with undo.
- Each piece is private by default. I can make individual pieces public.
- I can list a wardrobe piece for sale. Its photos and details are copied into a draft listing for me to review (S4).

**W4 [M3] AI-suggested palettes and rules**
As a user, I want RALE to suggest my style rules.
- After the Fitting, the AI suggests palettes, textures, patterns, fabrics and rules, from my answers and my wardrobe photos if I filmed it.
- Rules are grouped into Colours, Styles, Fits, Materials, Patterns, Occasions and Nevers, as in the prototype.
- Every suggestion appears as "Suggested". It doesn't affect my feeds or matching until I accept it.
- I can accept, edit or delete any suggestion, and add my own rules.
- Each group's page in Wardrobe → Rules is laid out as in the prototype. Colours, Styles, Fits, Materials and Patterns list their rules as numbered cards: the rule in large words, a sentence or two from Claude on how to wear it (rules I add myself have none), Accept, Edit and Delete, and pictures joined with "+" (the rule's own picture, then what I picked in that part of the Fitting). Colours also shows the palette beside its heading. Occasions shows my occasions as photo collages with their name and what I'm looking for; tapping one opens it in the Shop. Nevers stay as crossed tiles. (Changed 16 December 2026.)
- Rules show as pictures, in Wardrobe → Rules and on my profile: colours as swatches, a rule that names something the Fitting has a photo of (a fabric or pattern) with that photo, and any other rule as a tile with its words set large. Nevers are crossed. If my answers give nothing to suggest, I'm told so. (Changed 15 December 2026.)

**W5 [M3] Rules from References**
As a user, I want what I save to shape my rules.
- When I save to References and say what I like (P6), RALE creates a suggested rule from my answer.
- I see it under Rules as "Suggested" and can accept, edit or delete it.

**W6 [M3] Publish my rules**
As a user, I want to choose whether to share my rules.
- My wardrobe and rules are private by default.
- At the end of the Fitting, and each time I accept a new rule, I'm clearly asked whether to publish my rules on my profile, with publishing as the encouraged choice.
- I can change this at any time in Settings → Privacy.

**W7 [M3] Does this fit my wardrobe?**
As a buyer, I want to know if a piece suits my style.
- On a listing page, "Does this fit my wardrobe?" asks whether it's for one moment or for my everyday wardrobe. For one moment, I choose an occasion.
- It shows yes, maybe or no for each rule category (Colours, Styles, Fits, Materials, Patterns), with one line explaining why, based only on my accepted rules.
- If I have no accepted rules, I'm invited to take the Fitting instead.

**W8 [M3] Wardrobe value**
As a user, I want to know what my wardrobe could sell for.
- The Sell tab shows an estimated value for my wardrobe, from prices of similar pieces sold on RALE.
- It's clearly labelled as an estimate. Pieces with no similar sales aren't counted, and the number left out is shown.

**W9 [M3] Create an outfit**
As a user, I want to put pieces together.
- From a listing or my wardrobe, I can create an outfit from my own pieces and pieces for sale.
- Outfits are saved under Wardrobe → Outfits and are private by default.
- From an outfit, I can buy the pieces that are for sale.

### 4.10 Notifications

**N1 [M1] Notifications**
As a user, I want to know what's happening.
- In-app and push notifications for: sales, confirm deadlines and reminders, order status, offers and counters, messages, price drops on saved pieces, dispute updates, payouts. From M2: new posts from people I follow, new followers, likes, comments and replies. From M3: new matches in my occasions.
- Emails only for: order confirmation and receipt, delivery problems, refunds, dispute decisions and payouts.
- In Settings → Notifications, I can switch off each type of social and marketing notification.
- Notifications about orders, payments and disputes can't be switched off.

### 4.11 Trust, safety and admin

**T1 [M1] Report**
As a user, I want to report things that break the rules.
- I can report any listing, post, comment, message or profile, choosing a reason and optionally adding detail.
- Reported items go to the moderation queue. I'm told when a decision is made.

**T2 [M1] Admin app and roles**
As RALE's team, we want one place to run the platform.
- The admin app is a web app, open only to Moderators and Admins.
- **Moderators** can: work the moderation queue, hide, remove or restore content, warn or suspend accounts, review brand verification requests, and review listings flagged as banned brands or for possible trader status.
- **Admins** can also: decide disputes and issue full or partial refunds, ban accounts permanently, manage the banned-brands list, pin campaigns, change feed weights, and add or remove team members.
- Every admin action is recorded in an audit log with who did it, when, what changed and why. Nobody can edit or delete the log.

**T3 [M1] Banned brands**
As RALE, we want to keep banned brands off the marketplace.
- Admins can add a brand to the banned list with a reason, and remove it.
- Banned brands can't be chosen for a listing (S4).
- When a brand is banned, its live listings are hidden straight away, and each affected seller is notified with the reason.
- The ban applies only to listings, not to posts.

**T4 [M1] Brand verification**
As a brand, I want a verified badge.
- I can request verification from Settings by giving my company name, Companies House number and a contact email on the brand's domain.
- A Moderator approves or rejects it with a reason, and I'm notified.
- Only verified brands get the badge, the Brands filter and the Archive, Sample and Unworn return tags.

**T5 [M1] Trader status review**
As RALE, we want sellers to declare their status correctly.
- An individual seller who lists more than a set number of pieces in a month (*placeholder: 50*) is flagged for review.
- A Moderator can ask the seller to confirm their status, or change it to business seller with a reason.

**T6 [M1] HMRC reporting data**
As RALE, we want to meet HMRC's reporting rules for platforms.
- When a seller reaches HMRC's reporting threshold in a calendar year (30 sales or £1,700 in sales, London time), they're told in the app and asked for their legal first and last name, National Insurance number or UTR and home address. Date of birth comes from sign up.
- Sales count at what the seller kept: a sale refunded in full doesn't count, and partial refunds and change-of-mind returns come off the total.
- Reminders follow a week apart, twice. A week after the second, their payouts are held until they give their details.
- Tax details are private: only the seller and RALE can see them.
- Admins can export the annual report of sellers above HMRC's thresholds.

### 4.12 Platforms

**X1 [M0] One app on three platforms**
- iOS, Android and web are built from one Expo codebase.
- The web has every feature except camera capture (S1, W2), which shows a QR code that opens the phone app.
- The web uses the prototype's desktop layout, and the phone apps use the phone layout.
- Until M4, the apps run as iPhone and Android test builds, plus the web.

---

## 5. Not in MVP

- Importing purchases from order emails, and the "Connect inbox" button
- Creators earning money (commission, affiliate links, tips, subscriptions)
- Storing or showing any capture video. Listings show front and back photos only.
- Buy now pay later (Klarna, Clearpay), PayPal and other payment methods
- Checking out with several sellers at once
- Delivery providers other than CitySprint, and delivery outside the UK
- Currencies other than GBP, and languages other than English
- Open direct messages between users, not linked to a listing or order
- A trained recommendation model (the For you formula can be replaced later)
- The AI applying rules or adding wardrobe pieces without the user's approval
- Users under 18
- Promoted listings, seller subscriptions or paid features
- Live shopping or live video

---

## 6. Open questions

1. **Fee rates:** Confirm 5% + 70p.
2. **VAT on the fee:** Does RALE charge VAT on the RALE service fee? This needs an accountant's answer before M1.
3. **Same-day cutoff times:** Confirm 2 hours and 2pm, and CitySprint's own same-day cutoffs.
4. **Trader review threshold:** Confirm 50 listings a month.
5. **Banned brands:** Which brands are on the list at launch, and why?
6. **"In demand now":** Decided 15 December 2026: yes, in S8.
7. **Admin team:** How many people, and who are the first Admins?
8. **Legal review:** A solicitor should confirm returns, trader rules, terms, privacy policy and the buyer-facing wording before M1.

## 7. Risks and dependencies

| Risk | What we do about it |
|---|---|
| Building all of M0 to M3 in about three weeks | Build strictly in milestone order, with tests, so whatever is finished on 31 December works. Anything unfinished moves into January before M4. |
| CitySprint's API may not support everything here: booking from individual sellers, drop-off, labels, tracking updates sent to us automatically | Ask CitySprint for API documentation now, so the simulator copies how the real API behaves. Confirm before M4. |
| AI capture gets details wrong | Every draft is checked and confirmed by the seller. Empty fields are never guessed. |
| AI cost per piece | Daily capture limit. Track the cost per piece from M0. |
| App Store or Google Play rejection | Submit a test build early. Make sure account deletion (A5), reporting (T1) and blocking (A7) are in place, since Apple requires them for apps where users post content. |
| Online Safety Act duties for user-generated content | Complete the illegal content risk assessment before public launch. Reporting and moderation (T1–T2, P3) are built in from M1 and M2. |
| Solo founder with no previous engineering experience | Pay an experienced engineer to review payments, payouts and data security before real money moves. Build in small, tested steps. |
| Personal data in wardrobe photos (faces, homes) | Wardrobe private by default. Photos stored in private storage with access rules. Deleted with the account. |
