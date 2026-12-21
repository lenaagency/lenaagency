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
var MASTER_ID = "1YqGUGhG3k7mAencYCVzusWpUqEQ8ZFyt8fey1PFEH7k";
var SCRIPT_SECRET = "";
var TZ = "Asia/Seoul";
/** January 1 opens the new reporting year. */
var YEAR_OPEN_MONTH = 1;
var YEAR_OPEN_DAY = 1;
/**
 * false = never write the original rights tab.
 * true = after submit/approve, write AA–AH, AI (인세보고상태), and AJ (재계약여부)
 * on the matching source_row.
 * Keep false in this repository. Turn it on only after the representative
 * approves a separate Apps Script redeploy.
 */
var WRITE_MASTER_STATUS = false;
/**
 * true = snapshot overlays the latest rights Z (전년도 재고), AG (선인세 잔여),
 * and T (계약만료일) onto year_input by source_row, then returns those values.
 * Blank master cells and mismatched file numbers are left unchanged.
 * This does not write the master rights tab.
 */
var SYNC_MASTER_BALANCES = true;
var RENEWAL_HOPE = "재계약 희망";
var RENEWAL_END = "계약 종료";

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!SCRIPT_SECRET || body.secret !== SCRIPT_SECRET) {
      return jsonOut_({ ok: false, message: "Invalid secret" });
    }
    var action = String(body.action || "");
    if (action === "snapshot") return jsonOut_(snapshot_(body));
    if (action === "credential") return jsonOut_(credential_(body.loginId));
    if (action === "setAccount") return jsonOut_(setAccount_(body));
    if (action === "submitReport") return jsonOut_(submitReport_(body));
    if (action === "approve") return jsonOut_(approve_(body));
    if (action === "openYear") return jsonOut_(openYear_(Number(body.year)));
    if (action === "validate") return jsonOut_(nightlyTrigger_());
    if (action === "installTriggers") return jsonOut_(installTriggers_());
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
  renewalIntent: "재계약여부",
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
  renewalIntent: 1,
};

var SNAPSHOT_CACHE_SEC = 180;
var MASTER_SYNC_CACHE_SEC = 180;
var SNAPSHOT_CACHE_CHUNK = 90000;

function snapshot_(body) {
  var year = String((body && body.year) || new Date().getFullYear());
  var force = Boolean(body && (body.forceRefresh === true || body.fresh === true));
  if (!force) {
    var cached = readSnapshotCache_(year);
    if (cached) return cached;
  }
  ensureYearHeaders_();
  ensureContractColumns_();
  var masterSync = { ok: true, updated: 0, skipped: true };
  if (shouldSyncMaster_(body, force)) {
    masterSync = syncMasterBalances_(year);
    if (masterSync && masterSync.ok) {
      CacheService.getScriptCache().put("master-sync-ok", "1", MASTER_SYNC_CACHE_SEC);
    }
  }
  var yearRows = sheetObjects_("year_input").filter(function (row) {
    return String(row.year || "") === year;
  });
  var publishers = sheetObjects_("publishers").map(function (row) {
    var copy = {};
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === "password_hash") continue;
      copy[keys[i]] = row[keys[i]];
    }
    return copy;
  });
  var reminder = "";
  try {
    var reminders = sheetObjects_("reminders");
    if (reminders.length) reminder = String(reminders[reminders.length - 1].text || "");
  } catch (ignore) {}
  var result = {
    ok: true,
    year: year,
    publishers: publishers,
    contracts: yearRows,
    issues: sheetObjects_("issues"),
    reminder: reminder,
    masterSync: masterSync,
    syncedAt: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss"),
  };
  writeSnapshotCache_(year, result);
  return result;
}

function shouldSyncMaster_(body, force) {
  if (SYNC_MASTER_BALANCES !== true) return false;
  if (body && body.syncMaster === false) return false;
  if (force || (body && body.syncMaster === true)) return true;
  return CacheService.getScriptCache().get("master-sync-ok") !== "1";
}

function snapshotCacheKey_(year) {
  return "snap:" + String(year || "");
}

function readSnapshotCache_(year) {
  try {
    var cache = CacheService.getScriptCache();
    var key = snapshotCacheKey_(year);
    var n = Number(cache.get(key + ":n") || 0);
    if (!n) return null;
    var parts = [];
    for (var i = 0; i < n; i++) {
      var part = cache.get(key + ":" + i);
      if (part == null) return null;
      parts.push(part);
    }
    var parsed = JSON.parse(parts.join(""));
    return parsed && parsed.ok ? parsed : null;
  } catch (err) {
    return null;
  }
}

function writeSnapshotCache_(year, result) {
  try {
    var text = JSON.stringify(result);
    var key = snapshotCacheKey_(year);
    var n = Math.ceil(text.length / SNAPSHOT_CACHE_CHUNK) || 1;
    var payload = {};
    payload[key + ":n"] = String(n);
    for (var i = 0; i < n; i++) {
      payload[key + ":" + i] = text.substring(i * SNAPSHOT_CACHE_CHUNK, (i + 1) * SNAPSHOT_CACHE_CHUNK);
    }
    CacheService.getScriptCache().putAll(payload, SNAPSHOT_CACHE_SEC);
  } catch (err) {}
}

function bustSnapshotCache_() {
  try {
    var cache = CacheService.getScriptCache();
    cache.remove("master-sync-ok");
    var year = new Date().getFullYear();
    var years = [String(year - 1), String(year), String(year + 1)];
    for (var y = 0; y < years.length; y++) {
      var key = snapshotCacheKey_(years[y]);
      var n = Number(cache.get(key + ":n") || 0);
      cache.remove(key + ":n");
      for (var i = 0; i < n; i++) cache.remove(key + ":" + i);
    }
  } catch (err) {}
}

/**
 * Copy rights!Z, rights!AG, and rights!T into the matching year_input row.
 * Guards: rights tab only, source_row in range, file number matches when both exist,
 * and a blank master cell does not erase the working value.
 */
function syncMasterBalances_(year) {
  var master;
  try {
    master = SpreadsheetApp.openById(MASTER_ID).getSheetByName("rights");
  } catch (err) {
    return { ok: false, updated: 0, message: "rights tab unavailable" };
  }
  if (!master) return { ok: false, updated: 0, message: "rights tab missing" };
  var masterLast = master.getLastRow();
  if (masterLast < 2) return { ok: true, updated: 0 };

  var sh = sheetByName_("year_input");
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return { ok: true, updated: 0 };
  var headers = values[0].map(function (h) {
    return String(h || "").trim();
  });
  var yearCol = headers.indexOf("year");
  var tabCol = headers.indexOf("source_tab");
  var sourceCol = headers.indexOf("source_row");
  var idCol = headers.indexOf("contract_id");
  var zCol = headers.indexOf("전년도 재고부수");
  var agCol = headers.indexOf("잔여선인세(KRW)");
  var expCol = headers.indexOf("계약만료일");
  if (sourceCol < 0 || zCol < 0 || agCol < 0) {
    return { ok: false, updated: 0, message: "year_input balance columns missing" };
  }

  // A through AG so column T (20), Z (26), and AG (33) are included. 4-arg getRange uses counts.
  var masterValues = master.getRange(1, 1, masterLast, 33).getValues();
  var updated = 0;
  for (var r = 1; r < values.length; r++) {
    if (year && yearCol >= 0 && String(values[r][yearCol] || "").trim() !== String(year)) continue;
    var tab = tabCol >= 0 ? String(values[r][tabCol] || "").trim() : "rights";
    if (tab && tab !== "rights") continue;
    var sourceRow = Number(String(values[r][sourceCol] || "").trim());
    if (!isFinite(sourceRow) || Math.floor(sourceRow) !== sourceRow || sourceRow < 2 || sourceRow > masterLast) {
      continue;
    }
    var masterRow = masterValues[sourceRow - 1];
    if (!masterRow) continue;
    var masterFile = String(masterRow[0] || "").trim();
    var contractId = idCol >= 0 ? String(values[r][idCol] || "").trim() : "";
    if (masterFile && contractId && masterFile !== contractId) continue;

    var changed = false;
    var nextZ = nextBalanceValue_(values[r][zCol], masterRow[25]);
    if (nextZ !== null) {
      values[r][zCol] = nextZ;
      changed = true;
    }
    var nextAg = nextBalanceValue_(values[r][agCol], masterRow[32]);
    if (nextAg !== null) {
      values[r][agCol] = nextAg;
      changed = true;
    }
    if (expCol >= 0) {
      var nextExp = nextTextValue_(values[r][expCol], masterRow[19]);
      if (nextExp !== null) {
        values[r][expCol] = nextExp;
        changed = true;
      }
    }
    if (changed) updated++;
  }
  if (updated) {
    sh.getRange(1, 1, values.length, values[0].length).setValues(values);
  }
  return { ok: true, updated: updated };
}

function nextBalanceValue_(current, masterValue) {
  var masterNum = numCell_(masterValue);
  if (masterNum == null) return null;
  var currentNum = numCell_(current);
  if (currentNum === masterNum) return null;
  return masterNum;
}

function nextTextValue_(current, masterValue) {
  var masterText = masterTextCell_(masterValue);
  if (!masterText) return null;
  var currentText = masterTextCell_(current);
  if (currentText === masterText) return null;
  return masterText;
}

function writeBalanceCell_(sh, sheetRow, colIndex, current, masterValue) {
  var masterNum = numCell_(masterValue);
  if (masterNum == null) return false;
  var currentNum = numCell_(current);
  if (currentNum === masterNum) return false;
  sh.getRange(sheetRow, colIndex + 1).setValue(masterNum);
  return true;
}

function masterTextCell_(value) {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return "";
    return Utilities.formatDate(value, TZ, "yyyy-MM-dd");
  }
  if (value === "" || value == null) return "";
  return String(value).trim();
}

function writeTextCell_(sh, sheetRow, colIndex, current, masterValue) {
  var masterText = masterTextCell_(masterValue);
  if (!masterText) return false;
  var currentText = masterTextCell_(current);
  if (currentText === masterText) return false;
  sh.getRange(sheetRow, colIndex + 1).setValue(masterText);
  return true;
}

function normalizeRenewal_(value) {
  var text = String(value == null ? "" : value).trim();
  if (!text) return "";
  if (text === RENEWAL_HOPE || text === RENEWAL_END) return text;
  return null;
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
  bustSnapshotCache_();
  return { ok: true, publisherId: publisherId };
}

function submitReport_(body) {
  var sourceRow = String(body.sourceRow || "").trim();
  var contractId = String(body.contractId || "").trim();
  var format = String(body.format || "").trim();
  var publisherId = String(body.publisherId || "").trim();
  var asAdmin = body.asAdmin === true;
  var fields = body.fields || {};
  if (Object.prototype.hasOwnProperty.call(fields, "renewalIntent")) {
    var renewal = normalizeRenewal_(fields.renewalIntent);
    if (renewal == null) {
      return { ok: false, message: "renewalIntent must be 재계약 희망 or 계약 종료" };
    }
    fields.renewalIntent = renewal;
  }
  var keys = Object.keys(fields);
  if (!asAdmin) {
    for (var k = 0; k < keys.length; k++) {
      if (!PUBLISHER_FIELDS[keys[k]]) {
        return { ok: false, message: "publisher cannot edit " + keys[k] };
      }
    }
  }
  ensureYearHeaders_();
  var sh = sheetByName_("year_input");
  var headers = headerRow_(sh);
  var year = String(body.year || "");
  var yearCol = indexOfHeader_(headers, "year");
  var sourceCol = indexOfHeader_(headers, "source_row");
  var idCol = indexOfHeader_(headers, "contract_id");
  var formatCol = indexOfHeader_(headers, "판형");
  var pubCol = indexOfHeader_(headers, "publisher_id");
  if (indexOfHeader_(headers, "상태") < 0 && indexOfHeader_(headers, "웹입력일시") < 0) {
    return { ok: false, message: "status columns missing" };
  }

  var row = 0;
  if (sourceRow && sourceCol >= 0) row = findYearRow_(sh, yearCol, year, sourceCol, sourceRow);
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
  var statusCol = indexOfHeader_(headers, "상태");
  if (statusCol < 0) statusCol = indexOfHeader_(headers, "웹입력상태");
  var timeCol = indexOfHeader_(headers, "웹입력일시");
  if (!asAdmin || !fields.status) {
    if (statusCol >= 0) sh.getRange(row, statusCol + 1).setValue("입력완료");
  }
  if (timeCol >= 0) sh.getRange(row, timeCol + 1).setValue(stamp);
  writeMasterStatus_(sh, row, "입력완료");
  bustSnapshotCache_();
  return { ok: true, sourceRow: sourceRow, submittedAt: stamp };
}

function findYearRow_(sh, yearCol, year, sourceCol, sourceRow) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var years = yearCol >= 0 ? sh.getRange(2, yearCol + 1, last - 1, 1).getValues() : [];
  var sources = sh.getRange(2, sourceCol + 1, last - 1, 1).getValues();
  for (var i = 0; i < sources.length; i++) {
    if (String(sources[i][0]).trim() !== sourceRow) continue;
    if (year && years.length && String(years[i][0]).trim() !== year) continue;
    return i + 2;
  }
  return 0;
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
  var stock = formula;
  if (asAdmin && fields.currentStock != null && String(fields.currentStock).trim() !== "") {
    stock = Number(fields.currentStock);
  }
  writeHeader_.row = row;
  writeHeader_(sh, "당기 재고부수", stock == null ? "" : stock);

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

var YEAR_HEADERS = [
  "year", "source_tab", "source_row", "contract_id", "publisher_id", "출판사명",
  "저작권사", "국가", "도서명", "판형", "계약일", "인세율", "선인세(계약통화)", "통화", "환율",
  "출간기한", "계약만료일", "Sell-off", "출간일", "초판부수", "정가/기준가(KRW)",
  "전자/오디오 순수입(KRW)", "전년도 재고부수", "인쇄부수", "증정·파기부수", "판매부수",
  "누적 판매부수", "당기 재고부수", "발생인세(KRW)", "잔여선인세(KRW)", "추가인세(KRW)",
  "advance_group_id", "상태", "웹입력일시", "승인일시", "비고", "재계약여부"
];

function ensureYearHeaders_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName("year_input");
  if (!sh) sh = ss.insertSheet("year_input");
  if (String(sh.getRange(1, 1).getValue() || "") !== "year") {
    sh.getRange(1, 1, 1, YEAR_HEADERS.length).setValues([YEAR_HEADERS]);
  }
  for (var i = 0; i < YEAR_HEADERS.length; i++) ensureHeader_(sh, YEAR_HEADERS[i]);
  var reminders = ss.getSheetByName("reminders");
  if (!reminders) {
    reminders = ss.insertSheet("reminders");
    reminders.getRange(1, 1, 1, 2).setValues([["generated_at", "text"]]);
  }
}

function openYear_(year) {
  if (!year) year = new Date().getFullYear();
  ensureYearHeaders_();
  var sh = sheetByName_("year_input");
  var existing = {};
  var rows = sheetObjects_("year_input");
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].year) === String(year)) {
      existing[rows[i].source_tab + ":" + rows[i].source_row] = true;
    }
  }
  var prev = {};
  for (var p = 0; p < rows.length; p++) {
    if (String(rows[p].year) !== String(year - 1)) continue;
    prev[rows[p].source_tab + ":" + rows[p].source_row] = rows[p];
  }
  var publishers = sheetObjects_("publishers");
  var added = 0;
  added += copyMasterTab_("rights", year, sh, existing, prev, publishers);
  added += copyMasterTab_("co-pro", year, sh, existing, prev, publishers);
  bustSnapshotCache_();
  return { ok: true, year: year, added: added };
}

function copyMasterTab_(tab, year, dest, existing, prev, publishers) {
  var master = SpreadsheetApp.openById(MASTER_ID).getSheetByName(tab);
  if (!master) return 0;
  var values = master.getDataRange().getValues();
  if (values.length < 2) return 0;
  var headers = values[0].map(function (h) { return String(h || ""); });
  var added = 0;
  for (var r = 1; r < values.length; r++) {
    var file = String(values[r][0] || "").trim();
    var title = masterCell_(headers, values[r], ["제목"]);
    if (!file && !title) continue;
    var key = tab + ":" + String(r + 1);
    if (existing[key]) continue;
    var prior = prev[key] || {};
    var publisherName = masterCell_(headers, values[r], ["출판사"]);
    var row = blankYearRow_();
    row[0] = year;
    row[1] = tab;
    row[2] = String(r + 1);
    row[3] = file;
    row[4] = matchPublisher_(publishers, publisherName);
    row[5] = publisherName;
    row[6] = masterCell_(headers, values[r], ["저작권사"]);
    row[7] = masterCell_(headers, values[r], ["국가"]);
    row[8] = title;
    row[9] = tab === "co-pro" ? "공동제작" : "판권";
    row[10] = masterCell_(headers, values[r], ["계약일", "승인일"]);
    row[11] = masterCell_(headers, values[r], ["인세율"]);
    row[12] = masterCell_(headers, values[r], ["선인세"]);
    row[13] = masterCell_(headers, values[r], ["통화"]);
    row[14] = masterCell_(headers, values[r], ["환율"]);
    row[15] = masterCell_(headers, values[r], ["출간기한"]);
    row[16] = masterCell_(headers, values[r], ["만료"]);
    row[17] = masterCell_(headers, values[r], ["Sell-off", "Selloff"]);
    row[18] = prior["출간일"] || masterCell_(headers, values[r], ["출간일"]);
    row[19] = prior["초판부수"] || masterCell_(headers, values[r], ["초판부수"]);
    row[20] = prior["정가/기준가(KRW)"] || masterCell_(headers, values[r], ["정가"]);
    row[22] = prior["당기 재고부수"] || masterCell_(headers, values[r], ["당기 재고", "previous stock"]);
    row[26] = prior["누적 판매부수"] || masterCell_(headers, values[r], ["누적 판매"]);
    row[29] = masterCell_(headers, values[r], ["잔여"]);
    row[31] = tab + ":" + String(r + 1);
    row[32] = "미입력";
    dest.appendRow(row);
    existing[key] = true;
    added++;
  }
  return added;
}

function blankYearRow_() {
  var row = [];
  for (var i = 0; i < YEAR_HEADERS.length; i++) row.push("");
  return row;
}

function masterCell_(headers, values, parts) {
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    for (var p = 0; p < parts.length; p++) {
      if (h.indexOf(parts[p]) >= 0) return values[i];
    }
  }
  return "";
}

function matchPublisher_(publishers, name) {
  var want = normName_(name);
  if (!want) return "";
  for (var i = 0; i < publishers.length; i++) {
    if (normName_(publishers[i]["출판사명"]) === want) return publishers[i].publisher_id || "";
  }
  for (var j = 0; j < publishers.length; j++) {
    var have = normName_(publishers[j]["출판사명"]);
    if (have && (want.indexOf(have) >= 0 || have.indexOf(want) >= 0)) return publishers[j].publisher_id || "";
  }
  return "";
}

function normName_(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, "").replace(/[()（）].*$/, "");
}

function approve_(body) {
  var year = String(body.year || "");
  var ids = body.sourceRows || [];
  if (!year || !ids.length) return { ok: false, message: "year and sourceRows required" };
  var sh = sheetByName_("year_input");
  var headers = headerRow_(sh);
  var yearCol = indexOfHeader_(headers, "year");
  var sourceCol = indexOfHeader_(headers, "source_row");
  var statusCol = indexOfHeader_(headers, "상태");
  var approvedCol = indexOfHeader_(headers, "승인일시");
  var stamp = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss");
  var n = 0;
  for (var i = 0; i < ids.length; i++) {
    var row = findYearRow_(sh, yearCol, year, sourceCol, String(ids[i]));
    if (!row) continue;
    var status = String(sh.getRange(row, statusCol + 1).getValue() || "");
    if (status !== "입력완료" && status !== "승인") continue;
    sh.getRange(row, statusCol + 1).setValue("승인");
    if (approvedCol >= 0) sh.getRange(row, approvedCol + 1).setValue(stamp);
    writeMasterStatus_(sh, row, "승인");
    n++;
  }
  bustSnapshotCache_();
  return { ok: true, approved: n };
}

/**
 * Write submitted figures back to rights AA–AH, the completion mark in AI,
 * and the renewal answer in AJ.
 * Runs only when WRITE_MASTER_STATUS is true. Does not clear cells with blanks.
 * Skips the row when the file number does not match. Does not overwrite AG when
 * the master balance has changed since the report row was synced.
 * AI header is set to 인세보고상태 only when that header cell is empty.
 * An unexpected AI header is left untouched and the status is not written.
 * AI and AJ cells that contain a formula, number, or other memo are never overwritten.
 * AJ is written only when the publisher chose 재계약 희망 or 계약 종료.
 */
function writeMasterStatus_(yearSheet, row, status) {
  if (!WRITE_MASTER_STATUS) return;
  var obj = readRowObject_(yearSheet, row);
  var tab = String(obj.source_tab || "");
  var sourceRow = Number(obj.source_row);
  if (tab !== "rights" || !isFinite(sourceRow) || Math.floor(sourceRow) !== sourceRow || sourceRow < 2) return;
  var master;
  try {
    master = SpreadsheetApp.openById(MASTER_ID).getSheetByName("rights");
  } catch (err) {
    return;
  }
  if (!master || sourceRow > master.getLastRow()) return;
  var masterFile = String(master.getRange(sourceRow, 1).getValue() || "").trim();
  var contractId = String(obj.contract_id || "").trim();
  if (masterFile && contractId && masterFile !== contractId) return;

  var columns = [
    { col: 27, key: "인쇄부수" },
    { col: 28, key: "증정·파기부수" },
    { col: 29, key: "판매부수" },
    { col: 30, key: "누적 판매부수" },
    { col: 31, key: "당기 재고부수" },
    { col: 32, key: "발생인세(KRW)" },
    { col: 33, key: "잔여선인세(KRW)", balance: true },
    { col: 34, key: "추가인세(KRW)" },
  ];
  for (var i = 0; i < columns.length; i++) {
    var spec = columns[i];
    var value = numCell_(obj[spec.key]);
    if (value == null) continue;
    if (spec.balance) {
      var masterAg = numCell_(master.getRange(sourceRow, spec.col).getValue());
      if (masterAg != null && masterAg !== value) continue;
    }
    master.getRange(sourceRow, spec.col).setValue(value);
  }

  writeMasterAiStatus_(master, sourceRow, obj, status);
  writeMasterRenewal_(master, sourceRow, obj);
}

function masterCellLocked_(range, allowedText) {
  var formula = "";
  try {
    formula = String(range.getFormula() || "");
  } catch (err) {
    formula = "";
  }
  if (formula) return true;
  var value = range.getValue();
  if (value === "" || value == null) return false;
  if (typeof value === "number") return true;
  if (value instanceof Date) return true;
  var text = String(value).trim();
  if (!text) return false;
  return !allowedText(text);
}

function isMasterStatusText_(text) {
  return /^\d{4}\s+(입력완료|승인)$/.test(text) || text === "입력완료" || text === "승인";
}

function isRenewalChoiceText_(text) {
  return text === RENEWAL_HOPE || text === RENEWAL_END;
}

function writeMasterAiStatus_(master, sourceRow, obj, status) {
  var aiHeader = String(master.getRange(1, 35).getValue() || "").trim();
  if (!aiHeader) {
    master.getRange(1, 35).setValue("인세보고상태");
    aiHeader = "인세보고상태";
  }
  if (aiHeader !== "인세보고상태" && aiHeader !== "인세웹상태") return;
  var cell = master.getRange(sourceRow, 35);
  if (masterCellLocked_(cell, isMasterStatusText_)) return;
  var year = String(obj.year || "").trim();
  cell.setValue(year ? year + " " + status : status);
}

function writeMasterRenewal_(master, sourceRow, obj) {
  var choice = normalizeRenewal_(obj["재계약여부"]);
  if (!choice) return;
  var ajHeader = String(master.getRange(1, 36).getValue() || "").trim();
  if (!ajHeader) {
    master.getRange(1, 36).setValue("재계약여부");
    ajHeader = "재계약여부";
  }
  if (ajHeader !== "재계약여부") return;
  var cell = master.getRange(sourceRow, 36);
  if (masterCellLocked_(cell, isRenewalChoiceText_)) return;
  cell.setValue(choice);
}

function nightlyTrigger_() {
  var year = new Date().getFullYear();
  if (new Date().getMonth() + 1 < YEAR_OPEN_MONTH) year = year - 1;
  var result = validateYear_(year);
  return result;
}

function validateYear_(year) {
  ensureYearHeaders_();
  var rows = sheetObjects_("year_input").filter(function (row) {
    return String(row.year) === String(year);
  });
  var issues = [];
  var missingPub = {};
  var missingHolder = {};
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var stock = numCell_(row["당기 재고부수"]);
    var sales = numCell_(row["판매부수"]);
    var printed = numCell_(row["인쇄부수"]);
    var flags = [];
    if (stock != null && stock < 0) flags.push("재고 음수");
    if (sales != null && printed != null && sales > printed) flags.push("판매부수 > 인쇄부수");
    if (!row["인세율"] && row.source_tab === "rights") flags.push("인세율 없음");
    if (String(row["상태"] || "미입력") === "미입력") {
      flags.push("미입력");
      missingPub[row["출판사명"] || row.publisher_id || "?"] = 1;
      missingHolder[row["저작권사"] || "?"] = 1;
    }
    if (!flags.length) continue;
    issues.push([
      "V" + year + "-" + row.source_row,
      flags[0] === "미입력" ? "보통" : "높음",
      flags.join(", "),
      row.source_row,
      row.contract_id,
      row["출판사명"],
      row["도서명"] + " / " + flags.join(", "),
      "출판사 입력 또는 관리자 확인",
      "미처리",
      ""
    ]);
  }
  replaceValidationIssues_(issues);
  var text = year + "년 인세보고 미입력 출판사: " + Object.keys(missingPub).join(", ")
    + "\n미입력 저작권사: " + Object.keys(missingHolder).join(", ")
    + "\n이 문장은 관리자용입니다. 메일은 보내지 않습니다.";
  var reminders = sheetByName_("reminders");
  reminders.appendRow([Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss"), text]);
  return { ok: true, year: year, issues: issues.length, reminder: text };
}

function replaceValidationIssues_(rows) {
  var sh = sheetByName_("issues");
  var values = sh.getDataRange().getValues();
  for (var r = values.length; r >= 2; r--) {
    if (String(values[r - 1][0] || "").indexOf("V") === 0) sh.deleteRow(r);
  }
  if (!rows.length) return;
  var start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
}

function openYearTrigger_() {
  var now = new Date();
  if (now.getMonth() + 1 !== YEAR_OPEN_MONTH) return;
  if (now.getDate() !== YEAR_OPEN_DAY) return;
  openYear_(now.getFullYear());
}

function installTriggers() {
  return installTriggers_();
}

function installTriggers_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    var fn = triggers[i].getHandlerFunction();
    if (fn === "openYearTrigger_" || fn === "nightlyTrigger_") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("openYearTrigger_").timeBased().everyDays(1).atHour(9).create();
  ScriptApp.newTrigger("nightlyTrigger_").timeBased().everyDays(1).atHour(2).create();
  return { ok: true, message: "triggers installed" };
}
