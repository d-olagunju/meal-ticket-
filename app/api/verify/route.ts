import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { token } = await req.json()

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ 
        success: false, 
        error: "Server Config Error: Missing Environment Variables." 
      })
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey)

    const { data: card, error } = await supabaseAdmin
      .from('cards')
      .select('*')
      .eq('token', token)
      .single()

    if (error || !card) {
      return NextResponse.json({ success: false, error: "Card not found in system" })
    }

    if (card.status === 'redeemed') {
      return NextResponse.json({ success: false, error: "ALREADY SERVED" })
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