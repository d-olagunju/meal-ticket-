'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function VendorLogin() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [isFirstTime, setIsFirstTime] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const res = await fetch('/api/vendor/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        username, 
        password, 
        setupCode: isFirstTime ? setupCode : undefined 
      })
    })

    const data = await res.json()
    setLoading(false)

    if (data.success) {
      if (isFirstTime) {
        alert("Setup complete! Please wait for the Master Admin to approve your account.")
        setIsFirstTime(false)
      } else {
        // Save vendor ID to the phone's browser memory
        localStorage.setItem('vendor_id', data.vendor.id)
        localStorage.setItem('vendor_name', data.vendor.username)
        router.push('/vendor') // Go to scanner
      }
    } else {
      setError(data.error)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4">
      <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">
        <h1 className="text-2xl font-bold mb-6 text-center text-gray-800">Vendor Login</h1>
        
        {error && <div className="bg-red-100 text-red-700 p-3 rounded mb-4 text-sm font-medium">{error}</div>}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
            <input type="text" required value={username} onChange={e => setUsername(e.target.value)} className="w-full border p-2 rounded" placeholder="e.g. vendor_a" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input type="password" required value={password} onChange={e => setPassword(e.target.value)} className="w-full border p-2 rounded" />
          </div>

          {isFirstTime && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Setup Code (Provided by Admin)</label>
              <input type="text" required value={setupCode} onChange={e => setSetupCode(e.target.value)} className="w-full border p-2 rounded" placeholder="e.g. 111111" />
            </div>
          )}

          <button disabled={loading} type="submit" className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 transition">
            {loading ? 'Processing...' : (isFirstTime ? 'Create Account' : 'Log In')}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button onClick={() => setIsFirstTime(!isFirstTime)} className="text-sm text-blue-600 hover:underline">
            {isFirstTime ? 'Already set up? Log in here.' : 'First time here? Use your setup code.'}
          </button>
        </div>
      </div>
    </div>
  )
}