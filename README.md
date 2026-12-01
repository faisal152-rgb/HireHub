# HireHub - Intelligent Recruitment & Hiring Platform

HireHub is a full-stack, enterprise-grade recruitment platform connecting Companies, Recruiters, and Candidates with real-time proctoring, AI evaluations, Kafka event publishing, and secure role-based session management.

---

## Architecture Overview

- **Frontend:** React 18, Vite, Redux Toolkit, React Router v6, Axios, Lucide Icons, jsQR.
- **Backend Services:** Node.js, Express, MongoDB (Mongoose), Redis (BullMQ queues), Apache Kafka (event streaming), ImageKit.
- **Security & Tokens:** In-memory short-lived Access Tokens (15m), HttpOnly Secure Refresh Tokens (7d), Session Rotation & Immediate Revocation.

- **Rate Limiting:** Redis-based Token Bucket algorithm with 100-token capacity, gradual refill (1 token every 600ms), and atomic Lua script execution.

---

## Detailed Documentation

For full technical specifications, sequence diagrams, bug resolutions, and API matrices, see:
- 📖 [Frontend Security & Architecture README](./frontend/README.md)

