'use client'
import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function VendorScanner() {
  const [vendorId, setVendorId] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error' | 'loading'>('loading')
  const [message, setMessage] = useState('')
  const scannerRef = useRef<Html5Qrcode | null>(null)
  
  const [manualCode, setManualCode] = useState('')
  const [torchOn, setTorchOn] = useState(false)
  const audioCtxRef = useRef<AudioContext | null>(null)
  
  const [isOnline, setIsOnline] = useState(true)
  const [offlineCards, setOfflineCards] = useState<any[]>([])
  
  const [activeTab, setActiveTab] = useState<'scan' | 'history'>('scan')
  const [flagCode, setFlagCode] = useState('')
  const [flagReason, setFlagReason] = useState('')

  useEffect(() => {
    const id = localStorage.getItem('vendor_id')
    if (!id) {
      window.location.href = '/vendor/login'
    } else {
      setVendorId(id)
      setStatus('idle')
      loadOfflineCards(id)
    }

    const handleOnline = () => { setIsOnline(true); syncQueue(); }
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    setIsOnline(navigator.onLine)

    const interval = setInterval(syncQueue, 10000)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearInterval(interval)
    }
  }, [])

  async function loadOfflineCards(id: string) {
    try {
      const res = await fetch('/api/vendor/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor_id: id })
      })
      const data = await res.json()
      if (data.success) {
        const existing = JSON.parse(localStorage.getItem('offline_cards') || '[]')
        const merged = data.cards.map((newCard: any) => {
          const old = existing.find((e: any) => e.id === newCard.id)
          return old && old.status === 'redeemed' ? { ...newCard, status: 'redeemed', redeemed_at: old.redeemed_at } : newCard
        })
        localStorage.setItem('offline_cards', JSON.stringify(merged))
        setOfflineCards(merged)
      }
    } catch (err) {
      const saved = localStorage.getItem('offline_cards')
      if (saved) setOfflineCards(JSON.parse(saved))
    }
  }

  async function syncQueue() {
    if (!navigator.onLine) return
    const queue = JSON.parse(localStorage.getItem('sync_queue') || '[]')
    if (queue.length === 0) return

    try {
      await fetch('/api/verify/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queue, vendor_id: vendorId })
      })
      localStorage.setItem('sync_queue', JSON.stringify([]))
      if (vendorId) loadOfflineCards(vendorId)
    } catch (err) {}
  }

  function playSound(type: 'success' | 'error') {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === 'suspended') ctx.resume()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)

      if (type === 'success') {
        osc.type = 'sine'
        osc.frequency.setValueAtTime(800, ctx.currentTime)
        osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1)
        gain.gain.setValueAtTime(1, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3)
        osc.start(); osc.stop(ctx.currentTime + 0.3)
      } else {
        osc.type = 'square'
        osc.frequency.setValueAtTime(150, ctx.currentTime)
        gain.gain.setValueAtTime(1, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4)
        osc.start(); osc.stop(ctx.currentTime + 0.4)
      }
    } catch (e) {}
  }

  async function verifyCard(inputToken: string) {
    const currentCards = JSON.parse(localStorage.getItem('offline_cards') || '[]')
    const card = currentCards.find((c: any) => c.token === inputToken || c.manual_code === inputToken.toUpperCase())

    if (!card) {
      playSound('error'); setStatus('error'); setMessage("Invalid Card (Not yours or not found)")
      return
    }
    if (card.status === 'redeemed') {
      playSound('error'); setStatus('error'); setMessage("ALREADY SERVED")
      return
    }

    const now = new Date().toISOString()
    const updatedCards = currentCards.map((c: any) => c.id === card.id ? { ...c, status: 'redeemed', redeemed_at: now } : c)
    localStorage.setItem('offline_cards', JSON.stringify(updatedCards))
    setOfflineCards(updatedCards)

    const queue = JSON.parse(localStorage.getItem('sync_queue') || '[]')
    queue.push({ card_id: card.id, redeemed_at: now })
    localStorage.setItem('sync_queue', JSON.stringify(queue))

    playSound('success'); setStatus('success'); setMessage(`SERVED: ${card.card_id}`)
    syncQueue()
  }

  async function handleFlagSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!flagCode.trim()) return
    if (!confirm("Report this card as having issues?")) return

    try {
      const res = await fetch('/api/vendor/flag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manual_code: flagCode, vendor_id: vendorId, reason: flagReason })
      })
      const data = await res.json()
      if (data.success) {
        alert("Issue reported to Admin successfully!")
        setFlagCode(''); setFlagReason('')
      } else {
        alert(data.error)
      }
    } catch (err) { alert("Network error. Try again.") }
  }

  async function toggleTorch() {
    if (!scannerRef.current) return
    try {
      const state = await scannerRef.current.getState()
      if (state === 2) { 
        await scannerRef.current.applyVideoConstraints({
          // @ts-ignore
          advanced: [{ torch: !torchOn }]
        })
        setTorchOn(!torchOn)
      }
    } catch (err) { alert("Flashlight not supported.") }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!manualCode.trim()) return
    if (scannerRef.current && scannerRef.current.isScanning) scannerRef.current.stop().catch(console.error)
    verifyCard(manualCode.trim())
    setManualCode('')
  }

  function handleLogout() {
    localStorage.removeItem('vendor_id')
    localStorage.removeItem('vendor_name')
    window.location.href = '/vendor/login'
  }

  function handleStartScan() {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
    }
    setStatus('scanning')
  }

  useEffect(() => {
    if (status !== 'scanning') return
    const scanner = new Html5Qrcode("reader")
    scannerRef.current = scanner
    scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 250 } },
      async (decodedText) => {
        if (scanner.isScanning) await scanner.stop()
        await verifyCard(decodedText)
      },
      () => {}
    ).catch((err) => {
      setStatus('error'); setMessage("Camera error. Ensure you allowed camera access.")
    })
    return () => { if (scanner.isScanning) scanner.stop().catch(console.error) }
  }, [status])

  if (status === 'loading') return <div className="p-10 text-center text-xl font-bold text-gray-800">Checking login...</div>

  const servedCards = offlineCards.filter((c: any) => c.status === 'redeemed').sort((a: any, b: any) => new Date(b.redeemed_at).getTime() - new Date(a.redeemed_at).getTime())
  
  const totalCards = offlineCards.length
  const servedCount = servedCards.length
  const remainingCount = totalCards - servedCount
  const percentServed = totalCards === 0 ? 0 : Math.round((servedCount / totalCards) * 100)

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center pt-10 px-4 pb-4">
      
      <div className={`fixed top-0 left-0 right-0 text-center py-1 text-xs font-bold text-white z-50 ${isOnline ? 'bg-green-600' : 'bg-red-600'}`}>
        {isOnline ? 'ONLINE' : 'OFFLINE MODE'}
      </div>

      <div className="w-full max-w-sm bg-white rounded-xl shadow-sm border p-4 mb-4">
        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">My Inventory</h2>
        <div className="flex justify-between text-center mb-3">
          <div>
            <p className="text-2xl font-bold text-gray-800">{totalCards}</p>
            <p className="text-xs text-gray-500 font-semibold">Total</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-green-600">{servedCount}</p>
            <p className="text-xs text-gray-500 font-semibold">Served</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-blue-600">{remainingCount}</p>
            <p className="text-xs text-gray-500 font-semibold">Remaining</p>
          </div>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2.5">
          <div className="bg-green-500 h-2.5 rounded-full transition-all duration-500" style={{ width: `${percentServed}%` }}></div>
        </div>
        <p className="text-right text-xs text-gray-500 mt-1 font-semibold">{percentServed}% Complete</p>
      </div>

      <div className="flex bg-white rounded-lg shadow-sm mb-6 w-full max-w-sm overflow-hidden border">
        <button onClick={() => setActiveTab('scan')} className={`flex-1 py-3 font-bold ${activeTab === 'scan' ? 'bg-blue-600 text-white' : 'text-gray-600'}`}>Scanner</button>
        <button onClick={() => setActiveTab('history')} className={`flex-1 py-3 font-bold ${activeTab === 'history' ? 'bg-blue-600 text-white' : 'text-gray-600'}`}>History ({servedCount})</button>
      </div>

      {activeTab === 'scan' && (
        <>
          {status === 'idle' && (
            <div className="text-center flex flex-col gap-4 w-full max-w-sm">
              <button onClick={handleStartScan} className="bg-blue-600 text-white text-2xl font-bold py-6 px-12 rounded-xl shadow-lg active:scale-95 transition">
                Start Scanning
              </button>
              
              {/* DEMO SIMULATE SCAN BUTTON */}
              <button 
                onClick={() => {
                  if (offlineCards.length > 0) {
                    const randomCard = offlineCards[Math.floor(Math.random() * offlineCards.length)]
                    verifyCard(randomCard.token)
                  }
                }} 
                className="text-xs text-blue-500 underline"
              >
                (Demo Mode: Click here to simulate a scan without a card)
              </button>
              
              <form onSubmit={handleManualSubmit} className="mt-4 bg-white p-4 rounded-xl shadow-sm border">
                <label className="block text-sm font-bold text-gray-700 mb-2">Card Damaged? Type it:</label>
                <div className="flex gap-2">
                  <input type="text" placeholder="e.g. A7B9C2K4" value={manualCode} onChange={e => setManualCode(e.target.value)} className="flex-1 border p-2 rounded text-gray-900 font-mono uppercase text-center font-bold tracking-widest" />
                  <button type="submit" className="bg-gray-800 text-white font-bold px-4 rounded hover:bg-gray-900">Serve</button>
                </div>
              </form>

              <form onSubmit={handleFlagSubmit} className="mt-2 bg-red-50 p-4 rounded-xl shadow-sm border border-red-200 text-left">
                <label className="block text-sm font-bold text-red-800 mb-2">Report Broken Card:</label>
                <input type="text" placeholder="Card Code (e.g. A7B9C2K4)" value={flagCode} onChange={e => setFlagCode(e.target.value)} className="w-full border p-2 rounded text-gray-900 font-mono uppercase mb-2" />
                <input type="text" placeholder="Reason (e.g. Won't scan)" value={flagReason} onChange={e => setFlagReason(e.target.value)} className="w-full border p-2 rounded text-gray-900 mb-2" />
                <button type="submit" className="w-full bg-red-600 text-white font-bold py-2 rounded hover:bg-red-700">Flag to Admin</button>
              </form>

              <button onClick={handleLogout} className="text-red-500 font-medium underline mt-4">Log Out</button>
            </div>
          )}

          {status === 'scanning' && (
            <div className="w-full max-w-md bg-white p-4 rounded-xl shadow-lg relative">
              <h2 className="text-xl font-bold mb-4 text-center text-gray-800">Point camera at QR Code</h2>
              <div id="reader" className="w-full"></div>
              <div className="flex gap-2 mt-4">
                <button onClick={() => setStatus('idle')} className="flex-1 bg-gray-300 text-gray-800 py-3 rounded-lg font-bold">Cancel</button>
                <button onClick={toggleTorch} className="flex-1 bg-yellow-400 text-yellow-900 py-3 rounded-lg font-bold flex items-center justify-center gap-2">
                  {torchOn ? 'Turn Off Light' : 'Flashlight'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'history' && (
        <div className="w-full max-w-md bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-100 sticky top-0">
                <tr>
                  <th className="p-3 border-b text-sm text-gray-700">Card ID</th>
                  <th className="p-3 border-b text-sm text-gray-700">Time Served</th>
                </tr>
              </thead>
              <tbody>
                {servedCards.length === 0 ? (
                  <tr><td colSpan={2} className="p-4 text-center text-gray-500">No cards served yet.</td></tr>
                ) : (
                  servedCards.map((card: any) => (
                    <tr key={card.id} className="border-b hover:bg-gray-50">
                      <td className="p-3 font-mono text-sm">{card.card_id}</td>
                      <td className="p-3 text-sm text-gray-600">
                        {card.redeemed_at ? new Date(card.redeemed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Syncing...'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {status === 'success' && (
        <div className="fixed inset-0 bg-green-500 flex flex-col items-center justify-center text-white text-center p-6 z-50">
          <h1 className="text-6xl font-bold mb-4">SUCCESS</h1>
          <p className="text-3xl font-bold">{message}</p>
          <button onClick={() => { setStatus('idle'); setMessage(''); }} className="mt-12 bg-white text-green-600 px-8 py-4 rounded-lg font-bold text-xl">Scan Next</button>
        </div>
      )}

      {status === 'error' && (
        <div className="fixed inset-0 bg-red-500 flex flex-col items-center justify-center text-white text-center p-6 z-50">
          <h1 className="text-6xl font-bold mb-4">FAILED</h1>
          <p className="text-3xl font-bold">{message}</p>
          <button onClick={() => { setStatus('idle'); setMessage(''); }} className="mt-12 bg-white text-red-600 px-8 py-4 rounded-lg font-bold text-xl">Try Again</button>
        </div>
      )}
    </div>
  )
}