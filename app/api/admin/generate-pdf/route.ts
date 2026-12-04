import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import QRCode from 'qrcode'
import PDFDocument from 'pdfkit'

export const runtime = 'nodejs'
export const maxDuration = 60 // Allow Vercel to take up to 60s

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

    const { data: cards, error } = await supabaseAdmin
      .from('cards')
      .select('*, vendors(username)')
      .order('card_id')

    if (error || !cards) {
      return NextResponse.json({ error: 'Failed to fetch cards' }, { status: 500 })
    }

    const doc = new PDFDocument({ size: 'A4', margin: 30 })
    const chunks: any[] = []
    
    doc.on('data', (chunk) => chunks.push(chunk))
    
    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', (err) => reject(err))

      let x = 40
      let y = 40
      const cardWidth = 240 
      const cardHeight = 135
      let col = 0

      const processCards = async () => {
        try {
          for (const card of cards) {
            // Use toBuffer (much faster than toDataURL) and smaller width (250px)
            const qrBuffer = await QRCode.toBuffer(card.token, { margin: 1, width: 250 })

            doc.rect(x, y, cardWidth, cardHeight).dash(5, { space: 5 }).stroke('#999999').undash()
            doc.image(qrBuffer, x + 10, y + 10, { width: 110, height: 110 })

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
        } catch (err) {
          reject(err)
        }
      }
      
      processCards()
    })

    // Return as a standard Response with Uint8Array
    return new Response(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="convo_cards.pdf"',
      },
    })
  } catch (err: any) {
    console.error("PDF Error:", err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}