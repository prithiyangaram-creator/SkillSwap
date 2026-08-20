# SkillSwap — Fixing the Skill Exchange Matching Feature

## Why matches show 0 right now

Your `swap_offers` table stores `offering_skill` and `wanting_skill` as **free text** — whatever the user types. For your "React Frontend Development ↔ UI/UX Figma Design" offer to find a match, another user would need to have typed the *exact reverse pair*, character-for-character. That will almost never happen with free-typed strings — "React Dev," "React Frontend," "Frontend (React)" are all the same skill to a human but three different strings to a database query. This isn't a bug in the matching code — it's a data modeling problem. The fix below changes the underlying model, not just the query.

---

## The fix: skills as a fixed taxonomy, not free text

### 1. Schema change

Add a `skills` table and switch `swap_offers` to reference it by ID instead of storing text:

```sql
CREATE TABLE public.skills (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  category_id UUID REFERENCES public.categories(id)
);

-- swap_offers changes from free text to skill references:
ALTER TABLE public.swap_offers
  ADD COLUMN offering_skill_id UUID REFERENCES public.skills(id),
  ADD COLUMN wanting_skill_id UUID REFERENCES public.skills(id);
-- (drop the old offering_skill / wanting_skill text columns once migrated)
```

Seed `skills` from the distinct service titles you already have (e.g., "React Development," "UI/UX Design," "Video Editing," "Logo Design," "Copywriting" — pick ~20-30 common ones spanning your 5 categories, not 275 hyper-specific ones). This becomes your dropdown list.

### 2. UI change

The "I offer X, I want Y" form becomes **two dropdowns/searchable-selects**, not free text inputs. This is the actual fix — it's impossible to have a typo-mismatch when both users are picking from the same fixed list.

### 3. The matching query

With skill IDs instead of text, an exact match becomes trivial and reliable:

```sql
-- Find offers that complement the current user's offer
SELECT so.*
FROM public.swap_offers so
WHERE so.status = 'open'
  AND so.user_id != :current_user_id
  AND so.offering_skill_id = :my_wanting_skill_id   -- they offer what I want
  AND so.wanting_skill_id = :my_offering_skill_id;  -- they want what I offer
```

This is a real, indexable equality match — no fuzzy logic needed, no false negatives.

---

## Prompt for Antigravity

> "The Skill Exchange matching is broken because `offering_skill` / `wanting_skill` are free text, so exact-match queries almost never find anything. Fix this by: (1) creating a `skills` table with a fixed list of ~25 common skills seeded from our existing service categories, (2) changing `swap_offers` to store `offering_skill_id` and `wanting_skill_id` as foreign keys to `skills` instead of text, (3) changing the offer-posting form to two searchable dropdowns instead of text inputs, (4) rewriting the matches query to do an exact ID match: my `wanting_skill_id` = their `offering_skill_id` AND my `offering_skill_id` = their `wanting_skill_id`. Also seed 3-4 test swap_offers from different demo users so I can verify matches actually appear — right now there's only my one offer in the table, which is part of why Matches shows 0 even before the text-matching fix."

That last sentence matters — even after the fix, if you're the *only* user with an open offer, Matches will correctly show 0, because there's genuinely nothing to match against yet. Ask Antigravity to seed a few opposing test offers so you can verify the fix actually works, not just that it stopped erroring.

---

## Quality gate — don't move on until all of these pass

- [ ] Post an offer as User A ("I offer React, want Figma"), post the reverse as User B ("I offer Figma, want React") — User A's Matches tab shows User B, and vice versa
- [ ] A near-miss (User C offers React, wants something else) does **not** show up as a match — confirms it's not just matching on any overlap
- [ ] Accepting a match creates two linked orders (`type: swap`, `price: 0`) — one in each user's My Orders
- [ ] Withdrawing your own offer removes it from other users' potential matches immediately

---

## One more thing worth deciding now

Do you want matching to require an **exact mutual match** (what's above), or a **looser one-directional match** (I want what you offer, regardless of whether you want what I offer back)? The exact-match version is what "swap" implies and what's scoped above — but it also means matches will be rarer, especially early on with few users. If you want the app to feel more alive with fewer users, you could show one-directional "people who have what you want" as a separate, larger list, and reserve "Matches" for true mutual pairs. Worth deciding before Antigravity builds it, since it changes the query and the UI in a few places.
