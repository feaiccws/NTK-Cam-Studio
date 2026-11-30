# NTK Cam Studio — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Single-Tenant Ownership**: Every document under `/users/{userId}` (workspace root, preferences, scene presets, slide decks, and slides) belongs strictly to `userId`. No authenticated user may read, list, create, update, or delete another user's data.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Master Gate Parent Integrity**:
   - Creating or updating `/users/{userId}/preferences/{prefId}`, `/users/{userId}/scenes/{sceneId}`, or `/users/{userId}/decks/{deckId}` requires `/users/{userId}` to exist with `ownerId == request.auth.uid`.
   - Creating or updating `/users/{userId}/decks/{deckId}/slides/{slideId}` requires `/users/{userId}/decks/{deckId}` to exist with `ownerId == request.auth.uid`, and `incoming().deckId == deckId`.
4. **Immutable Ownership & Creation Timestamps**: `ownerId`, `deckId` (on slides), and `createdAt` can never change after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Bounded Payload Volumes (Denial-of-Wallet Prevention)**:
   - Every document ID matches `^[a-zA-Z0-9_\-]+$` and is `<= 128` chars.
   - Every string and list has explicit `.size()` upper bounds (e.g., `teleprompterScript <= 20000`, `textOverlays.size() <= 12`, `SlideDoc.dataUrl <= 450000`, `SlideDoc.notes <= 4000`).
6. **Zero Shadow Fields**: All creates validate exact `hasAll(...) && hasOnly(...)` keysets; all updates use explicit action-based `affectedKeys().hasOnly(...)` allowlists wrapped by `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-Tenant Read/Write**: Authenticated user `uid-B` attempts `get`/`set` on `/users/uid-A/preferences/studio`.
2. **Unverified Email Write**: Authenticated user `uid-A` with `email_verified: false` attempts to create `/users/uid-A`.
3. **Owner Spoofing on Create**: `uid-A` creates `/users/uid-A/scenes/scene-1` with `{ ownerId: "uid-B", ... }`.
4. **Shadow / Ghost Field Injection**: `uid-A` writes `/users/uid-A` with an extra `{ isAdmin: true }` field.
5. **Orphaned Subcollection Write (Master Gate Bypass)**: `uid-A` creates `/users/uid-A/decks/deck-1/slides/slide-1` when `/users/uid-A/decks/deck-1` does not exist.
6. **Cross-Deck Slide Hijack**: `uid-A` creates `/users/uid-A/decks/deck-1/slides/slide-1` with `{ deckId: "deck-2", ... }`.
7. **Immutable Field Tampering**: `uid-A` updates `/users/uid-A/decks/deck-1` modifying `createdAt` or `ownerId`.
8. **Client-Spoofed Timestamp**: `uid-A` creates `/users/uid-A/scenes/scene-1` with a client-supplied `updatedAt` != `request.time`.
9. **ID Poisoning**: `uid-A` creates `/users/uid-A/scenes/../../evil$id` or a 200-char scene ID.
10. **Denial-of-Wallet Oversized Payload**: `uid-A` creates a `SlideDoc` with `dataUrl` > 450,000 chars or `textOverlays` array with 25 items (> 12 limit).
11. **Value Poisoning on Update**: `uid-A` updates `preferences/studio` changing `themePreference` to `"hacker-mode"` or `slidePadding` to `9999`.
12. **Blanket List Query Scraping**: `uid-B` attempts to `list` `/users/uid-A/scenes` or `/users/uid-A/decks`.
