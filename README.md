# REPORT

## Video Link
[Demo Video](https://www.youtube.com/watch?v=5v96CLBJbCI) 
(Loom didn't work on my laptop, so I used Zoom instead. The sound is a bit weird though - Sorry about that - My built-in microphone may not work properly.)

## Decisions

### What insight from the data drove your decision
Analysing the beta data revealed that trust is the primary adoption barrier. Conversations where at least one AI response lacked citations had a 40% thumbs-down rate, compared to 18% when all responses cited sources. Beyond the binary feedback, the correlation held on a continuous scale: thumbs-up conversations averaged 2.94 citations per response versus 2.17 for thumbs-down. Qualitative feedback reinforced this pattern. Three separate firms raised hallucination concerns, with one partner noting that "being confidently wrong is worse than being slow." I grouped several seemingly distinct requests (accuracy concerns, citation specificity, source locating) into a single underlying need: users need to understand the boundary between what the AI can verify and what it cannot. The urgency is underscored by a declining engagement trend. Active users dropped 40% from week 1 to week 3 (35 → 20), suggesting that trust issues are not just causing dissatisfaction but driving abandonment. For a tool serving lawyers advising on multi-million pound transactions, this isn't a nice-to-have. It's existential.

### Why you chose this over other options
Other strong candidates included report export (directly requested by Firm E) and document annotation (Firm C). I chose the confidence and citation system because it addresses the deepest problem: without trust, no other feature matters. The implementation has two layers. First, prompt-level enforcement. The system prompt now requires structured citations with document name, page number, and source quote, and explicitly instructs the AI to say "I could not find this in the documents" rather than fabricate. Second, a visual confidence system. Each response displays a grounding indicator (blue/amber/red) based on citation coverage. Inline citation tags are clickable and navigate directly to the referenced page in the document viewer with text highlighting, giving lawyers a one-click path from AI claim to source material. The design deliberately preserves the app's visual simplicity: confidence signals are subtle until interacted with. I also improved the upload experience with full-page drag-and-drop. 47% of beta conversations had no document uploaded at all, and those no-document conversations had a notably higher thumbs-down rate (30.8% vs 20.6% with documents), suggesting significant onboarding friction. Only 2 of 63 upload events involved adding a second document to an existing conversation due to the single-document constraint.

### What I'd do next with more time
First, I'd A/B test the inline hyperlink styling. The current design highlights cited text in colour, which aids transparency but may feel visually busy in citation-heavy responses; an alternative showing only end-of-sentence citation tags deserves testing with real users. Second, a project-level grouping layer above conversations, so users can organise chats by deal or matter and share a document library across conversations within a project. 14 documents in the beta were uploaded to multiple conversations, and one user explicitly asked for the tool to "just remember my documents." Third, report export. Lawyers are currently copy-pasting AI answers into Word documents for clients, and a one-click export with structured citations would close that workflow gap.

---

# Orbital — Product Engineering Take-Home

Welcome! This is a take-home assessment for a Product Engineering role at Orbital.

You've been given a working baseline application: a document Q&A tool for commercial real estate lawyers. Users upload legal documents (leases, title reports, environmental assessments) and ask questions about them. The AI assistant answers questions grounded in the document content.

The app works, but it has limitations. Your job is to extend it.

---

## Setup

### Prerequisites
- Docker and Docker Compose
- just (command runner) — install via `brew install just` or `cargo install just`

That's it. Everything else runs inside containers.

### Getting Started

1. Clone this repository

2. Run the setup command:
```
just setup
```
   This copies `.env.example` to `.env` and builds the Docker images.

3. Add your Anthropic API key to `.env`:
```
ANTHROPIC_API_KEY=your_key_here
```
   We've provided an API key in the task email. You can also use your own.

4. Start everything:
```
just dev
```
   This starts PostgreSQL, the FastAPI backend (port 8000), and the React frontend (port 5173).
   Database migrations run automatically when the backend starts — no separate step needed.

5. Open http://localhost:5173 in your browser.

Your local `backend/src/` and `frontend/src/` directories are mounted into the containers —
edit files normally on your machine and changes hot-reload automatically.

### Sample Documents

We've included sample legal documents in `sample-docs/` for testing.

### Project Structure

- `frontend/` — React frontend (Vite + Tailwind + shadcn/Radix UI)
- `backend/` — FastAPI backend (Python 3.12 + SQLAlchemy + PydanticAI)
- `alembic/` — Database migrations
- `data/` — Product analytics and customer feedback (for Part 2)
- `sample-docs/` — Sample PDF documents for testing

### Useful Commands

- `just dev` — Start full stack (Postgres + backend + frontend)
- `just stop` — Stop all services
- `just reset` — Stop everything and clear database
- `just check` — Run all linters and type checks
- `just fmt` — Format all code
- `just db-init` — Run database migrations
- `just db-shell` — Open a psql shell
- `just shell-backend` — Shell into backend container
- `just logs-backend` — Tail backend logs


