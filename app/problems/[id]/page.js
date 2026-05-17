'use client'
import { useState, use, useEffect, useRef } from 'react'
import dynamic from 'next/dynamic'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false })

const problemsData = {
  1: {
    title: 'Two Sum',
    difficulty: 'Easy',
    company: 'TCS',
    description: 'Given an array of integers nums and an integer target, return the indices of the two numbers that add up to target.',
    examples: [
      { input: 'nums = [2,7,11,15], target = 9', output: '[0, 1]' },
      { input: 'nums = [3,2,4], target = 6', output: '[1, 2]' },
    ],
    starterCode: `def two_sum(nums, target):
    # Write your solution here
    pass

print(two_sum([2,7,11,15], 9))`,
  },
  2: {
    title: 'Reverse a String',
    difficulty: 'Easy',
    company: 'Infosys',
    description: 'Write a function that reverses a string and returns it.',
    examples: [
      { input: 's = "hello"', output: '"olleh"' },
    ],
    starterCode: `def reverse_string(s):
    # Write your solution here
    pass

print(reverse_string("hello"))`,
  },
  3: {
    title: 'Find Maximum Number',
    difficulty: 'Easy',
    company: 'Wipro',
    description: 'Given a list of numbers, return the maximum number in the list.',
    examples: [
      { input: 'nums = [3,1,4,1,5,9]', output: '9' },
    ],
    starterCode: `def find_max(nums):
    # Write your solution here
    pass

print(find_max([3,1,4,1,5,9]))`,
  },
  4: {
    title: 'Check Palindrome',
    difficulty: 'Medium',
    company: 'Accenture',
    description: 'Write a function that returns True if a string is a palindrome, False otherwise.',
    examples: [
      { input: 's = "racecar"', output: 'True' },
    ],
    starterCode: `def is_palindrome(s):
    # Write your solution here
    pass

print(is_palindrome("racecar"))
print(is_palindrome("hello"))`,
  },
  5: {
    title: 'FizzBuzz',
    difficulty: 'Easy',
    company: 'Google',
    description: 'Print numbers 1 to n. For multiples of 3 print Fizz, for multiples of 5 print Buzz, for both print FizzBuzz.',
    examples: [
      { input: 'n = 15', output: '1 2 Fizz 4 Buzz...' },
    ],
    starterCode: `def fizzbuzz(n):
    for i in range(1, n+1):
        if i % 15 == 0:
            print("FizzBuzz")
        elif i % 3 == 0:
            print("Fizz")
        elif i % 5 == 0:
            print("Buzz")
        else:
            print(i)

fizzbuzz(15)`,
  },
}

export default function ProblemPage({ params }) {
  const { id } = use(params)
  const problem = problemsData[id]
  const [code, setCode] = useState(problem?.starterCode || '')
  const [output, setOutput] = useState(null)
  const [running, setRunning] = useState(false)
  const [pyodideReady, setPyodideReady] = useState(false)
  const [activeTab, setActiveTab] = useState('problem')
  const pyodideRef = useRef(null)

  useEffect(() => {
    const loadPyodide = async () => {
      if (window.loadPyodide) {
        try {
          const py = await window.loadPyodide({
            indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.25.0/full/'
          })
          pyodideRef.current = py
          setPyodideReady(true)
        } catch (e) {
          console.error('Pyodide load error:', e)
        }
      }
    }

    const script = document.createElement('script')
    script.src = 'https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js'
    script.onload = loadPyodide
    document.head.appendChild(script)
  }, [])

  if (!problem) return <div style={{color:'white', padding:'40px'}}>Problem not found</div>

  const runCode = async () => {
    if (!pyodideRef.current) {
      setOutput({ raw: 'Python is still loading... wait a moment and try again.', success: false })
      return
    }
    setRunning(true)
    setOutput(null)
    try {
      const py = pyodideRef.current
      let printOutput = []
      py.globals.set('print', (...args) => {
        printOutput.push(args.join(' '))
      })
      await py.runPythonAsync(code)
      if (printOutput.length > 0) {
        setOutput({ raw: printOutput.join('\n'), success: true })
      } else {
        setOutput({ raw: 'Code ran but no output. Add a print() statement.', success: false })
      }
    } catch (e) {
      setOutput({ raw: e.message, success: false })
    }
    setRunning(false)
  }

  const diffColor = problem.difficulty === 'Easy' ? '#10b981' : '#f59e0b'
  const diffBg = problem.difficulty === 'Easy' ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)'

  return (
    <div style={{height:'100vh', display:'flex', flexDirection:'column', background:'#0f172a', overflow:'hidden'}}>
      <div style={{background:'#1e293b', borderBottom:'1px solid #334155', padding:'0 20px', height:'48px', display:'flex', alignItems:'center', gap:'16px', flexShrink:0}}>
        <a href="/problems" style={{color:'#6366f1', fontWeight:'700', fontSize:'16px', textDecoration:'none'}}>CodeLab</a>
        <span style={{color:'#334155'}}>›</span>
        <span style={{color:'#94a3b8', fontSize:'14px'}}>{problem.title}</span>
        <div style={{flex:1}}></div>
        <span style={{fontSize:'12px', fontWeight:'500', padding:'3px 10px', borderRadius:'20px', background:diffBg, color:diffColor, border:`1px solid ${diffColor}33`}}>{problem.difficulty}</span>
        <span style={{fontSize:'12px', color:'#64748b'}}>{problem.company}</span>
      </div>

      <div style={{display:'flex', flex:1, overflow:'hidden'}}>
        <div style={{width:'380px', background:'#1e293b', borderRight:'1px solid #334155', display:'flex', flexDirection:'column', flexShrink:0}}>
          <div style={{display:'flex', borderBottom:'1px solid #334155'}}>
            {['problem','examples'].map(t => (
              <button key={t} onClick={() => setActiveTab(t)} style={{padding:'12px 18px', fontSize:'13px', fontWeight:'500', background:'none', border:'none', cursor:'pointer', borderBottom: activeTab===t ? '2px solid #6366f1' : '2px solid transparent', color: activeTab===t ? '#6366f1' : '#64748b', textTransform:'capitalize'}}>
                {t}
              </button>
            ))}
          </div>
          <div style={{padding:'20px', overflowY:'auto', flex:1}}>
            {activeTab === 'problem' && (
              <>
                <h2 style={{fontSize:'18px', fontWeight:'600', color:'#e2e8f0', marginBottom:'12px'}}>{problem.title}</h2>
                <p style={{color:'#94a3b8', lineHeight:'1.7', fontSize:'14px'}}>{problem.description}</p>
              </>
            )}
            {activeTab === 'examples' && problem.examples.map((ex, i) => (
              <div key={i} style={{background:'#0f172a', borderRadius:'8px', padding:'14px', marginBottom:'10px', border:'1px solid #334155'}}>
                <div style={{fontSize:'12px', color:'#64748b', marginBottom:'4px'}}>Input</div>
                <code style={{color:'#a5d6ff', fontSize:'13px', fontFamily:'monospace'}}>{ex.input}</code>
                <div style={{fontSize:'12px', color:'#64748b', margin:'8px 0 4px'}}>Output</div>
                <code style={{color:'#10b981', fontSize:'13px', fontFamily:'monospace'}}>{ex.output}</code>
              </div>
            ))}
          </div>
        </div>

        <div style={{flex:1, display:'flex', flexDirection:'column', overflow:'hidden'}}>
          <div style={{background:'#1e293b', borderBottom:'1px solid #334155', padding:'8px 16px', display:'flex', alignItems:'center', gap:'10px'}}>
            <div style={{background:'#0f172a', border:'1px solid #334155', borderRadius:'6px', padding:'4px 12px', fontSize:'12px', color:'#94a3b8'}}>Python 3</div>
            <div style={{fontSize:'12px', color: pyodideReady ? '#10b981' : '#f59e0b'}}>
              {pyodideReady ? '● Python ready' : '● Loading Python...'}
            </div>
            <div style={{flex:1}}></div>
            <button onClick={runCode} disabled={running || !pyodideReady} style={{background:'rgba(16,185,129,0.12)', border:'1px solid rgba(16,185,129,0.25)', color:'#10b981', fontSize:'13px', fontWeight:'500', padding:'6px 20px', borderRadius:'6px', cursor:'pointer', opacity: (running || !pyodideReady) ? 0.6 : 1}}>
              {running ? '⏳ Running...' : '▶ Run Code'}
            </button>
            <button style={{background:'#6366f1', border:'none', color:'white', fontSize:'13px', fontWeight:'500', padding:'6px 20px', borderRadius:'6px', cursor:'pointer'}}>
              Submit
            </button>
          </div>

          <div style={{flex:1, overflow:'hidden'}}>
            <MonacoEditor
              height="100%"
              language="python"
              theme="vs-dark"
              value={code}
              onChange={(val) => setCode(val || '')}
              options={{
                fontSize: 14,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                lineNumbers: 'on',
                padding: { top: 16 },
                fontFamily: 'JetBrains Mono, Fira Code, monospace',
              }}
            />
          </div>

          {output && (
            <div style={{background:'#1e293b', borderTop:'1px solid #334155', padding:'16px', maxHeight:'180px', overflowY:'auto', flexShrink:0}}>
              <div style={{fontSize:'12px', fontWeight:'500', color: output.success ? '#10b981' : '#ef4444', marginBottom:'8px'}}>
                {output.success ? '✓ Output' : '✗ Error'}
              </div>
              <pre style={{fontFamily:'monospace', fontSize:'13px', color:'#e2e8f0', whiteSpace:'pre-wrap'}}>{output.raw}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}