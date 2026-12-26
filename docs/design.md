# CodeLab rebuild: design

Approved 27 Dec 2026.

**Promise.** Don't submit code you can't explain. Paste any Python program, watch it run line by line, and predict what it does next. The real run marks you.

**Who it's for.** Indian CS students who submit code they found or generated, then can't explain it in a viva or interview. Also: recruiters who open the link and have ten seconds.

## Approaches considered
1. **Trace first (chosen).** The replay and the questions come from actually running the code. Works with no account, database or AI key.
2. **AI interviewer first.** Closer to the interview itself, but depends on a rate-limited API and is easy to copy.
3. **Repair the old site.** Quickest, but it stays another practice site.

## Version 1
Revised the same day: made useful to anyone reading code, not only students, and given a realistic look.

- `/` homepage that plays a real run, with a working example of each tool
- `/lab` paste code or open one of 10 examples, run it, then use five tools: Watch, Explain, Quiz me, Break it, Time it
- `/r#...` result page. The code and answers live in the link itself; opening it runs the code again and re-marks the answers

## Rules
- Every correct answer comes from the recorded run, never from a language model.
- While questions are on, no upcoming value is shown: not in memory, output or the labels on the track. The track itself does show where calls start and end.
- Every explanation, crash and growth rate also comes from running the code.
- User code runs in a Web Worker with a step limit, a time limit and a content policy that blocks network access.
- No made-up numbers in the copy.

## Look
A polished steel ball on a precision track in a dark studio, lit by a warm strip that switches on behind it. Same family as BuildKaro (near-black surfaces, glass panels, one accent, Geist), with amber instead of mint. No graphs, cartoon art or sound. Phones get a lighter version without the floor reflection.

## Later, not now
The AI interviewer (server-side key), accounts, AI Lab. No XP or streaks.
