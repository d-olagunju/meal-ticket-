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
  
  // Offline states
  const [isOnline, setIsOnline] = useState(true)
  const [offlineCards, setOfflineCards] = useState<any[]>([])

  useEffect(() => {
    const id = localStorage.getItem('vendor_id')
    if (!id) {
      window.location.href = '/vendor/login'
    } else {
      setVendorId(id)
      setStatus('idle')
      loadOfflineCards(id)
    }

    // Monitor internet connection
    const handleOnline = () => { setIsOnline(true); syncQueue(); }
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    setIsOnline(navigator.onLine)

    // Sync every 10 seconds in the background
    const interval = setInterval(syncQueue, 10000)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearInterval(interval)
    }
  }, [])

  // Fetch cards from DB and save to localStorage
  async function loadOfflineCards(id: string) {
    try {
      const res = await fetch('/api/vendor/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor_id: id })
      })
      const data = await res.json()
      if (data.success) {
        localStorage.setItem('offline_cards', JSON.stringify(data.cards))
        setOfflineCards(data.cards)
      }
    } catch (err) {
      // If network fails, load the old saved cards from memory
      const saved = localStorage.getItem('offline_cards')
      if (saved) setOfflineCards(JSON.parse(saved))
    }
  }

  // Send queued scans to the database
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
      // Clear queue on success
      localStorage.setItem('sync_queue', JSON.stringify([]))
      // Refresh offline cards
      if (vendorId) loadOfflineCards(vendorId)
    } catch (err) {
      console.log("Sync failed, will try again")
    }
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
    // 1. Check the phone's offline memory first!
    const currentCards = JSON.parse(localStorage.getItem('offline_cards') || '[]')
    
    // Find the card by Token (QR) or Manual Code
    const card = currentCards.find((c: any) => 
      c.token === inputToken || c.manual_code === inputToken.toUpperCase()
    )

    if (!card) {
      playSound('error')
      setStatus('error')
      setMessage("Invalid Card (Not yours or not found)")
      return
    }

    if (card.status === 'redeemed') {
      playSound('error')
      setStatus('error')
      setMessage("ALREADY SERVED")
      return
    }

    // 2. Mark it as used locally
    const updatedCards = currentCards.map((c: any) => 
      c.id === card.id ? { ...c, status: 'redeemed' } : c
    )
    localStorage.setItem('offline_cards', JSON.stringify(updatedCards))
    setOfflineCards(updatedCards)

    // 3. Add to Sync Queue
    const queue = JSON.parse(localStorage.getItem('sync_queue') || '[]')
    queue.push({ card_id: card.id, redeemed_at: new Date().toISOString() })
    localStorage.setItem('sync_queue', JSON.stringify(queue))

    // 4. Turn green instantly
    playSound('success')
    setStatus('success')
    setMessage(`SERVED: ${card.card_id}`)

    // 5. Try to sync in the background
    syncQueue()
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
    } catch (err) {
      alert("Flashlight not supported.")
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!manualCode.trim()) return
    if (scannerRef.current && scannerRef.current.isScanning) {
      scannerRef.current.stop().catch(console.error)
    }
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
      setStatus('error')
      setMessage("Camera error. Ensure you allowed camera access.")
    })
    return () => { if (scanner.isScanning) scanner.stop().catch(console.error) }
  }, [status])

  if (status === 'loading') return <div className="p-10 text-center text-xl font-bold text-gray-800">Checking login...</div>

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4">
      
      {/* Connection Status Banner */}
      <div className={`fixed top-0 left-0 right-0 text-center py-1 text-xs font-bold text-white z-50 ${isOnline ? 'bg-green-600' : 'bg-red-600'}`}>
        {isOnline ? 'ONLINE (Syncing...)' : 'OFFLINE MODE (Saved to phone)'}
      </div>

      {status === 'idle' && (
        <div className="text-center flex flex-col gap-4 w-full max-w-sm mt-6">
          <button onClick={handleStartScan} className="bg-blue-600 text-white text-2xl font-bold py-6 px-12 rounded-xl shadow-lg active:scale-95 transition">
            Start Scanning
          </button>
          
          <form onSubmit={handleManualSubmit} className="mt-8 bg-white p-4 rounded-xl shadow-sm border">
            <label className="block text-sm font-bold text-gray-700 mb-2">Card Damaged? Type it:</label>
            <div className="flex gap-2">
              <input 
                type="text" placeholder="e.g. A7B9C2K4" value={manualCode}
                onChange={e => setManualCode(e.target.value)}
                className="flex-1 border p-2 rounded text-gray-900 font-mono uppercase text-center font-bold tracking-widest"
              />
              <button type="submit" className="bg-gray-800 text-white font-bold px-4 rounded hover:bg-gray-900">Serve</button>
            </div>
          </form>

          <button onClick={handleLogout} className="text-red-500 font-medium underline mt-8">Log Out</button>
        </div>
      )}

      {status === 'scanning' && (
        <div className="w-full max-w-md bg-white p-4 rounded-xl shadow-lg relative mt-6">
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