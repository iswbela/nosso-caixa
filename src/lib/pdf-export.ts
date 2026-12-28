"use client";

import { brl } from "@/lib/money";
import type { PdfTotal } from "@/lib/person-invoice";

/** Uma linha do PDF: `day` é a data da compra (AAAA-MM-DD). */
export interface PdfRow {
  description: string;
  day: string | null;
  installment: string;
  amount: number;
  /** parte da pessoa (quando o PDF é de uma pessoa) */
  part?: number;
  /** lançamento de controle: aparece, mas não soma no total da fatura */
  offInvoice?: boolean;
}

export interface PdfInvoice {
  title: string;
  subtitle: string;
  /** nome do arquivo, sem extensão */
  fileName: string;
  rows: PdfRow[];
  /** nome da coluna de parte da pessoa ("Parte de Maria"); sem ele, a coluna não aparece */
  partLabel?: string;
  /** linhas de resumo no fim */
  totals: PdfTotal[];
}

/** "2026-10-25" -> "25/10/2026" */
function dateBR(day: string | null) {
  if (!day) return "-";
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

/** "Fatura Nubank Roxinho - Novembro 2026" -> "fatura-nubank-roxinho-novembro-2026" */
export function slug(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Gera e baixa o PDF. jsPDF é carregado só no clique, para não pesar nas páginas. */
export async function exportInvoicePdf(inv: PdfInvoice) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(inv.title, margin, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(inv.subtitle, margin, 68);
  doc.setTextColor(0);

  const rows = [...inv.rows].sort((a, b) => (b.day ?? "").localeCompare(a.day ?? ""));
  const head = ["Compra", "Data", "Parcela", "Valor"];
  if (inv.partLabel) head.push(inv.partLabel);

  autoTable(doc, {
    startY: 84,
    margin: { left: margin, right: margin },
    head: [head],
    body: rows.map((r) => {
      const row = [r.offInvoice ? `${r.description} (fora da fatura)` : r.description, dateBR(r.day), r.installment, brl(r.amount)];
      if (inv.partLabel) row.push(brl(r.part ?? 0));
      return row;
    }),
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles: {
      1: { cellWidth: 70 },
      2: { cellWidth: 70 },
      3: { halign: "right", cellWidth: 85 },
      4: { halign: "right", cellWidth: 95 },
    },
    didParseCell: (d) => {
      if (d.section === "head" && d.column.index >= 3) d.cell.styles.halign = "right";
    },
  });

  // resumo
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  const right = doc.internal.pageSize.getWidth() - margin;
  doc.setFontSize(10);
  for (const { label, value, tone } of inv.totals) {
    if (y > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      y = 50;
    }
    doc.setFont("helvetica", "normal");
    doc.text(label, right - 110, y, { align: "right" });
    doc.setFont("helvetica", "bold");
    if (tone === "paid") doc.setTextColor(22, 163, 74);
    doc.text(value, right, y, { align: "right" });
    doc.setTextColor(0);
    y += 16;
  }

  // rodapé com página
  const pages = doc.getNumberOfPages();
  const generated = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(130);
    const h = doc.internal.pageSize.getHeight();
    doc.text(`Nosso Caixa · gerado em ${generated}`, margin, h - 20);
    doc.text(`${p}/${pages}`, right, h - 20, { align: "right" });
    doc.setTextColor(0);
  }

  doc.save(`${inv.fileName}.pdf`);
}
