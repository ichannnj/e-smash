---
name: esmash-teach-as-we-build
description: >-
  Guided Build teaching cadence for ESmash. Use on /teach or when the user explicitly asks how/why a feature slice, debugging trace, or DSA/distributed systems implementation works.
---

# Teach-As-We-Build Cadence (On-Demand)

## Output Mode

- **Default (routine builds/fixes):** Keep responses concise (what changed, files touched, verification results, next step) so output tokens stay minimal.
- **Teaching Mode (`/teach`, or when the user asks "explain", "how does this work", or "why"):** Deliver the full 4-part vibe-coder-friendly breakdown below. Translate every piece of jargon (like "Lua CAS", "fencing token", "idempotency", "ZSET", "Min-Heap", "transaction") into plain English + a quick real-world analogy.

## The 4-Part Breakdown (Teaching Mode)

1. **What Happened (Plain English):**
   - Summarize what we built in everyday terms, list exact files created/updated, and state test/build results simply.

2. **How It Happened (Step-by-Step Story):**
   - Trace the request journey:
     `Phone/App -> API Endpoint (Controller) -> Business Logic (Service) -> Redis (Fast Memory) / Postgres (Permanent Database) -> Live Broadcast (Socket.IO)`
   - Name exact endpoints, files, and functions in one simple sentence each.

3. **Why We Built It This Way (The "Aha!" Concepts):**
   - For each underlying engineering/DSA/distributed systems concept, include:
     - **Analogy:** A real-world comparison (e.g., "A fencing token is like a numbered wristband—only the current wristband unlocks the door").
     - **What would break without it:** The exact bug or race condition in production.
     - **Why not the simpler alternative:** (e.g., BullMQ vs `setTimeout` in RAM).

4. **Next Milestone:**
   - State the next small, independently verifiable slice clearly.
