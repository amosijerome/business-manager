import { Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { AuthRequest } from '../types';
import prisma from '../config/database';

/**
 * GET /api/invoices/:id/pdf
 * Generates and streams a PDF for the given invoice.
 */
export const generateInvoicePdf = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const invoiceId = Number(req.params.id);

    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        customer: true,
        items: true,
        business: { select: { name: true } },
      },
    });

    if (!invoice) {
      res.status(404).json({ success: false, message: 'Invoice not found' });
      return;
    }

    // Stream PDF directly to response
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=invoice-${invoiceId}.pdf`
    );

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    doc.pipe(res);

    // ── Header ─────────────────────────────────────────────────────────────
    // Logo placeholder rectangle
    doc.rect(50, 50, 80, 50).stroke();
    doc.fontSize(9).text('Logo', 75, 70, { align: 'left' });

    // Business name
    doc
      .fontSize(14)
      .font('Helvetica-Bold')
      .text(invoice.business?.name ?? 'Your Business Name', 150, 55, {
        align: 'left',
      });

    // "INVOICE" title
    doc.fontSize(26).font('Helvetica-Bold').text('INVOICE', 50, 50, {
      align: 'right',
    });

    doc.moveDown(3);

    // ── Invoice metadata ───────────────────────────────────────────────────
    const metaTop = 115;
    doc.fontSize(10).font('Helvetica-Bold').text('Invoice Number:', 50, metaTop);
    doc
      .font('Helvetica')
      .text(invoice.invoiceNumber, 160, metaTop);

    doc.font('Helvetica-Bold').text('Invoice Date:', 50, metaTop + 16);
    doc
      .font('Helvetica')
      .text(invoice.invoiceDate.toISOString().split('T')[0], 160, metaTop + 16);

    doc.font('Helvetica-Bold').text('Due Date:', 50, metaTop + 32);
    doc
      .font('Helvetica')
      .text(invoice.dueDate.toISOString().split('T')[0], 160, metaTop + 32);

    doc.font('Helvetica-Bold').text('Status:', 50, metaTop + 48);
    doc.font('Helvetica').text(invoice.status.toUpperCase(), 160, metaTop + 48);

    // ── Customer details ───────────────────────────────────────────────────
    const custTop = metaTop + 80;
    doc.fontSize(11).font('Helvetica-Bold').text('Bill To:', 50, custTop);

    doc
      .fontSize(10)
      .font('Helvetica')
      .text(invoice.customer.fullName, 50, custTop + 15);

    if (invoice.customer.address) {
      doc.text(invoice.customer.address, 50, custTop + 29, { width: 220 });
    }

    if (invoice.customer.email) {
      doc.text(`Email: ${invoice.customer.email}`, 50, custTop + 55);
    }

    if (invoice.customer.phone) {
      doc.text(`Phone: ${invoice.customer.phone}`, 50, custTop + 69);
    }

    // ── Line-items table ───────────────────────────────────────────────────
    const tableTop = custTop + 110;
    const colDesc = 50;
    const colQty = 310;
    const colUnit = 370;
    const colTotal = 450;

    // Table header background
    doc.rect(50, tableTop - 5, 495, 20).fill('#2563EB');
    doc
      .fillColor('#ffffff')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text('Description', colDesc, tableTop)
      .text('Qty', colQty, tableTop)
      .text('Unit Price', colUnit, tableTop)
      .text('Total', colTotal, tableTop);

    doc.fillColor('#000000');

    let rowY = tableTop + 22;
    invoice.items.forEach((item, idx) => {
      if (idx % 2 === 0) {
        doc.rect(50, rowY - 3, 495, 18).fill('#f0f4ff');
      }
      doc.fillColor('#000000').font('Helvetica').fontSize(9);
      doc.text(item.description, colDesc, rowY, { width: 250 });
      doc.text(String(item.quantity), colQty, rowY);
      doc.text(Number(item.unitPrice).toFixed(2), colUnit, rowY);
      doc.text(Number(item.totalPrice).toFixed(2), colTotal, rowY);
      rowY += 18;
    });

    // ── Totals ─────────────────────────────────────────────────────────────
    rowY += 10;
    doc.moveTo(50, rowY).lineTo(545, rowY).stroke();
    rowY += 8;

    doc.font('Helvetica').fontSize(10);
    doc.text('Subtotal:', 370, rowY);
    doc.text(`${Number(invoice.subtotal).toFixed(2)}`, 460, rowY);
    rowY += 16;

    if (Number(invoice.discountAmount) > 0) {
      doc.text('Discount:', 370, rowY);
      doc.text(`-${Number(invoice.discountAmount).toFixed(2)}`, 460, rowY);
      rowY += 16;
    }

    if (Number(invoice.taxAmount) > 0) {
      doc.text('Tax:', 370, rowY);
      doc.text(`${Number(invoice.taxAmount).toFixed(2)}`, 460, rowY);
      rowY += 16;
    }

    doc.font('Helvetica-Bold');
    doc.text('Total:', 370, rowY);
    doc.text(`${Number(invoice.totalAmount).toFixed(2)}`, 460, rowY);
    rowY += 16;

    if (Number(invoice.paidAmount) > 0) {
      doc.font('Helvetica').text('Paid:', 370, rowY);
      doc.text(`${Number(invoice.paidAmount).toFixed(2)}`, 460, rowY);
      rowY += 16;
      doc.font('Helvetica-Bold').text('Balance Due:', 370, rowY);
      doc.text(`${Number(invoice.balance).toFixed(2)}`, 460, rowY);
    }

    // ── Footer ─────────────────────────────────────────────────────────────
    doc
      .fontSize(9)
      .font('Helvetica')
      .fillColor('#555555')
      .text(
        'Payment Terms: Due by the date shown above. Thank you for your business.',
        50,
        750,
        { align: 'center', width: 495 }
      );

    if (invoice.notes) {
      doc
        .fontSize(9)
        .fillColor('#333333')
        .text(`Notes: ${invoice.notes}`, 50, 765, { width: 495 });
    }

    doc.end();
  } catch (error) {
    next(error);
  }
};
