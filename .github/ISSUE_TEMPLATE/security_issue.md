---
name: Security issue (use private reporting)
about: Do not use this template for a vulnerability. Read the note below.
title: "Security: "
labels: ""
---

> **Do not report a vulnerability in a public issue.**
> Use GitHub private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**.
> Include what you found, how to reproduce it, and its impact. Do not post exploit details, credentials, tokens or personal data in a public issue.

If the problem is already public and is a hardening or process gap (for example a missing header, a missing rate limit, or a weak dependency), you may open this issue. Describe the gap in general terms only.

## Problem

<!-- The gap, in general terms. No exploit steps. -->

## Context

- Area (auth, sessions, teams, API validation, headers, dependencies, logging):
- Related issues (for example #25, #27, #30, #31):

## Expected behaviour

<!-- What a secure implementation would do. -->

## Proposed solution

<!-- Optional. -->

## Scope

- In scope:
- Out of scope:

## Acceptance criteria

- [ ] The control is in place and checked in the code.
- [ ] `docs/SECURITY.md` is updated to match.
- [ ] A test covers the rule where it can be tested in pure logic.

## Testing requirements

- [ ] The checks in docs/TESTING.md pass, and the PR says what was verified on a local production build.

## Dependencies

<!-- Other issues or PRs. -->
