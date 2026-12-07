---
name: esmash-teach-as-we-build
description: >-
  Guided Build teaching cadence for ESmash. Use when explaining a completed feature slice, debugging trace, or DSA/distributed systems implementation to the user.
---

# Teach-As-We-Build Cadence (Vibe-Coder Friendly)

Assume the user is a **vibe coder** who wants to genuinely understand *how* and *why* the system works without needing a CS degree. **Never drop raw jargon** (like "Lua CAS", "fencing token", "idempotency", "ZSET", "Min-Heap", "transaction") without immediately translating it into plain English + a quick real-world analogy.

When summarizing completed implementation slices or debugging findings for ESmash, structure the explanation into four clear, educational parts:

1. **What Happened (Plain English):**
   - Summarize what we just built in everyday terms (what the user/player can now do) and list the exact files we created or updated.
   - Mention the test/build results simply (e.g., "All 12 checks and 8 end-to-end tests passed").

2. **How It Happened (Step-by-Step Story):**
   - Walk through the exact journey of a request from the app to the database and back, like a story:
     `Phone/App -> API Endpoint (Controller) -> Business Logic (Service) -> Redis (Fast Memory) / Postgres (Permanent Database) -> Live Broadcast (Socket.IO)`
   - Name the exact endpoints, files, and functions, and explain what each step does in one simple sentence.

3. **Why We Built It This Way (The "Aha!" Concepts):**
   - Explain the underlying engineering, DSA, or distributed systems concept in plain English.
   - For each concept, include:
     - **Analogy:** A real-world comparison (e.g., "A fencing token is like a numbered wristband at a club—only the person holding the current wristband can unlock the door").
     - **What would break without it:** The exact bug or race condition that would happen in production if we took the shortcut (e.g., "Without `expectedSequence`, double-tapping 'Score' on laggy Wi-Fi would accidentally add 2 points instead of 1").
     - **Why we didn't use the simpler alternative:** (e.g., "Why BullMQ instead of `setTimeout`? Because `setTimeout` lives in RAM—if the server restarts during a 60-second countdown, the timer vanishes forever").

4. **Next Milestone:**
   - State the next small, independently verifiable slice (or PR/merge step) clearly.
