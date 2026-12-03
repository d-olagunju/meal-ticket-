import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'

const hashPassword = (password: string) => crypto.createHash('sha256').update(password).digest('hex')

export async function POST(req: Request) {
  try {
    const { username, password, setupCode, deviceToken } = await req.json()

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // --- FIRST TIME SETUP ---
    if (setupCode) {
      // 1. Find the account using the setup code
      const { data: vendor, error } = await supabaseAdmin
        .from('vendors')
        .select('*')
        .eq('setup_code', setupCode)
        .single()

      if (error || !vendor) {
        return NextResponse.json({ success: false, error: "Invalid setup code" })
      }
      
      if (vendor.status === 'active') {
        return NextResponse.json({ success: false, error: "This code has already been used." })
      }

      // 2. Check if the requested new username is already taken
      const { data: existingName } = await supabaseAdmin
        .from('vendors')
        .select('id')
        .eq('username', username)
        .single()

      if (existingName) {
        return NextResponse.json({ success: false, error: "That username is already taken. Please choose another." })
      }

      // 3. Save their new custom username, password, and lock it
      const { error: updateError } = await supabaseAdmin.from('vendors').update({ 
          username: username, // Their new custom name!
          password_hash: hashPassword(password), 
          plain_password: password,
          setup_code: null, // Burn the setup code
          status: 'pending_approval' 
        }).eq('id', vendor.id)

      if (updateError) throw updateError
      return NextResponse.json({ success: true, message: "Account setup complete." })
    }

    // --- NORMAL LOGIN ---
    const { data: vendor, error } = await supabaseAdmin.from('vendors').select('*').eq('username', username).single()

    if (error || !vendor) {
      return NextResponse.json({ success: false, error: "Vendor not found" })
    }

    if (vendor.password_hash !== hashPassword(password)) {
      return NextResponse.json({ success: false, error: "Incorrect password" })
    }

    if (vendor.status === 'pending_approval') {
      return NextResponse.json({ success: false, error: "Your account is pending approval." })
    }

    if (vendor.status === 'disabled') {
      return NextResponse.json({ success: false, error: "This account has been disabled." })
    }

    return NextResponse.json({ success: true, vendor: { id: vendor.id, username: vendor.username } })

  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message })
  }
}