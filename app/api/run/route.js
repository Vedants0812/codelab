export async function POST(request) {
  const { code } = await request.json()

  try {
    // Submit code
    const submitRes = await fetch('https://judge0-ce.p.rapidapi.com/submissions?base64_encoded=false&wait=true', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-RapidAPI-Key': 'SIGN_UP_KEY',
        'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com'
      },
      body: JSON.stringify({
        source_code: code,
        language_id: 71,
        stdin: ''
      })
    })

    const data = await submitRes.json()
    console.log('Judge0 response:', data)

    return Response.json({
      stdout: data.stdout || '',
      stderr: data.stderr || data.compile_output || '',
      status: data.status?.description || ''
    })
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 })
  }
}