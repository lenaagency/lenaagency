/**
 * LENA 인세보고 — 웹 ↔ 시트 (읽기·입력완료·계정 발급)
 *
 * 스프레드시트: 1a3K2d3omBrCKYiHXPsLYPgNqTXaRHyBBuTcSScB1RYw
 *
 * 설치:
 * 1. 시트 → 확장 프로그램 → Apps Script
 * 2. 이 파일 전체를 붙여넣고 저장
 * 3. SCRIPT_SECRET 을 Vercel ROYALTY_REPORT_SCRIPT_SECRET 과 같은 값으로
 * 4. 배포 → 새 배포 → 웹 앱 (실행: 나 / 액세스: 모든 사용자)
 * 5. URL → Vercel ROYALTY_REPORT_SCRIPT_URL
 *
 * 비밀번호 해시(password_hash)는 사이트가 bcrypt로 만든 값을 저장한다.
 * snapshot 응답에는 해시를 넣지 않는다.
 */

var SPREADSHEET_ID = "1a3K2d3omBrCKYiHXPsLYPgNqTXaRHyBBuTcSScB1RYw";
var SCRIPT_SECRET = "";
var TZ = "Asia/Seoul";

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!SCRIPT_SECRET || body.secret !== SCRIPT_SECRET) {
      return jsonOut_({ ok: false, message: "Invalid secret" });
    }
    var action = String(body.action || "");
    if (action === "snapshot") return jsonOut_(snapshot_());
    if (action === "credential") return jsonOut_(credential_(body.loginId));
    if (action === "setAccount") return jsonOut_(setAccount_(body));
    if (action === "submitReport") return jsonOut_(submitReport_(body));
    return jsonOut_({ ok: false, message: "Unknown action" });
  } catch (err) {
    return jsonOut_({
      ok: false,
      message: err && err.message ? err.message : String(err),
    });
  }
}

var FIELD_COLUMNS = {
  contractDate: "계약일",
  rightsHolder: "저작권사",
  country: "국가",
  org: "출판사명",
  title: "도서명",
  royaltyRate: "인세율",
  advance: "선인세(계약통화)",
  currency: "통화",
  fxRate: "환율",
  pubDeadline: "출간기한",
  expiration: "계약만료일",
  sellOff: "Sell-off",
  pubDate: "출간일",
  firstPrintRun: "초판부수",
  retailPrice: "정가/기준가(KRW)",
  ebookNetReceipts: "전자/오디오 순수입(KRW)",
  prevStock: "전년도 재고부수",
  printed2025: "인쇄부수",
  destroyed2025: "증정·파기부수",
  salesQty: "판매부수",
  totalSold: "누적 판매부수",
  currentStock: "당기 재고부수",
  royaltyAmount: "발생인세(KRW)",
  remainingAdvance: "잔여선인세(KRW)",
  paymentDue: "추가인세(KRW)",
  stockOverridden: "당기 재고부수_수정",
};

var PUBLISHER_FIELDS = {
  pubDate: 1,
  firstPrintRun: 1,
  retailPrice: 1,
  ebookNetReceipts: 1,
  printed2025: 1,
  destroyed2025: 1,
  salesQty: 1,
  totalSold: 1,
  currentStock: 1,
};

function snapshot_() {
  ensureContractColumns_();
  var publishers = sheetObjects_("publishers").map(function (row) {
    var copy = {};
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === "password_hash") continue;
      copy[keys[i]] = row[keys[i]];
    }
    return copy;
  });
  return {
    ok: true,
    publishers: publishers,
    contracts: sheetObjects_("contracts"),
    issues: sheetObjects_("issues"),
    syncedAt: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss"),
  };
}

function credential_(loginId) {
  var want = normId_(loginId);
  if (!want) return { ok: false, message: "loginId required" };
  var rows = sheetObjects_("publishers");
  for (var i = 0; i < rows.length; i++) {
    if (normId_(rows[i].login_id) !== want) continue;
    return {
      ok: true,
      loginId: String(rows[i].login_id || ""),
      publisherId: String(rows[i].publisher_id || ""),
      name: String(rows[i]["출판사명"] || ""),
      active: String(rows[i].active || ""),
      passwordHash: String(rows[i].password_hash || ""),
    };
  }
  return { ok: false, message: "not found" };
}

function setAccount_(body) {
  var publisherId = String(body.publisherId || "").trim();
  if (!publisherId) return { ok: false, message: "publisherId required" };
  var sh = sheetByName_("publishers");
  var headers = headerRow_(sh);
  var idCol = indexOfHeader_(headers, "publisher_id");
  var loginCol = indexOfHeader_(headers, "login_id");
  var activeCol = indexOfHeader_(headers, "active");
  var hashCol = ensureHeader_(sh, "password_hash");
  if (idCol < 0 || loginCol < 0) {
    return { ok: false, message: "publishers headers missing" };
  }
  var row = findRowBy_(sh, idCol, publisherId);
  if (!row) return { ok: false, message: "publisher not found" };
  if (body.loginId != null && String(body.loginId).trim()) {
    sh.getRange(row, loginCol + 1).setValue(String(body.loginId).trim());
  }
  if (body.passwordHash) {
    sh.getRange(row, hashCol + 1).setValue(String(body.passwordHash));
  }
  if (body.active != null && String(body.active).trim() && activeCol >= 0) {
    sh.getRange(row, activeCol + 1).setValue(String(body.active).trim());
  }
  return { ok: true, publisherId: publisherId };
}

function submitReport_(body) {
  var sourceRow = String(body.sourceRow || "").trim();
  var contractId = String(body.contractId || "").trim();
  var format = String(body.format || "").trim();
  var publisherId = String(body.publisherId || "").trim();
  var asAdmin = body.asAdmin === true;
  var fields = body.fields || {};
  var keys = Object.keys(fields);
  if (!asAdmin) {
    for (var k = 0; k < keys.length; k++) {
      if (!PUBLISHER_FIELDS[keys[k]]) {
        return { ok: false, message: "publisher cannot edit " + keys[k] };
      }
    }
  }
  ensureContractColumns_();
  var sh = sheetByName_("contracts");
  var headers = headerRow_(sh);
  var sourceCol = indexOfHeader_(headers, "source_row");
  var idCol = indexOfHeader_(headers, "contract_id");
  var formatCol = indexOfHeader_(headers, "판형");
  var pubCol = indexOfHeader_(headers, "publisher_id");
  var statusCol = indexOfHeader_(headers, "웹입력상태");
  var timeCol = indexOfHeader_(headers, "웹입력일시");
  if (statusCol < 0 || timeCol < 0) {
    return { ok: false, message: "status columns missing" };
  }

  var row = 0;
  if (sourceRow && sourceCol >= 0) row = findRowBy_(sh, sourceCol, sourceRow);
  if (!row && contractId && format && idCol >= 0 && formatCol >= 0) {
    var last = sh.getLastRow();
    var ids = sh.getRange(2, idCol + 1, Math.max(last - 1, 1), 1).getValues();
    var formats = sh.getRange(2, formatCol + 1, Math.max(last - 1, 1), 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === contractId && String(formats[i][0]).trim() === format) {
        row = i + 2;
        break;
      }
    }
  }
  if (!row) return { ok: false, message: "contract row not found" };

  if (!asAdmin) {
    if (pubCol < 0) return { ok: false, message: "publisher_id column missing" };
    var owner = String(sh.getRange(row, pubCol + 1).getValue() || "").trim();
    if (!publisherId || owner !== publisherId) {
      return { ok: false, message: "publisher mismatch" };
    }
  }

  headers = headerRow_(sh);
  for (var f = 0; f < keys.length; f++) {
    var key = keys[f];
    if (!FIELD_COLUMNS[key]) continue;
    var col = indexOfHeader_(headers, FIELD_COLUMNS[key]);
    if (col < 0) continue;
    sh.getRange(row, col + 1).setValue(fields[key] == null ? "" : fields[key]);
  }

  applyAutoColumns_(sh, row, asAdmin, fields);
  var stamp = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss");
  headers = headerRow_(sh);
  sh.getRange(row, indexOfHeader_(headers, "웹입력상태") + 1).setValue("입력완료");
  sh.getRange(row, indexOfHeader_(headers, "웹입력일시") + 1).setValue(stamp);
  return { ok: true, sourceRow: sourceRow, submittedAt: stamp };
}

function ensureContractColumns_() {
  var sh = sheetByName_("contracts");
  var names = Object.keys(FIELD_COLUMNS);
  for (var i = 0; i < names.length; i++) ensureHeader_(sh, FIELD_COLUMNS[names[i]]);
}

function numCell_(value) {
  if (value === "" || value == null) return null;
  var n = Number(String(value).replace(/,/g, "").replace(/\.$/, ""));
  return isFinite(n) ? n : null;
}

function readRowObject_(sh, row) {
  var headers = headerRow_(sh);
  var values = sh.getRange(row, 1, 1, headers.length).getValues()[0];
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    if (headers[i]) obj[headers[i]] = values[i];
  }
  return obj;
}

function writeHeader_(sh, header, value) {
  var col = indexOfHeader_(headerRow_(sh), header);
  if (col < 0) return;
  var row = writeHeader_.row;
  sh.getRange(row, col + 1).setValue(value);
}

function applyAutoColumns_(sh, row, asAdmin, fields) {
  var obj = readRowObject_(sh, row);
  var prev = numCell_(obj["전년도 재고부수"]);
  var printed = numCell_(obj["인쇄부수"]);
  var destroyed = numCell_(obj["증정·파기부수"]);
  var sales = numCell_(obj["판매부수"]);
  var formula = null;
  if (prev != null || printed != null || destroyed != null || sales != null) {
    formula = (prev || 0) + (printed || 0) - (destroyed || 0) - (sales || 0);
  }
  var sentStock = fields.currentStock;
  var stock = formula;
  var mark = "";
  if (sentStock != null && String(sentStock).trim() !== "") {
    var sent = Number(sentStock);
    if (formula == null || sent !== formula) {
      stock = sent;
      mark = "수정";
    }
  }
  writeHeader_.row = row;
  writeHeader_(sh, "당기 재고부수", stock == null ? "" : stock);
  writeHeader_(sh, "당기 재고부수_수정", mark);

  if (!(asAdmin && fields.royaltyAmount != null && String(fields.royaltyAmount).trim() !== "")) {
    var earned = royaltyAmountOf_(obj);
    if (earned != null) writeHeader_(sh, "발생인세(KRW)", earned);
  }
  if (!(asAdmin && fields.paymentDue != null && String(fields.paymentDue).trim() !== "")) {
    writeGroupExtra_(sh, String(obj.advance_group_id || ""));
  }
}

function royaltyAmountOf_(obj) {
  var tiers = parseTiers_(String(obj["인세율"] || ""));
  if (!tiers) return null;
  var format = String(obj["판형"] || "");
  var net = numCell_(obj["전자/오디오 순수입(KRW)"]);
  var price = numCell_(obj["정가/기준가(KRW)"]);
  var sales = numCell_(obj["판매부수"]);
  var total = numCell_(obj["누적 판매부수"]);
  if (/전자|오디오|ebook|audio/i.test(format)) {
    if (net == null) return null;
    return Math.round(net * tiers[0].rate);
  }
  if (sales == null || price == null) {
    if (net != null) return Math.round(net * tiers[0].rate);
    return null;
  }
  var prev = total == null ? 0 : Math.max(0, total - sales);
  if (tiers.length === 1) return Math.round(sales * price * tiers[0].rate);
  var amount = 0;
  var low = 0;
  var start = prev;
  var end = prev + sales;
  for (var i = 0; i < tiers.length; i++) {
    var high = tiers[i].upTo == null ? 1e15 : tiers[i].upTo;
    var from = Math.max(start, low);
    var to = Math.min(end, high);
    var copies = Math.max(0, to - from);
    if (copies > 0) amount += Math.round(copies * price * tiers[i].rate);
    low = high;
    if (low >= end) break;
  }
  return amount;
}

function parseTiers_(text) {
  var re = /(\d+(?:\.\d+)?)\s*%(?:\s+(\d+(?:,\d+)*))?/g;
  var parts = [];
  var match;
  while ((match = re.exec(String(text || "")))) {
    parts.push({
      rate: Number(match[1]) / 100,
      upTo: match[2] ? Number(String(match[2]).replace(/,/g, "")) : null,
    });
  }
  if (!parts.length) return null;
  if (parts.length === 1) parts[0].upTo = null;
  return parts;
}

function writeGroupExtra_(sh, groupId) {
  if (!groupId) return;
  var values = sh.getDataRange().getValues();
  var headers = values[0].map(function (h) {
    return String(h || "").trim();
  });
  var gCol = headers.indexOf("advance_group_id");
  var eCol = headers.indexOf("발생인세(KRW)");
  var rCol = headers.indexOf("잔여선인세(KRW)");
  var xCol = headers.indexOf("추가인세(KRW)");
  if (gCol < 0 || eCol < 0 || rCol < 0 || xCol < 0) return;
  var sum = 0;
  var first = 0;
  var remaining = null;
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][gCol] || "").trim() !== groupId) continue;
    if (!first) {
      first = i + 1;
      remaining = numCell_(values[i][rCol]);
    }
    var earned = numCell_(values[i][eCol]);
    if (earned != null) sum += earned;
  }
  if (!first) return;
  var extra = remaining == null ? "" : Math.max(0, Math.round(sum - remaining));
  sh.getRange(first, xCol + 1).setValue(extra);
}

function sheetByName_(name) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error("Missing tab: " + name);
  return sh;
}

function headerRow_(sh) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  return sh
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function (h) {
      return String(h || "").trim();
    });
}

function indexOfHeader_(headers, name) {
  for (var i = 0; i < headers.length; i++) {
    if (headers[i] === name) return i;
  }
  return -1;
}

function ensureHeader_(sh, name) {
  var headers = headerRow_(sh);
  var at = indexOfHeader_(headers, name);
  if (at >= 0) return at;
  var col = headers.length + 1;
  sh.getRange(1, col).setValue(name);
  return col - 1;
}

function findRowBy_(sh, colIndex, value) {
  var want = String(value).trim();
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var values = sh.getRange(2, colIndex + 1, last - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim() === want) return i + 2;
  }
  return 0;
}

function sheetObjects_(name) {
  var sh = sheetByName_(name);
  var values = sh.getDataRange().getValues();
  if (!values.length) return [];
  var headers = values[0].map(function (h) {
    return String(h || "").trim();
  });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var obj = {};
    var any = false;
    for (var c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      var cell = values[r][c];
      var text = "";
      if (cell instanceof Date) {
        text = Utilities.formatDate(cell, TZ, "yyyy-MM-dd HH:mm:ss");
      } else if (cell === null || cell === undefined) {
        text = "";
      } else {
        text = String(cell);
      }
      if (String(text).trim()) any = true;
      obj[headers[c]] = text;
    }
    if (any) out.push(obj);
  }
  return out;
}

function normId_(value) {
  return String(value || "").trim().toLowerCase();
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
