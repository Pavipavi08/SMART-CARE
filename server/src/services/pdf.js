import PDFDocument from 'pdfkit';
import { query } from '../config/db.js';

// Generates a lab report PDF for a booking and stores it under uploads/reports.
export async function generateLabReportPdf(bookingId) {
  const { rows: bookingRows } = await query(
    `SELECT b.*, u.full_name AS patient_name, u.phone, p.blood_group
     FROM lab_test_bookings b
     JOIN patients p ON p.id = b.patient_id
     JOIN users u ON u.id = p.user_id
     WHERE b.id = $1`, [bookingId]
  );
  const booking = bookingRows[0];
  if (!booking) throw new Error('Booking not found');

  const { rows: results } = await query(
    `SELECT lr.test_name, lr.measured_value, lr.unit, lr.reference_range, lr.is_abnormal, lt.name AS test_name2
     FROM lab_results lr JOIN lab_samples s ON s.id = lr.sample_id
     JOIN lab_test_bookings b ON b.id = s.booking_id
     LEFT JOIN lab_tests lt ON lt.id = lr.test_id
     WHERE b.id = $1 ORDER BY lr.test_name`, [bookingId]
  );

  const doc = new PDFDocument({ margin: 50 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((res) => doc.on('end', res));

  doc.fontSize(20).text('SMARTCARE DIAGNOSTIC LABORATORY', { align: 'center' });
  doc.fontSize(10).text(`Report ID: ${booking.booking_id}`, { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`Patient: ${booking.patient_name}   Blood Group: ${booking.blood_group || 'N/A'}`);
  doc.text(`Phone: ${booking.phone}   Date: ${new Date().toISOString().slice(0, 10)}`);
  doc.moveDown();
  doc.fontSize(14).text('Test Results');
  doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
  doc.moveDown(0.5);

  for (const r of results) {
    const flag = r.is_abnormal ? '  ** ABNORMAL **' : '';
    doc.fontSize(11)
       .text(`${r.test_name}: ${r.measured_value} ${r.unit || ''}  (Ref: ${r.reference_range || 'N/A'})${flag}`);
  }
  doc.moveDown();
  doc.fontSize(9).text('This is a computer-generated report. Please consult a qualified physician for interpretation.', { align: 'center' });
  doc.end();
  await done;
  return Buffer.concat(chunks);
}
