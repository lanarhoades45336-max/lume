# 00 — Brand

## Name

**Lume.** Four letters, soft consonants, the same word for *light* in Portuguese and Italian.
It reads as a noun (the light you kept) and as a verb (to lume something). Short enough for a
handle, a wordmark, and a tab title.

## Tagline

> Every frame, a little light.

Portuguese: *A luz que você fez.*

## Positioning

Lume is **the calm public feed**: a chronological place to publish a photograph or a short film
without performing for a ranking system.

- Not a social graph product. Following exists, but the feed is chronological, not ranked.
- Not ephemeral. Posts persist until the author deletes them.
- Not a photo editor. The frame arrives finished; Lume presents it well.

## Anti-positioning

| Product | Why Lume is not it |
|---|---|
| Instagram | Discovery is chronological; no engagement-weighted ranking, no Reels feed |
| BeReal | No time pressure, no daily prompt, no dual camera |
| VSCO | Lume is a network, not only a tool |
| Twitter/X | Media-first: a post is a frame, text is the caption |

## Voice

Short sentences. First person. No exclamation marks. Success states are one word: **Published.**
Errors say what happened and what to do next, never blame the person.

UI copy rules:

1. Say the next action, not the system state: "Choose a photo or video", not "File input".
2. Numbers are never spelled out above nine: "3 comments", not "three comments".
3. Never use "Oops", "Uh oh", "Whoops". A failure is information.

## Naming system

| Concept | Name | Notes |
|---|---|---|
| A published item | **post** | One caption + up to four media assets |
| A single image or video | **frame** | Used in upload and processing copy |
| A group of posts by one author | **collection** | Profile tab label |
| The stream | **feed** | Always "the feed", never "timeline" |
| Processing | **developing** | "Developing your film…" while HLS runs |

## Marks

- Wordmark: geometric sans, weight 500, tracking `-0.04em`; the `u` is replaced by a 60° iris.
- Monogram: the iris alone, `ember → halo` gradient over `ink-950`, used for app icons.
- Loading: the iris opening in six stages (diaphragm), used for skeletons and pull-to-refresh.

Assets live in `packages/design-tokens/assets/` (`wordmark.svg`, `monogram.svg`, `favicon.svg`).
