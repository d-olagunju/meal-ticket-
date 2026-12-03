import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: settings } = await supabaseAdmin
    .from('settings')
    .select('app_name, logo_url, primary_color')
    .eq('id', 1)
    .single()

  return NextResponse.json({ settings })
}