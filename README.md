# HMS Backend

Backend API for the **Hotel Management System (HMS)** — an integrated Hotel Management, POS, Inventory, and Financial Management application for a hotel operating in Ghana.

Built with **FastAPI**, **SQLAlchemy 2.0 (async)**, **PostgreSQL (Neon)**, and **Alembic**.

---

## Table of Contents

1. [Overview](#overview)
2. [Tech Stack](#tech-stack)
3. [Prerequisites](#prerequisites)
4. [Quick Start](#quick-start)
5. [Configuration](#configuration)
6. [Database & Migrations](#database--migrations)
7. [Running the API](#running-the-api)
8. [Seeding the First Admin User](#seeding-the-first-admin-user)
9. [API Conventions](#api-conventions)
10. [Authentication & Authorization](#authentication--authorization)
11. [Audit Trail](#audit-trail)
12. [Project Structure](#project-structure)
13. [Data Model (Phase 1)](#data-model-phase-1)
14. [Testing](#testing)
15. [Troubleshooting](#troubleshooting)
16. [Phase 1 Status & Known Gaps](#phase-1-status--known-gaps)
17. [Roadmap](#roadmap)

---

## Overview

HMS is a modular, multi-user, database-driven business application. The backend exposes a REST API consumed by a React frontend (separate repository). Phase 1 delivers the secure foundation: authentication, role-based access control, audit logging, property setup, guest profiles, reservations with database-enforced double-booking prevention, and check-in/check-out.

The system is designed for the Ghanaian market: GHS currency, configurable tax rules (VAT, NHIL, GETFund, Tourism Levy) as effective-dated data — never hard-coded — and a posture that defers tax rate validation to the Ghana Revenue Authority and the hotel's tax adviser before go-live.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Python 3.12+ (tested on 3.13) |
| Web framework | FastAPI |
| ORM | SQLAlchemy 2.0 (async) |
| Migrations | Alembic |
| Database | PostgreSQL 16 (Neon in development) |
| Driver | asyncpg |
| Auth | JWT (access + refresh), Argon2 password hashing |
| Validation | Pydantic v2 |
| Logging | structlog (JSON) |
| Testing | pytest, pytest-asyncio, httpx |

---

## Prerequisites

- **Python 3.12+** — check with `python --version`
- **PostgreSQL 16** — either a local instance or a hosted one (Neon, Supabase). Development currently uses **Neon**.
- **Git Bash** (Windows) or any POSIX shell
- No Docker required (optional — see `docker-compose.yml` if you add one)

---

## Quick Start

```bash
# 1. Clone and enter the backend directory
cd backend

# 2. Create and activate a virtual environment
python -m venv .venv
source .venv/Scripts/activate        # Git Bash on Windows
# source .venv/bin/activate          # Linux/macOS

# 3. Install dependencies
pip install --upgrade pip
pip install fastapi "uvicorn[standard]" "sqlalchemy[asyncio]" asyncpg alembic \
    pydantic pydantic-settings "fastapi-users[sqlalchemy]" \
    "python-jose[cryptography]" "passlib[argon2]" argon2-cffi casbin \
    pyotp structlog python-multipart

# Dev dependencies
pip install pytest pytest-asyncio httpx ruff mypy

# 4. Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL and JWT_SECRET (see Configuration)

# 5. Apply migrations
alembic upgrade head

# 6. Create the first admin user (see Seeding section)

# 7. Run the API
uvicorn app.main:app --reload