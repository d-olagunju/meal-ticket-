import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const providedPin = req.headers.get('x-admin-pin')
    if (providedPin !== process.env.ADMIN_PIN) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { cardId, status } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // If status is 'redeemed', set the time. If 'unused', clear the time.
    const updates = status === 'redeemed' 
      ? { status: 'redeemed', redeemed_at: new Date().toISOString() }
      : { status: 'unused', redeemed_at: null }

    const { error } = await supabaseAdmin.from('cards').update(updates).eq('id', cardId)

    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}