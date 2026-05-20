'use client'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'

export default function Dashboard() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [submissions, setSubmissions] = useState([])
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }
      setUser(user)
      const { data: profile } = await supabase.from('users').select('*').eq('id', user.id).single()
      setProfile(profile)
      const { data: subs } = await supabase.from('submissions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5)
      setSubmissions(subs || [])
    }
    getUser()
  }, [])

  const logout = async () => {
    await supabase.auth.signOut()
    router.push('/auth')
  }

  if (!profile) return (
    <div style={{minHeight:'100vh', background:'#0f172a', display:'flex', alignItems:'center', justifyContent:'center'}}>
      <div style={{color:'#6366f1', fontSize:'16px'}}>Loading your dashboard...</div>
    </div>
  )

  const level = Math.floor(profile.xp / 100) + 1
  const xpProgress = profile.xp % 100

  return (
    <div style={{minHeight:'100vh', background:'#0f172a', padding:'0'}}>
      
      {/* Navbar */}
      <div style={{background:'#1e293b', borderBottom:'1px solid #334155', padding:'0 32px', height:'56px', display:'flex', alignItems:'center', gap:'16px'}}>
        <span style={{color:'#6366f1', fontWeight:'700', fontSize:'18px'}}>CodeLab</span>
        <div style={{flex:1}}></div>
        <span style={{color:'#94a3b8', fontSize:'14px'}}>Hey, {profile.name} 👋</span>
        <a href="/problems" style={{background:'#6366f1', color:'white', padding:'7px 18px', borderRadius:'7px', fontSize:'13px', fontWeight:'500', textDecoration:'none'}}>Practice</a>
        <button onClick={logout} style={{background:'transparent', border:'1px solid #334155', color:'#94a3b8', padding:'7px 18px', borderRadius:'7px', fontSize:'13px', cursor:'pointer'}}>Logout</button>
      </div>

      <div style={{maxWidth:'900px', margin:'0 auto', padding:'40px 20px'}}>

        {/* Stats row */}
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:'16px', marginBottom:'32px'}}>
          <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'12px', padding:'20px'}}>
            <div style={{fontSize:'12px', color:'#64748b', marginBottom:'6px', textTransform:'uppercase', letterSpacing:'0.05em'}}>Total XP</div>
            <div style={{fontSize:'32px', fontWeight:'700', color:'#6366f1'}}>{profile.xp}</div>
            <div style={{fontSize:'12px', color:'#64748b', marginTop:'4px'}}>Level {level}</div>
          </div>
          <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'12px', padding:'20px'}}>
            <div style={{fontSize:'12px', color:'#64748b', marginBottom:'6px', textTransform:'uppercase', letterSpacing:'0.05em'}}>Streak</div>
            <div style={{fontSize:'32px', fontWeight:'700', color:'#f59e0b'}}>{profile.streak} 🔥</div>
            <div style={{fontSize:'12px', color:'#64748b', marginTop:'4px'}}>days in a row</div>
          </div>
          <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'12px', padding:'20px'}}>
            <div style={{fontSize:'12px', color:'#64748b', marginBottom:'6px', textTransform:'uppercase', letterSpacing:'0.05em'}}>Solved</div>
            <div style={{fontSize:'32px', fontWeight:'700', color:'#10b981'}}>{submissions.length}</div>
            <div style={{fontSize:'12px', color:'#64748b', marginTop:'4px'}}>problems</div>
          </div>
          <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'12px', padding:'20px'}}>
            <div style={{fontSize:'12px', color:'#64748b', marginBottom:'6px', textTransform:'uppercase', letterSpacing:'0.05em'}}>Level</div>
            <div style={{fontSize:'32px', fontWeight:'700', color:'#e2e8f0'}}>{level}</div>
            <div style={{fontSize:'12px', color:'#64748b', marginTop:'4px'}}>{xpProgress}/100 XP to next</div>
          </div>
        </div>

        {/* XP Progress bar */}
        <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'12px', padding:'20px', marginBottom:'24px'}}>
          <div style={{display:'flex', justifyContent:'space-between', marginBottom:'10px'}}>
            <span style={{fontSize:'14px', fontWeight:'500', color:'#e2e8f0'}}>Level {level} Progress</span>
            <span style={{fontSize:'13px', color:'#64748b'}}>{xpProgress}/100 XP</span>
          </div>
          <div style={{background:'#0f172a', borderRadius:'8px', height:'8px'}}>
            <div style={{background:'linear-gradient(90deg, #6366f1, #8b5cf6)', height:'8px', borderRadius:'8px', width:`${xpProgress}%`, transition:'width 0.5s ease'}}></div>
          </div>
        </div>

        {/* Recent submissions */}
        <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'12px', padding:'20px', marginBottom:'24px'}}>
          <h2 style={{fontSize:'16px', fontWeight:'600', color:'#e2e8f0', marginBottom:'16px'}}>Recent Submissions</h2>
          {submissions.length === 0 ? (
            <div style={{textAlign:'center', padding:'32px', color:'#64748b'}}>
              <div style={{fontSize:'32px', marginBottom:'8px'}}>💻</div>
              <p>No submissions yet. Go solve some problems!</p>
              <a href="/problems" style={{color:'#6366f1', fontSize:'14px'}}>Browse problems →</a>
            </div>
          ) : (
            submissions.map(s => (
              <div key={s.id} style={{display:'flex', alignItems:'center', gap:'12px', padding:'10px 0', borderBottom:'1px solid #334155'}}>
                <span style={{fontSize:'12px', fontWeight:'500', padding:'3px 8px', borderRadius:'4px', background: s.status === 'accepted' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: s.status === 'accepted' ? '#10b981' : '#ef4444'}}>
                  {s.status === 'accepted' ? '✓ Accepted' : '✗ Attempted'}
                </span>
                <span style={{color:'#94a3b8', fontSize:'13px'}}>Problem #{s.problem_id}</span>
                <span style={{color:'#64748b', fontSize:'12px', marginLeft:'auto'}}>{new Date(s.created_at).toLocaleDateString()}</span>
              </div>
            ))
          )}
        </div>

        {/* Start practicing */}
        <div style={{background:'linear-gradient(135deg, rgba(99,102,241,0.15), rgba(139,92,246,0.15))', border:'1px solid rgba(99,102,241,0.3)', borderRadius:'12px', padding:'24px', textAlign:'center'}}>
          <h2 style={{fontSize:'18px', fontWeight:'600', color:'#e2e8f0', marginBottom:'8px'}}>Ready to practice?</h2>
          <p style={{color:'#64748b', fontSize:'14px', marginBottom:'16px'}}>Solve problems, earn XP, build your streak</p>
          <a href="/problems" style={{background:'#6366f1', color:'white', padding:'10px 28px', borderRadius:'8px', fontSize:'14px', fontWeight:'600', textDecoration:'none'}}>Start Coding →</a>
        </div>

      </div>
    </div>
  )
}