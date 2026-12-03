import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AttendanceRecord,
  HonorTeacherSummary,
  InstitutionPublic,
  InstitutionSettings,
} from '../types';
import {
  formatIndonesianMonth,
  formatRupiah,
  formatShortDate,
  getTodayIsoDate,
  isSafeDisplayImage,
} from './format';

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  if (!isSafeDisplayImage(src)) return null;
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) {
    return src;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 300;
        canvas.height = img.naturalHeight || 300;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function drawLetterhead(
  doc: jsPDF,
  institution: InstitutionPublic,
  subtitle: string
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  const logoData = await loadImageAsDataUrl(institution.logoUrl);
  if (logoData) {
    doc.addImage(logoData, 'PNG', margin, 11, 20, 20);
  }

  const textX = logoData ? margin + 25 : margin;
  doc.setTextColor(109, 18, 103); // Ahe Plum
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${institution.name} (Unit ${institution.unitNumber})`, textX, 17);

  doc.setTextColor(75, 65, 78);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (institution.address) {
    doc.text(institution.address, textX, 23);
  }
  doc.text(
    `Pengelola: ${institution.ownerName}${institution.whatsapp ? `  ·  WA: ${institution.whatsapp}` : ''}`,
    textX,
    28
  );

  doc.setDrawColor(109, 18, 103);
  doc.setLineWidth(0.7);
  doc.line(margin, 34, pageWidth - margin, 34);

  doc.setTextColor(25, 20, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(subtitle, margin, 42);

  return 47;
}

export async function exportAttendanceRecapPdf(params: {
  month: string;
  records: AttendanceRecord[];
  institution: InstitutionPublic;
}): Promise<void> {
  const { month, records, institution } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const monthLabel = formatIndonesianMonth(month);

  const startY = await drawLetterhead(
    doc,
    institution,
    `REKAP PRESENSI BULANAN — ${monthLabel.toUpperCase()}`
  );

  const sorted = [...records].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.studentName.localeCompare(b.studentName);
  });

  autoTable(doc, {
    startY,
    head: [['No', 'Tanggal', 'Nama Siswa', 'Program Les', 'Level', 'PB', 'Guru Pendamping']],
    body: sorted.map((r, idx) => [
      String(idx + 1),
      formatShortDate(r.date),
      r.studentName,
      r.programName,
      r.level,
      r.poinBacaan,
      r.teacherName,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [109, 18, 103],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 20, 35],
    },
    alternateRowStyles: {
      fillColor: [250, 245, 250],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 28 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
    startY + 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(40, 30, 45);
  doc.text(`Total Pertemuan Tercatat: ${sorted.length} sesi`, 14, finalY + 8);

  const pageWidth = doc.internal.pageSize.getWidth();
  const signX = pageWidth - 65;
  const signY = finalY + 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Talun, ${formatShortDate(getTodayIsoDate())}`, signX, signY);
  doc.text(`Pengelola ${institution.name}`, signX, signY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(institution.ownerName, signX, signY + 28);

  doc.save(`Rekap_Presensi_${institution.name.replace(/\s+/g, '_')}_${month}.pdf`);
}

export async function exportTeacherHonorPdf(params: {
  month: string;
  teacher: HonorTeacherSummary;
  honorPerChild: number;
  transportPerDay: number;
  institution: InstitutionSettings;
}): Promise<void> {
  const { month, teacher, honorPerChild, transportPerDay, institution } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const monthLabel = formatIndonesianMonth(month);

  const startY = await drawLetterhead(
    doc,
    institution,
    `SLIP HONOR GURU PENDAMPING — ${monthLabel.toUpperCase()}`
  );

  // Teacher summary box
  doc.setFillColor(250, 245, 250);
  doc.setDrawColor(225, 205, 224);
  doc.roundedRect(14, startY, 182, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 65, 85);
  doc.text('Nama Guru Pendamping', 18, startY + 7);
  doc.text('Periode Pembayaran', 18, startY + 13);
  doc.text('Tarif Honor / Anak', 110, startY + 7);
  doc.text('Uang Transport / Hari', 110, startY + 13);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 15, 35);
  doc.text(`: ${teacher.teacherName}`, 58, startY + 7);
  doc.text(`: ${monthLabel}`, 58, startY + 13);
  doc.text(`: ${formatRupiah(honorPerChild)}`, 148, startY + 7);
  doc.text(`: ${formatRupiah(transportPerDay)}`, 148, startY + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(95, 80, 100);
  doc.text(
    `Total Kehadiran: ${teacher.totalDays} hari mengajar  ·  Total Anak/Pertemuan: ${teacher.totalSessions} anak`,
    18,
    startY + 19
  );

  autoTable(doc, {
    startY: startY + 27,
    head: [['No', 'Tanggal', 'Siswa Diajar', 'Jml Anak', 'Honor Mengajar', 'Transport', 'Total Harian']],
    body: teacher.dailyRows.map((row, idx) => [
      String(idx + 1),
      formatShortDate(row.date),
      row.studentNames.join(', '),
      String(row.studentCount),
      formatRupiah(row.teachingPay),
      formatRupiah(row.transportPay),
      formatRupiah(row.totalPay),
    ]),
    foot: [
      [
        '',
        'TOTAL',
        `${teacher.totalDays} Hari Aktif`,
        String(teacher.totalSessions),
        formatRupiah(teacher.totalTeachingPay),
        formatRupiah(teacher.totalTransportPay),
        formatRupiah(teacher.grandTotal),
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [109, 18, 103],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    footStyles: {
      fillColor: [243, 232, 242],
      textColor: [109, 18, 103],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.2,
      textColor: [30, 20, 35],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 26 },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'right', cellWidth: 27 },
      5: { halign: 'right', cellWidth: 24 },
      6: { halign: 'right', cellWidth: 27 },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ||
    startY + 55;

  // Grand total highlight strip
  const boxY = finalY + 7;
  doc.setFillColor(109, 18, 103);
  doc.roundedRect(14, boxY, 182, 12, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL HONOR YANG DITERIMA', 19, boxY + 7.5);
  doc.setFontSize(11.5);
  doc.text(formatRupiah(teacher.grandTotal), 191, boxY + 7.8, { align: 'right' });

  // Signature + Stamp block (Pengelola Ahe Cempaka Talun only, aligned neatly)
  const signAreaY = boxY + 22;
  const pageWidth = doc.internal.pageSize.getWidth();
  const signCenterX = pageWidth - 46;

  doc.setTextColor(40, 30, 45);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Talun, ${formatShortDate(getTodayIsoDate())}`, signCenterX, signAreaY, {
    align: 'center',
  });
  doc.text(`Pengelola ${institution.name}`, signCenterX, signAreaY + 5, {
    align: 'center',
  });

  // Load stamp & signature images and position cleanly with realistic overlap
  const [stampData, signData] = await Promise.all([
    loadImageAsDataUrl(institution.stampUrl),
    loadImageAsDataUrl(institution.signatureUrl),
  ]);

  if (stampData) {
    // Circular stamp overlapping slightly to the left of the signature
    doc.addImage(stampData, 'PNG', signCenterX - 28, signAreaY + 7, 28, 28);
  }
  if (signData) {
    doc.addImage(signData, 'PNG', signCenterX - 18, signAreaY + 8, 36, 22);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(institution.ownerName, signCenterX, signAreaY + 37, {
    align: 'center',
  });
  doc.setDrawColor(109, 18, 103);
  doc.setLineWidth(0.3);
  doc.line(signCenterX - 24, signAreaY + 38.5, signCenterX + 24, signAreaY + 38.5);

  doc.save(
    `Slip_Honor_${teacher.teacherName.replace(/\s+/g, '_')}_${month}.pdf`
  );
}
