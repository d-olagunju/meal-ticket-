import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { vendorId, action, customCode } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    if (action === 'generate_code') {
      // Generate a random 6-digit code if they didn't provide one
      const newCode = customCode || Math.floor(100000 + Math.random() * 900000).toString()
      await supabaseAdmin.from('vendors').update({ setup_code: newCode }).eq('id', vendorId)
      return NextResponse.json({ success: true, code: newCode })
    }

    if (action === 'reset_account') {
      // Reset everything and force them back to setup
      const newCode = Math.floor(100000 + Math.random() * 900000).toString()
      await supabaseAdmin.from('vendors').update({ 
        status: 'pending_approval',
        setup_code: newCode,
        password_hash: 'temp',
        plain_password: null
      }).eq('id', vendorId)
      return NextResponse.json({ success: true, code: newCode })
    }

    return NextResponse.json({ success: false, error: "Unknown action" })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}