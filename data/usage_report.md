# Usage Analytics Report — Orbital Document Q&A Beta

**Period:** 19 January – 6 February 2026 (19 days)
**Data source:** `usage_events.csv` (1,088 events) + `customer_feedback.md` (qualitative interviews)

---

## 1. Executive Summary

50 users across 8 law firms generated 302 prompts in 115 conversations over 102 sessions. The product shows solid early adoption (68% multi-day retention), but three critical patterns emerge:

1. **47% of conversations have no document uploaded** — users are chatting without the core value prop
2. **16% of AI responses cite zero sources** — strongly correlated with negative feedback (32% of thumbs-down vs 3% of thumbs-up)
3. **Single-document limitation is the #1 friction** — only 2 out of 63 upload events involved a second document, and qualitative feedback repeatedly asks for multi-document support

---

## 2. Usage Overview

| Metric | Value |
|--------|-------|
| Total events | 1,088 |
| Unique users | 50 |
| Unique sessions | 102 |
| Unique conversations | 115 |
| Unique documents uploaded | 15 (63 upload events) |
| Prompts submitted | 302 |
| Responses received | 302 |
| Feedback events | 102 (33.8% feedback rate) |

### Key Ratios

| Metric | Value |
|--------|-------|
| Sessions per user | 2.0 avg (range: 1–3) |
| Conversations per session | 1.1 avg (range: 1–2) |
| Prompts per conversation | 2.6 avg (range: 1–5) |
| Documents per conversation | 1.0 avg (max: 2) |
| Avg session duration | 25.7 min (range: 3–45 min) |
| Avg response time | 11.9 sec (range: 3–20 sec) |

---

## 3. Engagement & Retention

### Multi-Day Retention
- **34 of 50 users (68%)** returned on more than one day — strong signal of product-market fit
- 10 power users had 3 sessions each

### Session Patterns
- **Weekdays:** 81 sessions (avg 5.8/day)
- **Weekends:** 21 sessions (avg 4.2/day)
- Weekend usage is 72% of weekday rate — indicates personal use or deadline-driven work

### Hourly Distribution
Peak usage hours align with working day patterns:

| Time Block | Prompts | Pattern |
|------------|---------|---------|
| 08:00–09:59 | 33 | Morning ramp-up |
| 10:00–11:59 | 60 | **Morning peak** |
| 12:00–13:59 | 50 | Lunch dip |
| 14:00–15:59 | 59 | Afternoon steady |
| 16:00–17:59 | 66 | **End-of-day peak** |
| 18:00–18:59 | 34 | Evening spillover |

Two clear peaks: **10am** (morning due diligence sprint) and **4–5pm** (end-of-day rush to finish reviews). The 6pm tail suggests users running past office hours under deadline pressure.

---

## 4. Document Usage

### Upload Patterns
- **63 document upload events** across 61 conversations
- Only **2 conversations (3.3%)** had more than 1 document uploaded — the single-doc constraint is clearly limiting users
- **54 conversations (47%)** had prompts submitted with NO document uploaded at all

### Top Documents

| Document | Uploads | Type |
|----------|---------|------|
| Headlease - 100 Bishopsgate.pdf | 12 | Lease |
| Title Report - Lot 7 Victoria Park.pdf | 8 | Title |
| Property Certificate - Leeds Civic Quarter.pdf | 6 | Certificate |
| Environmental Phase I - Manchester Arndale.pdf | 5 | Environmental |
| Rent Review Memorandum - Unit 4B.pdf | 5 | Rent review |

The same 15 documents account for all uploads — users are re-uploading the same files across different conversations. This directly confirms the qualitative feedback: *"I had to re-upload the same lease agreement in three different chats."*

### The No-Document Problem
47% of conversations had prompts without any document uploaded. These users either:
- Tried chatting with the AI before uploading (onboarding gap)
- Wanted to ask general legal questions (out of scope)
- Created a new conversation per question rather than continuing an existing one with a doc

**Recommendation:** Add clearer empty-state UX that guides users to upload before chatting. Consider persistent document libraries across conversations.

---

## 5. Response Quality

### Citation Coverage
| Sources Cited | Responses | % |
|---------------|-----------|---|
| 0 | 49 | 16.2% |
| 1 | 38 | 12.6% |
| 2 | 53 | 17.5% |
| 3 | 45 | 14.9% |
| 4 | 47 | 15.6% |
| 5 | 70 | 23.2% |

**Mean citations per response: 2.7**

### Citation Quality vs User Satisfaction

This is the most important finding in the dataset:

| Feedback | Avg Citations | Zero-Citation Rate |
|----------|---------------|-------------------|
| Thumbs UP (77) | 3.3 | 3% (2/77) |
| Thumbs DOWN (25) | 2.3 | **32%** (8/25) |

**Zero citations are 10x more likely to receive thumbs-down than thumbs-up.** When the AI doesn't cite sources, users lose trust. This directly echoes the qualitative feedback:

> *"When the AI gives me an answer and actually tells me it's from section 4.2 of the lease, it's magic. When it doesn't cite anything specific, I have to go find it myself anyway, so what's the point?"*

> *"It's given me an answer that sounds completely authoritative and is just... not in the document. That's terrifying when you're advising a client on a £40M acquisition."*

**Recommendation:** Enforce citation requirements in the system prompt. Add a confidence indicator. Flag responses with zero citations for human review.

### Feedback Rates

| Metric | Value |
|--------|-------|
| Total feedback | 102 events |
| Thumbs up | 77 (75.5%) |
| Thumbs down | 25 (24.5%) |
| Feedback rate | 33.8% of responses |
| Satisfaction ratio | 3.1:1 (up:down) |

75% positive sentiment is strong for a beta, but the 25% negative is concentrated around citation failures and hallucination — fixable issues.

---

## 6. Key Problems Identified

### Problem 1: Single-Document Limitation (Critical)

**Evidence:**
- Only 2/63 uploads had multiple docs in one conversation
- Same 15 documents re-uploaded across 63 events (avg 4.2x per doc)
- Qualitative: *"I had to re-upload the same lease"*, *"compare what two different documents say"*

**Impact:** Users can't do cross-document due diligence (the core legal workflow). They work around it by creating multiple conversations, fragmenting their analysis.

**Status:** Addressed in the multi-document feature implementation.

### Problem 2: Hallucination / Zero-Citation Responses (Critical)

**Evidence:**
- 16.2% of responses have zero citations
- 32% of thumbs-down feedback is on zero-citation responses
- Qualitative: *"cited a clause that doesn't exist"*, *"confidently wrong is worse than being slow"*

**Impact:** Erodes trust — one hallucination can cause a user to abandon the tool entirely.

**Recommendation:**
- Strengthen citation enforcement in system prompt
- Add confidence scoring / hedging language
- Implement citation verification (check that cited sections actually exist in the document)

### Problem 3: No-Document Conversations (Moderate)

**Evidence:**
- 47% of conversations have no document uploaded
- 140 prompts submitted without any document context

**Impact:** Wasted interactions that provide no value; poor first-time experience.

**Recommendation:**
- Block or warn before submitting prompts without a document
- Auto-prompt document upload on first message
- Consider a document library that persists across conversations

---

## 7. Feature Requests from Qualitative Data

| Request | Source | Priority |
|---------|--------|----------|
| Multi-document conversations | Firms A, D, F | P0 (in progress) |
| Citation accuracy / confidence indicator | Firms A, B | P0 |
| Document annotation / highlighting | Firm C | P1 |
| Report export (Word/PDF) | Firm E | P1 |
| Ctrl+F search within document viewer | Firm H | P2 |
| Persistent document library | Firm D | P2 |

---

## 8. Recommendations

### Immediate (shipped or in progress)
1. **Multi-document support** — already implemented
2. **Clickable citations** with page-level navigation — already implemented
3. **Text highlighting** on citation click — already implemented

### Short-term
4. **Reduce hallucination** — enforce that every factual claim requires a verifiable citation; add "I'm not sure" hedging when confidence is low
5. **Onboarding flow** — prevent prompts before document upload; add guided first-use experience
6. **Document re-use** — allow users to reference documents from previous conversations without re-uploading

### Medium-term
7. **Export/report generation** — one-click Word/PDF export of conversation + citations
8. **Citation verification** — post-process AI responses to check that cited sections actually exist in the uploaded document
9. **In-document search** — Ctrl+F within the PDF viewer
10. **Annotation layer** — allow users to highlight and comment on document sections for team collaboration
