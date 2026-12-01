import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { createClient } from '@supabase/supabase-js'
import QRCode from 'qrcode'
import PDFDocument from 'pdfkit'
import fs from 'fs'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function generatePDF() {
  const { data: cards, error } = await supabase
    .from('cards')
    .select('*, vendors(username)')
    .order('card_id')

  if (error || !cards) {
    console.error("Error fetching cards:", error)
    return
  }

  // A4 page size
  const doc = new PDFDocument({ size: 'A4', margin: 30 })
  doc.pipe(fs.createWriteStream('cards.pdf'))

  let x = 40
  let y = 40
  // Standard business card size (in points: 1 inch = 72 points)
  // 3.5 inches wide = 252 points, 2 inches high = 144 points
  const cardWidth = 240 
  const cardHeight = 135
  let col = 0

  for (const card of cards) {
    // 1. GENERATE HIGH-RES QR CODE (600px) so it's never blurry
    const qrDataUrl = await QRCode.toDataURL(card.token, { margin: 1, width: 600 })
    const qrImage = Buffer.from(qrDataUrl.split(',')[1], 'base64')

    // 2. DRAW THE CARD BORDER (Dashed line so you know where to cut)
    doc.rect(x, y, cardWidth, cardHeight).dash(5, { space: 5 }).stroke('#999999').undash()

    // 3. PLACE THE QR CODE ON THE LEFT (About 1.5 inches wide)
    doc.image(qrImage, x + 10, y + 10, { width: 110, height: 110 })

    // 4. PLACE THE TEXT ON THE RIGHT
    doc.fontSize(16).font('Helvetica-Bold').text(card.card_id, x + 130, y + 40)
    doc.fontSize(10).font('Helvetica').text(`Vendor: ${card.vendors.username}`, x + 130, y + 65)
    doc.fontSize(8).font('Helvetica').text(`Convo 2026`, x + 130, y + 85)

    col++
    
    // 2 columns per row
    if (col % 2 === 0) {
      col = 0
      x = 40
      y += cardHeight + 20 // Move down to next row
      
      // If we hit the bottom of the page, add a new page
      if (y + cardHeight > doc.page.height - 40) {
        doc.addPage()
        y = 40
      }
    } else {
      x += cardWidth + 30 // Move to the right column
    }
  }

  doc.end()
  console.log("Business card PDF generated successfully! Check your project folder for cards.pdf")
}

generatePDF()