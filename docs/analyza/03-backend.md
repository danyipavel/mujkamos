# Kámoš – návrh backendu, fáze 1 (MVP seznamování 18+)

Autor: senior backend (analýza ke specifikaci `spec-snapshot.txt`)
Stack: NestJS (modulární monolit), PostgreSQL 18 + PostGIS 3.5, Redis 7 (nebo Valkey), BullMQ, S3 + CDN.

> Shrnutí v jedné větě: Každý řádek, který může být vidět jiným uživatelem, nese `age_band`. Shodu věkového prostoru mezi dvěma uživateli (přátelství, konverzace) vynucují **složené cizí klíče**. Dotazy filtruje **Row Level Security**, která při chybějícím kontextu selže (fail-closed). Fáze 1 tak běží jen v prostoru `adult`, ale pro fázi 3 se nemusí přepisovat schéma.

---

## 0. Předpoklady a principy

| Téma | Rozhodnutí |
|---|---|
| ID | UUIDv7 (`uuidv7()` je nativně v PG 18; na PG 16/17 je generuje aplikace). Časově řazené ID drží lokalitu B-tree indexů. |
| Čas | Vše `timestamptz` v UTC. Časové pásmo uživatele je jen pro zobrazení a e-mailový souhrn. |
| Přístup k DB | **Drizzle ORM + SQL migrace** (případně Kysely). Prisma typ `geography` nepodporuje (`Unsupported`), takže by v discover, RLS a částečných indexech stejně vznikalo raw SQL. Zdrojem pravdy je SQL DDL níže. |
| Moduly | `identity`, `profiles`, `discovery`, `social` (přátelství, blokace), `chat`, `notifications`, `moderation`, `admin`, `audit`. Každý modul vlastní své tabulky. Mezi moduly se komunikuje přes služby a doménové události, které zapisuje transakční outbox (tabulka `outbox`). |
| Procesy | Jeden kód, tři vstupní body: `api` (REST), `gateway` (WebSocket), `worker` (BullMQ: push, e-mail, moderace, mazání, export). Škálují se nezávisle. |
| Citlivá pole | E-mail, telefon a TOTP secret se šifrují na aplikační úrovni (AES-256-GCM, klíč z KMS, envelope encryption). Vyhledává se přes **blind index** (HMAC-SHA256 normalizované hodnoty jiným klíčem). Datum narození šifrované není, protože podle něj discover filtruje; chrání ho RLS a nejmenší práva. |
| Soft delete | Sloupec `deleted_at` u uživatelů, profilů, médií a zpráv. Fyzické smazání nebo anonymizaci dělá job po lhůtě (`purge_after`). Unikátní indexy jsou částečné (`WHERE deleted_at IS NULL`), kde to dává smysl. |
| Chyby API | RFC 9457 `application/problem+json` se strojovým `code` (např. `age_not_eligible`, `rate_limited`). Text chyby se lokalizuje podle `Accept-Language`. |

---

## 1. Databázové schéma fáze 1 (PostgreSQL DDL)

### 1.1 Rozšíření, typy, role

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS intarray;      -- &, &&, icount() over int[] (interest matching)

-- Age space. Phase 1 only uses 'adult'; 'minor' (13-17) arrives in phase 3.
CREATE TYPE age_band AS ENUM ('adult', 'minor');

CREATE TYPE user_status AS ENUM (
  'pending_verification',  -- registered, e-mail/phone not yet verified
  'active',
  'suspended',             -- temporary moderation action (until moderation_actions.expires_at)
  'banned',
  'deactivated',           -- user-initiated pause
  'deleted'                -- soft-deleted, waiting for purge
);

CREATE TYPE identity_provider AS ENUM ('email', 'phone', 'apple', 'google');
CREATE TYPE discoverability   AS ENUM ('everyone', 'shared_interests', 'nobody');
CREATE TYPE request_policy    AS ENUM ('everyone', 'shared_interests', 'nobody');
CREATE TYPE scan_status       AS ENUM ('pending', 'approved', 'rejected', 'error');
CREATE TYPE friendship_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled', 'removed');
CREATE TYPE conversation_kind   AS ENUM ('direct', 'group');
CREATE TYPE conversation_status AS ENUM ('active', 'read_only');   -- read_only after block/unfriend
CREATE TYPE message_kind      AS ENUM ('text', 'image', 'system');
CREATE TYPE content_moderation AS ENUM ('approved', 'held', 'removed');
CREATE TYPE report_target     AS ENUM ('user', 'profile', 'photo', 'message');
CREATE TYPE report_status     AS ENUM ('open', 'in_review', 'actioned', 'dismissed');
CREATE TYPE moderation_action_type AS ENUM (
  'warn', 'remove_content', 'hide_from_discovery', 'restrict_messaging',
  'suspend', 'ban', 'restore'
);
CREATE TYPE consent_type AS ENUM ('terms', 'privacy', 'marketing', 'parental', 'age_declaration');
CREATE TYPE staff_role   AS ENUM ('moderator', 'support', 'admin');

-- DB roles: owner (migrations), app (subject to RLS), admin_app (BYPASSRLS, admin module + workers only)
-- CREATE ROLE kamos_app LOGIN;  CREATE ROLE kamos_admin_app LOGIN BYPASSRLS;
```

### 1.2 Konfigurace zemí a právní dokumenty

```sql
CREATE TABLE countries (
  code                 char(2) PRIMARY KEY,            -- ISO 3166-1 alpha-2
  enabled              boolean NOT NULL DEFAULT false,
  min_age_adult        smallint NOT NULL DEFAULT 18,
  min_age_registration smallint NOT NULL DEFAULT 18,   -- phase 1: 18; phase 3: 13..16 per country
  digital_consent_age  smallint NOT NULL DEFAULT 15,   -- CZ 15, rest of EU 13..16
  default_locale       text NOT NULL,
  features             jsonb NOT NULL DEFAULT '{}',     -- {"companion": false, "minors": false}
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE legal_documents (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  type         consent_type NOT NULL,
  country_code char(2) REFERENCES countries(code),     -- NULL = global
  locale       text NOT NULL,
  version      text NOT NULL,                          -- e.g. '2026-11-01'
  content_hash bytea NOT NULL,                         -- SHA-256 of the published text
  url          text NOT NULL,
  published_at timestamptz NOT NULL,
  UNIQUE (type, country_code, locale, version)
);
```

### 1.3 Uživatelé, identity, relace, zařízení, souhlasy

```sql
CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  age_band          age_band    NOT NULL,
  status            user_status NOT NULL DEFAULT 'pending_verification',
  email_enc         bytea,                 -- AES-GCM ciphertext
  email_bidx        bytea,                 -- HMAC(normalized email)
  email_verified_at timestamptz,
  phone_enc         bytea,
  phone_bidx        bytea,                 -- HMAC(E.164 phone)
  phone_verified_at timestamptz,
  password_hash     text,                  -- Argon2id PHC string; NULL for phone/social-only accounts
  birth_date        date NOT NULL,
  age_verified_at   timestamptz,           -- age assurance result (phase 3 / UK etc.)
  country_code      char(2) NOT NULL REFERENCES countries(code),
  locale            text NOT NULL DEFAULT 'cs',
  time_zone         text NOT NULL DEFAULT 'Europe/Prague',
  mfa_totp_enc      bytea,
  mfa_enabled_at    timestamptz,
  last_login_at     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  purge_after       timestamptz,           -- hard delete / anonymize after grace period
  CONSTRAINT users_id_band_uq UNIQUE (id, age_band),   -- target of composite FKs
  CONSTRAINT users_contact_ck CHECK (email_bidx IS NOT NULL OR phone_bidx IS NOT NULL
                                     OR status = 'deleted')
);
CREATE UNIQUE INDEX users_email_bidx_uq ON users (email_bidx) WHERE email_bidx IS NOT NULL;
CREATE UNIQUE INDEX users_phone_bidx_uq ON users (phone_bidx) WHERE phone_bidx IS NOT NULL;
CREATE INDEX users_purge_idx ON users (purge_after) WHERE purge_after IS NOT NULL;

-- External / login identities (Apple, Google, e-mail, phone). Linked by provider subject, never by e-mail.
CREATE TABLE user_identities (
  id               uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider         identity_provider NOT NULL,
  provider_subject text NOT NULL,       -- Apple/Google 'sub'; for email/phone = blind index hex
  email_at_provider_enc bytea,          -- Apple private relay etc.
  apple_refresh_token_enc bytea,        -- needed to revoke on account deletion (App Store rule)
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_used_at     timestamptz,
  UNIQUE (provider, provider_subject)
);
CREATE INDEX user_identities_user_idx ON user_identities (user_id);

CREATE TABLE devices (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform       text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  push_provider  text CHECK (push_provider IN ('fcm', 'apns', 'webpush')),
  push_token     text,
  app_version    text,
  locale         text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  disabled_at    timestamptz           -- token invalid (FCM 'UNREGISTERED') or logout
);
CREATE UNIQUE INDEX devices_push_token_uq ON devices (push_provider, push_token) WHERE push_token IS NOT NULL;
CREATE INDEX devices_user_idx ON devices (user_id) WHERE disabled_at IS NULL;

-- One session = one login on one device = one refresh token family.
CREATE TABLE sessions (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id       uuid REFERENCES devices(id) ON DELETE SET NULL,
  amr             text[] NOT NULL,            -- ['pwd'], ['otp'], ['apple'], ['pwd','totp']
  ip_first        inet,
  ip_last         inet,
  user_agent      text,
  geo_country     char(2),
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_used_at    timestamptz NOT NULL DEFAULT now(),
  absolute_expires_at timestamptz NOT NULL,   -- e.g. created_at + 180 days
  revoked_at      timestamptz,
  revoke_reason   text                        -- logout, logout_all, reuse_detected, password_reset, ban
);
CREATE INDEX sessions_user_active_idx ON sessions (user_id) WHERE revoked_at IS NULL;

CREATE TABLE refresh_tokens (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  session_id   uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,         -- SHA-256 of 256-bit random token
  parent_id    uuid REFERENCES refresh_tokens(id),
  issued_at    timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,          -- sliding, e.g. 30 days
  rotated_at   timestamptz                    -- set when exchanged; reuse after grace => revoke family
);
CREATE INDEX refresh_tokens_session_idx ON refresh_tokens (session_id);

-- Append-only consent ledger (GDPR art. 7(1) proof).
CREATE TABLE consents (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type              consent_type NOT NULL,
  legal_document_id uuid REFERENCES legal_documents(id),
  granted           boolean NOT NULL,           -- false = withdrawal
  ip                inet,
  user_agent        text,
  granted_by_user_id uuid REFERENCES users(id), -- parent for 'parental' (phase 3)
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consents_user_type_idx ON consents (user_id, type, created_at DESC);

CREATE TABLE verifications (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('email', 'phone', 'age', 'identity')),
  provider   text NOT NULL,             -- 'internal', 'twilio_verify', 'veriff', 'yoti'...
  result     text NOT NULL CHECK (result IN ('passed', 'failed', 'expired')),
  provider_ref text,                    -- never store documents, only result + reference
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Prepared for phase 3; empty in phase 1.
CREATE TABLE parental_links (
  id             uuid PRIMARY KEY DEFAULT uuidv7(),
  parent_user_id uuid NOT NULL REFERENCES users(id),
  child_user_id  uuid NOT NULL REFERENCES users(id),
  status         text NOT NULL CHECK (status IN ('pending', 'granted', 'revoked')),
  verified_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (parent_user_id, child_user_id)
);

-- Ban evasion protection (legitimate interest; hashes only, own retention period).
CREATE TABLE banned_identifiers (
  kind        text NOT NULL CHECK (kind IN ('email', 'phone', 'device', 'apple', 'google')),
  value_hash  bytea NOT NULL,
  reason_action_id uuid,
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, value_hash)
);

-- Team accounts are separate from users (no age band, SSO + mandatory MFA).
CREATE TABLE staff (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  email         text NOT NULL UNIQUE,
  display_name  text NOT NULL,
  roles         staff_role[] NOT NULL,
  allowed_bands age_band[] NOT NULL DEFAULT '{adult}',  -- minors' queue only for trained moderators
  sso_subject   text UNIQUE,
  mfa_enabled_at timestamptz NOT NULL,
  disabled_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
```

### 1.4 Profily, zájmy, média (fotky)

```sql
CREATE TABLE profiles (
  user_id            uuid PRIMARY KEY,
  age_band           age_band NOT NULL,
  display_name       text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 40),
  bio                text CHECK (char_length(bio) <= 500),
  languages          text[] NOT NULL DEFAULT '{}',   -- BCP 47 ('cs','sk','en'), max 10
  interest_ids       int[]  NOT NULL DEFAULT '{}',   -- denormalized from profile_interests (sorted, max 20)
  location           geography(Point, 4326),         -- ALWAYS snapped to grid server-side, never raw
  location_source    text CHECK (location_source IN ('gps', 'city')),
  location_updated_at timestamptz,
  city_name          text,                           -- resolved via GeoNames (cities15000)
  country_code       char(2),
  discoverability    discoverability NOT NULL DEFAULT 'everyone',   -- minors: default 'nobody'
  friend_request_policy request_policy NOT NULL DEFAULT 'everyone',
  show_distance      boolean NOT NULL DEFAULT true,
  read_receipts      boolean NOT NULL DEFAULT true,
  primary_photo_id   uuid,
  text_moderation    content_moderation NOT NULL DEFAULT 'approved',  -- bio/name check
  discovery_hidden   boolean NOT NULL DEFAULT false,  -- set by moderation_actions (hide_from_discovery)
  last_active_at     timestamptz NOT NULL DEFAULT now(),  -- updated at most 1x / 15 min (Redis debounce)
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  CONSTRAINT profiles_user_band_fk FOREIGN KEY (user_id, age_band)
    REFERENCES users (id, age_band) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT profiles_interests_ck CHECK (cardinality(interest_ids) <= 20),
  CONSTRAINT profiles_languages_ck CHECK (cardinality(languages) <= 10)
);

-- Spatial index per age band (partial). The repository always inlines the band as a literal
-- from a 2-value whitelist so the planner can match the partial index (generic plans would not).
CREATE INDEX profiles_discover_adult_gix ON profiles USING gist (location)
  WHERE age_band = 'adult' AND deleted_at IS NULL AND discoverability <> 'nobody' AND NOT discovery_hidden;
CREATE INDEX profiles_discover_minor_gix ON profiles USING gist (location)
  WHERE age_band = 'minor' AND deleted_at IS NULL AND discoverability <> 'nobody' AND NOT discovery_hidden;
CREATE INDEX profiles_interests_gin ON profiles USING gin (interest_ids gin__int_ops);
CREATE INDEX profiles_languages_gin ON profiles USING gin (languages);

CREATE TABLE interest_categories (
  id         smallint PRIMARY KEY,
  slug       text NOT NULL UNIQUE,
  sort_order smallint NOT NULL DEFAULT 0
);

CREATE TABLE interests (
  id            int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug          text NOT NULL UNIQUE,              -- 'board-games', 'hiking'
  category_id   smallint NOT NULL REFERENCES interest_categories(id),
  allowed_bands age_band[] NOT NULL DEFAULT '{adult,minor}',  -- e.g. 'wine-tasting' adult only
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE interest_translations (
  interest_id int  NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  locale      text NOT NULL,
  name        text NOT NULL,
  PRIMARY KEY (interest_id, locale)
);

-- Source of truth for N:M; trigger (or service in the same tx) keeps profiles.interest_ids in sync.
CREATE TABLE profile_interests (
  user_id     uuid NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
  interest_id int  NOT NULL REFERENCES interests(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, interest_id)
);
CREATE INDEX profile_interests_interest_idx ON profile_interests (interest_id);

-- Every uploaded binary (profile photos, chat images). Upload -> quarantine bucket -> scan -> public bucket.
CREATE TABLE media (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  owner_id      uuid NOT NULL REFERENCES users(id),
  age_band      age_band NOT NULL,
  purpose       text NOT NULL CHECK (purpose IN ('profile_photo', 'chat_image')),
  storage_key   text NOT NULL UNIQUE,
  mime_type     text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
  byte_size     int  NOT NULL CHECK (byte_size <= 10 * 1024 * 1024),
  width         int, height int,
  sha256        bytea,
  perceptual_hash bytea,              -- re-upload detection of removed content
  blurhash      text,
  scan_status   scan_status NOT NULL DEFAULT 'pending',
  scan_labels   jsonb,                -- provider labels + scores (Hive/Rekognition), PhotoDNA match flag
  scanned_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  FOREIGN KEY (owner_id, age_band) REFERENCES users (id, age_band) ON UPDATE CASCADE
);
CREATE INDEX media_owner_idx ON media (owner_id, created_at DESC);
CREATE INDEX media_scan_pending_idx ON media (created_at) WHERE scan_status = 'pending';

CREATE TABLE profile_photos (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id    uuid NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
  media_id   uuid NOT NULL UNIQUE REFERENCES media(id),
  position   smallint NOT NULL CHECK (position BETWEEN 0 AND 5),   -- max 6 photos
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX profile_photos_position_uq ON profile_photos (user_id, position) WHERE deleted_at IS NULL;

ALTER TABLE profiles ADD CONSTRAINT profiles_primary_photo_fk
  FOREIGN KEY (primary_photo_id) REFERENCES profile_photos(id) ON DELETE SET NULL;
```

### 1.5 Přátelství, blokace, skrytí v discover

```sql
-- One row per unordered pair. user_low_id < user_high_id makes the pair unique regardless of direction.
CREATE TABLE friendships (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  age_band      age_band NOT NULL,
  user_low_id   uuid NOT NULL,
  user_high_id  uuid NOT NULL,
  requester_id  uuid NOT NULL,
  addressee_id  uuid GENERATED ALWAYS AS
                (CASE WHEN requester_id = user_low_id THEN user_high_id ELSE user_low_id END) STORED,
  status        friendship_status NOT NULL DEFAULT 'pending',
  requested_at  timestamptz NOT NULL DEFAULT now(),
  responded_at  timestamptz,
  status_changed_at timestamptz NOT NULL DEFAULT now(),
  cooldown_until timestamptz,          -- after decline/cancel: no new request before this
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT friendships_order_ck     CHECK (user_low_id < user_high_id),
  CONSTRAINT friendships_requester_ck CHECK (requester_id IN (user_low_id, user_high_id)),
  CONSTRAINT friendships_pair_uq      UNIQUE (user_low_id, user_high_id),
  -- Both users MUST be in the same age band; enforced by the database, not only by code.
  -- No ON UPDATE CASCADE: a band change of one user fails until cross-band relations are closed.
  CONSTRAINT friendships_low_band_fk  FOREIGN KEY (user_low_id,  age_band) REFERENCES users (id, age_band),
  CONSTRAINT friendships_high_band_fk FOREIGN KEY (user_high_id, age_band) REFERENCES users (id, age_band)
);
CREATE INDEX friendships_low_idx  ON friendships (user_low_id, status);
CREATE INDEX friendships_high_idx ON friendships (user_high_id, status);
CREATE INDEX friendships_incoming_idx ON friendships (addressee_id, requested_at DESC) WHERE status = 'pending';
CREATE INDEX friendships_outgoing_idx ON friendships (requester_id, requested_at DESC) WHERE status = 'pending';

-- Blocks are directional and intentionally NOT band-constrained (they must survive a band change).
CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON blocks (blocked_id, blocker_id);   -- reverse direction lookup

-- "Not interested" in discover (missing from the spec; without it users see the same people over and over).
CREATE TABLE discovery_dismissals (
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dismissed_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at        timestamptz NOT NULL,          -- e.g. now() + 90 days
  PRIMARY KEY (user_id, dismissed_user_id)
);
```

### 1.6 Konverzace a zprávy

```sql
CREATE TABLE conversations (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  age_band        age_band NOT NULL,
  kind            conversation_kind NOT NULL DEFAULT 'direct',
  status          conversation_status NOT NULL DEFAULT 'active',
  direct_low_id   uuid,
  direct_high_id  uuid,
  friendship_id   uuid REFERENCES friendships(id),
  last_seq        bigint NOT NULL DEFAULT 0,        -- per-conversation message counter
  last_message_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversations_id_band_uq UNIQUE (id, age_band),
  CONSTRAINT conversations_direct_ck CHECK (
    (kind = 'direct') = (direct_low_id IS NOT NULL AND direct_high_id IS NOT NULL)),
  CONSTRAINT conversations_direct_order_ck CHECK (direct_low_id < direct_high_id)
);
CREATE UNIQUE INDEX conversations_direct_pair_uq ON conversations (direct_low_id, direct_high_id)
  WHERE kind = 'direct';

CREATE TABLE conversation_members (
  conversation_id    uuid NOT NULL,
  user_id            uuid NOT NULL,
  age_band           age_band NOT NULL,
  last_delivered_seq bigint NOT NULL DEFAULT 0,   -- max seq acknowledged by any of user's devices
  last_read_seq      bigint NOT NULL DEFAULT 0,   -- monotonic (GREATEST on update)
  cleared_before_seq bigint NOT NULL DEFAULT 0,   -- "delete chat for me"
  muted_until        timestamptz,
  archived_at        timestamptz,
  joined_at          timestamptz NOT NULL DEFAULT now(),
  left_at            timestamptz,
  PRIMARY KEY (conversation_id, user_id),
  FOREIGN KEY (conversation_id, age_band) REFERENCES conversations (id, age_band),
  FOREIGN KEY (user_id, age_band)         REFERENCES users (id, age_band)
);
CREATE INDEX conversation_members_user_idx ON conversation_members (user_id)
  INCLUDE (conversation_id) WHERE left_at IS NULL;

-- PK (conversation_id, seq): naturally ordered, partition-ready (HASH(conversation_id) later).
CREATE TABLE messages (
  conversation_id   uuid   NOT NULL,
  seq               bigint NOT NULL,
  id                uuid   NOT NULL DEFAULT uuidv7(),
  age_band          age_band NOT NULL,
  sender_id         uuid REFERENCES users(id),           -- NULL for system messages
  client_message_id uuid NOT NULL,                       -- idempotency key from client (server-generated for system)
  kind              message_kind NOT NULL DEFAULT 'text',
  body              text CHECK (char_length(body) <= 4000),
  media_id          uuid REFERENCES media(id),           -- phase 1: max 1 image per message
  reply_to_seq      bigint,
  moderation        content_moderation NOT NULL DEFAULT 'approved',
  moderation_labels jsonb,
  created_at        timestamptz NOT NULL DEFAULT now(),
  edited_at         timestamptz,
  deleted_at        timestamptz,
  deleted_by        text CHECK (deleted_by IN ('sender', 'moderation', 'retention', 'account_deletion')),
  legal_hold        boolean NOT NULL DEFAULT false,       -- evidence for open report / authority request
  PRIMARY KEY (conversation_id, seq),
  CONSTRAINT messages_id_uq   UNIQUE (conversation_id, id),
  CONSTRAINT messages_idem_uq UNIQUE (conversation_id, sender_id, client_message_id),
  FOREIGN KEY (conversation_id, age_band) REFERENCES conversations (id, age_band),
  CHECK (kind <> 'text'  OR body IS NOT NULL OR deleted_at IS NOT NULL),
  CHECK (kind <> 'image' OR media_id IS NOT NULL OR deleted_at IS NOT NULL)
);
CREATE INDEX messages_sender_idx ON messages (sender_id, created_at);       -- export, deletion, abuse review
CREATE INDEX messages_held_idx   ON messages (created_at) WHERE moderation = 'held';
```

### 1.7 Moderace, nahlášení, odvolání, audit

```sql
CREATE TABLE reports (
  id              uuid PRIMARY KEY DEFAULT uuidv7(),
  reporter_id     uuid REFERENCES users(id) ON DELETE SET NULL,  -- NULL = automated detection
  age_band        age_band NOT NULL,                  -- band of the reported content (routes the queue)
  target_type     report_target NOT NULL,
  target_user_id  uuid NOT NULL REFERENCES users(id),
  target_ref      jsonb NOT NULL,                     -- {"conversation_id":..,"seq":..} / {"media_id":..}
  evidence        jsonb NOT NULL,                     -- SNAPSHOT of content at report time (+ up to 20 msgs context)
  reason          text NOT NULL CHECK (reason IN ('spam','scam','harassment','hate','sexual_content',
                    'minor_suspected','violence','self_harm','impersonation','off_platform_payment','other')),
  details         text CHECK (char_length(details) <= 2000),
  status          report_status NOT NULL DEFAULT 'open',
  priority        smallint NOT NULL DEFAULT 50,        -- 0 = most urgent (minor_suspected, self_harm, CSAM)
  assigned_to     uuid REFERENCES staff(id),
  sla_due_at      timestamptz NOT NULL,                -- created_at + 24 h (phase-1 exit criterion)
  resolved_at     timestamptz,
  resolution_action_id uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_queue_idx  ON reports (age_band, status, priority, sla_due_at) WHERE status IN ('open','in_review');
CREATE INDEX reports_target_idx ON reports (target_user_id, created_at DESC);
CREATE UNIQUE INDEX reports_dedupe_uq ON reports (reporter_id, target_type, target_ref)
  WHERE status IN ('open','in_review');

CREATE TABLE moderation_actions (
  id                   uuid PRIMARY KEY DEFAULT uuidv7(),
  target_user_id       uuid NOT NULL REFERENCES users(id),
  target_type          report_target NOT NULL,
  target_ref           jsonb,
  action               moderation_action_type NOT NULL,
  reason_code          text NOT NULL,             -- maps to ToS clause
  statement_of_reasons text NOT NULL,             -- DSA art. 17: shown to the user
  automated            boolean NOT NULL DEFAULT false,
  actor_staff_id       uuid REFERENCES staff(id), -- NULL when automated
  report_id            uuid REFERENCES reports(id),
  expires_at           timestamptz,               -- temporary suspension / restriction
  reverses_action_id   uuid REFERENCES moderation_actions(id),
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_actions_user_idx ON moderation_actions (target_user_id, created_at DESC);
CREATE INDEX moderation_actions_expiry_idx ON moderation_actions (expires_at) WHERE expires_at IS NOT NULL;
ALTER TABLE reports ADD CONSTRAINT reports_resolution_fk
  FOREIGN KEY (resolution_action_id) REFERENCES moderation_actions(id);

-- DSA art. 20 internal complaint handling (missing in spec data model).
CREATE TABLE appeals (
  id                   uuid PRIMARY KEY DEFAULT uuidv7(),
  moderation_action_id uuid NOT NULL REFERENCES moderation_actions(id),
  user_id              uuid NOT NULL REFERENCES users(id),
  text                 text NOT NULL CHECK (char_length(text) <= 2000),
  status               text NOT NULL DEFAULT 'open' CHECK (status IN ('open','upheld','reversed')),
  decided_by           uuid REFERENCES staff(id),   -- must differ from original actor
  decision_note        text,
  decided_at           timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (moderation_action_id)                      -- one appeal per action
);

-- Append-only. kamos_app/kamos_admin_app have INSERT only; UPDATE/DELETE revoked.
CREATE TABLE audit_log (
  id           bigint GENERATED ALWAYS AS IDENTITY,
  occurred_at  timestamptz NOT NULL DEFAULT now(),
  actor_type   text NOT NULL CHECK (actor_type IN ('staff','user','system')),
  actor_id     uuid,
  action       text NOT NULL,          -- 'user.ban', 'report.resolve', 'user.data_export', 'session.revoke_all'
  target_type  text,
  target_id    uuid,
  ip           inet,
  request_id   text,
  metadata     jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (occurred_at, id)
) PARTITION BY RANGE (occurred_at);    -- monthly partitions (pg_partman), retention per policy
CREATE INDEX audit_log_target_idx ON audit_log (target_type, target_id, occurred_at DESC);
CREATE INDEX audit_log_actor_idx  ON audit_log (actor_id, occurred_at DESC);
-- REVOKE UPDATE, DELETE ON audit_log FROM kamos_app, kamos_admin_app;
```

### 1.8 Notifikace, outbox, úlohy

```sql
CREATE TABLE notifications (               -- in-app inbox + source for web notifications and e-mail digest
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL,                -- 'friend_request.received', 'friend_request.accepted', 'moderation.action'
  payload    jsonb NOT NULL,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE notification_preferences (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_messages boolean NOT NULL DEFAULT true,
  push_friend_requests boolean NOT NULL DEFAULT true,
  email_digest text NOT NULL DEFAULT 'daily' CHECK (email_digest IN ('off','daily','weekly')),
  quiet_hours  int4range,                  -- minutes from local midnight, e.g. [1320,420) wraps handled in code
  show_preview boolean NOT NULL DEFAULT false   -- message text in push (default off for privacy)
);

-- Transactional outbox: domain events written in the same tx as the state change,
-- relayed to BullMQ / WebSocket fan-out by a poller (FOR UPDATE SKIP LOCKED).
CREATE TABLE outbox (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic        text NOT NULL,              -- 'chat.message_created', 'social.friendship_accepted'
  aggregate_id uuid NOT NULL,
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX outbox_unpublished_idx ON outbox (id) WHERE published_at IS NULL;

CREATE TABLE data_export_requests (       -- GDPR art. 15/20
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','ready','expired','failed')),
  storage_key  text,
  expires_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
```

### 1.9 Vynucení věkového prostoru (defense in depth)

Spec požaduje, aby se oddělení prostorů „vynucovalo na úrovni databázových dotazů“. Navrhuji čtyři vrstvy:

1. **Integritní vrstva (složené FK).** `friendships`, `conversations`, `conversation_members`, `messages`, `media` a `profiles` mají sloupec `age_band` a FK `(user_id, age_band) → users(id, age_band)`. Přátelství ani konverzaci mezi dospělým a nezletilým proto nelze vůbec zapsat, ani chybou v kódu.
2. **RLS.** Na tabulky viditelné jiným uživatelům se zapne Row Level Security, která čte proměnnou transakce:

```sql
ALTER TABLE profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE profile_photos       ENABLE ROW LEVEL SECURITY;  -- via join to profiles (policy with EXISTS)
ALTER TABLE media                ENABLE ROW LEVEL SECURITY;
ALTER TABLE friendships          ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages             ENABLE ROW LEVEL SECURITY;

-- current_setting() WITHOUT missing_ok raises an error when unset => fail-closed.
CREATE POLICY band_isolation ON profiles      FOR ALL TO kamos_app
  USING (age_band = current_setting('app.age_band')::age_band)
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
CREATE POLICY band_isolation ON friendships   FOR ALL TO kamos_app
  USING (age_band = current_setting('app.age_band')::age_band)
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
CREATE POLICY band_isolation ON conversations FOR ALL TO kamos_app
  USING (age_band = current_setting('app.age_band')::age_band)
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
CREATE POLICY band_isolation ON conversation_members FOR ALL TO kamos_app
  USING (age_band = current_setting('app.age_band')::age_band)
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
CREATE POLICY band_isolation ON messages      FOR ALL TO kamos_app
  USING (age_band = current_setting('app.age_band')::age_band)
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
CREATE POLICY band_isolation ON media         FOR ALL TO kamos_app
  USING (age_band = current_setting('app.age_band')::age_band)
  WITH CHECK (age_band = current_setting('app.age_band')::age_band);
```

   NestJS interceptor obalí každý autentizovaný požadavek transakcí (nebo jednou `SELECT set_config('app.age_band', $1, true)` na začátku). Hodnota pochází z JWT claimu `ab`. Funguje to i s PgBouncerem v transakčním režimu, protože nastavení platí jen pro transakci. Admin modul a workery používají roli `kamos_admin_app` s `BYPASSRLS` a do auditu zapisují, na jaký prostor sahají.
3. **Aplikační vrstva.** Repozitáře dostávají `BandContext` jako povinný parametr a nemají metodu bez něj. ESLint pravidlo zakazuje přímé `db.select().from(profiles)` mimo repozitáře.
4. **Testy.** Integrační testsuite seeduje oba prostory a u každého endpointu ověřuje, že objekt z druhého prostoru vrací **404** (ne 403, aby existence nic neprozradila).

**Přechod mezi prostory (fáze 3, 17 → 18):** změna `users.age_band` je explicitní doménová operace. Nejdřív uzavře přátelství a konverzace v původním prostoru (`status = 'removed'`/`read_only`, archivace), pak změní band a odvolá všechny relace, aby se vystavily nové JWT. Složené FK bez `ON UPDATE CASCADE` zajistí, že zapomenutý krok skončí chybou, ne únikem.

### 1.10 Soft delete a retence (návrh, potvrdí právník)

| Data | Po smazání účtu | Pozn. |
|---|---|---|
| `users`, `profiles` | Hned `status='deleted'`, skrytí všude, odvolání relací. Po 30 dnech anonymizace (e-mail/telefon/jméno → NULL, `birth_date` → 1900-01-01, profil smazán). | Během lhůty lze obnovit přihlášením. U Apple účtu se volá revoke tokenu. |
| Zprávy odeslané uživatelem | Po 30 dnech `body = NULL`, `deleted_by='account_deletion'`, kromě `legal_hold`. | Protistrana uvidí „Zpráva smazána / Smazaný uživatel“. |
| Média | Hned zneplatnit CDN, smazat z S3 po 30 dnech. | Perceptual hash odstraněného obsahu se drží kvůli opakovanému nahrání. |
| `reports`, `moderation_actions`, `appeals` | Drží se X let (DSA, obhajoba nároků) a vazba na uživatele se pseudonymizuje. | |
| `audit_log` | 2 roky, pak drop partition. | |
| `banned_identifiers` | Jen hashe, po dobu trvání banu. | |

---

## 2. Algoritmus „discover“

### 2.1 Zaokrouhlení polohy

- Klient pošle `lat/lng` (GPS) nebo vybere město. **Server přesnou polohu nikdy neuloží.** Před zápisem ji přichytí k mřížce 0,01° (≈ 1,1 km na šířku, ≈ 0,7 km na délku v ČR):
  `ST_SnapToGrid(ST_SetSRID(ST_MakePoint($lng, $lat), 4326), 0.01)::geography`.
  Pro nezletilé (fáze 3) bude mřížka hrubší (0,05°) nebo se použije těžiště města.
- Mřížka je deterministická. Opakované aktualizace se proto nedají zprůměrovat, což by u náhodného posunu šlo.
- **Ochrana proti trilateraci:** API vrací vzdálenost jen v kbelících (`"<2 km"`, `"2–5 km"`, `"5–10 km"`, pak zaokrouhleně po 5 km) a jen pokud ji uživatel nevypnul (`show_distance`). Poloha se mění nejvýš 1× za 15 minut (Redis), aby nešlo „posouvat“ vlastní bod.
- `EXIF` (GPS) se z fotek odstraňuje při zpracování v image pipeline.

### 2.2 Skóre

Kandidáta tvoří uživatel ve **stejném `age_band`**, v okruhu `radius_km` (výchozí 25, max 100), aktivní za posledních 60 dní, který prošel filtry. Pro dvojici prohlížející V a kandidát C:

```
interest  = |I_V ∩ I_C| / sqrt(|I_V| * |I_C|)            -- cosine similarity of interest sets, 0..1
distance  = 1 - min(d, R) / R                             -- linear decay within radius, 0..1
language  = 1 if languages overlap else 0
activity  = exp(-(as_of - last_active_day) / 7 days)      -- recency, 0..1
newcomer  = 1 if C registered < 14 days ago else 0       -- cold-start boost

score = 0.50*interest + 0.25*distance + 0.10*language + 0.10*activity + 0.05*newcomer
```

Váhy jsou konfigurovatelné v administraci a verzované (`scoring_version` v kurzoru). DSA čl. 27 vyžaduje, aby **hlavní parametry doporučování** byly popsané v podmínkách užití. Výše uvedené parametry jsou dost jednoduché, aby to šlo splnit.

Aby kurzor zůstal stabilní, skóre je **deterministické vůči `as_of`**. Recency se počítá z `last_active_at` zaokrouhleného na den a `as_of` je čas první stránky uložený v kurzoru. Stránkování tedy nepřeskakuje ani neduplikuje záznamy kvůli plynoucímu času.

### 2.3 SQL dotaz

Parametry připraví aplikace: `$viewer`, `$radius_m`, `$born_after`/`$born_before` (věkový filtr v rámci prostoru), `$interest_filter int[]` (NULL = bez filtru), `$lang_filter text[]`, `$as_of`, `$cur_score`, `$cur_id`, `$limit`. Literál `'adult'` dosazuje repozitář z whitelistu (kvůli částečnému GIST indexu) a RLS ho kontroluje znovu.

```sql
WITH me AS (
  SELECT p.user_id, p.location, p.interest_ids, p.languages
  FROM profiles p
  WHERE p.user_id = $viewer
    AND p.age_band = 'adult'
    AND p.location IS NOT NULL
),
candidates AS (
  SELECT
    p.user_id,
    p.interest_ids,
    p.languages,
    p.show_distance,
    ST_Distance(p.location, me.location)          AS dist_m,
    icount(p.interest_ids & me.interest_ids)      AS shared,
    cardinality(me.interest_ids)                  AS n_me,
    cardinality(p.interest_ids)                   AS n_c,
    date_trunc('day', p.last_active_at)           AS active_day,
    u.created_at                                  AS registered_at
  FROM me
  JOIN profiles p
    ON p.age_band = 'adult'                                   -- same age band (partial index predicate)
   AND p.deleted_at IS NULL
   AND NOT p.discovery_hidden
   AND p.discoverability <> 'nobody'
   AND ST_DWithin(p.location, me.location, $radius_m)         -- GIST: profiles_discover_adult_gix
  JOIN users u
    ON u.id = p.user_id
   AND u.age_band = 'adult'
   AND u.status = 'active'
  WHERE p.user_id <> me.user_id
    AND p.text_moderation = 'approved'
    AND p.primary_photo_id IS NOT NULL                        -- only complete profiles
    AND p.last_active_at > $as_of - interval '60 days'
    AND u.birth_date >  $born_after                           -- age range within the band
    AND u.birth_date <= $born_before
    AND ($interest_filter IS NULL OR p.interest_ids && $interest_filter)
    AND ($lang_filter     IS NULL OR p.languages    && $lang_filter)
    -- candidate's own "who can find me"
    AND (p.discoverability = 'everyone'
         OR (p.discoverability = 'shared_interests' AND p.interest_ids && me.interest_ids))
    -- blocks in either direction
    AND NOT EXISTS (SELECT 1 FROM blocks b
                    WHERE (b.blocker_id = me.user_id AND b.blocked_id = p.user_id)
                       OR (b.blocker_id = p.user_id AND b.blocked_id = me.user_id))
    -- already friends, pending request either way, or in cooldown after decline/cancel/removal
    AND NOT EXISTS (SELECT 1 FROM friendships f
                    WHERE f.user_low_id  = LEAST(me.user_id, p.user_id)
                      AND f.user_high_id = GREATEST(me.user_id, p.user_id)
                      AND (f.status IN ('pending', 'accepted')
                           OR f.cooldown_until > $as_of))
    -- "not interested"
    AND NOT EXISTS (SELECT 1 FROM discovery_dismissals d
                    WHERE d.user_id = me.user_id AND d.dismissed_user_id = p.user_id
                      AND d.expires_at > $as_of)
),
scored AS (
  SELECT c.*,
    round((
        0.50 * CASE WHEN c.n_me = 0 OR c.n_c = 0 THEN 0
                    ELSE c.shared / sqrt(c.n_me::numeric * c.n_c) END
      + 0.25 * (1 - LEAST(c.dist_m, $radius_m) / $radius_m)
      + 0.10 * CASE WHEN c.languages && (SELECT languages FROM me) THEN 1 ELSE 0 END
      + 0.10 * exp(- extract(epoch FROM ($as_of - c.active_day)) / 604800.0)
      + 0.05 * CASE WHEN c.registered_at > $as_of - interval '14 days' THEN 1 ELSE 0 END
    )::numeric, 6) AS score
  FROM candidates c
)
SELECT s.user_id, s.score, s.shared,
       CASE WHEN s.show_distance THEN s.dist_m END AS dist_m    -- bucketed in the app layer
FROM scored s
WHERE $cur_score IS NULL
   OR (s.score, s.user_id) < ($cur_score, $cur_id)             -- keyset pagination
ORDER BY s.score DESC, s.user_id DESC
LIMIT $limit + 1;                                              -- +1 => has_more
```

Po dotazu aplikace dotáhne karty profilů jedním `SELECT ... WHERE user_id = ANY($ids)`: jméno, věk v letech (ne datum narození), město, primární fotku, sdílené zájmy s překladem a kbelík vzdálenosti.

### 2.4 Kurzor

`cursor = base64url(HMAC-signed JSON {v:1, as_of, score, id, qh, sv})`, kde `qh` je hash filtrů a buňky mřížky prohlížejícího a `sv` verze vah. Když se `qh` nebo `sv` liší (uživatel změnil filtr nebo polohu), API vrátí `409 cursor_stale` a klient začne od první stránky. Velikost stránky je 20, maximum 50.

### 2.5 Výkon a škálování

- Pro 10 tis. uživatelů stačí dotaz výše: ST_DWithin s částečným GIST indexem vrátí v Praze stovky až nízké tisíce řádků a skórování se vejde pod 50 ms.
- Pro 1 mil. uživatelů může v hustém okruhu kandidátů být až ~50 tis. a skórovat je na každou stránku je drahé. Navrhuji dva kroky (bez změny API):
  1. **Snapshot výsledku.** První stránka spočítá top 500 a uloží seřazená ID do Redisu (`disc:{viewer}:{snapshot_id}`, TTL 30 min). Další stránky čtou z Redisu a jen znovu ověří vyloučení (blokace a přátelství vzniklé mezitím). Kurzor nese `snapshot_id + offset`.
  2. **Předpočítané kandidátní sady.** Worker periodicky přepočítává `discover_candidates(user_id, candidate_id, score)` pro aktivní uživatele. Online dotaz pak jen filtruje.
- Index `profiles_interests_gin` umožňuje alternativní plán, kdy se kandidáti hledají přes sdílené zájmy (`&&`) a vzdálenost se aplikuje až potom. Planner si vybere podle selektivity.
- Limit: 60 požadavků discover za minutu na uživatele. Neobvyklé procházení (scraping) se loguje a omezuje.

---

## 3. Chat

### 3.1 Model doručení

- **Konverzace vzniká automaticky** ve stejné transakci, v níž se přijme žádost o přátelství (`direct`, unikátní pár). Psát lze jen v `status = 'active'`. Blokace nebo zrušení přátelství přepne konverzaci na `read_only`, takže historie zůstane jako důkaz pro případné nahlášení.
- Každá zpráva dostane v rámci konverzace **monotónní `seq`**. Na něm stojí řazení, synchronizace, stav přečtení i stránkování.
- Stav doručení **není sloupec u zprávy** (spec ho tam má), ale kurzor na členovi konverzace:
  - `sent`: zpráva je v DB a má `seq`;
  - `delivered`: `recipient.last_delivered_seq ≥ seq` (potvrdilo kterékoli zařízení příjemce);
  - `read`: `recipient.last_read_seq ≥ seq` (pokud má příjemce `read_receipts = true`, jinak se odesílateli neposílá).
  Zápis je O(1) na potvrzení a funguje stejně pro budoucí skupiny.

**Odeslání (REST `POST /v1/conversations/{id}/messages` i WS `message.send` volají stejnou službu):**

```sql
BEGIN;
SELECT set_config('app.age_band', 'adult', true);

-- 1) idempotency fast-path (retry after lost ack)
SELECT seq, id, created_at FROM messages
WHERE conversation_id = $cid AND sender_id = $uid AND client_message_id = $cmid;
-- found => COMMIT and return the same result (HTTP 200 instead of 201)

-- 2) authorize: member, conversation active, no block either way (checked in same tx)
SELECT 1 FROM conversation_members cm
JOIN conversations c ON c.id = cm.conversation_id
WHERE cm.conversation_id = $cid AND cm.user_id = $uid AND cm.left_at IS NULL AND c.status = 'active';

-- 3) allocate seq (row lock serializes writers of this conversation only)
UPDATE conversations SET last_seq = last_seq + 1, last_message_at = now(), updated_at = now()
WHERE id = $cid RETURNING last_seq;

-- 4) insert; a concurrent duplicate hits messages_idem_uq => ROLLBACK, re-run step 1
INSERT INTO messages (conversation_id, seq, age_band, sender_id, client_message_id, kind, body, media_id, moderation)
VALUES ($cid, $seq, 'adult', $uid, $cmid, $kind, $body, $media, $moderation);

-- 5) sender has implicitly read up to own message
UPDATE conversation_members SET last_read_seq = GREATEST(last_read_seq, $seq),
       last_delivered_seq = GREATEST(last_delivered_seq, $seq)
WHERE conversation_id = $cid AND user_id = $uid;

INSERT INTO outbox (topic, aggregate_id, payload) VALUES ('chat.message_created', $cid, $json);
COMMIT;
```

Po commitu gateway zprávu rovnou rozešle (rychlá cesta, cíl doručení do 1 s). Outbox relay ji předá BullMQ pro push a e-mail. Kdyby proces mezi commitem a rozesláním spadl, klient se dosynchronizuje (3.5), takže se nic neztratí.

**Moderace zpráv (synchronní a asynchronní):**
- *Synchronně* (< 20 ms, v transakci): rate limit, blocklist výrazů, detekce výměny kontaktů a plateb mimo platformu (regex na telefon, IBAN, e-mail, odkazy) a odkazy na seznamu zakázaných domén. Výsledek je `approved` nebo `held`. Zadržená zpráva se příjemci nedoručí a odesílatel ji vidí jako „čeká na kontrolu“.
- *Asynchronně* (worker, ML klasifikátor textu, např. Hive): když se zpráva označí dodatečně, nastaví se `moderation='removed'`, rozešle se `message.hidden` a založí se automatický `report`.
- *Obrázky:* klient nejdřív nahraje médium (presigned URL do karantény), worker ho prověří (NSFW/násilí + PhotoDNA hash match) a teprve se `scan_status='approved'` lze poslat zprávu typu `image`. Zprávu s médiem `pending` server zadrží a doručí ji, až sken doběhne.

### 3.2 WebSocket

**Spojení:** Socket.IO 4 na `wss://api.mujkamos.cz/v1/ws`, pouze transport `websocket` (bez long-pollingu, takže load balancer nepotřebuje sticky sessions). Access JWT se posílá v `auth` handshaku, ne v URL. Gateway odpojí socket v okamžiku `exp` tokenu (`auth.expired`) a klient se připojí znovu s novým tokenem. Po připojení gateway přidá socket do místností `user:{id}` a `session:{sid}`.

Obálka zprávy: `{ "type": string, "id": string, "ts": ISO8601, "data": {...} }`. Události klient → server mají Socket.IO ack callback `{ok, data | error}`.

| Směr | Událost | Data | Pozn. |
|---|---|---|---|
| C→S | `message.send` | `{conversation_id, client_message_id, kind, body?, media_id?, reply_to_seq?}` | ack: `{seq, id, created_at, moderation}` |
| C→S | `message.delivered` | `{conversation_id, up_to_seq}` | po uložení do lokální DB |
| C→S | `message.read` | `{conversation_id, up_to_seq}` | když je konverzace otevřená a viditelná |
| C→S | `typing` | `{conversation_id, state: 'start'\|'stop'}` | max 1 za 3 s, neukládá se |
| C→S | `sync.request` | `{since_cursor}` | alternativa k REST `/v1/sync` |
| S→C | `message.new` | `{conversation_id, seq, id, sender_id, client_message_id, kind, body, media?, created_at}` | i na ostatní zařízení odesílatele |
| S→C | `message.updated` / `message.hidden` | `{conversation_id, seq, ...}` | editace, smazání, moderace |
| S→C | `receipt.updated` | `{conversation_id, user_id, delivered_seq, read_seq}` | |
| S→C | `typing` | `{conversation_id, user_id, state}` | TTL na klientu 6 s |
| S→C | `conversation.updated` | `{conversation_id, status, ...}` | read_only po blokaci, nová konverzace |
| S→C | `friend_request.received` / `.accepted` | `{request_id, user: ProfileCard}` | |
| S→C | `notification.new` | `{id, type, payload}` | in-app inbox |
| S→C | `session.revoked` | `{reason}` | odhlášení všude, ban |
| S→C | `auth.expired` | `{}` | klient obnoví token a připojí se znovu |

Online stav se ve fázi 1 nezobrazuje (ochrana soukromí). Používá se interně, aby server věděl, zda posílat push: Redis `presence:{user}` = počet aktivních socketů v popředí s TTL 60 s a heartbeatem každých 25 s.

### 3.3 Škálování přes Redis adapter

- Gateway pody jsou bezstavové a za L7 load balancerem (ALB/GCLB) s WebSocket podporou. Jeden pod zvládne ~10–20 tis. spojení a pro 1 mil. uživatelů (~10 % souběžně) stačí 5–10 podů.
- **`@socket.io/redis-adapter`** v režimu **sharded pub/sub** (Redis 7 `SSUBSCRIBE`, kompatibilní s Redis Cluster). `io.to('user:{id}').emit()` se publikuje do Redisu a doručí ho pod, který má daný socket.
- Redis pub/sub je *at-most-once*. Je to přijatelné, protože **zdrojem pravdy je PostgreSQL** a klient při každém (re)connectu dělá sync. Alternativou je `@socket.io/redis-streams-adapter`, který umí obnovit stav po krátkém výpadku spojení (connection state recovery).
- Emituje se **po commitu** a z API podů přes `@socket.io/redis-emitter`, takže REST i workery mohou posílat události bez vlastního socket serveru.
- Do budoucna lze `messages` hash-partitionovat podle `conversation_id` (PK už ho obsahuje) a fan-out vést přes per-user streamy.

### 3.4 Push a e-mail notifikace

- Worker spotřebovává `chat.message_created`. Pokud příjemce nemá socket v popředí (`presence`), nemá ztlumenou konverzaci a není v tichých hodinách, pošle push přes FCM (Android, Web Push) nebo APNs. Push používá **collapse key = conversation_id** a badge = počet nepřečtených konverzací.
- Obsah pushe je ve výchozím stavu bez textu zprávy („Nová zpráva od Petra“). Náhled si uživatel může zapnout.
- E-mailový souhrn: denní job v lokálním čase uživatele posílá nepřečtené zprávy starší 12 h a čekající žádosti o přátelství.
- Neplatné tokeny (FCM `UNREGISTERED`, APNs 410) nastaví `devices.disabled_at`.

### 3.5 Idempotence a offline synchronizace

**Klient (RN: SQLite/WatermelonDB, web: IndexedDB):**
1. Při odeslání vygeneruje `client_message_id` (UUIDv7), uloží zprávu lokálně jako `pending` do **outboxu** a zobrazí ji hned.
2. Outbox se posílá sekvenčně podle konverzace přes WS (nebo REST, když WS nejede). Opakuje se s exponenciálním backoffem. Opakované odeslání stejného `client_message_id` vrátí **stejnou** zprávu (unikátní `messages_idem_uq`), takže nevzniknou duplicity.
3. Ack (`seq`) spáruje lokální záznam podle `client_message_id` a přepne ho na `sent`.
4. Chyby rozdělí na *trvalé* (`conversation_read_only`, `blocked`, `content_rejected` → zpráva označena jako neodeslaná) a *dočasné* (opakovat).

**Sync po připojení:** `GET /v1/sync?cursor=...`
- Kurzor je `{conversations_updated_at, id}` posledního zpracovaného stavu. Server vrátí konverzace změněné od kurzoru, jejich `last_seq`, `members[].last_read_seq/last_delivered_seq` a status. Kvůli souběžným transakcím, které commitují mimo pořadí, se okno posouvá s **překryvem 5 s**. Klient slučuje idempotentně podle `(conversation_id, seq)`.
- Pro každou konverzaci, kde `server.last_seq > local.max_seq`, si klient stáhne `GET /v1/conversations/{id}/messages?after_seq=local.max_seq&limit=100` (stránkuje se dál, dokud `has_more`).
- Úpravy a moderace starších zpráv se přenesou přes `conversations.updated_at` a `GET /messages?changed_since=`, případně přes událost `message.updated`.
- Offline cache drží posledních N (např. 200) zpráv na konverzaci. Starší se dotahují stránkováním `before_seq`.

---

## 4. Autentizace

### 4.1 Registrace

Pro všechny metody platí:
- Povinné je **datum narození**, **země** a **souhlasy** (podmínky, zásady ochrany soukromí a prohlášení o věku s verzí dokumentu z `legal_documents`). Účet s `age_band` vznikne, až jsou všechny údaje.
- Ve fázi 1, pokud věk < `countries.min_age_registration` (18): `403 age_not_eligible`. **Datum narození se neukládá.** Do zařízení se zapíše příznak (cookie / secure storage), který okamžitě zablokuje opakovaný pokus s jiným datem (neutrální age gate).
- Před registrací se kontroluje CAPTCHA (Cloudflare Turnstile / hCaptcha na webu, App Attest / Play Integrity na mobilu) a `banned_identifiers`.

| Metoda | Tok |
|---|---|
| E-mail + heslo | `POST /v1/auth/register {method:'email', email, password, birth_date, country, locale, consents[]}` vytvoří uživatele (`pending_verification`) a pošle 6místný kód. `POST /v1/auth/verify {channel:'email', code}` účet aktivuje a vrátí tokeny. Bez ověření účet nesmí do discover ani posílat žádosti. Na `register` se odpovídá stejně, i když e-mail existuje (anti-enumeration): místo kódu dostane e-mail upozornění „někdo se pokusil…“. |
| Telefon (bez hesla) | `POST /v1/auth/otp/request {phone, purpose:'signup'\|'login'}` a pak `POST /v1/auth/otp/verify {phone, code}`. Existující účet dostane tokeny, nový dostane `registration_token` (JWT 15 min s ověřeným telefonem). Následuje `POST /v1/auth/register {method:'phone', registration_token, birth_date, ...}`. SMS přes Twilio Verify s ochranou proti SMS pumping: allowlist zemí (CZ/SK/EU), limity podle prefixu. |
| Apple / Google | Klient získá nativně `id_token` (s `nonce`). `POST /v1/auth/oauth/{apple\|google} {id_token, nonce, authorization_code?}`. Server ověří podpis přes JWKS (cache), `iss`, `aud` (všechna client ID: iOS, Android, web), `exp` a `nonce`. Párování je podle `(provider, sub)`, **nikdy podle e-mailu**. Pokud identita neexistuje, vrátí se `registration_token` a dokončí se přes `register`. Pokud e-mail od providera odpovídá existujícímu účtu, automaticky se **nepropojí**. Uživatel se musí přihlásit původní metodou a propojit identitu v nastavení (`POST /v1/me/identities`), jinak hrozí převzetí účtu. U Apple se ukládá refresh token kvůli povinné revokaci při smazání účtu. |

### 4.2 Hesla – Argon2id

- Knihovna `argon2` (node-argon2, nativní a běží v libuv threadpoolu, neblokuje event loop). Parametry: **m = 64 MiB, t = 3, p = 1**, salt 16 B, hash 32 B. Minimum podle OWASP je m = 19 MiB, t = 2. Na cílovém HW změřit, aby to trvalo ~100–250 ms.
- Volitelně **pepper**: HMAC-SHA256(pepper z KMS, heslo) před Argon2. Rotace přes `kid` v PHC stringu.
- Při přihlášení `argon2.needsRehash()` a při změně parametrů se hash transparentně přepočítá.
- Politika: min. 10 znaků, max. 128, kontrola proti uniklým heslům (HIBP k-anonymity API nebo lokální bloom filtr), žádná pravidla složení.
- Velikost `UV_THREADPOOL_SIZE` a samostatný limit souběžných hashů (semafor) chrání proti DoS přes login.

### 4.3 Tokeny

| Token | Formát | Životnost | Uložení u klienta |
|---|---|---|---|
| Access | JWT **ES256** (`kid`, JWKS se rotuje každých 90 dní), claims `sub, sid, ab (age_band), amr, scp, iat, exp, iss, aud` | 15 min | paměť (web), memory + SecureStore (RN) |
| Refresh | opaque 256 bit, base64url, v DB jen SHA-256 | 30 dní klouzavě, absolutně 180 dní (`sessions.absolute_expires_at`) | web: `HttpOnly; Secure; SameSite=Strict; Path=/v1/auth` cookie; mobil: Keychain/Keystore |

**Rotace (`POST /v1/auth/refresh`):**
1. Najde se `refresh_tokens` podle hashe a zamkne `FOR UPDATE`.
2. Je platný a nerotovaný: nastaví se `rotated_at`, vydá se nový token (`parent_id`) a nový access. Nová dvojice se na 30 s uloží do Redisu (`rt_grace:{old_hash}`).
3. Je **už rotovaný**: pokud uplynulo < 30 s a `rt_grace` existuje, vrátí se stejná nová dvojice (souběžné obnovení ve více záložkách nebo po výpadku sítě). Jinak jde o **reuse**: revokuje se celá relace (`revoke_reason='reuse_detected'`), přes WS se pošle `session.revoked`, uživateli e-mail a zapíše se audit.
4. Relace je revokovaná nebo expirovaná: `401`.

**Odhlášení:** `logout` revokuje aktuální `sid`, `logout-all` všechny relace uživatele. Revokované `sid` jdou do Redis setu `revoked_sid` s TTL 15 min (= max. životnost access tokenu) a guard je kontroluje při každém požadavku (O(1)). Změna hesla, reset hesla, ban a změna `age_band` volají `logout-all`.

**Dvoufázové ověření:** TOTP (RFC 6238) je pro uživatele volitelné. Pro tým je povinné, ale tým se přihlašuje přes SSO s vynuceným MFA a admin API přijímá jen tokeny s `aud=admin`. Citlivé akce (smazání účtu, změna e-mailu, vypnutí 2FA) vyžadují **re-autentizaci**: `POST /v1/auth/reauth` vrátí krátký `reauth` claim na 5 min.

**Detekce podezřelého přihlášení:** nové zařízení a zároveň nová země nebo ASN pošle e-mail „nové přihlášení“ s odkazem „to jsem nebyl já“ (revoke all + reset hesla). Impossible travel se jen loguje a skóruje.

### 4.4 Ověřovací kódy

6 číslic, v Redisu `otp:{purpose}:{hmac(target)}` = `{hash, attempts}`, TTL 10 min, max. 5 pokusů (pak se kód zneplatní), znovu odeslat lze po 60 s. Porovnání v konstantním čase. Reset hesla používá odkaz s jednorázovým tokenem (32 B, TTL 30 min, v DB/Redisu jen hash).

### 4.5 Rate limiting

Redis, algoritmus sliding window / GCRA (`@nestjs/throttler` s Redis storage, nebo vlastní Lua skript). Klíče se skládají z uživatele, IP (/64 u IPv6), zařízení a cíle (e-mail/telefon). Při překročení se vrací `429` s `Retry-After` a `RateLimit-*` hlavičkami (IETF draft).

| Akce | Limit (návrh) |
|---|---|
| `register` | 5 / h / IP, 3 / den / zařízení |
| `login` (heslo) | 10 / 15 min / účet + 20 / 15 min / IP; po 5 neúspěších exponenciální zpoždění + CAPTCHA |
| `otp/request` | 1 / 60 s, 5 / h / telefon; 20 / h / IP; denní strop na prefix země |
| `verify`, `otp/verify` | 5 pokusů / kód, 20 / h / IP |
| `refresh` | 30 / min / relace |
| `discover` | 60 / min / uživatel |
| `friend-requests` | 30 / den (účet < 7 dní: 10 / den), 5 / min |
| zprávy | 30 / min / uživatel, 10 / 10 s / konverzace; nový účet přísněji |
| `media` upload | 20 / h |
| `reports` | 20 / den (nahlášení se nikdy neodmítá tiše, nad limit jde s nižší prioritou) |
| globálně | 600 / min / IP jako ochrana proti floodu (WAF před tím) |

---

## 5. Endpointy fáze 1

Konvence: prefix `/v1`, JSON, `Authorization: Bearer <access>`, `Accept-Language`, volitelně `Idempotency-Key` u POST, které vytvářejí zdroje. Seznamy vracejí `{items: [...], next_cursor: string|null}`. Chyby jsou `application/problem+json`. Objekty z jiného věkového prostoru, blokovaní uživatelé a smazané účty vracejí **404**.

Sdílené typy:

```ts
type Tokens = { access_token: string; expires_in: 900; refresh_token?: string /* mobile only; web = cookie */ };
type Photo = { id: string; url: string; blurhash: string; width: number; height: number; position: number; status: 'pending'|'approved'|'rejected' };
type ProfileCard = {
  user_id: string; display_name: string; age: number; city: string | null;
  distance: '<2 km' | '2–5 km' | '5–10 km' | string | null;   // bucketed, null if hidden
  primary_photo: Photo | null; shared_interests: Interest[]; languages: string[];
};
type Interest = { id: number; slug: string; name: string; category: string };
type Message = { conversation_id: string; seq: number; id: string; client_message_id: string; sender_id: string | null;
  kind: 'text'|'image'|'system'; body: string | null; media: Photo | null; reply_to_seq: number | null;
  moderation: 'approved'|'held'|'removed'; created_at: string; edited_at: string | null; deleted: boolean };
```

### 5.1 Autentizace

| Metoda a cesta | Request | Response |
|---|---|---|
| `POST /auth/register` | `{method:'email', email, password, birth_date, country, locale, consents:[{type, document_id}], captcha_token}` nebo `{method:'phone'\|'apple'\|'google', registration_token, birth_date, country, locale, consents, display_name?}` | `201 {user_id, status:'pending_verification'}` (e-mail) / `201 Tokens` (ostatní); `403 age_not_eligible` |
| `POST /auth/verify` | `{channel:'email'\|'phone', code}` (+ `email` pokud nejsem přihlášen) | `200 Tokens` |
| `POST /auth/verify/resend` | `{channel, email?}` | `202` |
| `POST /auth/login` | `{email, password, totp?, device:{platform, app_version}}` | `200 Tokens` / `401` / `401 {code:'mfa_required', mfa_token}` |
| `POST /auth/otp/request` | `{phone, purpose:'login'\|'signup'\|'change_phone', captcha_token?}` | `202 {resend_after: 60}` |
| `POST /auth/otp/verify` | `{phone, code}` | `200 Tokens` nebo `200 {registration_token}` |
| `POST /auth/oauth/apple`, `/auth/oauth/google` | `{id_token, nonce, authorization_code?}` | `200 Tokens` nebo `200 {registration_token, suggested_name?}` |
| `POST /auth/refresh` | `{refresh_token}` (mobil) / cookie (web) | `200 Tokens` / `401` |
| `POST /auth/logout` | – | `204` |
| `POST /auth/logout-all` | – | `204` |
| `POST /auth/password/forgot` | `{email, captcha_token}` | `202` (vždy) |
| `POST /auth/password/reset` | `{token, new_password}` | `204` (+ revoke all) |
| `POST /auth/reauth` | `{password}` / `{otp}` / `{id_token}` | `200 Tokens` (s `reauth`) |
| `POST /auth/mfa/totp/setup`, `/confirm`, `DELETE /auth/mfa/totp` | `{}` / `{code}` | `{otpauth_uri, recovery_codes[]}` / `204` |
| `GET /auth/sessions` | – | `{items:[{id, device, platform, created_at, last_used_at, geo_country, current}]}` |
| `DELETE /auth/sessions/{id}` | – | `204` |
| `GET /.well-known/jwks.json` | – | JWKS |

### 5.2 Účet

| Metoda a cesta | Request | Response |
|---|---|---|
| `GET /me` | – | `{id, status, email_masked, phone_masked, email_verified, phone_verified, country, locale, time_zone, age_band, identities:[provider], mfa_enabled, created_at}` |
| `PATCH /me` | `{locale?, time_zone?}` | `200 Me` |
| `POST /me/email`, `POST /me/phone` | `{email}` / `{phone}` (vyžaduje reauth) | `202` → potvrzení přes `/auth/verify` |
| `POST /me/identities` | `{provider, id_token, nonce}` (reauth) | `201` |
| `DELETE /me/identities/{provider}` | – | `204` (nelze odebrat poslední metodu přihlášení) |
| `DELETE /me` | `{reason?}` (reauth) | `202 {purge_after}` |
| `POST /me/restore` | – (v grace lhůtě po přihlášení) | `200` |
| `POST /me/export` | – | `202 {export_id}` |
| `GET /me/export/{id}` | – | `{status, download_url?, expires_at?}` |
| `GET /me/consents` / `POST /me/consents` | – / `{type, document_id, granted}` | seznam / `201` |
| `GET /me/privacy` / `PATCH /me/privacy` | `{discoverability?, friend_request_policy?, show_distance?, read_receipts?}` | `200 Privacy` |
| `GET/PATCH /me/notification-preferences` | `{push_messages?, push_friend_requests?, email_digest?, quiet_hours?, show_preview?}` | `200` |
| `POST /me/devices` | `{platform, push_provider, push_token, app_version, locale}` | `201 {device_id}` (upsert podle tokenu) |
| `DELETE /me/devices/{id}` | – | `204` |
| `POST /me/parental-consent` | *fáze 3* | – |

### 5.3 Profily, zájmy, média

| Metoda a cesta | Request | Response |
|---|---|---|
| `GET /me/profile` | – | `{display_name, bio, languages, interests:Interest[], photos:Photo[], city, location_source, text_moderation, completeness}` |
| `PATCH /me/profile` | `{display_name?, bio?, languages?, interest_ids?}` | `200 MyProfile` (bio a jméno projdou textovou moderací) |
| `PUT /me/location` | `{lat, lng}` nebo `{place_id}` (město z GeoNames) | `200 {city, country}` (poloha se nikdy nevrací) |
| `GET /profiles/{user_id}` | – | `200 {...ProfileCard, bio, interests, photos, friendship:{status, direction}\|null}` / `404` |
| `GET /interests` | `?locale=` | `{categories:[{slug, name, interests:Interest[]}]}` (cache CDN, ETag) |
| `GET /places/search` | `?q=Brno` | `{items:[{place_id, name, country}]}` |
| `POST /media/uploads` | `{purpose:'profile_photo'\|'chat_image', mime_type, byte_size, sha256}` | `201 {media_id, upload_url, upload_headers, expires_at}` (presigned PUT do karantény) |
| `POST /media/{id}/complete` | – | `202 {scan_status:'pending'}` (spustí sken; výsledek přes WS `media.scanned`) |
| `POST /me/photos` | `{media_id, position}` | `201 Photo` |
| `PATCH /me/photos/order` | `{photo_ids:[...]}` | `200 Photo[]` |
| `DELETE /me/photos/{id}` | – | `204` |

### 5.4 Seznamování a vztahy

| Metoda a cesta | Request | Response |
|---|---|---|
| `GET /discover` | `?radius_km=25&age_min=&age_max=&interest_ids=1,5&languages=cs,en&limit=20&cursor=` | `{items: ProfileCard[], next_cursor}` / `409 cursor_stale` / `422 location_required` |
| `POST /discover/dismissals` | `{user_id}` | `204` |
| `POST /friend-requests` | `{user_id}` | `201 {id, status:'pending'}`. Pokud protistrana už mně poslala žádost, vznikne rovnou `accepted` + `conversation_id`. Chyby `403 request_not_allowed` (policy), `409 already_exists`, `429 cooldown`. |
| `GET /friend-requests` | `?direction=incoming\|outgoing&cursor=` | `{items:[{id, user:ProfileCard, requested_at}], next_cursor}` |
| `POST /friend-requests/{id}/accept` | – | `200 {friendship_id, conversation_id}` |
| `POST /friend-requests/{id}/decline` | – | `204` (žadatel se nedozví „odmítnuto“, uvidí dál „čeká“, dokud žádost po 30 dnech nevyprší) |
| `DELETE /friend-requests/{id}` | – (zrušení vlastní žádosti) | `204` |
| `GET /friends` | `?cursor=&q=` | `{items:[{user:ProfileCard, since, conversation_id}], next_cursor}` |
| `DELETE /friends/{user_id}` | – | `204` (konverzace → `read_only`) |

### 5.5 Chat

| Metoda a cesta | Request | Response |
|---|---|---|
| `GET /conversations` | `?cursor=&archived=false` | `{items:[{id, status, peer:ProfileCard, last_message:Message\|null, unread_count, last_read_seq, peer_read_seq, muted_until}], next_cursor}` |
| `GET /conversations/{id}` | – | detail + `members[{user_id, last_read_seq, last_delivered_seq}]` |
| `GET /conversations/{id}/messages` | `?before_seq=&after_seq=&limit=50` | `{items: Message[], has_more}` |
| `POST /conversations/{id}/messages` | `{client_message_id, kind, body?, media_id?, reply_to_seq?}` | `201 Message` / `200 Message` (idempotentní opakování) / `409 conversation_read_only` / `422 content_rejected` |
| `PATCH /conversations/{id}/messages/{seq}` | `{body}` (do 15 min) | `200 Message` |
| `DELETE /conversations/{id}/messages/{seq}` | – (smazat pro všechny) | `204` |
| `POST /conversations/{id}/read` | `{up_to_seq}` | `204` |
| `POST /conversations/{id}/delivered` | `{up_to_seq}` | `204` |
| `PATCH /conversations/{id}` | `{muted_until?, archived?, clear_history?}` | `200` |
| `GET /sync` | `?cursor=` | `{conversations:[{id, status, last_seq, updated_at, members:[...] }], friend_requests_changed: boolean, notifications_unread: number, next_cursor}` |
| `WS /ws` | viz 3.2 | |

### 5.6 Bezpečnost a notifikace

| Metoda a cesta | Request | Response |
|---|---|---|
| `POST /blocks` | `{user_id, report?: {reason, details}}` | `201` (atomicky: blokace + ukončení přátelství/žádostí + konverzace `read_only` + volitelně report) |
| `GET /blocks` | `?cursor=` | `{items:[{user_id, display_name, created_at}]}` |
| `DELETE /blocks/{user_id}` | – | `204` (přátelství se neobnovuje) |
| `POST /reports` | `{target_type, target_user_id, target_ref:{conversation_id, seq}\|{photo_id}, reason, details?}` | `201 {report_id}` |
| `GET /me/reports` | – | `{items:[{id, status, created_at, outcome?}]}` (DSA: informovat oznamovatele o výsledku) |
| `GET /me/moderation-actions` | – | `{items:[{id, action, statement_of_reasons, created_at, expires_at, appealable}]}` |
| `POST /moderation-actions/{id}/appeal` | `{text}` | `201 {appeal_id}` |
| `GET /notifications` | `?cursor=` | `{items:[{id, type, payload, read_at, created_at}], unread_count, next_cursor}` |
| `POST /notifications/read` | `{ids?: [...], all?: true}` | `204` |
| `GET /safety-tips` | `?locale=` | statický obsah (CMS/překlady) |

### 5.7 Administrace (`aud=admin`, SSO + MFA, RBAC, vše do `audit_log`)

| Metoda a cesta | Role | Popis |
|---|---|---|
| `GET /admin/reports?status=&band=&priority=&cursor=` | moderator | Fronta seřazená podle `priority, sla_due_at`. Filtrovaná podle `staff.allowed_bands`. |
| `POST /admin/reports/{id}/claim` | moderator | Přiřazení moderátorovi (optimistický zámek). |
| `GET /admin/reports/{id}` | moderator | Detail + `evidence` + historie uživatele (předchozí akce a reporty). |
| `POST /admin/reports/{id}/resolve` | moderator | `{decision:'dismiss'\|'action', action?:{type, reason_code, statement_of_reasons, expires_at?}}` |
| `GET /admin/appeals`, `POST /admin/appeals/{id}/decide` | moderator (jiný než původní) | `{outcome:'upheld'\|'reversed', note}` |
| `GET /admin/users?q=` | support, moderator | Hledá přes blind index e-mailu/telefonu nebo podle ID. Výsledek je maskovaný. |
| `GET /admin/users/{id}` | support, moderator | Profil, stav, relace, moderace. Odhalení kontaktu je samostatná auditovaná akce. |
| `POST /admin/users/{id}/actions` | moderator | suspend / ban / restore / hide_from_discovery / logout-all |
| `GET/POST/PATCH /admin/interests` | admin | Katalog zájmů a překlady. |
| `GET/PATCH /admin/countries/{code}` | admin | Věkové hranice, povolené služby. |
| `GET/POST /admin/legal-documents` | admin | Verze dokumentů. Nová verze může vyžadovat opětovný souhlas. |
| `GET/POST/DELETE /admin/staff` | admin | Role týmu. |
| `GET /admin/audit-log?actor=&target=` | admin | Jen čtení. |
| `GET /admin/stats/moderation` | admin | SLA, objemy, transparentní zpráva (DSA čl. 15/24). |

Webhooky (bez JWT, ověřený podpis): `POST /webhooks/moderation` (výsledky Hive/Rekognition, pokud jsou asynchronní), `POST /webhooks/twilio` (status SMS), `POST /webhooks/apple` (server-to-server notifikace: změna e-mailu, smazání účtu u Apple).

---

## 6. Co ve specifikaci chybí nebo je potřeba změnit

**Datový model**
1. **Chybí entity:** sessions/refresh tokeny, identity providerů (Apple/Google `sub`), členové konverzace se stavem přečtení, média se stavem skenu, katalog zájmů s překlady, notifikace a preference, odvolání (DSA čl. 20), konfigurace zemí, verze právních dokumentů, skrytí v discover, banned identifiers (ochrana proti obcházení banu), outbox a exporty dat. Výše jsou doplněné.
2. **„Stav doručení“ jako pole zprávy** nefunguje pro více zařízení ani pro budoucí skupiny. Nahradit kurzory `last_delivered_seq/last_read_seq` na členovi konverzace.
3. **`Friendship` bez unikátního páru a bez pravidel pro opakování.** Doplnit unikátní neuspořádaný pár, stavy `cancelled/removed`, cooldown po odmítnutí a chování „vzájemná žádost = automatické přijetí“. Rozhodnout, zda žadatel uvidí „odmítnuto“ (doporučuji ne).
4. **Věkový prostor** je ve spec jen jako atribut uživatele. Pro vynucení „na úrovni DB“ musí být `age_band` na všech sdílených tabulkách (složené FK + RLS). Spec neříká, **co se stane při dovršení 18 let** (přechod vyžaduje ověření věku): jak naložit s přátelstvími a konverzacemi s nezletilými a jak s blokacemi. Návrh: archivovat a nepřenášet.
5. **„Citlivá pole jsou šifrovaná“** není upřesněné. Je třeba určit, která pole (e-mail, telefon, TOTP) a jak se podle nich vyhledává (blind index). Datum narození šifrovat nelze, pokud se podle něj filtruje.
6. **Tým** by neměl být řádek v `users` s rolí. Doporučuji samostatnou tabulku `staff` (SSO, povinné MFA, bez věkového prostoru, `allowed_bands`).
7. Spec neurčuje **retenci** (zprávy, reporty, audit, IP adresy v relacích, logy). Je nutná pro GDPR i DSA. Návrh je v 1.10 a potvrdí ho právník.

**Funkční nejasnosti**
8. **„Kdo mi smí napsat“** je v rozporu s „chat se otevře až po přijetí“. Ve fázi 1 to znamená „kdo mi smí poslat žádost o přátelství“ (`friend_request_policy`). Upravit text.
9. **Lokalita:** spec říká „přibližná lokalita (město)“ i „bod PostGIS, zaokrouhlený“. Je potřeba určit zdroj (GPS vs. výběr města), přesnost (návrh: mřížka 0,01°, u nezletilých hrubší nebo město), zobrazování vzdálenosti po kbelících a ochranu proti trilateraci. Chybí také „cestovní režim“ (dočasně jiné město).
10. **Chybí akce „nemám zájem“** v discover, jinak se stále zobrazují titíž lidé.
11. **Fotky v chatu** jsou v MVP, ale kontrola obrázků je ve spec popsaná jen u profilových fotek. Stejný sken (včetně PhotoDNA) musí platit i pro chat. **PhotoDNA doporučuji nasadit už ve fázi 1, ne až ve 3.** CSAM může nahrát kdokoli a hlásit nalezený CSAM vyžaduje i dospělá platforma.
12. Chybí **editace a mazání zpráv** (pro sebe / pro všechny), **ztlumení a archivace** konverzace a pravidlo, co blokace udělá s historií chatu. Návrh: read-only, historie zůstává kvůli důkazům.
13. **Moderace zpráv:** určit, co je synchronní (blokuje doručení) a co asynchronní. Cíl doručení do 1 s nedovolí volat externí ML synchronně. Zadržení zprávy musí být pro odesílatele viditelné.
14. **E2E šifrování:** spec mlčí. Je potřeba výslovně uvést, že zprávy *nejsou* E2E šifrované (moderace, nahlášení, ochrana dětí) a napsat to do zásad ochrany soukromí.
15. **Notifikace:** chybí obsah pushe (náhled textu ano/ne), tiché hodiny, kanály a pravidla e-mailového souhrnu.
16. **DSA:** spec zmiňuje odvolání a odůvodnění zásahů, ale datový model nemá `statement_of_reasons`, odvolání ani informování oznamovatele. Chybí také povinnost popsat **hlavní parametry doporučování** (čl. 27). Discover skóre to musí umožnit (deterministické, verzované váhy).
17. **Ověření věku dospělých** ve fázi 1 je jen deklarace data narození. Pro UK (OSA) a některé státy USA to nestačí. CZ/SK start je v pořádku, ale `countries` musí umět vynutit age assurance před expanzí.

**API**
18. `POST /v1/auth/verify` je nejednoznačný (e-mail, SMS, 2FA?). Chybí OAuth endpointy (Apple/Google), OTP pro telefon, reset hesla, re-autentizace, správa relací („odhlásit všude“ je M požadavek, ale endpoint chybí), 2FA setup a JWKS.
19. Chybí: odmítnutí a zrušení žádosti, zrušení přátelství, odblokování, seznam blokací, označení přečtení, registrace zařízení pro push, notifikace, `sync` pro offline režim, nahrání médií (presigned) a správa fotek (pořadí, smazání), privacy nastavení, odvolání a zájmy (katalog).
20. `GET /v1/me/export` jako synchronní GET je nevhodný, protože export trvá. Použít asynchronní job (`POST` + polling + e-mail s odkazem).
21. `GET /v1/profiles/{id}` musí pro jiný prostor, blokaci a smazaný účet vracet **404**, aby neprozradil existenci. Spec to výslovně neříká.
22. Chybí **formát chyb, stránkování a idempotence** (doporučuji RFC 9457, cursor pagination, `client_message_id` / `Idempotency-Key`) a **konkrétní hodnoty rate limitů** (návrh v 4.5).

**Technologie**
23. **Prisma** (pokud se s ním počítá) nepodporuje PostGIS typy. Doporučuji Drizzle nebo Kysely s ručně psanými SQL migracemi.
24. **Socket.IO vs. čistý WebSocket:** spec říká jen „WebSocket /v1/ws“. Doporučuji Socket.IO (acky, místnosti, Redis adapter, klienti pro web i RN) jen s transportem `websocket`.
25. Před fází 1 je potřeba rozhodnout o verzi Postgresu (doporučuji **18** kvůli nativnímu `uuidv7()`) a o managed službě s PostGIS v EU (RDS/Aurora PostgreSQL nebo Cloud SQL), včetně PITR 7 dní podle spec.
