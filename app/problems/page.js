import Link from 'next/link'

const problems = [
  { id: 1, title: 'Two Sum', difficulty: 'Easy', tags: ['arrays', 'hash-map'], company: 'TCS' },
  { id: 2, title: 'Reverse a String', difficulty: 'Easy', tags: ['strings'], company: 'Infosys' },
  { id: 3, title: 'Find Maximum Number', difficulty: 'Easy', tags: ['arrays'], company: 'Wipro' },
  { id: 4, title: 'Check Palindrome', difficulty: 'Medium', tags: ['strings'], company: 'Accenture' },
  { id: 5, title: 'FizzBuzz', difficulty: 'Easy', tags: ['logic'], company: 'Google' },
]

export default function ProblemsPage() {
  return (
    <div style={{minHeight:'100vh', background:'#0f172a', padding:'40px 20px'}}>
      <div style={{maxWidth:'800px', margin:'0 auto'}}>
        <div style={{marginBottom:'32px'}}>
          <h1 style={{fontSize:'28px', fontWeight:'700', color:'#e2e8f0'}}>Problems</h1>
          <p style={{color:'#64748b', marginTop:'6px'}}>Solve real interview problems from top companies</p>
        </div>
        <div style={{display:'flex', flexDirection:'column', gap:'12px'}}>
          {problems.map(p => (
            <Link key={p.id} href={`/problems/${p.id}`} style={{textDecoration:'none'}}>
              <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'10px', padding:'18px 24px', display:'flex', alignItems:'center', gap:'16px', cursor:'pointer'}}>
                <span style={{color:'#64748b', fontSize:'14px', width:'24px'}}>#{p.id}</span>
                <span style={{color:'#e2e8f0', fontWeight:'500', flex:1}}>{p.title}</span>
                <span style={{fontSize:'12px', color:'#94a3b8'}}>{p.company}</span>
                <span style={{
                  fontSize:'12px', fontWeight:'500', padding:'3px 10px', borderRadius:'20px',
                  background: p.difficulty === 'Easy' ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                  color: p.difficulty === 'Easy' ? '#10b981' : '#f59e0b',
                  border: `1px solid ${p.difficulty === 'Easy' ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`
                }}>{p.difficulty}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}