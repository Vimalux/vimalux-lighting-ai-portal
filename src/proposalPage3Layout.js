// Shared layout contract for the 'Key assumptions' table in preliminary PDFs.
// A fixed 182 mm table (A4 page with 14 mm side margins) gives the label enough
// room without right-justifying long, client-facing sentences into the page edge.
// Return new style objects: jspdf-autotable may mutate styles during rendering.
export const ASSUMPTION_TABLE_WIDTH_MM = 182;
export function keyAssumptionsTableLayout() {
  return {
    tableWidth: ASSUMPTION_TABLE_WIDTH_MM,
    styles: {
      font: "helvetica",
      fontSize: 8,
      minCellHeight: 6.8,
      cellPadding: { top: 1.55, bottom: 1.55, left: 2.5, right: 2.5 },
      overflow: "linebreak",
      valign: "middle",
      halign: "left",
    },
    columnStyles: {
      0: { cellWidth: 61, fontStyle: "bold", halign: "left" },
      1: { cellWidth: 121, halign: "left" },
    },
  };
}
