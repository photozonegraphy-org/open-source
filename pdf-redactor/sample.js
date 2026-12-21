"use strict";
async function samplePDF() {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setAuthor("Sample private author");
  doc.setTitle("Confidential account file");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold),
    normal = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 2; i++) {
    const page = doc.addPage([660, 510]);
    const navy = rgb(0.08, 0.17, 0.26),
      muted = rgb(0.32, 0.4, 0.49),
      teal = rgb(0.015, 0.41, 0.35);
    const text = (label, x, y, size, font = normal, color = navy) =>
      page.drawText(label, { x, y: 510 - y, size, font, color });
    const rect = (x, y, width, height, color) =>
      page.drawRectangle({ x, y: 510 - y - height, width, height, color });
    rect(42, 36, 28, 28, teal);
    rect(49, 43, 14, 14, rgb(1, 1, 1));
    rect(55, 49, 8, 8, teal);
    text("FIELDWORK", 80, 56, 15, bold);
    text("SAMPLE   /   0" + (i + 1), 528, 55, 10, bold, muted);
    rect(42, 85, 574, 1, navy);
    text(i ? "Payment record" : "Travel reimbursement", 42, 134, 29, bold);
    text("PROJECT   /   COASTAL SURVEY", 43, 162, 10, bold, teal);
    const rows = i
      ? [
          ["Recipient", "Sam Rivera"],
          ["Bank reference", "4309 2823 6511"],
          ["Finance contact", "payroll@example.org"],
          ["Payment method", "Bank transfer"],
        ]
      : [
          ["Submitted by", "Sam Rivera"],
          ["Email", "sam.rivera@example.org"],
          ["Phone", "+1 202 555 0148"],
          ["Expense category", "Field transportation"],
        ];
    rows.forEach(([k, v], j) => {
      const y = 214 + j * 43;
      text(k, 44, y, 13, normal, muted);
      text(v, 246, y, 15, bold);
      rect(43, y + 14, 572, 1, rgb(0.87, 0.9, 0.92));
    });
    rect(42, 385, 574, 52, rgb(0.92, 0.96, 0.95));
    text(i ? "Amount paid" : "Total expenses", 55, 417, 14, bold);
    text("USD  842.00", 491, 417, 16, bold, teal);
    text("FINANCE   /   INTERNAL COPY", 43, 478, 9, bold, muted);
  }
  return doc.save();
}
