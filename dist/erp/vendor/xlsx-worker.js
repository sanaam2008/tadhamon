importScripts('xlsx.full.min.js');
onmessage = e => { try { const wb = XLSX.read(e.data.buf, e.data.opts || {}); const Sheets = {}; for (const n of wb.SheetNames) Sheets[n] = wb.Sheets[n]; postMessage({ wb: { SheetNames: wb.SheetNames.slice(), Sheets } }); } catch (err) { postMessage({ err: String((err && err.message) || err) }); } };
