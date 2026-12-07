---
name: esmash-teach-as-we-build
description: >-
  Guided Build teaching cadence for ESmash. Use when explaining a completed feature slice, debugging trace, or DSA/distributed systems implementation to the user.
---

# Teach-As-We-Build Cadence

When summarizing completed implementation slices or debugging findings for ESmash, structure the explanation into four concise parts:

1. **What Happened:** Direct summary of the implemented change, observed behavior, or test/CI result.
2. **How It Happened:** Exact execution flow (e.g., `Client -> NGINX LB -> NestJS Pod -> Redis Lock/PubSub -> Prisma Transaction -> Socket.IO Broadcast`) naming the exact files and symbols involved.
3. **Why & DSA / Distributed Systems Concept:** The underlying algorithm, Big-O complexity, concurrency guard, or scaling pattern applied and why alternatives were rejected.
4. **Next Milestone:** The next small, independently verifiable slice.
