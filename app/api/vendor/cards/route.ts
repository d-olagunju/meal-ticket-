import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { vendor_id } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Fetch only this vendor's cards
    const { data: cards, error } = await supabaseAdmin
      .from('cards')
      .select('id, card_id, token, manual_code, status')
      .eq('vendor_id', vendor_id)

    if (error) throw error

    return NextResponse.json({ success: true, cards })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}