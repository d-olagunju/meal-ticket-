'use client'
import { useEffect, useState } from 'react'

type Vendor = { id: string; username: string; status: string }
type Card = { id: string; card_id: string; status: string; vendors: { username: string } | null }

export default function AdminDashboard() {
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [loading, setLoading] = useState(true)

  async function fetchData() {
    try {
      const res = await fetch('/api/admin')
      const data = await res.json()
      if (data.vendors) setVendors(data.vendors)
      if (data.cards) setCards(data.cards)
    } catch (err) {
      console.error("Failed to load data", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // Function to Approve or Reject a vendor
  async function updateVendorStatus(vendorId: string, newStatus: string) {
    await fetch('/api/admin/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendorId, status: newStatus })
    })
    fetchData() // Refresh the table
  }

  if (loading) return <div className="p-10 text-center text-xl font-medium">Loading Master Dashboard...</div>

  const redeemedCount = cards.filter(c => c.status === 'redeemed').length
  const pendingVendors = vendors.filter(v => v.status === 'pending_approval')

  return (
    <div className="p-8 max-w-6xl mx-auto text-gray-800">
      <h1 className="text-3xl font-bold mb-8">Convo Master Dashboard</h1>

      {/* Top Stats */}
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

      {/* Vendor Summary Table */}
      <h2 className="text-xl font-bold mb-4">Vendor Management</h2>
      <div className="border rounded-lg overflow-hidden shadow-sm bg-white mb-10">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4 border-b font-semibold text-gray-700">Vendor Name</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center">Total Cards</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center text-green-700">Used</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center text-blue-700">Unused</th>
              <th className="p-4 border-b font-semibold text-gray-700 text-center">Status & Actions</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map(v => {
              const vendorCards = cards.filter(c => c.vendors?.username === v.username)
              const used = vendorCards.filter(c => c.status === 'redeemed').length
              const unused = vendorCards.filter(c => c.status === 'unused').length

              return (
                <tr key={v.id} className="border-b hover:bg-gray-50">
                  <td className="p-4 font-bold">{v.username}</td>
                  <td className="p-4 text-center font-medium bg-gray-50">{vendorCards.length}</td>
                  <td className="p-4 text-center"><span className="bg-green-100 text-green-800 px-3 py-1 rounded-full font-bold">{used}</span></td>
                  <td className="p-4 text-center"><span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-bold">{unused}</span></td>
                  <td className="p-4 text-center">
                    {v.status === 'pending_approval' ? (
                      <div className="flex gap-2 justify-center">
                        <button onClick={() => updateVendorStatus(v.id, 'active')} className="bg-green-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-green-700">Approve</button>
                        <button onClick={() => updateVendorStatus(v.id, 'disabled')} className="bg-red-600 text-white px-3 py-1 rounded text-sm font-bold hover:bg-red-700">Reject</button>
                      </div>
                    ) : (
                      <span className={`px-3 py-1 rounded-full font-bold text-sm ${v.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {v.status.toUpperCase()}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* All Cards Table */}
      <h2 className="text-xl font-bold mb-4">All 120 Cards Status</h2>
      <div className="border rounded-lg overflow-hidden shadow-sm bg-white max-h-[500px] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gray-100 sticky top-0">
            <tr>
              <th className="p-3 border-b font-semibold text-gray-700">Card ID</th>
              <th className="p-3 border-b font-semibold text-gray-700">Assigned Vendor</th>
              <th className="p-3 border-b font-semibold text-gray-700">Status</th>
            </tr>
          </thead>
          <tbody>
            {cards.map(card => (
              <tr key={card.id} className="border-b hover:bg-gray-50">
                <td className="p-3 font-mono text-sm">{card.card_id}</td>
                <td className="p-3 text-sm">{card.vendors?.username || 'Unknown'}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded text-xs font-bold ${card.status === 'redeemed' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`}>
                    {card.status.toUpperCase()}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}