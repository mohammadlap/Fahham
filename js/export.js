/* الفحام للنقل الجامعي — تصدير الركاب Excel / PDF (يحترم الفلاتر والفرز الحاليين)
   Excel: SheetJS (.xlsx حقيقي) مع بديل CSV عند غياب المكتبة.
   PDF: تقرير عربي RTL قابل للطباعة (حفظ كـ PDF من نافذة الطباعة) —
   أضمن للعربية من jsPDF. */
"use strict";

const Exporter = {
  rows(bookings) {
    return bookings.map((b, i) => {
      const price = U.tripPrice(b.trip || {});
      return {
        "#": i + 1,
        "الاسم": b.passenger_name,
        "رقم الهاتف": U.displayPhone(b.phone),
        "الجنس": U.genderLabel(b.gender),
        "نقطة الصعود": b.pickup_name,
        "نقطة النزول": b.dropoff_name,
        "المقاعد": b.seats,
        "الحالة": U.statusLabel(b.status),
        "الدفع النقدي": U.paymentLabel(b.payment_status),
        "سعر المقعد": price == null ? "يحدده المدير" : Number(price),
        "الإجمالي": price == null ? "يحدده المدير" : Number(price) * b.seats,
        "نطاق السعر": U.priceScopeLabel(b.trip && b.trip.price_scope) || "غير محدد بعد",
        "المركبة": b.trip ? (b.trip.vehicle_name || "") : "",
        "السائق": b.trip ? (b.trip.driver_name || "لم يُحدد بعد") : "",
        "الرحلة": b.trip ? U.dirLabel(b.trip.direction) : "",
        "التاريخ": b.trip ? b.trip.trip_date : "",
        "وقت الانطلاق": b.trip ? U.fmtTime(b.trip.depart_time) : "",
        "الوصول المتوقع": b.trip && b.trip.arrive_time ? U.fmtTime(b.trip.arrive_time) : "",
        "ملاحظة": b.note || "",
      };
    });
  },

  excel(bookings, title) {
    const rows = this.rows(bookings);
    const filename = `fahham-${title || U.today()}`;
    if (window.XLSX) {
      const ws = XLSX.utils.json_to_sheet(rows);
      ws["!cols"] = [{ wch: 5 }, { wch: 24 }, { wch: 15 }, { wch: 9 }, { wch: 24 }, { wch: 28 },
        { wch: 9 }, { wch: 12 }, { wch: 15 }, { wch: 13 }, { wch: 13 }, { wch: 16 },
        { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 22 }];
      if (!ws["!views"]) ws["!views"] = [];
      ws["!views"].push({ rightToLeft: true });
      const wb = XLSX.utils.book_new();
      wb.Props = { Title: "الفحام للنقل الجامعي — قائمة الركاب", Creator: "محمد الشيخ", Company: "Fahham" };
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
    let collected = 0, remaining = 0, unpriced = 0;
    bookings.forEach((b) => {
      const price = U.tripPrice(b.trip || {});
      if (price == null) { unpriced++; return; }
      if (b.payment_status === "paid") collected += price * b.seats;
      else remaining += price * b.seats;
    });
    const table = (items) => `
      <table class="rep"><thead><tr>
        <th>#</th><th>الاسم</th><th>الهاتف</th><th>الجنس</th><th>الصعود</th>
        <th>النزول</th><th>المقاعد</th><th>المركبة / السائق</th><th>الدفع النقدي</th><th>السعر</th><th>الحالة</th>
      </tr></thead><tbody>
      ${items.map((b, i) => `<tr>
        <td>${i + 1}</td><td><b>${U.esc(b.passenger_name)}</b></td>
        <td dir="ltr" style="text-align:right">${U.esc(U.displayPhone(b.phone))}</td>
        <td>${U.genderLabel(b.gender)}</td><td>${U.esc(b.pickup_name)}</td>
        <td>${U.esc(b.dropoff_name)}</td><td>${b.seats}</td>
        <td>${U.esc((b.trip && b.trip.vehicle_name) || "—")}<br>${U.esc((b.trip && b.trip.driver_name) || "لم يُحدد بعد")}</td>
        <td>${U.paymentLabel(b.payment_status)}</td>
        <td>${U.tripPrice(b.trip || {}) == null ? "يحدده المدير" : U.fmtPrice(U.tripPrice(b.trip || {}) * b.seats)}</td>
        <td>${U.statusLabel(b.status)}${b.note ? "<br>" + U.esc(b.note) : ""}</td>
      </tr>`).join("")}
      </tbody></table>`;
    document.getElementById("print-area").innerHTML = `
      <div class="rep-head">
        <div style="display:flex;align-items:center;gap:4mm"><img src="./assets/logo.png" alt="" style="width:16mm;height:15mm;object-fit:contain"><div><h1>الفحام للنقل الجامعي | Fahham</h1><div class="small">نقل الطلاب بليون ⇄ إدلب · الدفع نقداً</div><div>${U.esc(title)}</div></div></div>
        <div class="meta">${U.esc(subtitle || "")}<br>طُبع في ${U.fmtDate(U.today())}</div>
      </div>
      <div class="rep-summary">
        <div>المقاعد: ${seats}</div><div>ذكور: ${males}</div><div>إناث: ${females}</div>
        <div>المحصّل نقداً: ${U.fmtPrice(collected) || "0 ل.س"}</div>
        <div>المتبقي نقداً: ${U.fmtPrice(remaining) || "0 ل.س"}</div>
        ${unpriced ? `<div>السعر غير مضبوط لـ ${unpriced} حجزاً</div>` : ""}
        ${Object.entries(byDropoff).map(([k, v]) => `<div>${U.esc(k)}: ${v}</div>`).join("")}
      </div>
      ${groups && groups.length > 1
        ? groups.map((g) => `<div class="rep-group"><h2>${U.esc(g.title)} (${g.items.reduce((s, b) => s + b.seats, 0)})</h2>${table(g.items)}</div>`).join("")
        : table(bookings)}
      <div class="rep-foot">الفحام للنقل الجامعي — نقل الطلاب بليون ⇄ إدلب · برمجة وتطوير محمد الشيخ · instagram.com/mh_m.d6</div>`;
    setTimeout(() => window.print(), 60);
  },
};
window.Exporter = Exporter;
