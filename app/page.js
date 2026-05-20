import Link from 'next/link'

export default function Home() {
  return (
    <div style={{minHeight:'100vh', background:'#080C14', display:'flex', flexDirection:'column', fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'}}>

      <nav style={{padding:'0 48px', height:'64px', display:'flex', alignItems:'center', borderBottom:'1px solid rgba(255,255,255,0.06)'}}>
        <span style={{fontWeight:'800', fontSize:'18px', letterSpacing:'-0.5px'}}>
          <span style={{color:'#fff'}}>code</span><span style={{color:'#6366f1'}}>lab</span>
        </span>
        <div style={{flex:1}}></div>
        <Link href="/auth" style={{color:'#6b7280', fontSize:'14px', textDecoration:'none', marginRight:'32px', fontWeight:'400'}}>Sign in</Link>
        <Link href="/auth" style={{background:'#6366f1', color:'white', padding:'9px 22px', borderRadius:'7px', fontSize:'14px', fontWeight:'500', textDecoration:'none'}}>
          Get started
        </Link>
      </nav>

      <div style={{flex:1, display:'flex', flexDirection:'column', alignItems:'center', padding:'100px 24px 80px', textAlign:'center'}}>

        <div style={{display:'inline-flex', alignItems:'center', gap:'6px', background:'rgba(99,102,241,0.08)', border:'1px solid rgba(99,102,241,0.15)', borderRadius:'100px', padding:'5px 14px', marginBottom:'36px'}}>
          <span style={{width:'6px', height:'6px', background:'#6366f1', borderRadius:'50%', display:'inline-block'}}></span>
          <span style={{fontSize:'12px', color:'#8b92a5', fontWeight:'500'}}>For Indian CS graduates</span>
        </div>

        <h1 style={{fontSize:'clamp(36px, 6vw, 68px)', fontWeight:'700', color:'#f1f5f9', lineHeight:'1.08', marginBottom:'24px', maxWidth:'780px', letterSpacing:'-2px'}}>
          Stop memorising theory.<br/>
          <span style={{color:'#6366f1'}}>Start writing real code.</span>
        </h1>

        <p style={{fontSize:'17px', color:'#6b7280', maxWidth:'460px', lineHeight:'1.75', marginBottom:'44px', fontWeight:'400'}}>
          Most CS grads fail basic coding interviews. CodeLab gives you the IDE, the problems, and an AI mentor — all free.
        </p>

        <div style={{display:'flex', gap:'10px', marginBottom:'80px'}}>
          <Link href="/auth" style={{background:'#6366f1', color:'white', padding:'13px 28px', borderRadius:'9px', fontSize:'15px', fontWeight:'500', textDecoration:'none', boxShadow:'0 0 0 1px #6366f1, 0 8px 32px rgba(99,102,241,0.3)'}}>
            Start for free
          </Link>
          <Link href="/problems" style={{background:'rgba(255,255,255,0.04)', color:'#9ca3af', padding:'13px 28px', borderRadius:'9px', fontSize:'15px', fontWeight:'500', textDecoration:'none', border:'1px solid rgba(255,255,255,0.08)'}}>
            Browse problems
          </Link>
        </div>

        <div style={{display:'flex', gap:'0', marginBottom:'80px', border:'1px solid rgba(255,255,255,0.06)', borderRadius:'12px', overflow:'hidden', background:'rgba(255,255,255,0.02)'}}>
          {[
            { num: '86.5%', label: 'grads lack job-ready skills' },
            { num: '200+', label: 'real interview problems' },
            { num: 'AI', label: 'mentor on every problem' },
            { num: '₹0', label: 'free forever' },
          ].map((s, i) => (
            <div key={s.label} style={{padding:'24px 36px', textAlign:'center', borderRight: i < 3 ? '1px solid rgba(255,255,255,0.06)' : 'none'}}>
              <div style={{fontSize:'24px', fontWeight:'700', color:'#f1f5f9', letterSpacing:'-0.5px'}}>{s.num}</div>
              <div style={{fontSize:'12px', color:'#4b5563', marginTop:'4px'}}>{s.label}</div>
            </div>
          ))}
        </div>

        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', gap:'1px', maxWidth:'860px', width:'100%', background:'rgba(255,255,255,0.06)', borderRadius:'14px', overflow:'hidden', border:'1px solid rgba(255,255,255,0.06)'}}>
          {[
            { icon:'⌨️', title:'In-browser IDE', desc:'Write and run Python instantly. Zero setup, zero install.' },
            { icon:'🤖', title:'AI mentor', desc:'Stuck? Get a Socratic hint. Never the answer — always a nudge.' },
            { icon:'🏢', title:'Company problems', desc:'Problems from TCS, Infosys, Google. Know what to expect.' },
            { icon:'📈', title:'Track your growth', desc:'XP, streaks, and a placement readiness score.' },
          ].map(f => (
            <div key={f.title} style={{background:'#0d1117', padding:'28px 24px'}}>
              <div style={{fontSize:'22px', marginBottom:'12px'}}>{f.icon}</div>
              <div style={{fontSize:'14px', fontWeight:'600', color:'#e2e8f0', marginBottom:'6px'}}>{f.title}</div>
              <div style={{fontSize:'13px', color:'#4b5563', lineHeight:'1.65'}}>{f.desc}</div>
            </div>
          ))}
        </div>

      </div>

      <div style={{borderTop:'1px solid rgba(255,255,255,0.05)', padding:'20px 48px', display:'flex', alignItems:'center', justifyContent:'space-between'}}>
        <span style={{color:'#1f2937', fontSize:'13px', fontWeight:'800'}}>codelab</span>
        <span style={{color:'#374151', fontSize:'12px'}}>Built for Indian developers · 2025</span>
      </div>

    </div>
  )
}