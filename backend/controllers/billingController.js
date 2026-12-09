const PDFDocument = require('pdfkit');
const Organisation = require('../models/Organisation');
const Movie = require('../models/Movie');
const ShowEntry = require('../models/ShowEntry');
const BillingRecord = require('../models/BillingRecord');
const Invoice = require('../models/Invoice');
const { computeMovieFee, isRunEnded, buildBillingMeter } = require('../utils/billing');
const { writeAudit } = require('../utils/audit');

const approvedTicketsFor = async (movieId) => {
  const rows = await ShowEntry.find({
    movie_id: movieId,
    status: { $in: ['approved', 'adjustment'] },
  }).select('billing_ticket_delta tickets_sold date');

  const tickets = rows.reduce(
    (sum, r) => sum + (Number(r.billing_ticket_delta ?? r.tickets_sold) || 0),
    0
  );
  const lastDate = rows.reduce((latest, r) => {
    const d = new Date(r.date).getTime();
    return d > latest ? d : latest;
  }, 0);

  return { tickets: Math.max(0, Math.round(tickets)), lastEntryDate: lastDate ? new Date(lastDate) : null, entries: rows.length };
};

// @desc    Billing meter for the current tenant
// @route   GET /api/billing/meter
// @access  Private (Admin)
const getMeter = async (req, res) => {
  try {
    const records = await BillingRecord.find({}).sort({ updatedAt: -1 });
    const meter = buildBillingMeter(records);
    return res.json({ meter, records });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load billing meter' });
  }
};

// @desc    Close a movie's run and compute its fee
// @route   POST /api/billing/close/:movie_id
// @access  Private (Admin)
const closeMovie = async (req, res) => {
  try {
    const org = await Organisation.findById(req.user.organisation_id).lean();
    const movie = await Movie.findOne({ movie_id: req.params.movie_id });
    if (!movie) return res.status(404).json({ message: 'Movie not found' });

    const { tickets, lastEntryDate } = await approvedTicketsFor(movie.movie_id);
    const ended = isRunEnded({
      closedByExhibitor: Boolean(req.body.closed_by_exhibitor),
      lastEntryDate,
      idleDays: org?.billing_config?.run_ended_idle_days ?? 7,
    });

    if (!ended.ended && !req.body.force) {
      return res.status(409).json({
        message: 'The run has not ended yet. Mark the theatre closed, wait for the idle period, or pass force=true.',
        last_entry_date: lastEntryDate,
      });
    }

    const config = org?.billing_config || {};
    const fee = computeMovieFee({
      approvedTickets: tickets,
      feePerTicket: config.fee_per_ticket ?? Number(process.env.PLATFORM_FEE_PER_TICKET) ?? 0.49,
      capEnabled: config.cap_enabled,
      capPerMovie: config.cap_per_movie,
      minimumFeeEnabled: config.minimum_fee_enabled,
      minimumFeePerRelease: config.minimum_fee_per_release,
    });

    const record = await BillingRecord.findOneAndUpdate(
      { movie_id: movie.movie_id },
      {
        $set: {
          movie_title: movie.title,
          approved_tickets: fee.approvedTickets,
          fee_per_ticket: fee.feePerTicket,
          raw_fee: fee.rawFee,
          cap_applied: fee.capApplied,
          minimum_applied: fee.minimumApplied,
          final_fee: fee.finalFee,
          run_ended_at: new Date(),
          run_ended_reason: ended.reason || 'manual',
        },
        $push: { journey: { at: new Date(), event: 'closed', detail: fee } },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await writeAudit({ req, action: 'billing.close_movie', entityType: 'BillingRecord', entityId: record._id, after: record.toObject() });
    return res.json({ message: 'Billing recorded', record });
  } catch (error) {
    console.error('[billing] close failed:', error.message);
    return res.status(500).json({ message: 'Could not compute billing' });
  }
};

// @desc    List billing records
// @route   GET /api/billing/records
// @access  Private (Admin)
const listRecords = async (req, res) => {
  try {
    const records = await BillingRecord.find({}).sort({ updatedAt: -1 });
    return res.json({ records, meter: buildBillingMeter(records) });
  } catch (error) {
    return res.status(500).json({ message: 'Could not load billing records' });
  }
};

// @desc    Create an invoice from accruing billing records
// @route   POST /api/billing/invoice
// @access  Private (Admin)
const createInvoice = async (req, res) => {
  try {
    const records = await BillingRecord.find({ status: 'accruing' });
    if (records.length === 0) return res.status(400).json({ message: 'There are no accruing records to invoice' });

    const subtotal = records.reduce((s, r) => s + Number(r.final_fee || 0), 0);
    const gstRate = Number(process.env.PLATFORM_GST_RATE ?? 0.18);
    const gstAmount = Math.round(subtotal * gstRate * 100) / 100;
    const platformGstin = process.env.PLATFORM_GSTIN || null;
    const count = await Invoice.countDocuments({});
    const invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const invoice = await Invoice.create({
      invoice_number: invoiceNumber,
      line_items: records.map((r) => ({
        movie_id: r.movie_id,
        movie_title: r.movie_title,
        approved_tickets: r.approved_tickets,
        fee_per_ticket: r.fee_per_ticket,
        amount: r.final_fee,
      })),
      subtotal: Math.round(subtotal * 100) / 100,
      gst_rate: gstRate,
      gst_amount: gstAmount,
      total: Math.round((subtotal + gstAmount) * 100) / 100,
      platform_gstin: platformGstin,
      gstin_configured: Boolean(platformGstin),
      status: 'issued',
    });

    await BillingRecord.updateMany(
      { _id: { $in: records.map((r) => r._id) } },
      { $set: { status: 'invoiced', invoice_id: invoice._id }, $push: { journey: { at: new Date(), event: 'invoiced' } } }
    );

    await writeAudit({ req, action: 'billing.invoice.create', entityType: 'Invoice', entityId: invoice._id, after: invoice.toObject() });

    return res.status(201).json({
      message: platformGstin
        ? 'Invoice created'
        : 'Invoice created without a platform GSTIN. Set PLATFORM_GSTIN before issuing a GST-compliant invoice.',
      invoice,
    });
  } catch (error) {
    console.error('[billing] invoice failed:', error.message);
    return res.status(500).json({ message: 'Could not create invoice' });
  }
};

// @desc    Download an invoice PDF
// @route   GET /api/billing/invoice/:id/pdf
// @access  Private (Admin)
const downloadInvoicePDF = async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id });
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });
    const org = await Organisation.findById(req.user.organisation_id).lean();

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}.pdf"`);
    doc.pipe(res);

    doc.fontSize(18).font('Helvetica-Bold').text('PLATFORM INVOICE', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text(`Invoice: ${invoice.invoice_number}`);
    doc.text(`Issued: ${new Date(invoice.issued_at).toLocaleDateString('en-IN')}`);
    doc.text(`Billed to: ${org?.name || 'Distributor'}`);
    doc.moveDown();

    if (!invoice.gstin_configured) {
      doc.fillColor('#b91c1c').text('WARNING: Platform GSTIN is not configured. This is not a valid GST invoice.', { align: 'center' });
      doc.fillColor('black');
      doc.moveDown();
    }

    doc.font('Helvetica-Bold').text('Lines', { underline: true });
    invoice.line_items.forEach((line) => {
      doc.font('Helvetica').text(`${line.movie_title || line.movie_id} — ${line.approved_tickets} tickets × ₹${line.fee_per_ticket} = ₹${line.amount}`);
    });

    doc.moveDown();
    doc.font('Helvetica-Bold').text(`Subtotal: ₹${invoice.subtotal}`);
    doc.text(`GST (${Math.round(invoice.gst_rate * 100)}%): ₹${invoice.gst_amount}`);
    doc.text(`Total: ₹${invoice.total}`);

    doc.moveDown(2);
    doc.fontSize(8).fillColor('#666').text('System-generated by MEDMS. Platform fee is billed per verified ticket.', { align: 'center' });
    doc.end();
  } catch (error) {
    return res.status(500).json({ message: 'Could not render invoice' });
  }
};

// @desc    Billing export (CSV)
// @route   GET /api/billing/export.csv
// @access  Private (Admin)
const exportBillingCSV = async (req, res) => {
  try {
    const records = await BillingRecord.find({}).sort({ updatedAt: -1 });
    const header = 'movie_id,movie_title,approved_tickets,fee_per_ticket,raw_fee,cap_applied,minimum_applied,final_fee,status';
    const rows = records.map((r) =>
      [r.movie_id, `"${(r.movie_title || '').replace(/"/g, '""')}"`, r.approved_tickets, r.fee_per_ticket, r.raw_fee, r.cap_applied, r.minimum_applied, r.final_fee, r.status].join(',')
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="billing_${Date.now()}.csv"`);
    res.send([header, ...rows].join('\n'));
  } catch (error) {
    return res.status(500).json({ message: 'Could not export billing' });
  }
};

module.exports = { getMeter, closeMovie, listRecords, createInvoice, downloadInvoicePDF, exportBillingCSV };
