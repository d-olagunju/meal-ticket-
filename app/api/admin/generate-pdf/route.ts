import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import QRCode from 'qrcode'
import PDFDocument from 'pdfkit'

export const runtime = 'nodejs' // Force Node.js runtime for PDFKit

export async function POST(req: Request) {
  try {
    const providedPin = req.headers.get('x-admin-pin')
    if (providedPin !== process.env.ADMIN_PIN) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // 1. Fetch all cards
    const { data: cards, error } = await supabaseAdmin
      .from('cards')
      .select('*, vendors(username)')
      .order('card_id')

    if (error || !cards) {
      return NextResponse.json({ error: 'Failed to fetch cards' }, { status: 500 })
    }

    // 2. Create the PDF in memory
    const doc = new PDFDocument({ size: 'A4', margin: 30 })
    const chunks: any[] = []
    
    doc.on('data', (chunk) => chunks.push(chunk))
    
    // Return a promise that resolves when the PDF is fully generated
    const pdfBuffer = await new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)))

      let x = 40
      let y = 40
      const cardWidth = 240 
      const cardHeight = 135
      let col = 0

      // We need to process the cards asynchronously because of QRCode.toDataURL
      const processCards = async () => {
        for (const card of cards) {
          const qrDataUrl = await QRCode.toDataURL(card.token, { margin: 1, width: 600 })
          const qrImage = Buffer.from(qrDataUrl.split(',')[1], 'base64')

          // Draw border
          doc.rect(x, y, cardWidth, cardHeight).dash(5, { space: 5 }).stroke('#999999').undash()

          // QR Code
          doc.image(qrImage, x + 10, y + 10, { width: 110, height: 110 })

          // Text
          doc.fontSize(16).font('Helvetica-Bold').text(card.card_id, x + 130, y + 25)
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
      }
      
      processCards()
    })

    // 3. Send the PDF back to the browser as a download
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="convo_cards.pdf"',
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}