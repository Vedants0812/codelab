import Link from 'next/link'

export default function Home() {
  return (
    <div style={{minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', background:'#0f172a'}}>
      <h1 style={{fontSize:'48px', fontWeight:'700', color:'#6366f1', marginBottom:'12px'}}>CodeLab</h1>
      <p style={{color:'#64748b', fontSize:'18px', marginBottom:'40px'}}>Learn to code the way real companies work</p>
      <Link href="/problems" style={{background:'#6366f1', color:'white', padding:'14px 32px', borderRadius:'8px', fontSize:'16px', fontWeight:'500', textDecoration:'none'}}>
        Start Coding →
      </Link>
    </div>
  )
}