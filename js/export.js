/* الفحّام للنقل — تصدير الركاب Excel / PDF (يحترم الفلاتر والفرز الحاليين)
   Excel: SheetJS (.xlsx حقيقي) مع بديل CSV عند غياب المكتبة.
   PDF: تقرير عربي RTL قابل للطباعة (حفظ كـ PDF من نافذة الطباعة) —
   أضمن للعربية من jsPDF. */
"use strict";

const Exporter = {
  rows(bookings) {
    return bookings.map((b, i) => ({
      "#": i + 1,
      "الاسم": b.passenger_name,
      "رقم الهاتف": U.displayPhone(b.phone),
      "الجنس": U.genderLabel(b.gender),
      "مكان الانطلاق": b.pickup_name,
      "مكان النزول": b.dropoff_name,
      "المقاعد": b.seats,
      "الحالة": U.statusLabel(b.status),
      "الرحلة": b.trip ? U.dirLabel(b.trip.direction) : "",
      "التاريخ": b.trip ? b.trip.trip_date : "",
      "وقت الانطلاق": b.trip ? U.fmtTime(b.trip.depart_time) : "",
      "ملاحظة": b.note || "",
    }));
  },

  excel(bookings, title) {
    const rows = this.rows(bookings);
    const filename = `fahham-${title || U.today()}`;
    if (window.XLSX) {
      const ws = XLSX.utils.json_to_sheet(rows);
      ws["!cols"] = [{ wch: 5 }, { wch: 24 }, { wch: 15 }, { wch: 9 }, { wch: 26 }, { wch: 26 },
        { wch: 9 }, { wch: 12 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 22 }];
      if (!ws["!views"]) ws["!views"] = [];
      ws["!views"].push({ rightToLeft: true });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "الركاب");
      XLSX.writeFile(wb, `${filename}.xlsx`);
      return "xlsx";
    }
    /* بديل CSV مع BOM حتى يفتح عربياً سليماً في Excel */
    const head = Object.keys(rows[0] || {});
    const csv = "﻿" + [head.join(","), ...rows.map((r) =>
      head.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(","))].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    return "csv";
  },

  /* groups: [{title, items}] أو null لجدول واحد */
  printReport({ title, subtitle, bookings, groups }) {
    const seats = bookings.reduce((s, b) => s + b.seats, 0);
    const males = bookings.filter((b) => b.gender === "male").reduce((s, b) => s + b.seats, 0);
    const females = seats - males;
    const byDropoff = {};
    bookings.forEach((b) => { byDropoff[b.dropoff_name] = (byDropoff[b.dropoff_name] || 0) + b.seats; });
    const table = (items) => `
      <table class="rep"><thead><tr>
        <th>#</th><th>الاسم</th><th>الهاتف</th><th>الجنس</th><th>الانطلاق</th>
        <th>النزول</th><th>المقاعد</th><th>الحالة</th><th>ملاحظة</th>
      </tr></thead><tbody>
      ${items.map((b, i) => `<tr>
        <td>${i + 1}</td><td><b>${U.esc(b.passenger_name)}</b></td>
        <td dir="ltr" style="text-align:right">${U.esc(U.displayPhone(b.phone))}</td>
        <td>${U.genderLabel(b.gender)}</td><td>${U.esc(b.pickup_name)}</td>
        <td>${U.esc(b.dropoff_name)}</td><td>${b.seats}</td>
        <td>${U.statusLabel(b.status)}</td><td>${U.esc(b.note || "")}</td>
      </tr>`).join("")}
      </tbody></table>`;
    document.getElementById("print-area").innerHTML = `
      <div class="rep-head">
        <div><h1>الفحّام للنقل | Fahham</h1><div class="small">حجز سرفيس الطلاب بليون ⇄ إدلب</div><div>${U.esc(title)}</div></div>
        <div class="meta">${U.esc(subtitle || "")}<br>طُبع في ${U.fmtDate(U.today())}</div>
      </div>
      <div class="rep-summary">
        <div>المقاعد: ${seats}</div><div>ذكور: ${males}</div><div>إناث: ${females}</div>
        ${Object.entries(byDropoff).map(([k, v]) => `<div>${U.esc(k)}: ${v}</div>`).join("")}
      </div>
      ${groups && groups.length > 1
        ? groups.map((g) => `<div class="rep-group"><h2>${U.esc(g.title)} (${g.items.reduce((s, b) => s + b.seats, 0)})</h2>${table(g.items)}</div>`).join("")
        : table(bookings)}
      <div class="rep-foot">الفحّام للنقل — حجز سرفيس الطلاب بليون ⇄ إدلب</div>`;
    setTimeout(() => window.print(), 60);
  },
};
window.Exporter = Exporter;
