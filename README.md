# Skylark Drones — Business Intelligence Conversational Agent

A full-stack Next.js application that lets founders ask natural-language questions against **live monday.com board data** (Deals + Work Orders), powered by the **Google Gemini API** with function-calling for deterministic BI computation.

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│                    CONVERSATIONAL INTERFACE                   │
│   Chat UI · Suggested Prompts · Data Quality Badge            │
│   Leadership Update Modal · Health Indicator                  │
└─────────────────────────┬────────────────────────────────────┘
                          │ HTTP POST /api/chat
┌─────────────────────────▼────────────────────────────────────┐
│                 AGENT ORCHESTRATION LAYER                     │
│   Google Gemini 1.5 Flash with function-calling               │
│   System prompt · Multi-turn tool-use loop                    │
│   Clarification flow · Context memory                         │
└─────────────────────────┬────────────────────────────────────┘
                          │ calls tools
┌─────────────────────────▼────────────────────────────────────┐
│              BUSINESS INTELLIGENCE ENGINE                     │
│   pipeline.ts · operations.ts · crossboard.ts                 │
│   All computations are deterministic — never done by LLM      │
└─────────────────────────┬────────────────────────────────────┘
                          │ fetches data
┌─────────────────────────▼────────────────────────────────────┐
│              DATA NORMALIZATION LAYER                         │
│   dates.ts · categories.ts · index.ts                         │
│   Excel serial numbers · ISO dates · Fuzzy category matching  │
│   DataQualityReport per query (never silently drops data)     │
└─────────────────────────┬────────────────────────────────────┘
                          │ live API calls
┌─────────────────────────▼────────────────────────────────────┐
│              MONDAY.COM INTEGRATION LAYER                     │
│   client.ts: GraphQL + cursor pagination + backoff            │
│   boards.ts: typed column resolvers per board                 │
│   All reads at query time — zero static data in codebase      │
└─────────────────────────┬────────────────────────────────────┘
                          │
                 ┌────────┴────────┐
          ┌──────┴──────┐   ┌──────┴──────┐
          │  Deals Board │   │ Work Orders │
          │   (347 rows) │   │  (177 rows) │
          └─────────────┘   └─────────────┘
```

---

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Framework | Next.js 14 (App Router) + TypeScript | Single deployable, API routes + React in one repo |
| Styling | Tailwind CSS | Fast, consistent dark UI |
| LLM | Google Gemini 1.5 Flash | Strong function-calling, free tier (1500 req/day), Google ecosystem |
| Monday.com | GraphQL API v2 with cursors | Live data, no caching, read-only |
| Date parsing | dayjs + customParseFormat | Handles Excel serials, ISO, DD/MM/YYYY |
| Fuzzy match | fastest-levenshtein | Category normalization with typo tolerance |
| Deployment | Vercel | Zero-config Next.js, env vars via dashboard |

---

## Boards and Data Schema

### Deals Board (347 rows)
| Column | Monday Type | Notes |
|---|---|---|
| Deal Name | Item name | Masked (e.g. "Naruto") |
| Owner code | Text | OWNER_001, etc. |
| Client Code | Text | **Join key** to Work Orders |
| Deal Status | Status | Open / Won / Dead / On Hold |
| Close Date (A) | Date | Excel serial → parsed to ISO |
| Closure Probability | Status | High / Medium / Low |
| Masked Deal value | Numbers | INR, excl. GST |
| Tentative Close Date | Date | Excel serial |
| Deal Stage | Status | 17 stages (A–O + Project Completed) |
| Product deal | Text | Service combo |
| Sector/service | Dropdown | 11 sectors |
| Created Date | Date | Excel serial |

### Work Orders Board (177 rows)
| Column | Monday Type | Notes |
|---|---|---|
| Deal name masked | Item name | Masked project name |
| Customer Name Code | Text | **Join key** to Deals |
| Execution Status | Status | 7 status values |
| Sector | Dropdown | 6 sectors |
| Amount (Excl GST) | Numbers | Contract value, INR |
| Billed Value (Excl GST) | Numbers | Invoiced so far |
| Collected Amount | Numbers | Cash received |
| Amount Receivable | Numbers | Outstanding |
| Invoice Status | Status | Fully Billed / Partially / Stuck / etc. |
| Probable Start/End Date | Date | For cycle time |
| Data Delivery Date | Date | Project completion marker |
| + 25 more columns | | Billing, quantities, personnel |

---

## Setup Instructions

### 1. Prerequisites
- Node.js 18+
- Monday.com account (free tier is enough)
- Google AI Studio account (free)

### 2. Get API Keys

**Monday.com API Token:**
1. Go to monday.com → Click your avatar → Administration → API (or: https://auth.monday.com/oauth2/authorize...)
2. Copy your personal API v2 token

**Gemini API Key:**
1. Visit [aistudio.google.com](https://aistudio.google.com)
2. Click "Get API Key" → Create API Key
3. The free tier gives 1,500 requests/day — more than enough for this assignment

### 3. Configure Environment

```bash
cd D:/SkyLark/skylark-bi
cp .env.local.example .env.local
```

Edit `.env.local`:
```
MONDAY_API_TOKEN=your_monday_api_token
GEMINI_API_KEY=your_gemini_api_key
```

### 4. Import Data into Monday.com (One-Time)

Make sure the Excel files are in `D:/SkyLark/`:
- `Deal funnel Data.xlsx`
- `Work_Order_Tracker Data.xlsx`

Then run the setup script:
```bash
cd D:/SkyLark/skylark-bi
npx ts-node --project tsconfig.json scripts/setup-monday.ts
```

This will:
- Create two boards: **"Deals"** and **"Work Orders"**
- Create all columns with correct types (Status, Date, Numbers, Dropdown, Text)
- Import all 347 deals and 177 work orders
- Take ~10-15 minutes due to Monday.com rate limits

> ⚠️ **Run this script only once.** Running it again will create duplicate boards.

### 5. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Check [http://localhost:3000/api/health](http://localhost:3000/api/health) to confirm both boards are found and both API keys work.

### 6. Deploy to Vercel

```bash
npm install -g vercel
vercel
```

Or connect the GitHub repo to Vercel and set environment variables in the Vercel dashboard:
- `MONDAY_API_TOKEN`
- `GEMINI_API_KEY`

---

## Available Agent Capabilities

| Query Type | Example |
|---|---|
| Pipeline overview | "What's our total pipeline value and win rate?" |
| Sector breakdown | "Break down our pipeline by sector" |
| Stage analysis | "Which deal stages have the most stuck deals?" |
| Time trend | "Show deal creation trend by quarter" |
| WO status | "What's the distribution of work order statuses?" |
| Billing health | "How much is currently receivable?" |
| Overdue projects | "Which work orders are past their end date?" |
| Cycle time | "What's our average project cycle time?" |
| Cross-board | "How many won deals have a work order?" |
| Leadership update | "Prepare a leadership update" |

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts        ← Main chat endpoint
│   │   └── health/route.ts      ← Health check
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                 ← Chat UI
├── components/
│   ├── ChatMessage.tsx
│   ├── ChatInput.tsx
│   ├── QualityBadge.tsx         ← Data quality panel
│   ├── SuggestedPrompts.tsx
│   └── LeadershipUpdateModal.tsx
└── lib/
    ├── monday/
    │   ├── client.ts            ← GraphQL + pagination + backoff
    │   ├── boards.ts            ← Board resolvers
    │   └── types.ts             ← Typed error classes
    ├── normalization/
    │   ├── dates.ts             ← Date parsing (incl. Excel serials)
    │   ├── categories.ts        ← Sector/status normalization
    │   ├── index.ts             ← normalizeDeals, normalizeWorkOrders
    │   └── types.ts             ← NormalizedDeal, DataQualityReport
    ├── bi/
    │   ├── pipeline.ts          ← Pipeline/Deals analytics
    │   ├── operations.ts        ← WO analytics
    │   ├── crossboard.ts        ← Cross-board joins
    │   └── index.ts
    └── agent/
        ├── tools.ts             ← Gemini function declarations
        ├── system-prompt.ts     ← Agent instructions
        ├── orchestrator.ts      ← Multi-turn tool-use loop
        └── types.ts

scripts/
└── setup-monday.ts              ← One-time board import
```
