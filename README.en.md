# TutorCentre Hub （補好管家） v1.0.0

A tutoring-centre platform as a pure front-end, zero-dependency, local-first PWA:
classes, attendance, fee records (record-only, no payment collection), parent
reports, trial follow-up, tutor/room clash checks, CSV/print reports.

**Student data stays on the device — no uploads, no telemetry, and because it
involves children, never any ads.**

- Simple / Advanced dual mode; Traditional Chinese (HK) / Simplified / English
- SEN-friendly accessibility: large text, high contrast, reduced motion,
  low-stimulation mode, read-aloud, keyboard focus
- Roles (admin / front desk / tutor) + PIN lock; exports exclude PIN and keys
- Optional AI: up to 5 bring-your-own agents, local/free first
  (Ollama / LM Studio / Jan / GPT4All / llama.cpp), keys on-device only,
  anonymised-totals preview before sending; everything works without a key
- First load needs network; offline afterwards. Export backups regularly.

Dev: `node tests/test_core.js`, `node scripts/check.js`. See docs/. MIT License.
