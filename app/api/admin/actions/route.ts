import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const providedPin = req.headers.get('x-admin-pin')
    if (providedPin !== process.env.ADMIN_PIN) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { vendorId, action, customCode } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    if (action === 'generate_code') {
      const newCode = customCode || Math.floor(100000 + Math.random() * 900000).toString()
      await supabaseAdmin.from('vendors').update({ setup_code: newCode }).eq('id', vendorId)
      return NextResponse.json({ success: true, code: newCode })
    }

    if (action === 'reset_account') {
      const newCode = Math.floor(100000 + Math.random() * 900000).toString()
      await supabaseAdmin.from('vendors').update({ 
        status: 'pending_approval',
        setup_code: newCode,
        password_hash: 'temp',
        plain_password: null,
        device_token: null
      }).eq('id', vendorId)
      return NextResponse.json({ success: true, code: newCode })
    }

    if (action === 'reset_device') {
      await supabaseAdmin.from('vendors').update({ device_token: null }).eq('id', vendorId)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ success: false, error: "Unknown action" })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}