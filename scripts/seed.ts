import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function seed() {
  console.log("Creating 4 vendors...")
  const vendorsToCreate = [
    { username: 'vendor_a', password_hash: 'temp', setup_code: '111111', status: 'pending_approval' },
    { username: 'vendor_b', password_hash: 'temp', setup_code: '222222', status: 'pending_approval' },
    { username: 'vendor_c', password_hash: 'temp', setup_code: '333333', status: 'pending_approval' },
    { username: 'vendor_d', password_hash: 'temp', setup_code: '444444', status: 'pending_approval' }
  ]

  const { data: vendors, error: vError } = await supabase.from('vendors').insert(vendorsToCreate).select()
  
  if (vError) {
    console.error("Error creating vendors:", vError)
    return
  }

  console.log("Vendors created successfully!")

  console.log("Generating 120 cards...")
  const cardsToCreate = []
  
  for (let v = 0; v < 4; v++) {
    for (let c = 1; c <= 30; c++) {
      const card_number = `V${v + 1}-${String(c).padStart(3, '0')}`
      cardsToCreate.push({
        card_id: card_number,
        vendor_id: vendors[v].id,
        token: crypto.randomUUID(),
        status: 'unused'
      })
    }
  }

  const { error: cError } = await supabase.from('cards').insert(cardsToCreate)
  
  if (cError) {
    console.error("Error creating cards:", cError)
  } else {
    console.log("120 cards created successfully!")
    console.log("Setup codes for vendors:")
    vendors.forEach(v => console.log(`${v.username}: ${v.setup_code}`))
  }
}

seed()