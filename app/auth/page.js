'use client'
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  const handleSubmit = async () => {
    setLoading(true)
    setError('')
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        router.push('/dashboard')
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        if (data.user) {
          await supabase.from('users').insert({
            id: data.user.id,
            email,
            name,
            xp: 0,
            streak: 0,
          })
        }
        router.push('/dashboard')
      }
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  return (
    <div style={{minHeight:'100vh', background:'#0f172a', display:'flex', alignItems:'center', justifyContent:'center', padding:'20px'}}>
      <div style={{background:'#1e293b', border:'1px solid #334155', borderRadius:'16px', padding:'40px', width:'100%', maxWidth:'400px'}}>
        
        <div style={{textAlign:'center', marginBottom:'32px'}}>
          <h1 style={{fontSize:'28px', fontWeight:'700', color:'#6366f1', marginBottom:'6px'}}>CodeLab</h1>
          <p style={{color:'#64748b', fontSize:'14px'}}>{isLogin ? 'Welcome back' : 'Start your journey'}</p>
        </div>

        <div style={{display:'flex', background:'#0f172a', borderRadius:'8px', padding:'4px', marginBottom:'24px'}}>
          <button onClick={() => setIsLogin(true)} style={{flex:1, padding:'8px', borderRadius:'6px', border:'none', cursor:'pointer', fontSize:'13px', fontWeight:'500', background: isLogin ? '#6366f1' : 'transparent', color: isLogin ? 'white' : '#64748b'}}>Login</button>
          <button onClick={() => setIsLogin(false)} style={{flex:1, padding:'8px', borderRadius:'6px', border:'none', cursor:'pointer', fontSize:'13px', fontWeight:'500', background: !isLogin ? '#6366f1' : 'transparent', color: !isLogin ? 'white' : '#64748b'}}>Sign Up</button>
        </div>

        {!isLogin && (
          <div style={{marginBottom:'16px'}}>
            <label style={{fontSize:'13px', color:'#94a3b8', marginBottom:'6px', display:'block'}}>Full Name</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Your name"
              style={{width:'100%', background:'#0f172a', border:'1px solid #334155', borderRadius:'8px', padding:'10px 14px', color:'#e2e8f0', fontSize:'14px', outline:'none'}}
            />
          </div>
        )}

        <div style={{marginBottom:'16px'}}>
          <label style={{fontSize:'13px', color:'#94a3b8', marginBottom:'6px', display:'block'}}>Email</label>
          <input
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@example.com"
            type="email"
            style={{width:'100%', background:'#0f172a', border:'1px solid #334155', borderRadius:'8px', padding:'10px 14px', color:'#e2e8f0', fontSize:'14px', outline:'none'}}
          />
        </div>

        <div style={{marginBottom:'24px'}}>
          <label style={{fontSize:'13px', color:'#94a3b8', marginBottom:'6px', display:'block'}}>Password</label>
          <input
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            type="password"
            style={{width:'100%', background:'#0f172a', border:'1px solid #334155', borderRadius:'8px', padding:'10px 14px', color:'#e2e8f0', fontSize:'14px', outline:'none'}}
          />
        </div>

        {error && (
          <div style={{background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.2)', borderRadius:'8px', padding:'10px 14px', marginBottom:'16px', color:'#ef4444', fontSize:'13px'}}>
            {error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading}
          style={{width:'100%', background:'#6366f1', border:'none', color:'white', padding:'12px', borderRadius:'8px', fontSize:'14px', fontWeight:'600', cursor:'pointer', opacity: loading ? 0.7 : 1}}
        >
          {loading ? 'Please wait...' : isLogin ? 'Login' : 'Create Account'}
        </button>

        <p style={{textAlign:'center', marginTop:'20px', fontSize:'13px', color:'#64748b'}}>
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <span onClick={() => setIsLogin(!isLogin)} style={{color:'#6366f1', cursor:'pointer', fontWeight:'500'}}>
            {isLogin ? 'Sign up' : 'Login'}
          </span>
        </p>
      </div>
    </div>
  )
}