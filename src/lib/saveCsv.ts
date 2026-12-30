/** Hands the person a file. */
export function saveFile(name: string, content: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(content);
  link.download = name;
  link.click();
  // Some phones only start reading the file after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Hands the person a spreadsheet file. The first character tells Excel it is UTF-8. */
export const saveCsv = (name: string, rows: (string | number)[][]) =>
  saveFile(`${name}.csv`, new Blob(["\uFEFF" + rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv" }));
