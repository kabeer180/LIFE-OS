# Roadmap

Each phase ends with working, tested features, not screens. A module appears in navigation from the start, marked with its phase, and its page explains what is coming until it is built.

## MVP scope

The minimum that makes LifeOS useful every day:

1. Capture anything in two keystrokes (task, event, note).
2. See today in one screen: what's due, what's next, what to do now and why.
3. Track focus time against tasks.
4. Find any note again.
5. Trust it: private by default, nothing invented, every change logged, everything exportable.

Phase 1 delivers this. Phases 2–3 make it the daily planner and assistant; 4–6 widen it to the rest of life.

## Phase 1: Foundation. Done

- Next.js 16 app, Supabase schema for all phases (40 tables) with RLS and pgTAP tests
- Email and password auth, onboarding (time zone, waking hours, currency), settings
- Chronograph design system, responsive shell with sidebar, mobile drawer, command palette and quick capture
- Home command center: greeting and clock, day ribbon, focus recommendation with reasons, progress, computed brief, priorities, next 7 days, recent notes
- Tasks (grouped list, complete, delete), calendar agenda (add, delete), second brain (notes, links, tags, full-text search)
- Focus timer, activity log, JSON export, error and empty states

Tested: 29 database assertions, 26 unit tests and a 49-check browser walkthrough (see README).

Not in this phase: password reset emails, editing existing items (delete and re-create for now), file uploads.

## Phase 2: Planning

- Task editing, subtasks and checklists, recurring tasks, reminders, Kanban board, task history
- Projects with milestones and progress
- Goals by category and horizon with milestones, metric or manual progress, and weekly actions
- Habits with daily or weekly targets, streaks and check-offs on Home
- Calendar month and week views, recurring events
- Password reset and email change

## Phase 3: Jarvis

- Chat with streaming responses and conversation history
- Tools over tasks, events, goals, projects and notes, validated with Zod and limited to the user's data
- Approval queue for sensitive actions; every action in the activity log
- Memory the user can see and edit
- Semantic search and question answering over notes with references (pgvector)
- Written morning brief and day planning on request
- Requires `ANTHROPIC_API_KEY` and an embeddings key; without them the page explains the setup

## Phase 4: Life modules and analytics

- Career and learning: subjects and syllabus, assignments and exams, DSA tracker with spaced revision, contests, internships, resumes
- Fitness: workouts, body metrics, sleep, water, steps and protein, entered manually
- Finance: income and expenses, budgets, savings goals, subscriptions; manual only, no bank connections
- Analytics: time, consistency and progress charts that separate manual and automatic data
- File uploads to Supabase Storage, PDF text extraction and summaries for the second brain

## Phase 5: Automations and integrations

- Workflow engine with schedule, event and manual triggers, conditions, actions, run history and retries
- Templates: morning brief, weekly review, deadline and overdue reminders, study reminders
- Notifications in app and by email
- Google Calendar and Gmail (OAuth), GitHub, LeetCode and Codeforces sync, optional n8n
- Each integration screen states what credentials it needs and whether it is connected

## Phase 6: Desktop and polish

- Tauri 2 desktop app with a global capture hotkey, tray menu and native notifications
- Import from other tools, performance work, accessibility audit
