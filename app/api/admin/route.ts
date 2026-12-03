import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  try {
    const providedPin = req.headers.get('x-admin-pin')
    if (providedPin !== process.env.ADMIN_PIN) {
      return NextResponse.json({ error: 'Unauthorized: Incorrect PIN' }, { status: 401 })
    }

    const { data: vendors, error: vError } = await supabaseAdmin.from('vendors').select('*')
    const { data: cards, error: cError } = await supabaseAdmin.from('cards').select('*, vendors(username)').order('card_id')
    const { data: settings, error: sError } = await supabaseAdmin.from('settings').select('*').eq('id', 1).single()
    
    const { data: flags, error: fError } = await supabaseAdmin
      .from('card_flags')
      .select('*, cards(card_id, manual_code), vendors(username)')
      .order('created_at', { ascending: false })

    if (vError || cError || sError || fError) {
      console.error("Database Fetch Error:", { vError, cError, sError, fError })
      return NextResponse.json({ error: 'Failed to fetch data from database' }, { status: 500 })
    }

    return NextResponse.json({ vendors, cards, settings, flags })
  } catch (err: any) {
    return NextResponse.json({ error: "Server Crash: " + err.message }, { status: 500 })
  }
}