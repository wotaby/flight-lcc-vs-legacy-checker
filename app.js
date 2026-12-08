'use strict';
var STORAGE_KEY = 'flight_lcc_vs_legacy_checker_v1';
var REF = '参考目安（2026年12月時点）';
var AIRLINE = {
  peach:   {name:'Peach ミニマム', issueFee:640, payFee:0, bagWeb:2000, bagCounter:3100, seat:800},
  jetstar: {name:'Jetstar Starter', issueFee:0, payFee:690, bagWeb:2000, bagCounter:4600, bagGate:5500, seat:0},
  custom:  {name:'LCC（カスタム）', issueFee:0, payFee:0, bagWeb:2000, bagCounter:3100, seat:800}
};
var ROUTES = {
  hnd_cts:{label:'羽田⇔新千歳', skymate:14520, lcc:6980, leg:15800, accL:1500, accG:600},
  hnd_fuk:{label:'羽田⇔福岡',   skymate:16500, lcc:7980, leg:17800, accL:1500, accG:600},
  hnd_oka:{label:'羽田⇔那覇',   skymate:19690, lcc:9980, leg:21800, accL:1500, accG:600},
  hnd_itm:{label:'羽田⇔伊丹/関西', skymate:10340, lcc:5980, leg:12800, accL:1500, accG:600},
  custom: {label:'カスタム手入力', skymate:13420, lcc:5980, leg:12800, accL:1500, accG:600}
};
var JALCARD_DISCOUNT = 1100;
var SMALL_GAP = 2000;
var ROUND = function(n){ return Math.round(n); };

function legs(trip){ return trip === 'oneway' ? 1 : 2; }

function bagLegs(bag, trip){
  if (bag === 'none') return 0;
  if (bag === 'return') return trip === 'oneway' ? 0 : 1;
  return legs(trip);
}

function calcLCC(inp){
  var a = AIRLINE[inp.airline] || AIRLINE.custom, n = legs(inp.trip);
  var bagFee = inp.bagFee != null ? inp.bagFee : a.bagWeb;
  var seatFee = inp.seatFee != null ? inp.seatFee : a.seat;
  var items = [
    {k:'基本運賃', v: inp.fareA * n},
    {k:'発券/支払手数料', v: (a.issueFee + a.payFee) * n},
    {k:'受託手荷物', v: bagFee * bagLegs(inp.bag, inp.trip)},
    {k:'座席指定', v: inp.seat === 'want' ? seatFee * n : 0},
    {k:'空港アクセス費', v: inp.accLcc * n}
  ];
  return pack('A: LCC（' + a.name + '）', items);
}
function calcLegacy(inp){
  var n = legs(inp.trip);
  return pack('B: 大手早割', [
    {k:'基本運賃', v: inp.fareB * n}, {k:'発券手数料', v:0}, {k:'受託手荷物（無料枠）', v:0},
    {k:'座席指定（無料）', v:0}, {k:'空港アクセス費', v: inp.accLeg * n}]);
}
function effectiveFareC(inp){
  return inp.kindC === 'jalcard' ? Math.max(0, inp.fareC - JALCARD_DISCOUNT) : inp.fareC;
}
function calcYouth(inp){
  var n = legs(inp.trip);
  if (inp.age !== 'u25') return {label:'C: スカイメイト/ANAユース', available:false, items:[], total:null, note:'26歳以上は対象外です'};
  if (inp.kindC === 'jalcard' && inp.jalcard !== 'yes') return {label:'C: JALカードスカイメイト', available:false, items:[], total:null, note:'JALカード保有/発行予定が必要です'};
  var name = {skymate:'JALスカイメイト', jalcard:'JALカードスカイメイト', ana:'ANAユース'}[inp.kindC];
  return pack('C: ' + name, [
    {k:'基本運賃', v: effectiveFareC(inp) * n}, {k:'発券手数料', v:0}, {k:'受託手荷物（無料枠）', v:0},
    {k:'座席指定', v:0}, {k:'空港アクセス費', v: inp.accLeg * n}]);
}
function pack(label, items){
  var t = items.reduce(function(s,i){ return s + i.v; }, 0);
  return {label:label, available:true, items:items, total:ROUND(t)};
}
function hiddenCost(lcc, inp){ return lcc.total - inp.fareA * legs(inp.trip); }

function overweightRisk(inp){
  if (inp.bag !== 'none') return null;
  var a = AIRLINE[inp.airline] || AIRLINE.custom;
  var onDay = a.bagGate || a.bagCounter;
  return {onDay: onDay, web: a.bagWeb, diff: onDay - a.bagWeb};
}

function compare(inp){
  var lcc = calcLCC(inp), leg = calcLegacy(inp), youth = calcYouth(inp);
  var cands = [lcc, leg, youth].filter(function(r){ return r.available; });
  var best = cands.reduce(function(m,r){ return r.total < m.total ? r : m; }, cands[0]);
  var gap = lcc.total - leg.total;
  return {lcc:lcc, legacy:leg, youth:youth, best:best.label, gap:gap,
          trap: gap >= 0 || gap > -SMALL_GAP - 1 && gap >= -SMALL_GAP,
          reversed: gap >= 0, hidden: hiddenCost(lcc, inp), risk: overweightRisk(inp)};
}

function checklistText(inp){
  var l = ['□ JMB/ANAマイレージクラブに生年月日を事前登録（スカイメイト/ユース）',
    '□ JALカードnavi等の発行は2〜3週間前に申込み（JALカードスカイメイトを使う場合）',
    '□ 年末年始・連休は当日割が満席の可能性大（代替の大手早割/LCCを確保）',
    '□ LCCは受託手荷物・座席指定を事前購入（当日は割高）／機内持込は7kg以内',
    '□ 空港アクセス費・ターミナル間移動を確認（成田/関空2タミ等）',
    '□ 運賃・手数料は公式サイトで最終確認（' + REF + '）'];
  return l.join('\n');
}
function fmt(n){ return '¥' + Number(n).toLocaleString('ja-JP'); }

/* ---- UI ---- */
function $(id){ return document.getElementById(id); }
var IDS = ['trip','age','jalcard','route','airline','fareA','fareB','kindC','fareC','bag','seat','accLcc','accLeg','bagFee','seatFee'];
function readInputs(){
  var o = {};
  IDS.forEach(function(id){ var e = $(id); o[id] = e.type === 'number' ? Number(e.value) || 0 : e.value; });
  return o;
}
function save(){ try { localStorage.setItem(STORAGE_KEY, JSON.stringify(readInputs())); } catch(e){} }
function load(){ try { var s = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (s) IDS.forEach(function(id){ if (s[id] != null) $(id).value = s[id]; }); } catch(e){} }
function applyRoute(){
  var r = ROUTES[$('route').value];
  $('fareA').value = r.lcc; $('fareB').value = r.leg; $('accLcc').value = r.accL; $('accLeg').value = r.accG;
  applyKind(true);
}
function applyKind(force){
  var r = ROUTES[$('route').value];
  if (force) $('fareC').value = r.skymate;
}
function onAirline(){
  var a = AIRLINE[$('airline').value]; $('bagFee').value = a.bagWeb; $('seatFee').value = a.seat;
}
function render(){
  var inp = readInputs();
  var jc = $('kindC').querySelector('option[value=jalcard]'); jc.disabled = !(inp.age === 'u25' && inp.jalcard === 'yes');
  if (jc.disabled && inp.kindC === 'jalcard'){ $('kindC').value = 'skymate'; inp.kindC = 'skymate'; }
  var r = compare(inp), h = '';
  [r.lcc, r.legacy, r.youth].forEach(function(x){
    if (!x.available){ h += '<div class="route na"><h3>' + x.label + '</h3><p>' + x.note + '</p></div>'; return; }
    h += '<div class="route' + (x.label === r.best ? ' best' : '') + '"><h3>' + x.label + (x.label === r.best ? '<span class="best-badge">最安</span>' : '') + '</h3><table>';
    x.items.forEach(function(i){ h += '<tr><td>' + i.k + '</td><td>' + fmt(i.v) + '</td></tr>'; });
    h += '<tr class="total"><td>実質総額</td><td>' + fmt(x.total) + '</td></tr></table></div>';
  });
  $('cards').innerHTML = h + '<p>LCC表示価格との差額（隠れコスト合計）：<strong>' + fmt(r.hidden) + '</strong></p><p class="note">すべて' + REF + '・手入力で上書き可。</p>';
  $('alerts').innerHTML = r.trap ? '<div class="alert"><strong>逆転・僅差アラート！</strong> オプションと空港交通費を足すとLCCは大手早割と' + (r.gap >= 0 ? '同等以上（+' + fmt(r.gap) + '）' : 'ほぼ同額（差' + fmt(-r.gap) + '）') + 'です。欠航時の振替保証や20〜23kg無料枠がある大手の方がコスパ・安心感で有利です。</div>' : '';
  $('risk').innerHTML = r.risk ? '<div class="risk">当日7kg超過リスク：帰りに荷物が増えてゲート/カウンターで預けると ' + fmt(r.risk.onDay) + '/回（事前購入 ' + fmt(r.risk.web) + ' との差 ' + fmt(r.risk.diff) + '）かかる可能性があります。</div>' : '';
  $('checklist').textContent = checklistText(inp);
  save();
}
function init(){
  var sel = $('route');
  Object.keys(ROUTES).forEach(function(k){ var o = document.createElement('option'); o.value = k; o.textContent = ROUTES[k].label; sel.appendChild(o); });
  sel.value = 'hnd_cts'; applyRoute(); onAirline(); load();
  IDS.forEach(function(id){ $(id).addEventListener('change', function(){
    if (id === 'route') applyRoute();
    if (id === 'airline') onAirline();
    if (id === 'kindC'){ var r = ROUTES[$('route').value]; $('fareC').value = r.skymate; }
    render(); }); $(id).addEventListener('input', render); });
  $('copy').addEventListener('click', function(){
    var t = $('checklist').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){ $('copied').textContent = ' コピーしました'; }, function(){ $('copied').textContent = ' コピーできませんでした'; });
  });
  render();
}
if (typeof document !== 'undefined' && document.getElementById && document.getElementById('trip')) init();
if (typeof module !== 'undefined') module.exports = {calcLCC:calcLCC, calcLegacy:calcLegacy, calcYouth:calcYouth, compare:compare, bagLegs:bagLegs, AIRLINE:AIRLINE, REF:REF, JALCARD_DISCOUNT:JALCARD_DISCOUNT};
