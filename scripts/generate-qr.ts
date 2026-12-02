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

  const doc = new PDFDocument({ size: 'A4', margin: 30 })
  doc.pipe(fs.createWriteStream('cards.pdf'))

  let x = 40
  let y = 40
  const cardWidth = 240 
  const cardHeight = 135
  let col = 0

  for (const card of cards) {
    const qrDataUrl = await QRCode.toDataURL(card.token, { margin: 1, width: 600 })
    const qrImage = Buffer.from(qrDataUrl.split(',')[1], 'base64')

    // Draw border
    doc.rect(x, y, cardWidth, cardHeight).dash(5, { space: 5 }).stroke('#999999').undash()

    // QR Code
    doc.image(qrImage, x + 10, y + 10, { width: 110, height: 110 })

    // Text
    doc.fontSize(16).font('Helvetica-Bold').text(card.card_id, x + 130, y + 25)
    
    // NEW: The Random Manual Code
    doc.fontSize(10).font('Helvetica-Bold').text('MANUAL CODE:', x + 130, y + 55)
    doc.fontSize(18).font('Courier-Bold').text(card.manual_code, x + 130, y + 70)
    
    doc.fontSize(9).font('Helvetica').text(`Vendor: ${card.vendors.username}`, x + 130, y + 105)

    col++
    
    if (col % 2 === 0) {
      col = 0
      x = 40
      y += cardHeight + 20
      if (y + cardHeight > doc.page.height - 40) {
        doc.addPage()
        y = 40
      }
    } else {
      x += cardWidth + 30
    }
  }

  doc.end()
  console.log("PDF generated! Check cards.pdf")
}

generatePDF()