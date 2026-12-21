# 0007 — Rotating refresh tokens

**Status:** accepted

**Context:** a 30-day session is needed on mobile, but a stolen long-lived token must not remain
usable forever.

**Decision:** the access token is a 15-minute JWT. Refresh tokens are random 32-byte values stored
hashed (SHA-256) in `Session` with an expiry; each refresh rotates the token and invalidates the
previous one. Reuse of an old token revokes the session. The web keeps both tokens in httpOnly
cookies; native apps use Keychain and SharedPreferences.

**Consequences:** one extra request per 15 minutes; a client that races two refreshes must handle
the loser's 401 by retrying with the new token.
