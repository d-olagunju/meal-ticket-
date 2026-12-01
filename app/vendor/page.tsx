'use client'
import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function VendorScanner() {
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const scannerRef = useRef<Html5Qrcode | null>(null)

  useEffect(() => {
    if (status !== 'scanning') return

    // Use the core Html5Qrcode class instead of the Scanner wrapper
    const scanner = new Html5Qrcode("reader")
    scannerRef.current = scanner

    scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 250 } },
      async (decodedText) => {
        // 1. Stop the camera immediately when a code is found
        if (scanner.isScanning) {
          await scanner.stop()
        }
        // 2. Verify with the backend
        await verifyCard(decodedText)
      },
      (errorMessage) => {
        // This continuously fires when no QR code is in view. We ignore it.
      }
    ).catch((err) => {
      // If the camera fails to start (e.g. permission denied or not HTTPS)
      console.error("Camera failed to start:", err)
      setStatus('error')
      setMessage("Camera error. Please ensure you are on HTTPS and allowed camera access.")
    })

    return () => {
      // Cleanup when leaving the page
      if (scanner.isScanning) {
        scanner.stop().catch(console.error)
      }
    }
  }, [status])

  async function verifyCard(token: string) {
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, vendor_id: "temp_test_id" }) 
      })
      
      // Read the raw text first to see if it's an HTML error page
      const text = await res.text()
      
      let data;
      try {
        data = JSON.parse(text)
      } catch (e) {
        // If it fails to parse, show the exact HTML text in the error message
        throw new Error(`Server returned HTML (Status ${res.status}): ${text.slice(0, 50)}...`)
      }

      if (data.success) {
        setStatus('success')
        setMessage(`SERVED: ${data.card_id}`)
      } else {
        setStatus('error')
        setMessage(data.error || "Invalid Card")
      }
    } catch (err: any) {
      setStatus('error')
      setMessage(err.message || "Network error. Try again.")
    }
  }
  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center p-4">
      
      {status === 'idle' && (
        <button 
          onClick={() => setStatus('scanning')}
          className="bg-blue-600 text-white text-2xl font-bold py-6 px-12 rounded-xl shadow-lg active:scale-95 transition"
        >
          Start Scanning
        </button>
      )}

      {status === 'scanning' && (
        <div className="w-full max-w-md bg-white p-4 rounded-xl shadow-lg">
          <h2 className="text-xl font-bold mb-4 text-center">Point camera at QR Code</h2>
          {/* The camera video will be injected into this div */}
          <div id="reader" className="w-full"></div>
          <button 
            onClick={() => setStatus('idle')}
            className="mt-4 w-full bg-gray-300 text-gray-800 py-3 rounded-lg font-bold"
          >
            Cancel
          </button>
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