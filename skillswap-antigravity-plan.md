# SkillSwap — Implementation Plan for Google Antigravity

This is a build plan scoped for Antigravity's agent workflow: broken into phases you can hand off one at a time (as separate Manager tasks, or sequential Editor prompts), each phase independently demoable. Modern UI direction and image strategy are baked into every phase rather than bolted on at the end.

---

## 1. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | React + Vite + TypeScript | No SSR/SEO benefit needed for a demo build; Vite gives fast agent iteration loops (instant HMR) which matters when Antigravity is self-verifying in-browser repeatedly |
| Routing | React Router | Standard client-side routing for the page list below |
| Styling | Tailwind CSS + shadcn/ui | Fast, and easy for an agent to keep consistent across many generated pages |
| Database + Auth + Storage | Supabase (Postgres) | One connector instead of three — auth, DB, and file storage (for verification docs, profile photos) all in one, less agent-orchestration surface area. Called directly from the client via `supabase-js` — no API route layer since there's no Next server |
| Payments (demo/sandbox) | Razorpay test mode (client SDK) | Real checkout UX without real money; supports the escrow *status flag* pattern |
| Realtime chat | Supabase Realtime | Already have Supabase; skip standing up Socket.io separately |
| Images | Unsplash API (hero/category imagery) + user-uploaded avatars via Supabase Storage | No image licensing risk, real photos not placeholders |

> **Note:** if this ever needs to be indexed by Google or needs server-rendered pages (public seller profiles as landing pages, etc.), Next.js is the better call. For a hackathon/demo scope, React+Vite is simpler and faster to iterate on.

---

## 2. Modern UI direction (give this to Antigravity verbatim as design intent)

Don't default to generic SaaS-template look. Direction for this brief:

- **Palette** — warm, human, marketplace-y rather than corporate-blue: deep charcoal `#171412` for text/dark surfaces, warm off-white `#FAF7F2` background, a single confident accent `#FF5A36` (a warm coral-orange — "energy of doing," not the common terracotta/purple AI-default), plus a muted sage `#7A8B7A` as a secondary accent for the Swap side of the product (visually separates Buy vs Swap without needing extra UI chrome).
- **Type** — a characterful display serif or slab (e.g. "Fraunces" or "Instrument Serif") for headings — skills are a human, craft thing, not a fintech dashboard — paired with a clean grotesk (e.g. "Inter" or "Geist") for body/UI text.
- **Layout signature** — the homepage's single memorable element: a literal two-lane split — **Buy** and **Swap** as physically distinct halves of the hero (not tabs), each with its own accent color, so the core differentiator is visible in the first 3 seconds without reading copy.
- **Images** — every service card needs a real photo (Unsplash query built from category, e.g. `"python programming laptop"`), not an icon or gradient block. Seller cards use real-feeling avatar photography, not initials-in-a-circle.
- **Motion** — restrained: card hover lift + shadow, skeleton loaders while data fetches, one orchestrated hero entrance. No scroll-jacking, no more than that.

Have Antigravity's agent run in **Planned** or **Turbo-with-checkpoints** mode for the UI/homepage build — this is the one place worth reviewing before it commits, since first impressions carry the whole pitch.

---

## 3. Data model (give this to Antigravity as the schema brief)

```
users            (id, name, email, avatar_url, bio, role_seller_enabled, skill_coins, created_at)
services         (id, seller_id, title, category, description, price, duration_mins, delivery_type, image_url, active)
swap_offers      (id, user_id, offering_skill, wanting_skill, status, matched_offer_id)
orders           (id, buyer_id, service_id, status, payment_status, scheduled_at, created_at)
reviews          (id, order_id, rating, comment, created_at)
messages         (id, order_id, sender_id, content, created_at)
categories       (id, name, icon, image_url)
```

Keep it this flat for v1 — no separate `packages`, `bundles`, or `skillscore` tables yet (see cut list from before). Add them later only if the core loop is fully working.

---

## 4. Build phases — detailed, for speed + quality

General rule for speed without losing quality: **each phase ends in something clickable end-to-end**, not half-wired pages. That's what lets you stop at any phase and still have a demo, and it's what lets Antigravity self-verify (it browses the app itself to check its own work — it can only do that if the flow is actually complete).

Run phases **sequentially, not in parallel** — later phases depend on earlier schema/auth decisions, and letting one agent task finish and get reviewed before starting the next avoids merge conflicts in generated code.

| Phase | Time budget | Mode | Goal |
|---|---|---|---|
| 0. Scaffold | 30–45 min | Planned | Project boots, auth works, DB seeded |
| 1. Browse & Buy | 1.5–2 hrs | Turbo + checkpoints | Full buy loop works end-to-end |
| 2. Skill Exchange | 1.5–2 hrs | Planned | Full swap loop works end-to-end |
| 3. Orders/chat/reviews | 1–1.5 hrs | Turbo + checkpoints | Order lifecycle + chat + review complete |
| 4. Seller side | 45 min–1 hr | Turbo + checkpoints | Sellers can manage what they sold |
| 5. Polish | remaining time | Turbo | Only if everything above already works |

**Total: roughly 6–8 hours of agent + review time** for a quality v1 demo. If you're tighter on time, phases 4–5 are the ones to cut, not 0–3 — those are the ones that make the app *work*, not just look complete.

---

### Phase 0 — Scaffold (30–45 min)

**Deliverable:** app boots, a user can sign up/log in, homepage renders the two-lane Buy/Swap hero with seeded data and real images.

**Prompt:**
> "Scaffold a React + Vite + TypeScript project with React Router, Tailwind, and shadcn/ui. Connect Supabase for auth (email + Google), Postgres, and storage, calling it directly via supabase-js from the client. Create this schema: [paste schema from section 3]. Seed 5 categories and 15 demo services, pulling real matching images from the Unsplash API for each category and service. Build the homepage with a two-lane hero (Buy | Swap) using this design system: [paste palette/type/layout from section 2]."

**Quality gate before moving on:**
- [ ] Sign up → land on homepage, session persists on refresh
- [ ] Homepage images are real photos, not broken links or placeholders
- [ ] Category cards route to a (even if empty) listing page

---

### Phase 1 — Browse & Buy (1.5–2 hrs)

**Deliverable:** a logged-in user can browse → view a service → pay (test mode) → see an order appear in "My Orders."

**Prompt:**
> "Build the Browse and Buy flow: a service listing page with category/price filters, a service detail page (image, seller mini-profile, price, duration, 'Book Now'), a cart, and Razorpay test-mode checkout. On successful payment, create an order row with payment_status: held and status: placed. Show it on a 'My Orders' page. Use skeleton loaders while data fetches and empty states when a filter returns nothing."

**Quality gate:**
- [ ] Filtering actually changes results (not decorative)
- [ ] Checkout completes in test mode without errors
- [ ] Order shows up immediately in My Orders — no manual refresh needed

---

### Phase 2 — Skill Exchange (1.5–2 hrs)

This is the feature that makes SkillSwap not-a-Fiverr-clone — give it a full review pass, don't rubber-stamp it.

**Deliverable:** a user can post what they offer/want, see real matches, and accept a swap that creates linked orders for both sides.

**Prompt:**
> "Build the Skill Exchange flow: a form to post 'I offer X, I want Y', a matching view that surfaces other users whose offer/want pairs complement the current user's, and an Accept action that creates two linked orders (price: 0, type: swap) — one for each side of the trade, both visible in each user's My Orders. Use the sage accent color and visually distinguish swap orders from paid orders throughout — order cards, badges, everything."

**Quality gate:**
- [ ] Matching logic actually finds complementary offers (test with 2 seeded accounts)
- [ ] Accepting creates orders for *both* users, not just the accepter
- [ ] Swap orders are visually distinct from paid orders everywhere they appear

---

### Phase 3 — Orders, chat, reviews (1–1.5 hrs)

**Deliverable:** full order lifecycle from placement to a left review, with in-order chat.

**Prompt:**
> "Build the order detail page with a 4-state status tracker (Placed → In Progress → Delivered → Completed), a seller action to mark 'Delivered', and a buyer 'Approve' button that flips payment_status to released and status to Completed — comment this clearly as a demo escrow flag, not real fund custody. Add Supabase Realtime text chat scoped to each order. After Completed, prompt the buyer for a star rating + comment, saved to reviews and shown on the seller's profile."

**Quality gate:**
- [ ] Status updates reflect instantly for both parties (test in two browser tabs)
- [ ] Chat messages arrive without refresh
- [ ] Review only appears once, after completion, and shows on seller profile

---

### Phase 4 — Seller side (45 min–1 hr)

**Deliverable:** anyone can flip into "seller mode" and manage what they've listed and sold.

**Prompt:**
> "Add a 'Become a Seller' toggle on the profile. When enabled, add a seller dashboard: their active services (create/edit/deactivate), incoming orders needing action, and a simple total-earnings sum from completed orders. Add a self-declared verification badge — a checkbox plus optional document upload to Supabase Storage, no admin review queue."

**Quality gate:**
- [ ] A brand-new seller can list a service and it appears in Browse within the same session
- [ ] Earnings sum only counts `payment_status: released` orders, not held ones

---

### Phase 5 — Polish (only with remaining time)

**Deliverable:** the demo *feels* finished, even though scope stayed intentionally narrow.

**Prompt:**
> "Add: a SkillCoins counter that increments visibly on order completion (cosmetic only, no economy logic), consistent empty states across all list views, a mobile responsive pass, and one orchestrated entrance animation on the homepage hero only — no other new motion."

**Quality gate:**
- [ ] Full click-through on a phone-width viewport with no layout breaks
- [ ] No new loading states or interactions were introduced beyond what's listed — polish shouldn't add new surface area

---

## 5. What to explicitly tell Antigravity to *not* build (avoid scope creep)

- No admin panel / moderation queue
- No package tiers (Basic/Standard/Premium) — single price per service
- No bundles table — cart already supports multi-item checkout
- No revision-tracking system
- No real payment custody — status flag only, labelled clearly as "demo escrow" in code comments so nobody mistakes it for production-ready

---

## 6. Suggested Antigravity workflow

Use **Planned mode** for Phase 0 (schema/scaffold) and Phase 2 (Swap — your unique feature, worth getting right), and **Turbo-with-checkpoints** for Phases 1, 3, 4 where the patterns are more standard CRUD + UI. Let the agent use its browser-control ability to self-verify each phase (load the page, click through the flow) before you review — that's the actual value-add of Antigravity over a plain code-completion tool here.
