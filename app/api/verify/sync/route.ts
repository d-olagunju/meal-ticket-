import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { queue, vendor_id } = await req.json()

    if (!queue || queue.length === 0) return NextResponse.json({ success: true })

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // We loop through the offline scans and update them in the database
    for (const item of queue) {
      // Check if the card is still unused in the DB (in case they scanned it on another phone)
      const { data: card } = await supabaseAdmin
        .from('cards')
        .select('status, vendor_id')
        .eq('id', item.card_id)
        .single()

      if (card && card.status === 'unused' && card.vendor_id === vendor_id) {
        await supabaseAdmin
          .from('cards')
          .update({ status: 'redeemed', redeemed_at: item.redeemed_at })
          .eq('id', item.card_id)
      }
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}