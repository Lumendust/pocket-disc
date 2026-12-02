# Requirements: disc, TOC and .pdisc file

## Introduction

A disc is a table of contents (TOC) over immutable audio sources, with a fixed capacity. Users fill it, edit it, and save it as one file.

## Requirements

### 1. Capacity
**User story:** As a user, I want a disc with a fixed length, so that choosing what goes on it matters.

1. The default capacity is 80 minutes.
2. WHEN a track longer than the remaining time is added, the system SHALL refuse it and leave the disc unchanged.
3. The system SHALL show used and remaining time at all times.

### 2. TOC editing
**User story:** As a user, I want to rearrange my disc without damaging the audio.

1. The system SHALL support move, rename, erase, divide and combine.
2. Every edit SHALL change only the TOC. Audio sources SHALL stay unmodified.
3. WHEN a track is divided and the two parts are combined again, the result SHALL equal the original track.
4. Divide points at or outside the track edges SHALL be rejected.
5. Titles SHALL be limited to 40 characters (disc name: 32).
6. Edit functions SHALL be pure: they return a new disc and never mutate the input.

### 3. Disc file
**User story:** As a user, I want to give my disc to someone as one file.

1. The system SHALL save a disc and the audio it references as one `.pdisc` file.
2. Audio no longer referenced by any track SHALL NOT be written.
3. WHEN a file is opened, the system SHALL validate magic, header size, source sizes, track fields and segment references, and reject anything invalid or truncated without crashing.

### 4. Privacy
1. Audio SHALL be processed only in the browser. The app SHALL make no network requests for user audio.
