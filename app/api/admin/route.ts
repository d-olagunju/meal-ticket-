import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(req: Request) {
  // Check the PIN in the request headers
  const providedPin = req.headers.get('x-admin-pin')
  if (providedPin !== process.env.ADMIN_PIN) {
    return NextResponse.json({ error: 'Unauthorized: Incorrect PIN' }, { status: 401 })
  }

  const { data: vendors, error: vError } = await supabaseAdmin.from('vendors').select('*')
  const { data: cards, error: cError } = await supabaseAdmin.from('cards').select('*, vendors(username)').order('card_id')

  if (vError || cError) {
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 })
  }

  return NextResponse.json({ vendors, cards })
}