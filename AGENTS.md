# Talk-IT – project rules

## What Talk-IT is
- A personal app that teaches Italian to a German speaker. Formerly
  "Babbler": the folder, the GitHub repository (and its web address)
  and the storage keys ("babbler-…") keep the old name on purpose.
  The pattern leaves room for other languages later (Talk-ES …).
- Short practice sessions: vocabulary, sentences, grammar,
  listening, speaking and spotting mistakes, growing with the
  learner's level.
- No gamification (no points, streaks, badges or rewards), no
  accounts, no login. Showing progress, e.g. a progress bar, is fine.
- Runs on iPhone as a Progressive Web App (installed via Safari
  "Add to Home Screen"); also works in a desktop browser.

## The owner
- Monty reads code but does not write it.
- After every change, explain in plain English: what changed,
  which files, and why.
- If a requirement is unclear, ask before building.

## Tech rules
- Plain HTML, CSS and JavaScript. No frameworks, no build step,
  no new dependencies without asking first.
- Mobile-first: designed for an iPhone screen, works offline.
- Lesson content lives in separate data files (JSON), not in the code.
- Learning progress is stored on the device only. No servers,
  no tracking.
- Keep files small and readable; comment anything non-obvious.

## Content rules
- App interface in German; lessons are Italian <-> German.
- Use correct standard Italian; always give nouns with their
  article (il, la, lo, l', i, le, gli).
- Flag any translation you are not sure about.

## Working rules
- One small feature at a time; make sure it runs before moving on.
- Test each step yourself; once it works, you may commit to Git
  without asking. Push only after Monty says so: pushing to main
  publishes the live app on GitHub Pages.
- Never delete or rename files without asking. Stay inside this folder.
- The machine is an Intel Mac with 8 GB RAM: prefer lightweight
  tools, never install heavy software (Xcode, Docker) without asking.
- Two agents work on this project (Claude Code and Antigravity),
  one at a time. Keep PROGRESS.md up to date: what was done,
  what is next, open questions.