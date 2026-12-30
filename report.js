// 調音紀錄與琴況報告。
//
// 這頁刻意不接資料庫：它是現場填完就印給客戶的一張紙，不是要長期查詢的紀錄
// （那是工單系統的工作）。但平板在客戶家裡被誤觸重新整理、或 App 被系統
// 清掉的機會很高，所以每次輸入都存進本機，重開就接回原來的內容。
(function () {
  'use strict';

  var KEY = 'sc_report_draft_v1';

  // 琴況評估的七個項目。欄位編號沿用原本 PDF 的 condition_1..7，
  // 日後要比對舊的紙本報告時對得起來。
  var COMPONENTS = [
    'Tuning stability / pitch holding',
    'Keys and action function',
    'Hammers and tone',
    'Pedals and dampers',
    'Strings and tuning pins',
    'Soundboard and bridges',
    'Cabinet / exterior'
  ];
  var RATINGS = ['Good', 'Fair', 'Needs attention', 'Not checked'];
  var VISITS = 3;

  function $(id) { return document.getElementById(id); }

  function opt(name, value) {
    var label = document.createElement('label');
    label.className = 'rp-opt';
    var input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = value;
    var box = document.createElement('span');
    box.className = 'rp-box';
    label.appendChild(input);
    label.appendChild(box);
    return label;
  }

  // ── 調音紀錄：三列 ──
  (function buildVisits() {
    var body = $('visits').querySelector('tbody');
    var cols = [
      ['date', 'Service date', 'date'],
      ['service', 'Service performed', 'text'],
      ['before_a4', 'Before A4 (Hz)', 'text'],
      ['after_a4', 'After A4 (Hz)', 'text'],
      ['technician', 'Technician', 'text']
    ];
    for (var i = 1; i <= VISITS; i++) {
      var tr = document.createElement('tr');
      cols.forEach(function (c) {
        var td = document.createElement('td');
        // 手機版沒有表頭，欄位名稱改由每一格自己帶出來
        td.setAttribute('data-label', c[1]);
        var input = document.createElement('input');
        input.type = c[2];
        input.id = 'visit_' + i + '_' + c[0];
        if (c[2] === 'text') input.setAttribute('inputmode', c[0].indexOf('a4') !== -1 ? 'decimal' : 'text');
        td.appendChild(input);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    }
  })();

  // ── 琴況評估：七列 × 四個選項 ──
  (function buildConditions() {
    var body = $('conditions').querySelector('tbody');
    COMPONENTS.forEach(function (name, idx) {
      var n = idx + 1;
      var tr = document.createElement('tr');

      var first = document.createElement('td');
      first.className = 'rp-comp comp';
      first.setAttribute('data-label', 'Component');
      first.textContent = name;
      tr.appendChild(first);

      RATINGS.forEach(function (r) {
        var td = document.createElement('td');
        td.className = 'mid';
        td.setAttribute('data-label', r);
        var label = opt('condition_' + n, r);
        // 手機版沒有表頭，選項旁邊要自己寫上名稱；桌機靠 CSS 把它藏起來，
        // 不然就跟欄位標題重複了
        var text = document.createElement('span');
        text.className = 'rp-opt-text rp-opt-name';
        text.textContent = r;
        label.appendChild(text);
        td.appendChild(label);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  })();

  // ── 存檔與回填 ──
  function allFields() {
    return Array.prototype.slice.call(
      document.querySelectorAll('.rp-page input, .rp-page textarea'));
  }

  function collect() {
    var data = {};
    allFields().forEach(function (el) {
      if (el.type === 'radio') {
        if (el.checked) data[el.name] = el.value;
      } else if (el.id) {
        data[el.id] = el.value;
      }
    });
    return data;
  }

  function restore(data) {
    allFields().forEach(function (el) {
      if (el.type === 'radio') {
        if (data[el.name] === el.value) el.checked = true;
      } else if (el.id && data[el.id] != null) {
        el.value = data[el.id];
      }
    });
  }

  var savedNote = $('saved');
  var noteTimer = null;

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(collect()));
      savedNote.textContent = 'Saved on this device';
      clearTimeout(noteTimer);
      noteTimer = setTimeout(function () { savedNote.textContent = ''; }, 2500);
    } catch (e) {
      // 無痕模式等情況存不了。報告照樣填得完、印得出來，只是重新整理會掉，
      // 所以要講出來，不能假裝有存到。
      savedNote.textContent = 'Not saved — do not reload this page';
    }
  }

  document.addEventListener('input', save);
  document.addEventListener('change', save);

  try {
    var raw = localStorage.getItem(KEY);
    if (raw) restore(JSON.parse(raw));
  } catch (e) {}

  // 報告日期沒填的話預設今天
  if (!$('report_date').value) {
    var d = new Date();
    $('report_date').value = d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  // 空白的日期欄位，瀏覽器會自己顯示「年/月/日」之類的佔位字樣，印在紙上
  // 很礙眼。列印前把空的那幾格暫時換成一般文字欄位，印完再換回來 ——
  // 換回來才留得住日期選擇器，那在平板上很好用。
  var swapped = [];
  window.addEventListener('beforeprint', function () {
    swapped = [];
    Array.prototype.forEach.call(document.querySelectorAll('input[type=date]'), function (el) {
      if (!el.value) { el.type = 'text'; swapped.push(el); }
    });
  });
  window.addEventListener('afterprint', function () {
    swapped.forEach(function (el) { el.type = 'date'; });
    swapped = [];
  });

  // ── 列印 ──
  // iOS 上有兩種情況 window.print() 會完全沒有反應 —— 按下去什麼都不發生，
  // 連錯誤訊息都沒有：
  //   1. 從主畫面捷徑開啟（獨立模式）
  //   2. 用 Chrome / Edge / Firefox 開（iOS 上它們都沒有實作 print）
  // iOS 的 Safari 本身沒問題。這兩種情況不能默默失敗，要告訴使用者該怎麼做。
  function printProblem() {
    var ua = navigator.userAgent;
    // iPadOS 13 之後 iPad 的 UA 會偽裝成 Mac，要靠觸控點數才認得出來
    var ios = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios) return null;
    if (navigator.standalone === true) return 'standalone';
    if (/CriOS|FxiOS|EdgiOS/.test(ua)) return 'browser';
    return null;
  }

  $('print-btn').addEventListener('click', function () {
    var problem = printProblem();

    // 主畫面捷徑：把同一頁丟到 Safari 開。草稿存在本機、同一個網域，
    // 所以填好的內容會跟著過去，在 Safari 直接印就好。
    if (problem === 'standalone') {
      window.open(location.href, '_blank');
      return;
    }

    if (problem === 'browser') {
      alert('This browser cannot print web pages on iPhone or iPad.\n\n' +
        'Open this page in Safari, then use the Share button and choose Print.');
      return;
    }

    window.print();
  });

  // 會有問題的情況先把按鈕文字改掉，不要讓人按了才發現要繞路
  (function labelPrintButton() {
    var problem = printProblem();
    if (problem === 'standalone') $('print-btn').textContent = 'Open in Safari to print';
    else if (problem === 'browser') $('print-btn').textContent = 'How to print';
  })();

  $('clear-btn').addEventListener('click', function () {
    if (!confirm('Clear the whole form? This cannot be undone.')) return;
    allFields().forEach(function (el) {
      if (el.type === 'radio') el.checked = false;
      else el.value = '';
    });
    try { localStorage.removeItem(KEY); } catch (e) {}
    var d = new Date();
    $('report_date').value = d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
    savedNote.textContent = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
