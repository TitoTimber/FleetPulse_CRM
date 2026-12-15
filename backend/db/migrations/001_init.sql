-- FleetPulse CRM initial PostgreSQL schema.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE user_role AS ENUM ('owner', 'member');
CREATE TYPE pipeline_stage AS ENUM ('New', 'Qualified', 'Proposal', 'Won', 'Lost');
CREATE TYPE priority_level AS ENUM ('Low', 'Medium', 'High');
CREATE TYPE task_status AS ENUM ('Pending', 'In Progress', 'Completed');
CREATE TYPE project_status AS ENUM ('Planning', 'Active', 'On Hold', 'Completed');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'owner',
  company VARCHAR(150),
  avatar TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce case-insensitive email uniqueness across all user accounts.
CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));

CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  name VARCHAR(150) NOT NULL,
  domain VARCHAR(150),
  industry VARCHAR(100),
  employee_count INTEGER CHECK (employee_count >= 0),
  website TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce case-insensitive account name uniqueness per workspace owner.
CREATE UNIQUE INDEX idx_accounts_owner_name_lower ON accounts (owner_id, LOWER(name));

CREATE TABLE contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  company VARCHAR(150),
  title VARCHAR(120),
  tags TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce case-insensitive contact email uniqueness per workspace owner.
CREATE UNIQUE INDEX idx_contacts_owner_email_lower ON contacts (owner_id, LOWER(email));

CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(40),
  company VARCHAR(150) NOT NULL,
  source VARCHAR(60) NOT NULL DEFAULT 'Website',
  status pipeline_stage NOT NULL DEFAULT 'New',
  priority priority_level NOT NULL DEFAULT 'Medium',
  value_paise BIGINT NOT NULL DEFAULT 0 CHECK (value_paise >= 0),
  bant_notes JSONB NOT NULL DEFAULT '{}',
  mql_at TIMESTAMPTZ,
  sql_at TIMESTAMPTZ,
  notes TEXT,
  ai_summary TEXT,
  ai_risk_score SMALLINT CHECK (ai_risk_score BETWEEN 0 AND 100),
  ai_next_action TEXT,
  is_converted BOOLEAN NOT NULL DEFAULT FALSE,
  converted_at TIMESTAMPTZ,
  converted_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  converted_contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  converted_deal_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  stage pipeline_stage NOT NULL DEFAULT 'New',
  priority priority_level NOT NULL DEFAULT 'Medium',
  source VARCHAR(60) NOT NULL DEFAULT 'Website',
  value_paise BIGINT NOT NULL DEFAULT 0 CHECK (value_paise >= 0),
  board_order INTEGER NOT NULL DEFAULT 0,
  expected_close_date DATE,
  actual_close_date DATE,
  notes TEXT,
  ai_summary TEXT,
  ai_risk_score SMALLINT CHECK (ai_risk_score BETWEEN 0 AND 100),
  ai_next_action TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Added after deals creation to resolve the circular reference between leads and deals.
ALTER TABLE leads
  ADD CONSTRAINT fk_leads_converted_deal
  FOREIGN KEY (converted_deal_id) REFERENCES deals(id) ON DELETE SET NULL;

CREATE TABLE deal_contacts (
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  role VARCHAR(60) NOT NULL DEFAULT 'Stakeholder',
  PRIMARY KEY (deal_id, contact_id)
);

CREATE TABLE stage_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  from_stage pipeline_stage,
  to_stage pipeline_stage NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  status project_status NOT NULL DEFAULT 'Planning',
  budget_hours NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (budget_hours >= 0),
  start_date DATE NOT NULL,
  target_end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (target_end_date >= start_date)
);

CREATE TABLE notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  description TEXT,
  start_date DATE,
  due_date TIMESTAMPTZ NOT NULL,
  status task_status NOT NULL DEFAULT 'Pending',
  priority priority_level NOT NULL DEFAULT 'Medium',
  related_lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  related_contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  related_deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  is_milestone BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE time_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  description VARCHAR(240),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  is_billable BOOLEAN NOT NULL DEFAULT TRUE,
  hourly_rate_paise_snapshot BIGINT NOT NULL DEFAULT 0 CHECK (hourly_rate_paise_snapshot >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ended_at > started_at)
);

-- Composite and trigram search indexes for owner-scoped list queries.
CREATE INDEX idx_leads_owner_status_created ON leads (owner_id, status, created_at DESC);
CREATE INDEX idx_leads_search_trgm ON leads USING GIN ((name || ' ' || email || ' ' || company) gin_trgm_ops);
CREATE INDEX idx_deals_owner_stage_order ON deals (owner_id, stage, board_order);
CREATE INDEX idx_stage_transitions_owner_deal ON stage_transitions (owner_id, deal_id, changed_at DESC);
CREATE INDEX idx_contacts_owner_fav_name ON contacts (owner_id, favorite DESC, name ASC);
CREATE INDEX idx_contacts_search_trgm ON contacts USING GIN ((name || ' ' || email || ' ' || COALESCE(company, '')) gin_trgm_ops);
CREATE INDEX idx_notes_owner_pinned ON notes (owner_id, pinned DESC, created_at DESC);
CREATE INDEX idx_tasks_owner_status_due ON tasks (owner_id, status, due_date);
