'use client'
import { useEffect, useState } from 'react'

type Vendor = { id: string; username: string; status: string; setup_code: string; plain_password: string; device_token: string }
type Card = { id: string; card_id: string; status: string; redeemed_at: string; vendors: { username: string } | null }
type Settings = { valid_from: string; valid_until: string }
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
      body: JSON.stringify({ valid_from: isoStart, valid_until: isoEnd })
    })
    if (res.ok) {
      alert("Event dates updated successfully!")
      fetchData()
    } else {
      alert("Failed to update dates")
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
    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", `convo_report_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
  }

  async function downloadPDF() {
    try {
      const res = await fetch('/api/admin/generate-pdf', {
        method: 'POST',
        headers: { 'x-admin-pin': pin }
      })
      
      if (!res.ok) {
        const errorText = await res.text()
        throw new Error(errorText || "Failed to generate PDF")
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'convo_cards.pdf'
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch (err: any) {
      alert("Error downloading PDF: " + err.message)
    }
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
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-2xl shadow-2xl w-full max-w-sm">
          <h1 className="text-2xl font-bold mb-6 text-center text-white">Admin Access</h1>
          {pinError && <p className="text-rose-500 text-sm mb-4 text-center font-bold">{pinError}</p>}
          <form onSubmit={handleLogin}>
            <input type="password" placeholder="Enter Admin PIN" value={pin} onChange={(e) => setPin(e.target.value)} className="w-full bg-zinc-950 border border-zinc-700 p-3 rounded-lg mb-4 text-center text-xl tracking-widest text-white focus:outline-none focus:border-indigo-500 transition-colors" />
            <button disabled={loading} type="submit" className="w-full bg-indigo-600 text-white font-bold py-3 rounded-lg hover:bg-indigo-500 transition-colors">
              {loading ? 'Verifying...' : 'Unlock Dashboard'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (loading) return <div className="min-h-screen bg-zinc-950 p-10 text-center text-xl font-medium text-white">Loading Master Dashboard...</div>

  const redeemedCount = cards.filter(c => c.status === 'redeemed').length
  const pendingVendors = vendors.filter(v => v.status === 'pending_approval')
  const pendingFlags = flags.filter(f => f.status === 'pending')
  
  const filteredCards = cards.filter(c => 
    c.card_id.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (c.vendors?.username || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="min-h-screen bg-zinc-950 p-8 text-zinc-200">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <h1 className="text-3xl font-bold text-white">Convo Master Dashboard</h1>
          <div className="flex flex-wrap gap-2">
            <button onClick={downloadPDF} className="text-sm bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-3 py-1 rounded font-bold hover:bg-indigo-500 hover:text-white transition-colors">Download Cards PDF</button>
            <button onClick={exportCSV} className="text-sm bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-3 py-1 rounded font-bold hover:bg-emerald-500 hover:text-white transition-colors">Export CSV</button>
            <button onClick={resetEvent} className="text-sm bg-rose-500/10 text-rose-400 border border-rose-500/20 px-3 py-1 rounded font-bold hover:bg-rose-500 hover:text-white transition-colors">Reset Event Data</button>
            <button onClick={() => { setIsAuthenticated(false); setPin(''); }} className="text-sm text-zinc-400 hover:text-white underline ml-2 transition-colors">Lock Dashboard</button>
          </div>
        </div>

        {pendingFlags.length > 0 && (
          <div className="bg-rose-500/10 border border-rose-500/20 p-6 rounded-2xl shadow-sm mb-8">
            <h2 className="text-xl font-bold text-rose-400 mb-4">⚠️ Flagged Cards ({pendingFlags.length})</h2>
            <table className="w-full text-left border-collapse bg-zinc-900 rounded-xl overflow-hidden shadow-sm">
              <thead className="bg-zinc-950 border-b border-rose-500/20">
                <tr>
                  <th className="p-3 text-rose-400">Card ID</th>
                  <th className="p-3 text-rose-400">Manual Code</th>
                  <th className="p-3 text-rose-400">Reported By</th>
                  <th className="p-3 text-rose-400">Reason</th>
                  <th className="p-3 text-rose-400 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingFlags.map(f => (
                  <tr key={f.id} className="border-b border-zinc-800">
                    <td className="p-3 font-mono font-bold text-white">{f.cards?.card_id}</td>
                    <td className="p-3 font-mono text-sm text-zinc-300">{f.cards?.manual_code}</td>
                    <td className="p-3 text-zinc-300">{f.vendors?.username}</td>
                    <td className="p-3 text-sm text-rose-300 font-medium">{f.reason}</td>
                    <td className="p-3 text-center">
                      <button onClick={() => resolveFlag(f.id)} className="bg-rose-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-rose-500 transition-colors">Resolve</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl shadow-sm mb-8 flex flex-col md:flex-row items-end gap-4">
          <div className="flex-1">
            <label className="block text-sm font-bold text-zinc-400 mb-1">Event Start Date</label>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full bg-zinc-950 border border-zinc-700 p-2 rounded-lg text-white focus:outline-none focus:border-indigo-500 transition-colors" />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-bold text-zinc-400 mb-1">Event End Date</label>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full bg-zinc-950 border border-zinc-700 p-2 rounded-lg text-white focus:outline-none focus:border-indigo-500 transition-colors" />
          </div>
          <button onClick={saveSettings} className="bg-indigo-600 text-white font-bold py-2 px-6 rounded-lg hover:bg-indigo-500 h-[42px] transition-colors">Save Dates</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl shadow-lg text-center">
            <p className="text-sm text-zinc-400 font-semibold mb-1">Total Cards</p>
            <p className="text-4xl font-bold text-white">{cards.length}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl shadow-lg text-center">
            <p className="text-sm text-zinc-400 font-semibold mb-1">Meals Served</p>
            <p className="text-4xl font-bold text-emerald-400">{redeemedCount}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl shadow-lg text-center">
            <p className="text-sm text-zinc-400 font-semibold mb-1">Pending Approvals</p>
            <p className="text-4xl font-bold text-amber-400">{pendingVendors.length}</p>
          </div>
        </div>

        <h2 className="text-xl font-bold mb-4 text-white">Vendor Management</h2>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl mb-10 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead className="bg-zinc-950 border-b border-zinc-800">
              <tr>
                <th className="p-4 font-semibold text-zinc-400">Vendor</th>
                <th className="p-4 font-semibold text-zinc-400 text-center">Cards (Used/Total)</th>
                <th className="p-4 font-semibold text-zinc-400 text-center">Credentials</th>
                <th className="p-4 font-semibold text-zinc-400 text-center">Status & Actions</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map(v => {
                const vendorCards = cards.filter(c => c.vendors?.username === v.username)
                const used = vendorCards.filter(c => c.status === 'redeemed').length

                return (
                  <tr key={v.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
                    <td className="p-4 font-bold text-white">{v.username}</td>
                    <td className="p-4 text-center">
                      <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded font-bold text-sm mr-2">{used} Used</span>
                      <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-1 rounded font-bold text-sm">{vendorCards.length} Total</span>
                    </td>
                    <td className="p-4 text-center text-sm">
                      <p className="text-zinc-300"><strong className="text-zinc-500">Code:</strong> {v.setup_code || 'N/A'}</p>
                      <p className="text-zinc-300"><strong className="text-zinc-500">Pass:</strong> {v.plain_password || 'Not set'}</p>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex flex-col gap-2 items-center">
                        {v.status === 'pending_approval' ? (
                          <div className="flex gap-2">
                            <button onClick={() => updateVendorStatus(v.id, 'active')} className="bg-emerald-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-emerald-500 transition-colors">Approve</button>
                            <button onClick={() => updateVendorStatus(v.id, 'disabled')} className="bg-rose-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-rose-500 transition-colors">Reject</button>
                          </div>
                        ) : (
                          <span className={`px-3 py-1 rounded-full font-bold text-sm border ${v.status === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'}`}>
                            {v.status.toUpperCase()}
                          </span>
                        )}
                        <div className="flex flex-wrap gap-2 mt-2 justify-center">
                          <button onClick={() => handleAction(v.id, 'generate_code')} className="text-xs bg-zinc-800 text-zinc-300 px-2 py-1 rounded hover:bg-zinc-700 font-semibold transition-colors">Gen Code</button>
                          <button onClick={() => handleAction(v.id, 'reset_device')} className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-1 rounded hover:bg-amber-500 hover:text-white font-semibold transition-colors">Reset Device</button>
                          <button onClick={() => handleAction(v.id, 'reset_account')} className="text-xs bg-rose-500/10 text-rose-400 border border-rose-500/20 px-2 py-1 rounded hover:bg-rose-500 hover:text-white font-semibold transition-colors">Reset Account</button>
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
          <h2 className="text-xl font-bold text-white">All 120 Cards Status</h2>
          <input type="text" placeholder="Search Card ID..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="bg-zinc-900 border border-zinc-700 p-2 rounded-lg text-sm w-64 text-white focus:outline-none focus:border-indigo-500 transition-colors" />
        </div>
        
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl max-h-[500px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-zinc-950 sticky top-0 border-b border-zinc-800">
              <tr>
                <th className="p-3 font-semibold text-zinc-400">Card ID</th>
                <th className="p-3 font-semibold text-zinc-400">Assigned Vendor</th>
                <th className="p-3 font-semibold text-zinc-400">Status</th>
                <th className="p-3 font-semibold text-zinc-400 text-center">Admin Override</th>
              </tr>
            </thead>
            <tbody>
              {filteredCards.map(card => (
                <tr key={card.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
                  <td className="p-3 font-mono text-sm text-zinc-300">{card.card_id}</td>
                  <td className="p-3 text-sm text-zinc-400">{card.vendors?.username || 'Unknown'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded text-xs font-bold border ${card.status === 'redeemed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                      {card.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="p-3 text-center">
                    <button onClick={() => toggleCardStatus(card.id, card.status)} className={`text-xs font-bold px-2 py-1 rounded border transition-colors ${card.status === 'redeemed' ? 'border-rose-500/30 text-rose-400 hover:bg-rose-500 hover:text-white' : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500 hover:text-white'}`}>
                      {card.status === 'redeemed' ? 'Mark Unused' : 'Serve Now'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}