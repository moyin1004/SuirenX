-- Generic config-sync protocol v2 storage. A space is an opaque tenant; the
-- server never learns which application owns it.
CREATE TABLE config_spaces (
    id TEXT PRIMARY KEY,
    created_at DATETIME NOT NULL
);

CREATE TABLE config_space_heads (
    space_id TEXT PRIMARY KEY,
    revision TEXT NOT NULL,
    FOREIGN KEY (space_id) REFERENCES config_spaces(id) ON DELETE CASCADE
);

CREATE TABLE config_revisions (
    space_id TEXT NOT NULL,
    revision TEXT NOT NULL,
    tree_json TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (space_id, revision),
    FOREIGN KEY (space_id) REFERENCES config_spaces(id) ON DELETE CASCADE
);

CREATE TABLE config_blobs (
    hash TEXT PRIMARY KEY,
    size INTEGER NOT NULL,
    data BLOB NOT NULL,
    created_at DATETIME NOT NULL
);

CREATE TABLE config_devices (
    id TEXT PRIMARY KEY,
    space_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    scopes TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    revoked_at DATETIME,
    FOREIGN KEY (space_id) REFERENCES config_spaces(id) ON DELETE CASCADE
);

CREATE INDEX idx_config_devices_space_id ON config_devices(space_id);

CREATE TABLE config_pairing_codes (
    code_hash TEXT PRIMARY KEY,
    space_id TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (space_id) REFERENCES config_spaces(id) ON DELETE CASCADE
);

CREATE INDEX idx_config_pairing_codes_space_id ON config_pairing_codes(space_id);
