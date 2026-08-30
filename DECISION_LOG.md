# Decision Log — Skylark Drones BI Agent

**Candidate**: [Your Name]
**Role**: Full Stack Developer Assignment
**Scope**: monday.com Business Intelligence Conversational Agent
**Date**: August 2026

---

## 1. Key Assumptions

### 1.1 Cross-Board Join Key
**Assumption**: Deals are joined to Work Orders via `Client Code` (Deals) ↔ `Customer Name Code` (Work Orders).

**Evidence**: Both fields contain masked company identifiers. However, the formats differ:
- Deals: `COMPANY089`
- Work Orders: `WOCOMPANY_002`

**Implementation**: A tiered join strategy was implemented:
1. **Exact match** (case-insensitive, trimmed) — handles any rows where codes happen to match exactly
2. **Numeric suffix match** — strips alphabetic prefixes and compares trailing digits (e.g., `COMPANY089` → `89`, `WOCOMPANY_002` → `2`)
3. **Unmatched** — any unmatched won deals are surfaced in the data quality report, not silently dropped

No guaranteed foreign key was specified in the assignment. This strategy is best-effort. In production, a shared UUID would eliminate this ambiguity.

### 1.2 Indian Fiscal Year for Time Bucketing
Quarterly grouping uses **Indian fiscal year (April–March)** as the default. This is stated explicitly in the agent's system prompt. The agent can clarify with the user if a different fiscal calendar is intended.

### 1.3 Deal Stage Groups
The 17+ raw Deal Stages were grouped into 7 logical pipeline phases for aggregation:
- `early_pipeline` (A, B, C)
- `active_pipeline` (D, E)
- `negotiation` (F)
- `won` (G, H, Project Completed)
- `invoiced` (I, J, K)
- `lost` (L)
- `on_hold` (M)
- `not_relevant` (N, O)

This grouping is documented in `src/lib/normalization/categories.ts`.

### 1.4 Probability Multipliers for Weighted Pipeline
High = 0.80, Medium = 0.50, Low = 0.20. These are common industry-standard multipliers. If the business uses different weights, they can be updated in `categories.ts` in one place.

### 1.5 "Revenue" Disambiguation
The Work Orders board has multiple financial fields: Amount (contract value), Billed Value, and Collected Amount — each meaningful and distinct. When a user asks about "revenue", the agent defaults to **contract value (excl. GST)** as the deal size, **collected amount** as cash revenue, and presents both with clear labels. Users can ask specifically for any of the three.

---

## 2. Architecture Trade-offs

### 2.1 LLM Provider: Google Gemini over Anthropic Claude
**Chosen**: Google Gemini 1.5 Flash via `@google/generative-ai`
**Why**: The assignment did not specify a provider. Gemini's function-calling API is well-documented, the free tier (1,500 req/day) requires no billing setup which speeds up reviewer testing, and it aligns with the evaluation toolchain (Antigravity is a Google product).
**Trade-off**: Claude has slightly better instruction-following in some evaluations. If production use requires more nuanced reasoning, switching to Claude would be straightforward (replace the orchestrator's model calls; the tool definitions are provider-agnostic in intent).

### 2.2 Tool Use vs. Prompted Computation
**Chosen**: Gemini function-calling (tool use), not raw prompting with data.
**Why**: The assignment data has missing values, Excel serial dates, inconsistent naming, and masked identifiers. Asking an LLM to compute revenue, win rates, or overdue counts directly on raw data would risk arithmetic errors and hallucinated numbers. By exposing deterministic BI functions as tools, the LLM handles language understanding while deterministic code handles math — a defensible and auditable architecture for a data-sensitive business context.
**Trade-off**: More code to write than a single prompt. Justified by correctness guarantees.

### 2.3 No Database
**Chosen**: Monday.com is the sole source of truth. No database, no cached snapshots.
**Why**: The assignment explicitly requires "query monday.com dynamically" and prohibits hardcoding CSV data. Adding a database would introduce staleness risk and operational overhead without a clear benefit within the scope of this assignment.
**Short-lived optimization note**: The board ID lookup is cached in module memory (not Redis, not a database) as a pure performance optimization to avoid re-fetching the board list on every BI tool call within a single agent turn. This cache is invalidated on every new board-name lookup miss.
**What I'd do with more time**: Add a short TTL Redis cache (60s) to reduce Monday.com API calls under load.

### 2.4 Direct GraphQL over Monday.com MCP Server
**Chosen**: Direct `fetch` calls to `https://api.monday.com/v2`.
**Why**: At the time of building, the monday.com MCP server's stability for cursor-based pagination and column value resolution was unclear. Direct GraphQL gives full control over the query shape, explicit cursor handling, and typed response parsing — all of which are required for the data resilience requirements.
**Trade-off**: More code than an MCP integration. The `client.ts` module is ~100 lines; the benefit is reliability within the 6-hour time box.

### 2.5 Normalization Before BI Computation
**Chosen**: A dedicated normalization pass transforms raw board items into typed structs before any BI computation occurs.
**Why**: The Excel data has Excel serial numbers masquerading as dates, "BIlled" (with capital I) as a status value, inconsistent sector names between the two boards, and blank/null fields throughout. Mixing normalization with computation makes both untestable. The separation means each layer can be reasoned about and debugged independently.

---

## 3. Leadership Update Interpretation

**Interpretation**: The assignment asks for "leadership update preparation" as a capability. This is implemented as an **on-demand executive summary generator** — not a scheduled/emailed report — for the following reasons:

1. **Scope**: The 6-hour assignment scope doesn't include email infrastructure, a scheduling system, or recipient management.
2. **UI**: The "Prepare Leadership Update" button in the header triggers a full-board data pull across both Deals and Work Orders, then produces structured markdown covering: headline pipeline metrics, sector breakdown, WO status, billing health, overdue projects, and key risks.
3. **Format**: Output is markdown rendered in a modal with copy-to-clipboard and download-as-.md buttons — designed to be pasted into Notion, Google Docs, or a Slack message.
4. **Discoverability**: The feature is accessible both via the header button AND conversationally (saying "prepare a leadership update" in the chat triggers the same flow).

**With more time**: Add scheduled delivery via email (using Resend or Postmark), weekly cadence configuration, and PDF export.

---

## 4. What I'd Do Differently with More Time

| Priority | Change | Why |
|---|---|---|
| High | Add a short-lived Redis cache (60s TTL) | Reduce Monday.com API calls for multiple quick queries |
| High | Add streaming (SSE) to the chat endpoint | Better perceived performance for tool-use chains |
| Medium | Normalize join keys during board import (setup-monday.ts) | Inject a shared UUID column in both boards so cross-board joins are reliable |
| Medium | Add TypeScript strict null checks + unit tests for normalization | The normalization layer is the correctness-critical layer — it deserves test coverage |
| Medium | Board column discovery at runtime | Instead of hardcoding column titles in boards.ts, discover them from the API response to handle renamed columns gracefully |
| Low | Add pagination on the frontend for leadership updates | Very long markdown can overflow the modal |
| Low | Multi-tenant support | Support multiple monday.com accounts via session-scoped tokens |

---

## 5. Data Quality Notes from Actual Files

Based on inspecting the real Excel files during build:

| Issue | Field | Handling |
|---|---|---|
| Excel date serials (e.g. `46079`) | All date fields | Parsed via `EXCEL_EPOCH + serial days` |
| "BIlled" (capital I typo) | Billing Status | Manually handled in `normalizeBillingStatus()` |
| Repeated header rows in data | Deals sheet | Filtered: `dealStatus !== 'Deal Status'` |
| Empty first row in WO sheet | WO sheet | `sheet_to_json` range offset by 1 |
| Sector mismatch between boards | Deals has 11 sectors, WO has 6 | Unified canonical map in `categories.ts`; extra sectors (Aviation, Manufacturing, DSP, etc.) reported for WOs but not dropped |
| Join key format mismatch | COMPANY089 vs WOCOMPANY_002 | Tiered matching (see 1.1) |
