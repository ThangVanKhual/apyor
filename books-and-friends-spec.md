# Books & Friends - Product Specification (v1)

## 1. Overview

### 1.1 Product Name
Books & Friends

### 1.2 Product Description
Books & Friends is a social reading platform where anyone can register, create or join reading sessions, track chapter-based progress, and discuss the book in a single flat discussion thread.

Each reading session is centered on exactly one book and includes:
- Book metadata (title, author, total chapters)
- Public session access in v1
- Member progress tracking by chapter
- Shared discussion with emoji reactions

### 1.3 Platforms
- Web App
- Mobile App

### 1.4 Backend Services
- Supabase (Auth, Postgres, Realtime, Storage if needed later)

---

## 2. Goals and Non-Goals

### 2.1 Goals (v1)
- Let users sign up and log in
- Let members create public reading sessions
- Let members join sessions
- Let members submit and update chapter progress
- Display progress as progress bars based on chapter count
- Provide one flat discussion thread per session
- Allow members to react to comments with multiple emoji

### 2.2 Non-Goals (v1)
- No notifications (push, email, or in-app notification center)
- No search feature
- No advanced host moderation permissions beyond normal member capabilities
- No nested threaded replies

---

## 3. User Roles

### 3.1 Guest
- Can register and log in
- Cannot access session internals without authentication

### 3.2 Member (Authenticated User)
- Can create sessions
- Can join eligible sessions
- Can submit progress updates
- Can post comments and react to comments

Note: In v1, session hosts do not have special moderation permissions.

---

## 4. Functional Requirements

## 4.1 Authentication
- Email/password authentication via Supabase Auth
- Persistent sessions on web and mobile
- Basic profile fields: display name, avatar (optional), bio (optional)

## 4.2 Session Creation
Members can create a reading session with:
- `book_title` (required)
- `book_author` (required)
- `chapters_total` (required, integer > 0)

Rules:
- Each session is tied to one and only one book.
- A book may have multiple independent sessions created by different users.

## 4.3 Session Joining
- All sessions in v1 are public.
- Any authenticated member can join a session.

## 4.4 Membership
- A member can join a session once.
- Membership includes join timestamp.
- Session creator is automatically a member.

## 4.5 Progress Tracking
- Progress is chapter-based only (not pages).
- Member submits `chapter_reached` for a session.
- Validation:
  - `chapter_reached >= 0`
  - `chapter_reached <= chapters_total`
- UI must display per-member progress as a progress bar:
  - Percent = `chapter_reached / chapters_total * 100`
  - Also display chapter text, e.g. `Chapter 8 / 24`

## 4.6 Discussion
- Exactly one discussion thread per session.
- Thread is flat (no nested replies).
- Members can:
  - Create comments
  - Edit/delete their own comments (optional in v1, can be disabled for first release if needed)

## 4.7 Reactions
- Members can react to comments using emoji.
- A member may apply multiple different emoji to the same comment.
- A member cannot apply the same emoji more than once to the same comment.
- Tapping an already-selected emoji toggles it off.

---

## 5. Data Model (Supabase / Postgres)

## 5.1 `profiles`
- `id` uuid PK, references `auth.users.id`
- `display_name` text
- `avatar_url` text null
- `bio` text null
- `created_at` timestamptz default now()
- `updated_at` timestamptz default now()

## 5.2 `reading_sessions`
- `id` uuid PK
- `created_by` uuid not null references `profiles.id`
- `book_title` text not null
- `book_author` text not null
- `chapters_total` int not null check (`chapters_total > 0`)
- `created_at` timestamptz default now()
- `updated_at` timestamptz default now()

## 5.3 `session_members`
- `id` uuid PK
- `session_id` uuid not null references `reading_sessions.id` on delete cascade
- `user_id` uuid not null references `profiles.id` on delete cascade
- `joined_at` timestamptz default now()
- unique (`session_id`, `user_id`)

## 5.4 `progress_updates`
- `id` uuid PK
- `session_id` uuid not null references `reading_sessions.id` on delete cascade
- `user_id` uuid not null references `profiles.id` on delete cascade
- `chapter_reached` int not null check (`chapter_reached >= 0`)
- `created_at` timestamptz default now()

Recommended:
- Add check constraint enforcing `chapter_reached <= chapters_total` via trigger, since cross-table checks are needed.

## 5.5 `session_comments`
- `id` uuid PK
- `session_id` uuid not null references `reading_sessions.id` on delete cascade
- `user_id` uuid not null references `profiles.id` on delete cascade
- `content` text not null
- `created_at` timestamptz default now()
- `updated_at` timestamptz default now()
- `deleted_at` timestamptz null (optional soft delete)

## 5.6 `comment_reactions`
- `id` uuid PK
- `comment_id` uuid not null references `session_comments.id` on delete cascade
- `user_id` uuid not null references `profiles.id` on delete cascade
- `emoji` text not null
- `created_at` timestamptz default now()
- unique (`comment_id`, `user_id`, `emoji`)

## 5.7 Helpful View: `latest_progress_per_member`
View returning each member's latest progress per session for efficient progress board rendering.

---

## 6. Authorization and RLS (High-Level)

All tables must enforce Supabase Row Level Security.

## 6.1 Profiles
- Read: authenticated users can read minimal profile data
- Update: only profile owner can update own row

## 6.2 Reading Sessions
- Insert: any authenticated member
- Read: all sessions readable by authenticated users
- Update/Delete:
  - In v1, creator may update basic metadata if feature is enabled
  - No special moderation role model

## 6.3 Session Members
- Insert: authenticated user can add self if join conditions pass
- Read: authenticated users
- Delete: self-leave allowed; optional creator restrictions deferred

## 6.4 Progress Updates
- Insert/Read: only session members
- Update/Delete: only the author row (if enabled)

## 6.5 Session Comments
- Insert/Read: only session members
- Update/Delete: comment author only

## 6.6 Comment Reactions
- Insert/Delete: only session members for comments in their session
- Read: only session members

---

## 7. Realtime Behavior

Use Supabase Realtime subscriptions for:
- New progress updates
- New/updated/deleted comments
- New/deleted reactions
- Membership changes (optional)

Expected UX:
- Thread updates without full refresh
- Reaction counts update quickly
- Progress bars update near real-time

---

## 8. UX Requirements

## 8.1 Web App
- Session list page:
  - Show all sessions
- Session detail page:
  - Book metadata
  - Member list
  - Progress board with progress bars
  - Single flat discussion thread
  - Emoji reactions on each comment

## 8.2 Mobile App
- Same core capabilities as web
- Mobile-optimized quick actions:
  - Submit chapter progress in few taps
  - Comment and react quickly

---

## 9. API/Service Capabilities

Supabase client operations required:
- Auth: sign up, sign in, sign out, reset password
- Sessions: create/read/update
- Membership: join/leave/list members
- Progress: insert/list latest progress
- Discussion: create/list/update/delete comments
- Reactions: toggle emoji reactions

No notification pipeline required in v1.

---

## 10. MVP Acceptance Criteria

### 10.1 Auth
- User can register/login/logout successfully on web and mobile.

### 10.2 Session Lifecycle
- User can create a session with required book fields.
- Session creator appears as a member automatically.
- Sessions can be joined by any authenticated member.

### 10.3 Progress
- Member can submit chapter progress.
- Progress value outside valid range is rejected.
- Session page displays progress bars for members using chapter-based percentage.

### 10.4 Discussion
- Session members can post in one flat thread.

### 10.5 Reactions
- Member can add multiple different emoji to the same comment.
- Duplicate same-emoji reaction from same user is prevented.
- Toggling an existing reaction removes it.

### 10.6 Scope Guardrails
- No search UI or backend search endpoint.
- No notifications.
- No role-based moderator/host permissions beyond standard member behavior.

---

## 11. Post-v1 Backlog (Optional)
- Private sessions (visibility control + invite/join flow)
- Notifications (push/in-app/email)
- Search and discovery improvements
- Role-based moderation/admin controls
- Rich book metadata integration (e.g., cover, ISBN APIs)
- Reading streaks and gamification

---

## 12. Current Supabase Setup (Implemented Context)

This section captures the current working Supabase setup used by the web app so future implementation can continue without re-discovery.

### 12.1 Project and Environment
- Supabase project URL: `https://hfibamarilalolwgahhe.supabase.co`
- Web app env variables expected:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY` (publishable key)
- Current local wiring:
  - `web/.env.local` contains active local values
  - `web/src/lib/supabase.ts` initializes the client from Vite env vars

### 12.2 Current Schema and Constraints
- Core tables created and used:
  - `profiles`
  - `reading_sessions`
  - `session_members`
  - `progress_updates`
  - `session_comments`
  - `comment_reactions`
- Key v1 constraints in effect:
  - `reading_sessions.created_by` -> `profiles.id` FK
  - one membership per user/session via unique(`session_id`, `user_id`)
  - one emoji per user/comment via unique(`comment_id`, `user_id`, `emoji`)
  - `chapter_reached >= 0`, and upper bound validation against `chapters_total` is enforced via trigger/function approach

### 12.3 RLS and Access Pattern
- RLS is enabled for all public tables.
- Current behavior target:
  - Authenticated users can read sessions and membership lists (public-only v1 model)
  - Only session members can create progress updates/comments/reactions
  - Users can only edit/delete their own authored rows where applicable

### 12.4 Realtime
- Realtime is enabled/expected for:
  - `progress_updates`
  - `session_comments`
  - `comment_reactions`
- Web app subscribes to realtime updates in the session detail page to refresh progress, comments, and reactions.

### 12.5 Seed/Test Accounts
- Existing test users referenced during setup:
  - `khualp996@gmail.com`
  - `kdap3036@gmail.com`
- Seed plan includes:
  - profile display name upsert for both users
  - sample sessions, memberships, progress history, comments, and multi-emoji reactions

### 12.6 Operational Notes
- If auth user exists without `profiles` row, FK operations can fail (for example on `reading_sessions.created_by`).
- Web app now includes profile auto-upsert guard logic to reduce FK failures during first actions after login.

