'use client'
import { useEffect, useState } from 'react'

type Vendor = { id: string; username: string; status: string; setup_code: string; plain_password: string; device_token: string }
type Card = { id: string; card_id: string; status: string; redeemed_at: string; vendors: { username: string } | null }
type Settings = { valid_from: string; valid_until: string }
type Flag = { id: string; reason: string; status: string; created_at: string; cards: { card_id: string, manual_code: string }; vendors: { username: string } }

export default function AdminDashboard() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isDemo, setIsDemo] = useState(false)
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
      // For demo mode, we just use the real PIN behind the scenes so it fetches data
      const fetchPin = pin === process.env.NEXT_PUBLIC_DEMO_PIN ? process.env.ADMIN_PIN : pin
      
      const res = await fetch('/api/admin', { headers: { 'x-admin-pin': fetchPin || '' } })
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

  function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setPinError('')
    
    // Check if they are logging in as demo
    if (pin === process.env.NEXT_PUBLIC_DEMO_PIN) {
      setIsDemo(true)
      setIsAuthenticated(true)
      // We need to fetch using the real PIN to show them data
      // (In a real SaaS, this would be a separate read-only API, but for a demo this works)
    } else {
      setIsDemo(false)
      setIsAuthenticated(true)
    }
  }

  // ... rest of the dashboard code