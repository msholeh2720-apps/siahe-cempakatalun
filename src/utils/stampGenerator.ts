export function generateOfficialStampDataUrl(
  unitNumber = '10.254',
  branchLabel = 'CEMPAKA - TALUN'
): string {
  const size = 360;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cx = size / 2;
  const cy = size / 2;
  const ink = '#7B1374';

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;

  // Outer double circle
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 162, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Inner circle
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Top arc text: BIMBEL ANAK HEBAT
  const drawArcText = (
    text: string,
    radius: number,
    startAngle: number,
    stepAngle: number,
    flipBottom = false
  ) => {
    ctx.save();
    ctx.font = '700 20px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const total = stepAngle * (text.length - 1);
    const initial = startAngle - total / 2;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const angle = initial + i * stepAngle;
      ctx.save();
      ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.rotate(angle + (flipBottom ? -Math.PI / 2 : Math.PI / 2));
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  drawArcText('BIMBEL ANAK HEBAT', 127, -Math.PI / 2, 0.145, false);
  drawArcText(branchLabel.toUpperCase(), 127, Math.PI / 2, -0.145, true);

  // Side stars
  ctx.font = '700 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx - 126, cy);
  ctx.fillText('★', cx + 126, cy);

  // Center oval
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 16, 72, 34, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '700 36px Outfit, sans-serif';
  ctx.fillText('Ahe', cx, cy - 22);

  ctx.font = '600 12px Outfit, sans-serif';
  ctx.fillText('anak hebat', cx, cy + 4);

  ctx.font = '700 18px Outfit, sans-serif';
  ctx.fillText(`Unit ${unitNumber}`, cx, cy + 44);

  return canvas.toDataURL('image/png');
}
