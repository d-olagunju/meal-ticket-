import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'

// Simple hash function for MVP security
const hashPassword = (password: string) => crypto.createHash('sha256').update(password).digest('hex')

export async function POST(req: Request) {
  try {
    const { username, password, setupCode } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Find the vendor
    const { data: vendor, error } = await supabaseAdmin
      .from('vendors')
      .select('*')
      .eq('username', username)
      .single()

    if (error || !vendor) {
      return NextResponse.json({ success: false, error: "Vendor not found" })
    }

    // 2. FIRST TIME SETUP (Using the setup code)
    if (setupCode) {
      if (vendor.setup_code !== setupCode) {
        return NextResponse.json({ success: false, error: "Invalid setup code" })
      }
      if (vendor.status === 'active') {
        return NextResponse.json({ success: false, error: "Vendor already set up. Please log in." })
      }

      // Save their new password and lock the account (pending your approval)
      const { error: updateError } = await supabaseAdmin
        .from('vendors')
        .update({ 
          password_hash: hashPassword(password), 
          setup_code: null, // Burn the setup code
          status: 'pending_approval' 
        })
        .eq('id', vendor.id)

      if (updateError) throw updateError

      return NextResponse.json({ success: true, message: "Account setup complete. Waiting for Master Admin approval." })
    }

    // 3. NORMAL LOGIN
    if (vendor.password_hash !== hashPassword(password)) {
      return NextResponse.json({ success: false, error: "Incorrect password" })
    }

    if (vendor.status === 'pending_approval') {
      return NextResponse.json({ success: false, error: "Your account is pending Master Admin approval." })
    }

    if (vendor.status === 'disabled') {
      return NextResponse.json({ success: false, error: "This account has been disabled." })
    }

    // Success! Return the vendor ID to save on the phone
    return NextResponse.json({ success: true, vendor: { id: vendor.id, username: vendor.username } })

  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}