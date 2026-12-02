import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { token, vendor_id } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Find the card using the scanned token
    const { data: card, error } = await supabaseAdmin
      .from('cards')
      .select('*')
      .eq('token', token)
      .single()

    if (error || !card) {
      return NextResponse.json({ success: false, error: "Card not found in system" })
    }

    // 2. Check if it's already been used
    if (card.status === 'redeemed') {
      return NextResponse.json({ success: false, error: "ALREADY SERVED" })
    }

    // 3. Check if it belongs to the vendor who is scanning it
    if (card.vendor_id !== vendor_id) {
      const { data: owner } = await supabaseAdmin
        .from('vendors')
        .select('username')
        .eq('id', card.vendor_id)
        .single()
        
      return NextResponse.json({ 
        success: false, 
        error: `WRONG VENDOR (Belongs to ${owner?.username})` 
      })
    }

    // 4. Mark the card as redeemed
    const { error: updateError } = await supabaseAdmin
      .from('cards')
      .update({ status: 'redeemed', redeemed_at: new Date().toISOString() })
      .eq('id', card.id)

    if (updateError) {
      return NextResponse.json({ success: false, error: "Database update failed" })
    }

    // 5. Return success
    return NextResponse.json({ success: true, card_id: card.card_id })
    
  } catch (err: any) {
    return NextResponse.json({ success: false, error: "Server Crash: " + err.message })
  }
}