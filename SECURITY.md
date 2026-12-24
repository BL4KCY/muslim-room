# Security

What we protect, how, and what risk remains. No API is unbreakable: this file says
where ours is weaker, so the choices can be discussed.

Regression tests: `tests/test_security.py`, `tests/test_cookie_sessions.py`, and the
permission tests in `tests/test_playlists.py`, `tests/test_trackvote.py` and
`tests/test_beacons.py`.

## Access to data

- The acting user always comes from the verified token, never from an ID in the request.
- Rules live in one place per feature (`permissions.py`) and are checked on every read
  and write, including WebSocket rooms.
- Private playlists and events answer 404 to outsiders, the same as a missing one.
- Only owners manage settings, invites and beacons.

## Threats and protections

| Threat | Protection | Remaining risk |
|---|---|---|
| Password guessing | 5 logins/min per IP; 10 failed tries per 15 min per login name; Argon2 hashes; 8 to 128 characters | Someone can block an account's login for 15 min on purpose. No check against leaked passwords, no second factor. |
| Finding who has an account | Same answer for unknown account and wrong password; generic password reset answer | Registration says when an email or username is taken. |
| Stolen access token | Expires after 30 min; every request checks the session in Redis; logout, "revoke all" and password change end sessions; `HttpOnly` cookies on web, Keychain/Keystore on mobile | Works until it expires or is revoked. Tokens are not bound to a device (DPoP would do it). |
| Stolen refresh token | `HttpOnly` cookie on web, Keychain/Keystore on mobile (only `/auth/mobile/*` and the Google exchange return it in a response); replaced on each use; using an old one ends the session and logs `refresh_token_reuse` | The thief can act until the real user refreshes. |
| Stolen token on a WebSocket | Session checked on connect and every 10 s; closed at token expiry | Up to 10 s of access after a revocation. |
| Fake accounts | Email verification; the client cannot choose the join method; 5 registrations/min per IP | Nothing stops disposable email addresses. |
| Account takeover through Google | OAuth `state` checked; only emails Google marks as verified; if the account never verified its email, its password is removed; the mobile app gets a one-time code (60 s) that only works with its PKCE secret, and only through one fixed app link | Accounts are matched by email, not by Google's user ID. Linking by provider ID is still to do. |
| Flooding | 300 requests/min per user; 60 messages per 10 s per socket; stricter limits on auth routes | No global limit for anonymous traffic, and no protection from a large DDoS: that belongs in a reverse proxy or CDN. `/ws/echo` needs no login. |
| CSRF | `SameSite=Lax` cookies; requests with cookies are refused unless they come from the backend or website address; CORS allow-list | Requests without an `Origin` header are accepted. |
| XSS | Tokens never stored in `localStorage`; React escapes output | A script injected in the web app could still act as the user while the page is open. |
| SQL injection | All queries go through SQLModel parameters | None known. |
| Reading traffic | `Secure` cookies | HTTPS must be provided by the deployment. Plain HTTP is for local development only. |
| Exposed database or Redis | Docker ports bound to `127.0.0.1`; Redis password | Redis evicts keys when memory is full, which can sign users out or forget a used refresh token. |
| Leaked secrets | `.env` is ignored by Git; codes and tokens are stored hashed and never logged | A local database was committed in the past and is still in Git history: the password in it must not be reused. |
| Lost phone | Token in Keychain/Keystore; "revoke all" from another device | An unlocked phone gives access to the app. |

## Action logs

Each line is a JSON object on the server's standard error output, with the time, action,
user, platform, device and app version. HTTP lines add the status, IP and request ID.
When the server runs in a terminal, it shows shorter coloured lines instead.

- **HTTP requests:** all of them (`app/core/action_log.py`).
- **WebSocket:** connect, join, leave, message and disconnect. Message content is not
  logged.
- **Device-only actions** (pause, search, language...): the mobile app queues them, also
  offline, and sends them to `POST /api/v1/logs/actions`.

Limits to know about:

- Platform, device and version come from the client, so they can be faked. The user ID
  cannot: it comes from the token.
- Actions made before any login on a device are not reported unless they call the API.
- Passwords, tokens, codes and query strings are never logged.
- Logs contain user IDs and IP addresses, which are personal data. The deployment must
  store them, limit who can read them and delete them after a fixed time (30 days is a
  reasonable start).

## If a token or account is stolen

1. Call `POST /api/v1/auth/revoke-all`, or change the password.
2. Search the logs for the user ID and for `refresh_token_reuse`.
3. If `SECRET_KEY` may have leaked, replace it: every access token stops working.
