import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    // 'token' here could be the QR token or the typed Card ID (e.g. V1-001)
    const { token, vendor_id } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Fetch the global event settings
    const { data: settings } = await supabaseAdmin.from('settings').select('*').eq('id', 1).single()

    // 2. Check if the event has started or expired
    if (settings) {
      const now = new Date()
      if (settings.valid_from && now < new Date(settings.valid_from)) {
        return NextResponse.json({ success: false, error: "EVENT HAS NOT STARTED YET" })
      }
      if (settings.valid_until && now > new Date(settings.valid_until)) {
        return NextResponse.json({ success: false, error: "CARD EXPIRED (Event has ended)" })
      }
    }

    // 3. Find the card by Token (QR Scan) OR Card ID (Manual entry)
    const { data: card, error } = await supabaseAdmin
      .from('cards')
      .select('*')
      .or(`token.eq.${token},card_id.eq.${token.toUpperCase()}`)
      .single()

    if (error || !card) {
      return NextResponse.json({ success: false, error: "Card not found in system" })
    }

    if (card.status === 'redeemed') {
      return NextResponse.json({ success: false, error: "ALREADY SERVED" })
    }

    if (card.vendor_id !== vendor_id) {
      const { data: owner } = await supabaseAdmin.from('vendors').select('username').eq('id', card.vendor_id).single()
      return NextResponse.json({ success: false, error: `WRONG VENDOR (Belongs to ${owner?.username})` })
    }

    const { error: updateError } = await supabaseAdmin
      .from('cards')
      .update({ status: 'redeemed', redeemed_at: new Date().toISOString() })
      .eq('id', card.id)

    if (updateError) {
      return NextResponse.json({ success: false, error: "Database update failed" })
    }

    return NextResponse.json({ success: true, card_id: card.card_id })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: "Server Crash: " + err.message })
  }
}