---
name: Bug report
about: Something works differently from how it should
title: "Bug: "
labels: bug
---

## Problem

<!-- What is wrong? One or two sentences. -->

## Context

- Where it happens (page or route, for example `/today` or `POST /api/tasks`):
- Account type: email/password or Google
- Browser or client, and whether it happens in production, local development or both:
- Steps to reproduce:
  1.
  2.

## Expected behaviour

<!-- What should happen instead? -->

## Actual behaviour

<!-- Include the error message or response shape, without tokens, passwords or personal data. -->

## Proposed solution

<!-- Optional. -->

## Scope

- In scope:
- Out of scope:

## Acceptance criteria

- [ ] The steps above no longer reproduce the problem.
- [ ] A test covers the rule, where the rule is pure logic.

## Testing requirements

- [ ] `npx tsc --noEmit`, `npm test`, `npx eslint src tests`, `npm run build` (see docs/TESTING.md)

## Dependencies

<!-- Other issues or PRs this depends on, for example #n. -->
