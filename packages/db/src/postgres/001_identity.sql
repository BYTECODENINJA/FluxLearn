CREATE TABLE IF NOT EXISTS identity_users (
                                              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mongo_user_id text NOT NULL UNIQUE,
    email text NOT NULL UNIQUE,
    email_verified_at timestamptz,
    password_hash text,
    first_name text NOT NULL,
    last_name text NOT NULL,
    avatar_url text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
    );

CREATE TABLE IF NOT EXISTS oauth_accounts (
                                              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES identity_users (id) ON DELETE CASCADE,
    provider text NOT NULL,
    provider_account_id text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
    );

CREATE UNIQUE INDEX IF NOT EXISTS oauth_accounts_provider_account
    ON oauth_accounts (provider, provider_account_id);

CREATE TABLE IF NOT EXISTS email_verifications (
                                                   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES identity_users (id) ON DELETE CASCADE,
    token_hash text NOT NULL UNIQUE,
    code_hash text NOT NULL,
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
    );
