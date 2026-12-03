import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { manual_code, vendor_id, reason } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Find the card by the manual code
    const { data: card, error } = await supabaseAdmin
      .from('cards')
      .select('id')
      .eq('manual_code', manual_code.toUpperCase())
      .single()

    if (error || !card) {
      return NextResponse.json({ success: false, error: "Card code not found" })
    }

    // 2. Create the flag
    const { error: flagError } = await supabaseAdmin
      .from('card_flags')
      .insert({ card_id: card.id, vendor_id, reason })

    if (flagError) throw flagError

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}