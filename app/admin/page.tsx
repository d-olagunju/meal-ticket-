'use client'
import { useEffect, useState } from 'react'

type Vendor = { id: string; username: string; status: string; setup_code: string; plain_password: string; device_token: string }
type Card = { id: string; card_id: string; status: string; redeemed_at: string; vendors: { username: string } | null }
type Settings = { valid_from: string; valid_until: string; app_name: string; logo_url: string; primary_color: string }
type Flag = { id: string; reason: string; status: string; created_at: string; cards: { card_id: string, manual_code: string }; vendors: { username: string } }

export default function AdminDashboard() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState('')
  
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [flags, setFlags] = useState<Flag[]>([])
  const [loading, setLoading] = useState(false)
  
  const [searchTerm, setSearchTerm] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  
  // Branding states
  const [appName, setAppName] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#2563eb')

  async function fetchData() {
    try {
      const res = await fetch('/api/admin', { headers: { 'x-admin-pin': pin } })
      if (res.status === 401) {
        setIsAuthenticated(false)
        setPinError('Incorrect PIN. Please try again.')
        setPin('')
        setLoading(false)
        return
      }
      const data = await res.json()
      if (data.vendors) setVendors(data.vendors)
      if (data.cards) setCards(data.cards)
      if (data.flags) setFlags(data.flags)
      if (data.settings) {
        setSettings(data.settings)
        setStartDate(data.settings.valid_from ? data.settings.valid_from.split('T')[0] : '')
        setEndDate(data.settings.valid_until ? data.settings.valid_until.split('T')[0] : '')
        setAppName(data.settings.app_name || 'Convo Meal Ticket')
        setLogoUrl(data.settings.logo_url || '')
        setPrimaryColor(data.settings.primary_color || '#2563eb')
      }
      setIsAuthenticated(true)
      setPinError('')
    } catch (err) {
      console.error(err)
      setPinError('Network error. Please try again.')
      setIsAuthenticated(false)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isAuthenticated) fetchData()
  }, [isAuthenticated])

  async function saveSettings() {
    if (!startDate || !endDate) return alert("Please select both dates")
    const isoStart = new Date(startDate + 'T00:00:00').toISOString()
    const isoEnd = new Date(endDate + 'T23:59:59').toISOString()

    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ 
        valid_from: isoStart, valid_until: isoEnd,
        app_name: appName, logo_url: logoUrl, primary_color: primaryColor 
      })
    })
    if (res.ok) {
      alert("Settings updated successfully!")
      fetchData()
    } else {
      alert("Failed to update settings")
    }
  }

  function exportCSV() {
    const headers = ['Card ID', 'Vendor', 'Status', 'Time Served']
    const rows = cards.map(c => [
      c.card_id, 
      c.vendors?.username || 'Unknown', 
      c.status.toUpperCase(), 
      c.redeemed_at ? new Date(c.redeemed_at).toLocaleString() : 'N/A'
    ])
    
    // Add BOM so Excel reads UTF-8 correctly
    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", `convo_report_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
  }

  async function updateVendorStatus(vendorId: string, newStatus: string) {
    await fetch('/api/admin/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ vendorId, status: newStatus })
    })
    fetchData()
  }

  async function handleAction(vendorId: string, action: string) {
    if (action === 'reset_account' && !confirm("Are you sure? This deletes their password.")) return
    if (action === 'reset_device' && !confirm("Are you sure? This will allow them to log in on a new phone.")) return
    
    const res = await fetch('/api/admin/actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ vendorId, action })
    })
    const data = await res.json()
    if (data.success && action === 'generate_code') alert(`New Setup Code: ${data.code}`)
    fetchData()
  }

  async function toggleCardStatus(cardId: string, currentStatus: string) {
    const newStatus = currentStatus === 'redeemed' ? 'unused' : 'redeemed'
    if (!confirm(newStatus === 'redeemed' ? "Manually serve this card?" : "Mark this card as UNUSED?")) return

    await fetch('/api/admin/manual-serve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ cardId, status: newStatus })
    })
    fetchData()
  }

  async function resolveFlag(flagId: string) {
    if (!confirm("Mark this issue as resolved?")) return
    await fetch('/api/admin/resolve-flag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ flagId })
    })
    fetchData()
  }

  async function resetEvent() {
    if (!confirm("🚨 WARNING: This will mark ALL cards as UNUSED and erase all test scans. Are you absolutely sure?")) return
    const res = await fetch('/api/admin/reset-event', {
      method: 'POST',
      headers: { 'x-admin-pin': pin }
    })
    if (res.ok) {
      alert("All cards reset to UNUSED. Ready for the event!")
      fetchData()
    }
  }

  function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setPinError('')
    setIsAuthenticated(true)
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-sm">
          <h1 className="text-2xl font-bold mb-6 text-center text-gray-800">Admin Access</h1>
          {pinError && <p className="text-red-500 text-sm mb-4 text-center">{pinError}</p>}
          <form onSubmit={handleLogin}>
            <input type="password" placeholder="Enter Admin PIN" value={pin} onChange={(e) => setPin(e.target.value)} className="w-full border p-3 rounded mb-4 text-center text-xl tracking-widest text-gray-900" />
            <button disabled={loading} type="submit" className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700">
              {loading ? 'Verifying...' : 'Unlock Dashboard'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (loading) return <div className="p-10 text-center text-xl font-medium">Loading Master Dashboard...</div>

  const redeemedCount = cards.filter(c => c.status === 'redeemed').length
  const pendingVendors = vendors.filter(v => v.status === 'pending_approval')
  const pendingFlags = flags.filter(f => f.status === 'pending')
  
  const filteredCards = cards.filter(c => 
    c.card_id.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (c.vendors?.username || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="p-8 max-w-7xl mx-auto text-gray-800">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">{appName} - Master Dashboard</h1>
        <div className="flex gap-4">
          <button onClick={exportCSV} className="text-sm bg-green-100 text-green-700 px-3 py-1 rounded font-bold hover:bg-green-200">Export CSV</button>
          <button onClick={resetEvent} className="text-sm bg-red-100 text-red-700 px-3 py-1 rounded font-bold hover:bg-red-200">Reset Event Data</button>
          <button onClick={() => { setIsAuthenticated(false); setPin(''); }} className="text-sm text-gray-500 underline">Lock Dashboard</button>
        </div>
      </div>

      {pendingFlags.length > 0 && (
        <div className="bg-red-50 border border-red-200 p-6 rounded-lg shadow-sm mb-8">
          <h2 className="text-xl font-bold text-red-800 mb-4">⚠️ Flagged Cards ({pendingFlags.length})</h2>
          <table className="w-full text-left border-collapse bg-white rounded overflow-hidden shadow-sm">
            <thead className="bg-red-100">
              <tr>
                <th className="p-3 border-b text-red-900">Card ID</th>
                <th className="p-3 border-b text-red-900">Manual Code</th>
                <th className="p-3 border-b text-red-900">Reported By</th>
                <th className="p-3 border-b text-red-900">Reason</th>
                <th className="p-3 border-b text-red-900 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {pendingFlags.map(f => (
                <tr key={f.id} className="border-b">
                  <td className="p-3 font-mono font-bold">{f.cards?.card_id}</td>
                  <td className="p-3 font-mono text-sm">{f.cards?.manual_code}</td>
                  <td className="p-3">{f.vendors?.username}</td>
                  <td className="p-3 text-sm text-red-700 font-medium">{f.reason}</td>
                  <td className="p-3 text-center">
                    <button onClick={() => resolveFlag(f.id)} className="bg-red-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-red-700">Resolve</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SETTINGS SECTION */}
      <div className="bg-white border p-6 rounded-lg shadow-sm mb-8 space-y-4">
        <h2 className="text-lg font-bold border-b pb-2">Event & App Settings</h2>
        
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <label className="block text-sm font-bold text-gray-700 mb-1">App Name</label>
            <input type="text" value={appName} onChange={e => setAppName(e.target.value)} className="w-full border p-2 rounded text-gray-900" />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-bold text-gray-700 mb-1">Logo URL (Optional)</label>
            <input type="text" value={logoUrl} onChange={e => setLogoUrl(e.target.value)} placeholder="https://..." className="w-full border p-2 rounded text-gray-900" />
          </div>
          <div className="w-32">
            <label className="block text-sm font-bold text-gray-700 mb-1">Brand Color</label>
            <input type="color" value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} className="w-full h-10 border p-1 rounded cursor-pointer" />
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <label className="block text-sm font-bold text-gray-700 mb-1">Event Start Date</label>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full border p-2 rounded text-gray-900" />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-bold text-gray-700 mb-1">Event End Date</label>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full border p-2 rounded text-gray-900" />
          </div>
        </div>
        
        <button onClick={saveSettings} className="bg-gray-800 text-white font-bold py-2 px-6 rounded hover:bg-gray-900 w-full md:w-auto mt-2">Save All Settings</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-blue-50 border border-blue-200 p-6 rounded-lg text-center shadow-sm">
          <p className="text-sm text-blue-800 font-semibold mb-1">Total Cards</p>
          <p className="text-4xl font-bold text-blue-900">{cards.length}</p>
        </div>
        <div className="bg-green-50 border border-green-200 p-6 rounded-lg text-center shadow-sm">
          <p className="text-sm text-green-800 font-semibold mb-1">Meals Served</p>
          <p className="text-4xl font-bold text-green-900">{redeemedCount}</p>
        </div>
        <div className="bg-orange-50 border border-orange-200 p-6 rounded-lg text-center shadow-sm">
          <p className="text-sm text-orange-800 font-semibold mb-1">Pending Approvals</p>
          <p className="text-4xl font-bold text-orange-900">{pendingVendors.length}</p>
        </div>
      </div>

      <h2 className="text-xl font-bold mb-4">Vendor Management</h2>
      <div className="border rounded-lg overflow-hidden shadow-sm bg-white mb-10 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4 border-b font-semibold text-gray-700">Vendor</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center">Cards (Used/Total)</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center">Credentials</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center">Status & Actions</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map(v => {
              const vendorCards = cards.filter(c => c.vendors?.username === v.username)
              const used = vendorCards.filter(c => c.status === 'redeemed').length

              return (
                <tr key={v.id} className="border-b hover:bg-gray-50">
                  <td className="p-4 font-bold">{v.username}</td>
                  <td className="p-4 text-center">
                    <span className="bg-green-100 text-green-800 px-2 py-1 rounded font-bold text-sm mr-2">{used} Used</span>
                    <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded font-bold text-sm">{vendorCards.length} Total</span>
                  </td>
                  <td className="p-4 text-center text-sm">
                    <p><strong>Code:</strong> {v.setup_code || 'N/A'}</p>
                    <p><strong>Pass:</strong> {v.plain_password || 'Not set'}</p>
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex flex-col gap-2 items-center">
                      {v.status === 'pending_approval' ? (
                        <div className="flex gap-2">
                          <button onClick={() => updateVendorStatus(v.id, 'active')} className="bg-green-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-green-700">Approve</button>
                          <button onClick={() => updateVendorStatus(v.id, 'disabled')} className="bg-red-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-red-700">Reject</button>
                        </div>
                      ) : (
                        <span className={`px-3 py-1 rounded-full font-bold text-sm ${v.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                          {v.status.toUpperCase()}
                        </span>
                      )}
                      <div className="flex flex-wrap gap-2 mt-2 justify-center">
                        <button onClick={() => handleAction(v.id, 'generate_code')} className="text-xs bg-gray-200 text-gray-800 px-2 py-1 rounded hover:bg-gray-300 font-semibold">Gen Code</button>
                        <button onClick={() => handleAction(v.id, 'reset_device')} className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded hover:bg-yellow-200 font-semibold">Reset Device</button>
                        <button onClick={() => handleAction(v.id, 'reset_account')} className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded hover:bg-orange-200 font-semibold">Reset Account</button>
                      </div>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-end mb-4">
        <h2 className="text-xl font-bold">All 120 Cards Status</h2>
        <input type="text" placeholder="Search Card ID..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="border p-2 rounded text-sm w-64 text-gray-900" />
      </div>
      
      <div className="border rounded-lg overflow-hidden shadow-sm bg-white max-h-[500px] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gray-100 sticky top-0">
            <tr>
              <th className="p-3 border-b font-semibold text-gray-700">Card ID</th>
              <th className="p-3 border-b font-semibold text-gray-700">Assigned Vendor</th>
              <th className="p-3 border-b font-semibold text-gray-700">Status</th>
              <th className="p-3 border-b font-semibold text-gray-700 text-center">Admin Override</th>
            </tr>
          </thead>
          <tbody>
            {filteredCards.map(card => (
              <tr key={card.id} className="border-b hover:bg-gray-50">
                <td className="p-3 font-mono text-sm">{card.card_id}</td>
                <td className="p-3 text-sm">{card.vendors?.username || 'Unknown'}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded text-xs font-bold ${card.status === 'redeemed' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`}>
                    {card.status.toUpperCase()}
                  </span>
                </td>
                <td className="p-3 text-center">
                  <button onClick={() => toggleCardStatus(card.id, card.status)} className={`text-xs font-bold px-2 py-1 rounded border ${card.status === 'redeemed' ? 'border-red-300 text-red-600 hover:bg-red-50' : 'border-green-300 text-green-600 hover:bg-green-50'}`}>
                    {card.status === 'redeemed' ? 'Mark Unused' : 'Serve Now'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}