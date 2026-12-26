import Link from 'next/link';
import type { ReactNode } from 'react';
import { Mark, REPO, REPORT } from '@/components/Chrome';
import { CodeLines } from '@/components/CodeLines';
import { ExampleCard } from '@/components/ExampleCard';
import { Hero } from '@/components/Hero';
import { MiniQuiz } from '@/components/MiniQuiz';
import { Rich } from '@/components/Rich';
import { Gave } from '@/components/Tools';
import { EXAMPLES } from '@/engine/examples';
import { explain, plainError } from '@/engine/explain';
import { colorVars, tokenize } from '@/engine/highlight';
import { makeQuestions } from '@/engine/questions';
import buggy from '@/engine/recorded/average-bug.json';
import fibonacci from '@/engine/recorded/fibonacci.json';
import probes from '@/engine/recorded/probes.json';
import remembers from '@/engine/recorded/default-argument.json';
import shared from '@/engine/recorded/shared-list.json';
import type { Probes } from '@/engine/recorded';
import { speedOf } from '@/engine/speed';
import type { Trace } from '@/engine/types';

const code = (slug: string) => EXAMPLES.find(e => e.slug === slug)!.code;

/** Everything shown on this page is read from real recorded runs, not typed in. */
function load(slug: string, recorded: unknown) {
  const trace = recorded as Trace, source = code(slug), colors = colorVars(trace);
  return { trace, source, colors, lines: tokenize(source, colors) };
}

export default function Home() {
  const story = load('shared-list', shared), quiz = load('default-argument', remembers), bug = load('average-bug', buggy);
  const data = probes as unknown as Probes;
  const broken = data['average-bug'].break, slow = data['bubble-sort'].grow, quick = data['binary-search'].grow;
  const rivals = data['binary-search'].compare, search = EXAMPLES.find(e => e.slug === 'binary-search')!;
  if (!broken.ok || !slow.ok || !quick.ok || !rivals?.ok) throw new Error('The recorded examples are out of date. Run npm run gen:hero.');
  const crash = broken.tries.find(a => a.error)!;
  const bubbleSpeed = speedOf(slow.points, slow.unit), searchSpeed = speedOf(quick.points, quick.unit);
  const question = makeQuestions(quiz.trace, quiz.source)[0];

  return (
    <main id="main" className="home">
      <Hero trace={fibonacci as unknown as Trace} source={code('fibonacci')} slug="fibonacci" />

      <div id="tools">
        <Feature title="Every step, in plain English" text="No jargon. Each line says what it did and which values changed, so you can follow code you didn’t write.">
          <ol className="walk">
            {story.trace.steps.slice(1).map((s, i) => (
              <li key={i}>
                <code>{story.lines[story.trace.steps[i].line - 1].map((k, j) => <span key={j} className={k.cls} style={k.color ? { color: k.color } : undefined}>{k.text}</span>)}</code>
                <p><Rich text={explain(story.trace, i + 1)} colors={story.colors} /></p>
              </li>
            ))}
          </ol>
        </Feature>

        <Feature title="Then it questions you" text="It stops partway and asks what happens next. If you can answer, you’re ready for the viva. If you can’t, you’ve found what to study.">
          <CodeLines lines={quiz.lines} />
          <MiniQuiz q={question} colors={[...quiz.colors]} />
        </Feature>

        <Feature title="It tries to break your code" text="Empty lists, negative numbers, repeated items, emoji. You see which inputs crash it and can replay the crash step by step.">
          <CodeLines lines={bug.lines.slice(0, bug.source.split('\n').findIndex(l => !l.trim()))} now={crash.error!.line} error />
          <ul className="tries">
            <li data-bad="true"><h3>{crash.what}</h3><code className="call">{crash.call}</code><p><strong>{crash.error!.type} on line {crash.error!.line}.</strong> {plainError(crash.error!.type)}</p></li>
            {broken.tries.filter(a => !a.error).slice(0, 2).map(a => <li key={a.call} data-bad="false"><h3>{a.what}</h3><code className="call">{a.call}</code><p>Gives <code>{a.result}</code></p></li>)}
          </ul>
        </Feature>

        <Feature title="It finds where two versions disagree" text="Paste a friend’s answer, an AI’s answer or your own rewrite. Both run on the same inputs, and you get the simplest one that tells them apart.">
          <div className="versus">
            {[['Yours', search.code], ['The other', search.against!.code]].map(([name, text]) => (
              <div key={name}><h3>{name}</h3><code>{text.split('\n').find(l => l.includes('while'))!.trim()}</code></div>
            ))}
          </div>
          <ul className="tries">
            {rivals.diffs.slice(0, 2).map(d => <li key={d.mine.call} data-bad="true"><h3><code>{d.mine.call}</code></h3><p>Yours <Gave a={d.mine} />. The other <Gave a={d.theirs} />.</p></li>)}
          </ul>
        </Feature>

        <Feature title="It tells you if your code is slow" text="It runs your function on bigger and bigger inputs, counts the work, and gives you the answer an interviewer is after.">
          <div className="versus">
            <Speed name="Bubble sort" {...bubbleSpeed} />
            <Speed name="Binary search" {...searchSpeed} />
          </div>
        </Feature>
      </div>

      <section className="examples" id="examples">
        <h2>Open one and try it</h2>
        <p className="lede">Twelve short programs that catch people out. The pictures are the real runs.</p>
        <ul>{EXAMPLES.map(e => <li key={e.slug}><Link href={`/lab#${e.slug}`} prefetch={false}><ExampleCard slug={e.slug} title={e.title} trap={e.trap} /></Link></li>)}</ul>
      </section>

      <section className="trust">
        <h2>Why you can trust the answers</h2>
        <div>
          <p>Your code really runs. Python reports each line and what every variable holds, and the explanations, questions and answers are all read from that recording. No AI is guessing.</p>
          <p>It all happens in your browser tab, and your code isn’t uploaded. A program that never ends is stopped.</p>
          <p className="hero-go"><Link className="btn btn-main" href="/lab">Paste your code</Link><a className="btn" href={REPO}>Read the source</a></p>
        </div>
      </section>

      <footer><Mark /><p>Made by Vedant Suryawanshi in Pune.</p><a href={REPORT}>Found a wrong answer? Tell me</a></footer>
    </main>
  );
}

const Feature = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <section className="feature">
    <div className="feature-text"><h2>{title}</h2><p>{text}</p></div>
    <div className="panel feature-demo">{children}</div>
  </section>
);

function Speed({ name, growth, big, wait, say }: { name: string } & ReturnType<typeof speedOf>) {
  return (
    <div>
      <h3>{name}</h3>
      <p className="speed-big">{growth.name}</p>
      <p>With {big.toLocaleString('en-IN')} items it would take {wait}.</p>
      <p className="speed-why"><strong>{growth.big}.</strong> {say}</p>
    </div>
  );
}
