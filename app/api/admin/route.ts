import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// We use the Secret Key here because this runs on the secure server, not the browser
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET() {
  // Fetch all vendors
  const { data: vendors, error: vError } = await supabaseAdmin
    .from('vendors')
    .select('*')

  // Fetch all 120 cards, including the vendor's name for each card
  const { data: cards, error: cError } = await supabaseAdmin
    .from('cards')
    .select('*, vendors(username)')
    .order('card_id')

  if (vError || cError) {
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 })
  }

  return NextResponse.json({ vendors, cards })
}