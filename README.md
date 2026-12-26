# CodeLab

**See exactly what your code does.** Paste any Python program. Watch it run, read every step in plain English, then find what breaks it and what slows it down.

[![CI](https://github.com/Vedants0812/codelab/actions/workflows/ci.yml/badge.svg)](https://github.com/Vedants0812/codelab/actions/workflows/ci.yml)

**[Try it](https://codelab-six-tau.vercel.app)**. It's free, needs no account, and runs your code in your own browser tab.

![A program that averages marks runs as a ball on a track, crashes on an empty class, and is then compared with a fixed version](.github/demo.webp)

## Why

Students submit code they found or generated, then freeze when an examiner or interviewer asks "why this line?" CodeLab gives six ways to get to know a program before that happens.

| Tool | What it does |
|---|---|
| Watch | Plays the run and shows every variable, list and call as it changes |
| Explain | Says what each step did in plain English |
| Quiz me | Stops partway and asks what happens next |
| Break it | Calls your function with awkward inputs and replays any crash |
| Time it | Counts the work on growing inputs and says how the program scales |
| Compare | Runs a second version on the same inputs and finds the simplest one where they disagree |

## How it works

```
your code ──▶ Web Worker: Python (Pyodide) + tracer.py ──▶ recording of every step
                                                             │
               replay, 3D track, memory view ◀───────────────┤
               explanations                  ◀───────────────┤
               questions and answers         ◀───────────────┘
```

| Part | File |
|---|---|
| Records each line, the call stack and every visible object | `engine/tracer.py` |
| Finds the calls in a program, tries awkward inputs, counts work on growing ones, and compares two versions | `engine/probe.py` |
| Turns a step into a sentence | `engine/explain.ts` |
| Names the growth rate and estimates the wait | `engine/growth.ts`, `engine/speed.ts` |
| Picks what to ask, and writes believable wrong options | `engine/questions.ts` |
| Runs Python in a worker, with a time limit | `engine/runner.ts`, `public/py-worker.mjs` |
| Packs a result into a link | `engine/share.ts` |
| Lays a run out as a track, and draws it with three.js | `engine/track.ts`, `components/world/scene.ts` |

## Decisions worth explaining

**Answers come from the run, not from AI.** A step stores the state *before* its line runs, so the next step in the same call holds the answer. A model could be wrong; the recording is what happened.

**The answers are checked twice.** The tests work out every value and return answer again with a second, separate Python hook that shares no code with the tracer, and compare the two.

**Untrusted code is boxed in.** It runs in a worker whose content policy only allows Python and its libraries to be fetched, so it can't call other sites or this one. A browser test tries, and has to fail. A program stops after 1,000 steps. A single line that hangs can't be interrupted from inside, so the page kills the worker after 8 seconds and starts a new one.

**Recordings stay small.** Each distinct object state is stored once and referenced by number. A loop over an unchanged list stores the list once, not once per step.

**A result is a link, not a database row.** The code and the chosen options are compressed into the part of the address after `#`, which browsers don't send to servers. Opening it runs the code again and re-marks the answers. The same code always gives the same questions, which is what makes this possible. Programs that use `random` get a fixed seed for the same reason. It doesn't prove *who* answered.

**The track is the run, not decoration.** One stretch of track is one step. It climbs when a function is called and drops when one returns. If the program crashes, the track ends there and the ball falls. During the quiz, labels on upcoming calls are hidden, because they can hold the answer.

**Speed is counted, not timed.** Timing in a browser tab is noisy, so Time it counts the steps taken at each input size and fits the growth to that. The wait it quotes for a large input is an estimate, and it says so.

**Hidden loops count too.** `sum(xs)` is one line but reads every item, so counting lines alone would call it O(1). Before measuring, calls to `sum`, `sorted`, `.count`, `in`, slices and similar are rewritten in the syntax tree to add up the items they touch. A test checks that the rewritten program gives the same results.

**Compare finds a counterexample, not a proof.** Both versions get the program's own input, awkward ones, and up to 40 small random ones, always the same set. The shortest input they disagree on comes first, because it's the easiest to work out by hand. Too slow to finish is reported separately from wrong.

**It rests when you do.** The 3D view stops drawing once the ball is still, and lowers its detail by itself on a device that can't keep up.

## Limits

- numpy and pandas work. Other libraries only work if Pyodide has them, and aren't tested here
- Break it, Time it and Compare need a function that the program calls with values such as numbers, text or lists
- Time it doesn't see work done inside numpy or pandas
- Code that calls itself more than 300 deep is stopped. Python's own limit is 1,000
- 1,000 steps, and 60 items shown per list
- One statement per line reads best; a one-line `if x: return y` replays but isn't asked about

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # the tracer, questions and tools, on the same Python the browser uses
npm run gen:hero   # record the examples again after changing one, or the tracer

npx playwright install chromium webkit
npm run build && npm run test:browser   # the whole site, on computer, Android and iPhone screens
```

The browser tests also check every page and tool against the WCAG 2.2 AA rules that can be checked automatically.

## Found a wrong answer?

[Tell me about it](https://github.com/Vedants0812/codelab/issues/new?template=wrong-answer.yml), with the code you ran. Each one becomes a test.

## Licence

[MIT](LICENSE)
