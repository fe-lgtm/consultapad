# Security Spec — Padrón Nacional Frente Estudiantil

## 1. Data Invariants
1. **No Public Enumeration**: Neither `/padron` nor `/votoPolitico` may ever allow public `list` queries. Only authenticated and verified Secretaría General administrators (`isAdmin()`) can list or query collections.
2. **Exact-Key Lookup Only**: Public users can only perform single-document `get` on `/padron/{rutKey}` (valid normalized Chilean RUT format `^[0-9]{6,9}[0-9K]$`) and `/votoPolitico/{nameKey}` (valid uppercase ASCII token `^[A-Z0-9_]+$`).
3. **Private Submission Queues**: `/correctionRequests` and `/voteChangeRequests` allow unauthenticated `create` only with strict schema validation, forced initial statuses (`pendiente` / `iniciado`), empty admin review fields, and `request.time` timestamps. Reading, listing, updating, or deleting submissions is restricted strictly to `isAdmin()`.
4. **Verified Admin Email Gate**: The bootstrapped Secretaría General account (`fe@frenteampliochile.cl`) MUST verify `request.auth.token.email_verified == true` to block email spoofing attacks.
5. **Strict Key & Size Bounds**: Every string field enforces explicit `.size()` limits and every document write enforces `hasAll` + `hasOnly` on `create` and `isValid*()` + `affectedKeys().hasOnly(...)` on `update`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Blanket Padrón Scrape**: Unauthenticated or non-admin `list` on `/padron`.
2. **Blanket Vote Registry Scrape**: Unauthenticated or non-admin `list` on `/votoPolitico`.
3. **Invalid RUT Path Poisoning**: Public `get` on `/padron/../../etc/passwd` or 1.5KB ID string.
4. **Non-Admin Padrón Tampering**: Public `update` or `delete` on `/padron/19876543K`.
5. **Self-Approved Correction Request**: Public `create` on `/correctionRequests/{id}` with `"status": "aprobada"`.
6. **Shadow Field Injection on Correction**: Public `create` on `/correctionRequests/{id}` including `"isAdmin": true`.
7. **Forged Creation Timestamp**: Public `create` on `/correctionRequests/{id}` with client-supplied past timestamp instead of `request.time`.
8. **Cross-User PII Leak**: Public or non-admin `get` or `list` on `/correctionRequests` or `/voteChangeRequests`.
9. **Vote Change Status Escalation**: Public `create` on `/voteChangeRequests/{id}` with `"status": "confirmado"` or non-empty `"reviewedBy"`.
10. **Oversized Denial-of-Wallet String**: Public `create` on `/correctionRequests/{id}` with 10,000-character `"comentario"`.
11. **Unverified Admin Email Spoof**: Signed-in user with `email: "fe@frenteampliochile.cl"` and `email_verified: false` attempting `list` on `/padron`.
12. **Self-Assigned Admin Escalation**: Non-admin signed-in user attempting `create` on `/admins/{ownUid}`.
