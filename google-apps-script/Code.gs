/**
 * WORLDBUILDING PAYMENTS - 2026 Two-Way Cloud Sync + Daily Drive PDF Apps Script
 * Supports both GET (?action=FETCH_ALL for Phone & Laptop sync) and POST (Real-time saves & updates)
 * Also includes Server-Side 24-Hour Google Drive PDF Backup ("WORLDBUILDING PAYMENTS - Daily PDFs 2026")
 */

const SHEET_MONTHS = [
  "Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026",
  "May 2026", "Jun 2026", "Jul 2026", "Aug 2026",
  "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026"
];

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    setupAllTabs(ss);

    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "FETCH_ALL";

    if (action === "FETCH_ALL") {
      const stateSheet = ss.getSheetByName("Cloud_JSON_State");
      const lastRow = stateSheet.getLastRow();
      let fullState = null;

      if (lastRow >= 2) {
        const lastCol = stateSheet.getLastColumn();
        const rowValues = stateSheet.getRange(2, 1, 1, lastCol).getValues()[0];
        const jsonString = rowValues.slice(1).join("");
        if (jsonString) {
          fullState = JSON.parse(jsonString);
        }
      }

      return ContentService
        .createTextOutput(JSON.stringify({
          status: "success",
          app: "WORLDBUILDING PAYMENTS - 2026",
          hasCloudData: !!fullState,
          state: fullState
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ status: "active", app: "WORLDBUILDING PAYMENTS - 2026" }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const data = JSON.parse(e.postData.contents);
    const action = data.action || "SYNC_FULL_STATE";

    setupAllTabs(ss);
    const timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

    // Always save the latest full JSON snapshot for instant Phone <-> Laptop sync
    if (data.fullState) {
      saveFullCloudState(ss, data.fullState, timestamp);
    }

    if (action === "SYNC_FULL_STATE" && data.tables) {
      syncAllReadableTabs(ss, data.tables);
    } else if (action === "ADD_EMPLOYEE" || action === "UPDATE_EMPLOYEE_PROFILE") {
      upsertStaffProfile(ss, data, timestamp);
      upsertMasterSummary(ss, data, timestamp);
    } else if (action === "SYNC_PAYMENT") {
      const monthTab = data.month || "Dec 2026";
      const sheet = ss.getSheetByName(monthTab) || ss.insertSheet(monthTab);
      upsertDailyRow(sheet, [
        data.employeeId || "-",
        data.employeeDisplayName,
        data.phoneNumber || "-",
        data.date,
        data.readableDate || data.date,
        Number(data.dailyAmount || 0),
        Number(data.monthTotal || 0),
        Number(data.grandTotal2026 || 0),
        timestamp
      ], 1, 3);
      upsertMasterSummary(ss, data, timestamp);
    } else if (action === "SYNC_INCENTIVE") {
      const incSheet = ss.getSheetByName("Daily Incentives 2026");
      upsertDailyRow(incSheet, [
        data.employeeId || "-",
        data.employeeDisplayName,
        data.phoneNumber || "-",
        data.month || "-",
        data.date,
        data.readableDate || data.date,
        Number(data.incentiveAmount || 0),
        Number(data.monthIncentiveTotal || 0),
        Number(data.yearIncentiveTotal || 0),
        timestamp
      ], 1, 4);
      upsertMasterSummary(ss, data, timestamp);
    } else if (action === "SYNC_ATTENDANCE") {
      const attSheet = ss.getSheetByName("Staff Attendance 2026");
      upsertDailyRow(attSheet, [
        data.employeeId || "-",
        data.employeeDisplayName,
        data.phoneNumber || "-",
        data.month || "-",
        data.date,
        data.readableDate || data.date,
        data.attendanceStatus || "Present",
        data.checkInTime || "-",
        data.checkOutTime || "-",
        data.totalDuration || "-",
        data.hasPhotoProof ? "Live Camera Verified" : "Manual",
        timestamp
      ], 1, 4);
    } else if (action === "RECORD_SALARY_TAKEN") {
      const salSheet = ss.getSheetByName("Salary Payouts 2026");
      salSheet.appendRow([
        data.employeeId || "-",
        data.employeeDisplayName,
        data.phoneNumber || "-",
        data.date,
        data.readableDate || data.date,
        Number(data.salaryTakenAmount || 0),
        data.payoutNote || "-",
        Number(data.remainingBalance || 0),
        timestamp
      ]);
      upsertMasterSummary(ss, data, timestamp);
    } else if (action === "RESIGN_EMPLOYEE") {
      const oldSheet = ss.getSheetByName("Old Employees");
      oldSheet.appendRow([
        data.employeeId || "-",
        data.employeeDisplayName,
        data.phoneNumber || "-",
        data.resignedMonth || "-",
        data.resignedDate || timestamp,
        Number(data.grandTotal2026 || 0),
        timestamp
      ]);
      upsertMasterSummary(ss, data, timestamp);
    } else if (action === "DELETE_RECORD" || action === "RESTORE_RECORD") {
      const logSheet = ss.getSheetByName("Recently Deleted & Audit Log");
      logSheet.appendRow([
        action,
        data.employeeId || "-",
        data.employeeDisplayName || "Record",
        data.deletedType || "Entry",
        data.date || "-",
        Number(data.deletedAmount || 0),
        "Verified via Admin Password",
        timestamp
      ]);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ status: "success", timestamp: timestamp }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function saveFullCloudState(ss, fullStateObj, timestamp) {
  const stateSheet = ss.getSheetByName("Cloud_JSON_State");
  const rawJson = JSON.stringify(fullStateObj);
  const chunkSize = 45000;
  const chunks = [timestamp];
  for (let i = 0; i < rawJson.length; i += chunkSize) {
    chunks.push(rawJson.substring(i, i + chunkSize));
  }
  const maxCols = Math.max(chunks.length, stateSheet.getLastColumn() || 1);
  stateSheet.getRange(2, 1, 1, maxCols).clearContent();
  stateSheet.getRange(2, 1, 1, chunks.length).setValues([chunks]);
}

function syncAllReadableTabs(ss, tables) {
  if (Array.isArray(tables.monthlySheets)) {
    tables.monthlySheets.forEach(function (m) {
      replaceTabRows(ss, m.tabName, m.rows);
    });
  }
  if (tables.incentives2026) replaceTabRows(ss, "Daily Incentives 2026", tables.incentives2026);
  if (tables.editorsVideos2026) replaceTabRows(ss, "Editors Videos 2026", tables.editorsVideos2026);
  if (tables.attendance2026) replaceTabRows(ss, "Staff Attendance 2026", tables.attendance2026);
  if (tables.staffPersonalDetails) replaceTabRows(ss, "Staff Personal Details", tables.staffPersonalDetails);
  if (tables.masterSummary2026) replaceTabRows(ss, "Master Summary 2026", tables.masterSummary2026);
  if (tables.salaryPayouts2026) replaceTabRows(ss, "Salary Payouts 2026", tables.salaryPayouts2026);
  if (tables.oldEmployees) replaceTabRows(ss, "Old Employees", tables.oldEmployees);
  if (tables.recentlyDeletedAuditLog) replaceTabRows(ss, "Recently Deleted & Audit Log", tables.recentlyDeletedAuditLog);
  if (tables.googleMapsLeads2026) replaceTabRows(ss, "Google Maps Leads 2026", tables.googleMapsLeads2026);
  if (tables.staffMessages2026) replaceTabRows(ss, "Staff Messages 2026", tables.staffMessages2026);
}

function replaceTabRows(ss, tabName, rows) {
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
  }
  if (Array.isArray(rows) && rows.length > 0) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function setupAllTabs(ss) {
  const configs = [
    {
      name: "Cloud_JSON_State",
      headers: ["Last Synced IST", "JSON Chunk 1", "JSON Chunk 2", "JSON Chunk 3", "JSON Chunk 4"]
    },
    {
      name: "Master Summary 2026",
      headers: ["Staff ID", "Employee Name (Nickname)", "Phone Number", "Status", "Resigned Month", "Base Earnings (₹)", "Incentives (₹)", "Combined Earned (₹)", "Salary Taken (₹)", "Remaining Balance (₹)", "Last Synced"]
    },
    {
      name: "Staff Personal Details",
      headers: ["Staff ID", "Full Name", "Nickname", "Display Name", "Phone Number", "Mobile Device", "Caste", "Sub-Caste", "Aadhaar Number", "Aadhaar Front Photo", "Aadhaar Back Photo", "Father Phone", "Village / City", "Full Address", "DOB", "Age", "Marital Status", "Degree Status", "Course", "Joining Date", "Role", "Blood Group", "UPI ID", "Label Color", "Status", "Updated At"]
    },
    {
      name: "Daily Incentives 2026",
      headers: ["Staff ID", "Employee Name (Nickname)", "Phone Number", "Month", "ISO Date", "Readable Date", "Incentive Amount (₹)", "Month Total (₹)", "2026 Total (₹)", "Last Updated"]
    },
    {
      name: "Editors Videos 2026",
      headers: ["Staff ID", "Editor Name (Nickname)", "Phone Number", "Month", "ISO Date", "Readable Date", "Visual Videos", "Strong Videos", "Model + Visual Videos", "Total Videos Done", "Special / Under-20 Video Type", "Month Total Videos", "2026 Total Videos", "Last Updated"]
    },
    {
      name: "Staff Attendance 2026",
      headers: ["Staff ID", "Employee Name (Nickname)", "Phone Number", "Month", "ISO Date", "Readable Date", "Attendance Status", "Check-In Time", "Check-Out Time", "Total Duration", "Photo Verification", "Logged At"]
    },
    {
      name: "Salary Payouts 2026",
      headers: ["Staff ID", "Employee Name (Nickname)", "Phone Number", "Salary For Month", "ISO Date", "Readable Date", "Salary Taken (₹)", "Payment Note", "Remaining Balance (₹)", "Logged At"]
    },
    {
      name: "Old Employees",
      headers: ["Staff ID", "Employee Name (Nickname)", "Phone Number", "Resigned Month", "Resigned Date", "Final 2026 Earned (₹)", "Archived At"]
    },
    {
      name: "Recently Deleted & Audit Log",
      headers: ["Action", "Staff ID", "Employee Name (Nickname)", "Record Category", "Record Date", "Amount (₹)", "Verification", "Timestamp"]
    },
    {
      name: "Google Maps Leads 2026",
      headers: ["Date", "Editor ID", "Editor Name", "Company Name", "Phone / WhatsApp", "Address", "Category", "Submitted At"]
    },
    {
      name: "Staff Messages 2026",
      headers: ["Staff ID", "Staff Name", "Direction", "Type", "Message", "Timestamp"]
    }
  ];

  configs.forEach(function (cfg) {
    let sheet = ss.getSheetByName(cfg.name);
    if (!sheet) {
      sheet = ss.insertSheet(cfg.name);
      sheet.appendRow(cfg.headers);
      sheet.getRange(1, 1, 1, cfg.headers.length).setFontWeight("bold");
    }
  });

  SHEET_MONTHS.forEach(function (monthName) {
    let mSheet = ss.getSheetByName(monthName);
    if (!mSheet) {
      const mHeaders = ["Staff ID", "Employee Name (Nickname)", "Phone Number", "ISO Date", "Readable Date", "Daily Amount (₹)", "Month Total (₹)", "2026 Total (₹)", "Last Updated"];
      mSheet = ss.insertSheet(monthName);
      mSheet.appendRow(mHeaders);
      mSheet.getRange(1, 1, 1, mHeaders.length).setFontWeight("bold");
    }
  });
}

function upsertDailyRow(sheet, rowValues, nameColIdx, dateColIdx) {
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][nameColIdx]) === String(rowValues[nameColIdx]) && String(rows[i][dateColIdx]) === String(rowValues[dateColIdx])) {
      sheet.getRange(i + 1, 1, 1, rowValues.length).setValues([rowValues]);
      return;
    }
  }
  sheet.appendRow(rowValues);
}

function upsertStaffProfile(ss, data, timestamp) {
  const sheet = ss.getSheetByName("Staff Personal Details");
  const rows = sheet.getDataRange().getValues();
  const rowValues = [
    data.employeeId || "-",
    data.fullName || "-",
    data.nickname || "-",
    data.employeeDisplayName || "-",
    data.phoneNumber || "-",
    data.mobileDevice || "-",
    data.caste || "-",
    data.subCaste || "-",
    data.aadhaarNumber || "-",
    data.aadhaarFrontPhoto ? "Uploaded ✓" : "Missing",
    data.aadhaarBackPhoto ? "Uploaded ✓" : "Missing",
    data.fatherPhone || "-",
    data.village || "-",
    data.address || "-",
    data.dob || "-",
    data.age || "-",
    data.maritalStatus || "-",
    data.degreeStatus || "-",
    data.course || "-",
    data.joiningDate || "-",
    data.role || "-",
    data.bloodGroup || "-",
    data.upiId || "-",
    data.labelColor || "-",
    data.status || "Active",
    timestamp
  ];

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(data.employeeId)) {
      sheet.getRange(i + 1, 1, 1, rowValues.length).setValues([rowValues]);
      return;
    }
  }
  sheet.appendRow(rowValues);
}

function upsertMasterSummary(ss, data, timestamp) {
  const master = ss.getSheetByName("Master Summary 2026");
  const rows = master.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][1] === data.employeeDisplayName) {
      master.getRange(i + 1, 1, 1, 11).setValues([[
        data.employeeId || rows[i][0] || "-",
        data.employeeDisplayName,
        data.phoneNumber || rows[i][2] || "-",
        data.status || rows[i][3] || "Active",
        data.resignedMonth || rows[i][4] || "-",
        Number(data.baseEarnings2026 ?? rows[i][5] ?? 0),
        Number(data.yearIncentiveTotal ?? rows[i][6] ?? 0),
        Number(data.grandTotal2026 ?? rows[i][7] ?? 0),
        Number(data.totalSalaryTaken ?? rows[i][8] ?? 0),
        Number(data.remainingBalance ?? rows[i][9] ?? 0),
        timestamp
      ]]);
      return;
    }
  }
  master.appendRow([
    data.employeeId || "-",
    data.employeeDisplayName,
    data.phoneNumber || "-",
    data.status || "Active",
    data.resignedMonth || "-",
    Number(data.baseEarnings2026 || 0),
    Number(data.yearIncentiveTotal || 0),
    Number(data.grandTotal2026 || 0),
    Number(data.totalSalaryTaken || 0),
    Number(data.remainingBalance || 0),
    timestamp
  ]);
}

/**
 * SERVER-SIDE 24-HOUR GOOGLE DRIVE PDF BACKUP
 * Run installDaily24HourPdfTrigger() once in Apps Script editor to save daily PDFs at 11-12 PM IST
 * inside Drive folder: "WORLDBUILDING PAYMENTS - Daily PDFs 2026"
 */
function installDaily24HourPdfTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  existing.forEach(function (t) {
    if (t.getHandlerFunction() === "saveDailyPdfToDrive") {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger("saveDailyPdfToDrive")
    .timeBased()
    .everyDays(1)
    .atHour(23)
    .inTimezone("Asia/Kolkata")
    .create();
}

function saveDailyPdfToDrive() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const stateSheet = ss.getSheetByName("Cloud_JSON_State");
  if (!stateSheet || stateSheet.getLastRow() < 2) return;

  const rowValues = stateSheet.getRange(2, 1, 1, stateSheet.getLastColumn()).getValues()[0];
  const jsonString = rowValues.slice(1).join("");
  if (!jsonString) return;

  const state = JSON.parse(jsonString);
  const now = new Date();
  const isoDate = Utilities.formatDate(now, "Asia/Kolkata", "yyyy-MM-dd");
  const readableDate = Utilities.formatDate(now, "Asia/Kolkata", "dd MMM yyyy");

  const folderName = "WORLDBUILDING PAYMENTS - Daily PDFs 2026";
  const folders = DriveApp.getFoldersByName(folderName);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);

  const staffMap = {};
  (state.staffProfiles || []).forEach(function (s) { staffMap[s.id] = s; });

  let earnRowsHtml = "";
  let totalEarn = 0;
  let totalInc = 0;
  (state.earningsRoster || []).forEach(function (emp) {
    const eAmt = (state.dailyEarnings && state.dailyEarnings[emp.id] && state.dailyEarnings[emp.id][isoDate]) || 0;
    const iAmt = (state.dailyIncentives && state.dailyIncentives[emp.id] && state.dailyIncentives[emp.id][isoDate]) || 0;
    totalEarn += eAmt;
    totalInc += iAmt;
    earnRowsHtml += "<tr><td>" + (emp.staffId ? "ID #" + emp.staffId : "Unlinked") + "</td><td>" +
      emp.fullName + " (" + emp.nickname + ")</td><td>Rs. " + eAmt + "</td><td>Rs. " + iAmt + "</td></tr>";
  });

  let attRowsHtml = "";
  (state.attendanceRoster || []).forEach(function (entry) {
    const sp = staffMap[entry.staffId];
    const rec = state.dailyAttendance && state.dailyAttendance[String(entry.staffId)] && state.dailyAttendance[String(entry.staffId)][isoDate];
    attRowsHtml += "<tr><td>ID #" + entry.staffId + "</td><td>" +
      (sp ? sp.fullName + " (" + sp.nickname + ")" : "Staff #" + entry.staffId) + "</td><td>" +
      (rec ? rec.status : "Unmarked") + "</td><td>" + (rec && rec.checkInTime ? rec.checkInTime : "-") + "</td><td>" +
      (rec && rec.checkOutTime ? rec.checkOutTime : "-") + "</td><td>" + (rec && rec.totalDuration ? rec.totalDuration : "-") + "</td></tr>";
  });

  const html = "<html><body style='font-family:Arial,sans-serif;padding:24px;'>" +
    "<h2>WORLDBUILDING PAYMENTS - DAILY REPORT (" + readableDate + ")</h2>" +
    "<p><b>Total Daily Earnings:</b> Rs. " + totalEarn + " &nbsp;|&nbsp; <b>Total Incentives:</b> Rs. " + totalInc + "</p>" +
    "<h3>Daily Earnings &amp; Incentives</h3>" +
    "<table border='1' cellpadding='6' cellspacing='0' width='100%'><tr><th>ID</th><th>Employee</th><th>Earning</th><th>Incentive</th></tr>" + (earnRowsHtml || "<tr><td colspan='4'>No records</td></tr>") + "</table>" +
    "<h3>Daily Staff Attendance</h3>" +
    "<table border='1' cellpadding='6' cellspacing='0' width='100%'><tr><th>ID</th><th>Staff</th><th>Status</th><th>Check-In</th><th>Check-Out</th><th>Duration</th></tr>" + (attRowsHtml || "<tr><td colspan='6'>No records</td></tr>") + "</table>" +
    "</body></html>";

  const blob = HtmlService.createHtmlOutput(html).getAs("application/pdf").setName("WORLDBUILDING_PAYMENTS_" + isoDate + ".pdf");
  folder.createFile(blob);
}

/**
 * Optional automated 11:00 AM IST Absence Enquiry Webhook Trigger.
 * Set Script Property WHATSAPP_WEBHOOK_URL in Project Settings -> Script Properties to enable.
 */
function check11AmAbsenceEnquiryWebhook() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const stateSheet = ss.getSheetByName("Cloud_JSON_State");
  if (!stateSheet || stateSheet.getLastRow() < 2) return;
  const webhookUrl = PropertiesService.getScriptProperties().getProperty("WHATSAPP_WEBHOOK_URL");
  if (!webhookUrl) return;

  const rowValues = stateSheet.getRange(2, 1, 1, stateSheet.getLastColumn()).getValues()[0];
  const jsonString = rowValues.slice(1).join("");
  if (!jsonString) return;

  const state = JSON.parse(jsonString);
  const isoDate = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd");
  const staffMap = {};
  (state.staffProfiles || []).forEach(function (s) { staffMap[s.id] = s; });

  (state.attendanceRoster || []).forEach(function (entry) {
    if (entry.status !== "active") return;
    const sp = staffMap[entry.staffId];
    if (!sp || sp.status !== "active" || !sp.phone) return;
    const rec = state.dailyAttendance && state.dailyAttendance[String(entry.staffId)] && state.dailyAttendance[String(entry.staffId)][isoDate];
    if (rec && rec.checkInTime) return;
    const text = "Good morning " + sp.fullName + ", we noticed you have not checked in at the office by 11:00 AM today. Please let us know the reason for your absence / delay today. — WORLDBUILDING";
    UrlFetchApp.fetch(webhookUrl, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ staffId: sp.id, name: sp.fullName, phone: sp.phone, message: text, isoDate: isoDate })
    });
  });
}
