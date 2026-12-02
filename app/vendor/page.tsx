'use client'
import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function VendorScanner() {
  const [vendorId, setVendorId] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error' | 'loading'>('loading')
  const [message, setMessage] = useState('')
  const scannerRef = useRef<Html5Qrcode | null>(null)
  
  // For manual entry & torch
  const [manualCode, setManualCode] = useState('')
  const [torchOn, setTorchOn] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('reset=true')) {
      localStorage.removeItem('vendor_id')
      localStorage.removeItem('vendor_name')
      window.location.href = '/vendor/login'
      return
    }

    const id = localStorage.getItem('vendor_id')
    if (!id) {
      window.location.href = '/vendor/login'
    } else {
      setVendorId(id)
      setStatus('idle')
    }
  }, [])

  useEffect(() => {
    if (status !== 'scanning') return

    const scanner = new Html5Qrcode("reader")
    scannerRef.current = scanner

    scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 250 } },
      async (decodedText) => {
        if (scanner.isScanning) {
          await scanner.stop()
        }
        await verifyCard(decodedText)
      },
      (errorMessage) => {}
    ).catch((err) => {
      console.error("Camera failed:", err)
      setStatus('error')
      setMessage("Camera error. Please ensure you allowed camera access.")
    })

    return () => {
      if (scanner.isScanning) {
        scanner.stop().catch(console.error)
      }
    }
  }, [status])

  async function verifyCard(inputToken: string) {
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: inputToken, vendor_id: vendorId })
      })
      
      const data = await res.json()

      if (data.success) {
        setStatus('success')
        setMessage(`SERVED: ${data.card_id}`)
      } else {
        setStatus('error')
        setMessage(data.error || "Invalid Card")
      }
    } catch (err) {
      setStatus('error')
      setMessage("Network error. Try again.")
    }
  }

  async function toggleTorch() {
    if (!scannerRef.current) return
    try {
      // This depends on the browser/device supporting the torch API
      const state = await scannerRef.current.getState()
      if (state === 2) { // 2 means SCANNING
        await scannerRef.current.applyVideoConstraints({
          // @ts-ignore
          advanced: [{ torch: !torchOn }]
        })
        setTorchOn(!torchOn)
      }
    } catch (err) {
      alert("Flashlight not supported on this device.")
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

  if (status === 'loading') return <div className="p-10 text-center text-xl font-bold text-gray-800">Checking login...</div>

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4">
      
      {status === 'idle' && (
        <div className="text-center flex flex-col gap-4 w-full max-w-sm">
          <button onClick={() => setStatus('scanning')} className="bg-blue-600 text-white text-2xl font-bold py-6 px-12 rounded-xl shadow-lg active:scale-95 transition">
            Start Scanning
          </button>
          
          <form onSubmit={handleManualSubmit} className="mt-8 bg-white p-4 rounded-xl shadow-sm border">
            <label className="block text-sm font-bold text-gray-700 mb-2">Card Damaged? Type it:</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                placeholder="e.g. V1-015" 
                value={manualCode}
                onChange={e => setManualCode(e.target.value)}
                className="flex-1 border p-2 rounded text-gray-900 font-mono uppercase"
              />
              <button type="submit" className="bg-gray-800 text-white font-bold px-4 rounded hover:bg-gray-900">
                Serve
              </button>
            </div>
          </form>

          <button onClick={handleLogout} className="text-red-500 font-medium underline mt-8">
            Log Out
          </button>
        </div>
      )}

      {status === 'scanning' && (
        <div className="w-full max-w-md bg-white p-4 rounded-xl shadow-lg relative">
          <h2 className="text-xl font-bold mb-4 text-center text-gray-800">Point camera at QR Code</h2>
          
          <div id="reader" className="w-full"></div>
          
          <div className="flex gap-2 mt-4">
            <button onClick={() => setStatus('idle')} className="flex-1 bg-gray-300 text-gray-800 py-3 rounded-lg font-bold">
              Cancel
            </button>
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
          <button onClick={() => { setStatus('idle'); setMessage(''); }} className="mt-12 bg-white text-green-600 px-8 py-4 rounded-lg font-bold text-xl">
            Scan Next
          </button>
        </div>
      )}

      {status === 'error' && (
        <div className="fixed inset-0 bg-red-500 flex flex-col items-center justify-center text-white text-center p-6 z-50">
          <h1 className="text-6xl font-bold mb-4">FAILED</h1>
          <p className="text-3xl font-bold">{message}</p>
          <button onClick={() => { setStatus('idle'); setMessage(''); }} className="mt-12 bg-white text-red-600 px-8 py-4 rounded-lg font-bold text-xl">
            Try Again
          </button>
        </div>
      )}

    </div>
  )
}