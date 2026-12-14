// Phần tính toán: xếp thực đơn, gom đồ đi chợ, ước tính dinh dưỡng, hạn dùng, đọc công thức
'use strict';

const THU = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
// Trưa và tối ăn chung một lần nấu
const BUA = [['s', 'Sáng'], ['c', 'Trưa + Tối']];
const QUAY = { tc: 'Thịt, cá, hải sản', td: 'Trứng, đậu, sữa', rau: 'Rau củ, nấm, trái cây', kho: 'Đồ khô, bún, bánh', khac: 'Nguyên liệu khác', gv: 'Gia vị (xem bếp còn không)' };
const NGUON = { ca: 'Cá', heo: 'Heo', ga: 'Gà, vịt', bo: 'Bò', hs: 'Hải sản', trung: 'Trứng', chay: 'Rau, đậu' };

// Hai người ăn không bằng nhau: chia theo vóc dáng. dam = mức đạm nên đạt mỗi ngày (khoảng 1,1 g cho mỗi kg)
const NGUOI = [{ ten: 'Nữ', phan: 0.4, dam: 50 }, { ten: 'Nam', phan: 0.6, dam: 90 }];
// Số của "trung bình 1 người" -> số của từng người
const chiaPhan = v => NGUOI.map(p => Math.round(v * 2 * p.phan));

// Món sáng có bánh mì: mua 1 bịch ăn 2 sáng liền
const laBanhMi = m => !!m && m.loai === 'sang' && m.nl.some(x => /^bánh mì/.test(x[0]));

// ---------- Luật ghép món ----------
const quayCua = n => (NGUYEN_LIEU[n] || [])[4];
const coThitCa = m => m.nl.some(([n]) => quayCua(n) === 'tc');
const rauCua = m => m.nl.map(x => x[0]).filter(n => quayCua(n) === 'rau' && n !== 'rau thơm' && n !== 'trái cây');
// Trả về lý do hai món không hợp nhau, hoặc '' nếu hợp
function lyDoKhongHop(man, canh) {
  if (!man || !canh) return '';
  if (coThitCa(man) && coThitCa(canh)) return 'Đã có món đạm rồi, canh chỉ cần canh rau';
  const trung = rauCua(man).filter(n => rauCua(canh).includes(n));
  return trung.length ? 'Hai món cùng có ' + trung.join(', ') : '';
}

// ---------- Ngày tháng (chuỗi yyyy-mm-dd, giờ địa phương) ----------
const sangChuoi = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const sangNgay = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
const congNgay = (s, n) => { const d = sangNgay(s); d.setDate(d.getDate() + n); return sangChuoi(d); };
const thuHai = s => congNgay(s, -((sangNgay(s).getDay() + 6) % 7));
const cachNgay = (a, b) => Math.round((sangNgay(b) - sangNgay(a)) / 864e5);
const ngayNgan = s => Number(s.slice(8)) + '/' + Number(s.slice(5, 7));

// Ghi chú cũ tách trưa (t) và tối (c): gộp lại thành một
function chuanNgay(ng) {
  const x = Object.assign({ s: [] }, ng);
  x.c = ((ng || {}).t || []).concat((ng || {}).c || []);
  delete x.t;
  return x;
}
const chuanTuan = ds => ds ? ds.map(chuanNgay) : ds;
// Số bữa phải nấu cho: bữa chính nấu 1 lần ăn 2 bữa, trừ khi ngày đó chỉ ăn ở nhà 1 bữa
const soBua = (ng, b) => b === 'c' && !(ng || {}).mot ? 2 : 1;

// ---------- Kho món (gốc + món nhà tự thêm) ----------
function docNguyenLieu(chuoi) {
  return String(chuoi).split(',').map(x => x.trim()).filter(Boolean).map(x => {
    const i = x.lastIndexOf(':');
    const ten = (i > 0 ? x.slice(0, i) : x).trim().toLowerCase();
    const chuan = Object.keys(NGUYEN_LIEU).find(k => k.toLowerCase() === ten);
    return [chuan || ten, i > 0 ? Number(x.slice(i + 1)) || 0 : 0];
  });
}
function taoKhoMon(monNha) {
  const kho = {};
  MON_GOC.forEach(m => { kho[m[0]] = { id: m[0], ten: m[1], loai: m[2], vi: m[3], nguon: m[4], phut: m[5], nl: docNguyenLieu(m[6]), lam: m[7] }; });
  (monNha || []).forEach(m => { kho[m.id] = Object.assign({}, m, { nl: docNguyenLieu(m.nl), cuaNha: true }); });
  return kho;
}

// ---------- Dinh dưỡng ước tính cho 1 người ----------
function dinhDuongMon(mon) {
  let dam = 0, xo = 0;
  mon.nl.forEach(([ten, sl]) => {
    const t = NGUYEN_LIEU[ten];
    if (!t) return;
    const gram = sl * t[1];
    dam += gram * t[2] / 100;
    xo += gram * t[3] / 100;
  });
  return { dam: dam / 2, xo: xo / 2 };
}
function dinhDuongNgay(ng, kho) {
  const ngay = chuanNgay(ng);
  let dam = 0, xo = 0, co = false;
  BUA.forEach(([b]) => {
    const n = soBua(ngay, b);
    const ds = (ngay[b] || []).map(id => kho[id]).filter(Boolean);
    ds.forEach(m => { const d = dinhDuongMon(m); dam += d.dam * n; xo += d.xo * n; co = true; });
    // Bữa chính ăn với cơm thì cộng thêm phần cơm
    if (b === 'c' && ds.length && ds.every(m => m.loai !== 'mot' && m.loai !== 'cn')) { dam += 5 * n; xo += n; }
  });
  // Thêm một phần trái cây mỗi ngày
  if (co) { dam += 1; xo += 4; }
  return { dam: Math.round(dam), xo: Math.round(xo), co: co };
}

// ---------- Xếp thực đơn ----------
// cac = { 'yyyy-mm-dd (thứ 2)': [7 ngày] } : các tuần đã có
function monGanDay(tuan, cac) {
  const gan = {};
  [1, 2].forEach(k => {
    (cac[congNgay(tuan, -7 * k)] || []).forEach(ng => BUA.forEach(([b]) => (chuanNgay(ng)[b] || []).forEach(id => {
      gan[id] = Math.min(gan[id] || 9, k);
    })));
  });
  return gan;
}

// muon: mã các món nhà đang muốn ăn, được xếp trước
function taoTuan(tuan, cac, kho, diem, ngauNhien, muon) {
  const rd = ngauNhien || Math.random;
  const gan = monGanDay(tuan, cac);
  const dung = {};
  const ds = Object.values(kho);
  const doiMuon = (muon || []).map(id => kho[id]).filter(Boolean);
  let nguonHomTruoc = '';
  // Thứ 2 đậm, thứ 3 thanh, ... ; tuần chẵn lẻ đổi nhau để không nhàm
  const viDau = cachNgay('2026-12-21', tuan) % 14 === 0 ? 'd' : 't';
  const viNgay = i => i % 2 === 0 ? viDau : (viDau === 'd' ? 't' : 'd');

  // Đặt trước các món muốn ăn vào ngày hợp vị
  const dat = THU.map(() => ({}));
  doiMuon.forEach(m => {
    const oTrong = i => {
      if (m.loai === 'sang') return !dat[i].sang;
      if (m.loai === 'cn') return i === 6 && !dat[i].cn;
      // Món rau nhà muốn ăn thì đứng vào chỗ của canh
      if (m.loai === 'canh' || m.loai === 'rau') return i < 6 && !dat[i].canh && !dat[i].rau && !dat[i].mot;
      if (m.loai === 'mot') return i < 6 && !dat[i].man && !dat[i].mot && !dat[i].canh && !dat[i].rau;
      return i < 6 && !dat[i].man && !dat[i].mot;
    };
    const ngay = [0, 1, 2, 3, 4, 5, 6].filter(oTrong);
    const i = ngay.find(n => viNgay(n) === m.vi);
    const chon_ = i !== undefined ? i : ngay[0];
    if (chon_ === undefined) return;
    dat[chon_][m.loai] = m;
    dung[m.id] = 1;
  });

  // Tủ lạnh nhỏ: đi chợ 2 đợt (T2–T4, T5–CN), ưu tiên món dùng lại đồ của đợt đó
  const gio = [{}, {}];
  let dot = 0;
  const doTuoi = m => m.nl.map(x => x[0]).filter(n => ['tc', 'td', 'rau'].includes(quayCua(n)) && n !== 'rau thơm');
  const boVaoGio = m => { if (m) doTuoi(m).forEach(n => { gio[dot][n] = 1; }); return m; };
  const diemGon = m => doTuoi(m).reduce((s, n) => s + (gio[dot][n] ? 3.5 : -2.5), 0);

  function chon(loai, vi, tranhNguon, kemVoi) {
    let ung = ds.filter(m => m.loai === loai && (diem[m.id] || 0) > -2);
    if (kemVoi) { const h = ung.filter(m => !(loai === 'man' ? lyDoKhongHop(m, kemVoi) : lyDoKhongHop(kemVoi, m))); if (h.length) ung = h; }
    if (vi) { const v = ung.filter(m => m.vi === vi); if (v.length) ung = v; }
    if (!ung.length) return null;
    let tot = null, max = -1e9;
    ung.forEach(m => {
      let s = rd() * 10;
      if (dung[m.id]) s -= loai === 'canh' || loai === 'rau' ? 40 : 100;
      if (gan[m.id] === 1) s -= 30; else if (gan[m.id] === 2) s -= 12;
      if (tranhNguon && tranhNguon.includes(m.nguon) && m.nguon !== 'chay') s -= 14;
      s += (diem[m.id] || 0) * 3;
      s += diemGon(m);
      // Chỉ nấu 2 món nên ưu tiên nhẹ món có nhiều chất xơ
      s += Math.min(dinhDuongMon(m).xo, 6) * 0.6;
      if (s > max) { max = s; tot = m; }
    });
    dung[tot.id] = 1;
    return tot;
  }
  const ids = a => a.filter(Boolean).map(m => m.id);

  // Chọn 2 sáng liền nhau ăn bánh mì (không vắt qua hai đợt đi chợ)
  const oTrongSang = i => !dat[i].sang;
  const cap = [0, 1, 3, 4].filter(i => oTrongSang(i) && oTrongSang(i + 1));
  const dauCap = cap.length ? cap[Math.floor(rd() * cap.length)] : -9;
  const sangDot = {};
  function chonSang(i) {
    const banhMi = i === dauCap || i === dauCap + 1;
    const ung = ds.filter(m => m.loai === 'sang' && laBanhMi(m) === banhMi && (diem[m.id] || 0) > -2);
    if (!ung.length) return chon('sang');
    const diemXep = m => (dung[m.id] ? (sangDot[m.id] === dot + 1 ? 0 : -100) : 0) - (gan[m.id] === 1 ? 30 : gan[m.id] === 2 ? 12 : 0) + (diem[m.id] || 0) * 3 + rd() * 10;
    const tot = ung.map(m => [diemXep(m) + diemGon(m), m]).sort((a, b) => b[0] - a[0])[0][1];
    // Đánh dấu: lần đầu thì còn được lặp trong đợt này, lần thứ hai thì thôi
    sangDot[tot.id] = dung[tot.id] ? 0 : dot + 1;
    dung[tot.id] = 1;
    return tot;
  }

  return THU.map((_, i) => {
    const vi = viNgay(i), d = dat[i];
    dot = i < 3 ? 0 : 1;
    const sang = boVaoGio(d.sang || chonSang(i));
    const sangNguon = sang && sang.nguon !== 'trung' ? sang.nguon : '';
    if (i === 6) return { s: ids([sang]), c: ids([d.cn || chon('cn', null, [sangNguon])]) };
    const motMon = d.mot || (!d.man && !d.canh && !d.rau && rd() < 0.15 ? chon('mot', vi, [nguonHomTruoc, sangNguon]) : null);
    if (motMon) { boVaoGio(motMon); nguonHomTruoc = motMon.nguon; return { s: ids([sang]), c: ids([motMon]) }; }
    const man = boVaoGio(d.man || chon('man', vi, [nguonHomTruoc, sangNguon], d.rau || d.canh));
    nguonHomTruoc = man ? man.nguon : '';
    // Đủ 2 món: một món mặn (kho, luộc, xào...) và một canh
    return { s: ids([sang]), c: ids([man, boVaoGio(d.rau || d.canh || chon('canh', null, null, man))]) };
  });
}

// Các món có thể thay cho một món (cùng loại), món lâu chưa ăn và cùng vị lên trước
function monThayThe(mon, tuan, cac, kho, diem, cungBua) {
  const gan = monGanDay(tuan, cac);
  (cac[tuan] || []).forEach(ng => BUA.forEach(([b]) => (chuanNgay(ng)[b] || []).forEach(id => { gan[id] = 0; })));
  const nhom = l => l === 'mot' || l === 'man' ? 'mm' : l;
  const ky = m => (cungBua || []).some(k => kho[k] && lyDoKhongHop(kho[k].loai === 'canh' ? m : kho[k], kho[k].loai === 'canh' ? kho[k] : m)) ? 200 : 0;
  const diemXep = m => ky(m) + (m.id in gan ? 100 : 0) + (m.loai !== mon.loai ? 20 : 0) + (m.vi !== mon.vi ? 10 : 0) - (diem[m.id] || 0) * 3;
  return Object.values(kho).filter(m => m.id !== mon.id && nhom(m.loai) === nhom(mon.loai))
    .sort((a, b) => diemXep(a) - diemXep(b) || a.ten.localeCompare(b.ten, 'vi'))
    .map(m => ({ mon: m, ganDay: m.id in gan }));
}

// ---------- Đi chợ ----------
function gomDiCho(cacNgay, kho, tuNgay, denNgay) {
  const gom = {};
  (cacNgay || []).forEach((ng0, i) => {
    if (i < tuNgay || i > denNgay) return;
    const ng = chuanNgay(ng0);
    BUA.forEach(([b]) => (ng[b] || []).forEach(id => {
      const m = kho[id];
      if (!m) return;
      m.nl.forEach(([ten, sl]) => {
        const g = gom[ten] || (gom[ten] = { ten: ten, sl: 0, mon: [], ngay: i });
        g.sl += sl * soBua(ng, b);
        if (!g.mon.includes(m.ten)) g.mon.push(m.ten);
      });
    }));
  });
  return Object.values(gom).map(g => {
    const t = NGUYEN_LIEU[g.ten];
    g.quay = t ? t[4] : 'khac';
    g.dv = t ? t[0] : '';
    // Bánh mì mua theo bịch (khoảng 10 lát)
    if (g.ten === 'bánh mì đen') { g.sl = Math.ceil(g.sl / 10); g.dv = 'bịch'; }
    return g;
  }).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));
}
function ghiSoLuong(g) {
  if (g.quay === 'gv' || !g.sl) return '';
  if (g.dv === 'g') return g.sl >= 1000 ? (g.sl / 1000).toLocaleString('vi-VN') + ' kg' : g.sl + ' g';
  return g.sl.toLocaleString('vi-VN') + ' ' + g.dv;
}

// ---------- Hạn dùng ----------
const soNgayDeDuoc = ten => { const t = NGUYEN_LIEU[ten]; return t && t[5] ? t[5] : 7; };
function tinhTrang(han, homNay) {
  const n = cachNgay(homNay, han);
  if (n < 0) return { n: n, muc: 'het', chu: 'Đã quá hạn ' + (-n) + ' ngày' };
  if (n === 0) return { n: n, muc: 'gap', chu: 'Hết hạn hôm nay' };
  if (n <= 2) return { n: n, muc: 'gap', chu: 'Còn ' + n + ' ngày' };
  return { n: n, muc: 'on', chu: 'Còn ' + n + ' ngày' };
}

// ---------- Đọc nguyên liệu từ công thức trên mạng ----------
// Cách gọi khác -> tên trong kho
const TEN_KHAC = {
  'ba chỉ': 'thịt ba chỉ', 'ba rọi': 'thịt ba chỉ', 'thịt ba rọi': 'thịt ba chỉ', 'thịt heo xay': 'thịt bằm', 'heo xay': 'thịt bằm', 'thịt xay': 'thịt bằm', 'thịt heo băm': 'thịt bằm', 'thịt băm': 'thịt bằm', 'mọc': 'thịt bằm',
  'thịt heo': 'thịt nạc heo', 'thịt lợn': 'thịt nạc heo', 'nạc dăm': 'thịt nạc heo', 'nạc vai': 'thịt nạc heo', 'sườn': 'sườn non', 'xương heo': 'sườn non', 'xương ống': 'sườn non', 'móng giò': 'giò heo', 'giò': 'giò heo',
  'bò': 'thịt bò', 'gà': 'thịt gà', 'ức': 'ức gà', 'đùi gà': 'má đùi gà', 'thịt vịt': 'vịt', 'cua': 'cua đồng', 'tép': 'tôm',
  'đậu phụ': 'đậu hũ', 'tàu hũ': 'đậu hũ', 'đậu khuôn': 'đậu hũ', 'trứng': 'trứng gà', 'hột gà': 'trứng gà',
  'khóm': 'thơm', 'dứa': 'thơm', 'mướp đắng': 'khổ qua', 'dưa chuột': 'dưa leo', 'cải thìa': 'cải chíp', 'cải thảo': 'cải thảo', 'súp lơ': 'bông cải', 'bí ngô': 'bí đỏ', 'bí xanh': 'bí đao', 'đậu que': 'đậu cove', 'cà rốt': 'cà rốt',
  'giá đỗ': 'giá', 'rau giá': 'giá', 'rau đay': 'rau dền', 'bắp chuối': 'bắp chuối', 'hoa chuối': 'bắp chuối', 'kinh giới': 'rau thơm', 'tía tô': 'rau thơm', 'ngò': 'rau thơm', 'rau mùi': 'rau thơm', 'hành lá': 'rau thơm', 'húng': 'rau thơm', 'rau răm': 'rau thơm', 'thì là': 'rau thơm',
  'tỏi': 'hành tỏi', 'hành tím': 'hành tỏi', 'hành khô': 'hành tỏi', 'hành củ': 'hành tỏi', 'bún': 'bún tươi', 'bánh phở': 'phở tươi', 'phở': 'phở tươi', 'spaghetti': 'mì ý',
  'thịt': 'thịt nạc heo', 'đậu cô ve': 'đậu cove', 'đậu cô-ve': 'đậu cove', 'nấm đông cô': 'nấm hương', 'đông cô': 'nấm hương', 'bột ngọt': 'muối', 'bột hành': 'hành tỏi', 'bột tỏi': 'hành tỏi', 'nước tương': 'nước mắm', 'xì dầu': 'nước mắm', 'dầu hào': 'nước mắm', 'dầu mè': 'dầu ăn', 'bơ lạt': 'dầu ăn', 'sữa chua hy lạp': 'sữa chua', 'muối hột': 'muối', 'tương ớt': 'ớt',
  'mắm': 'nước mắm', 'hạt nêm': 'muối', 'bột nêm': 'muối', 'đường phèn': 'đường', 'tiêu xay': 'tiêu', 'dầu': 'dầu ăn', 'ớt bột': 'ớt'
};
const BO_QUA = /^(nước( lọc| sôi| lạnh| dùng| sạch)?|đá|gia vị.{0,12}|các loại gia vị.*)$/;
const DON_VI = 'kg|gram|grams|gr|g|lạng|ml|lít|l|quả|trái|củ|bìa|miếng|muỗng canh|muỗng cà phê|muỗng|thìa canh|thìa cà phê|thìa|tbsp|tsp|chén|bát|bó|cây|con|nhánh|ổ|hũ|hộp|gói|lát|tép|mcf|mc|cái|tai|nắm|lá|cánh|khúc';

function soTu(s) {
  const p = s.replace(',', '.').split('/');
  return p.length === 2 ? Number(p[0]) / Number(p[1]) : Number(p[0]);
}
function timTen(chu) {
  const dem = ' ' + chu.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  let tot = null;
  Object.keys(NGUYEN_LIEU).concat(Object.keys(TEN_KHAC)).forEach(k => {
    const vt = dem.indexOf(' ' + k + ' ');
    if (vt < 0) return;
    // Tên dài hơn thì đúng hơn; bằng nhau thì lấy tên đứng trước
    if (!tot || k.length > tot.k.length || (k.length === tot.k.length && vt < tot.vt)) tot = { k: k, vt: vt };
  });
  if (!tot) return null;
  return NGUYEN_LIEU[tot.k] ? tot.k : (NGUYEN_LIEU[TEN_KHAC[tot.k]] ? TEN_KHAC[tot.k] : null);
}
// Đổi "300 gr", "2 quả"... sang đơn vị của kho
function doiDonVi(ten, so, dv) {
  const t = NGUYEN_LIEU[ten];
  if (t[4] === 'gv') return 1;
  const nang = { kg: 1000, lít: 1000, l: 1000, g: 1, gr: 1, gram: 1, grams: 1, ml: 1, lạng: 100 }[dv];
  if (t[1] !== 1) return nang ? so * nang / t[1] : so || 1;
  if (nang) return so * nang;
  if (!so) return 100;
  const uoc = { quả: 100, trái: 100, củ: 100, con: 150, bó: 250, cây: 50, chén: 150, bát: 150, miếng: 100, hộp: 150, gói: 100, nhánh: 10, tép: 5, lát: 20, cái: 20, tai: 15, nắm: 50, lá: 3, cánh: 10, khúc: 50 }[dv];
  if (uoc) return so * uoc;
  if (dv) return so * 10; // muỗng, thìa
  return so >= 20 ? so : so * 100;
}
// Trả về [[tên, số lượng cho 2 người], ...]
function docCongThuc(dong, khauPhan) {
  const tiLe = 2 / (khauPhan > 0 && khauPhan < 20 ? khauPhan : 4);
  const gom = {};
  const reSo = new RegExp('(\\d+(?:[.,/]\\d+)?)(?:\\s*[-–]\\s*\\d+(?:[.,]\\d+)?)?\\s*(' + DON_VI + ')?(?![\\p{L}])', 'u');
  (dong || []).forEach(d => {
    const sach = String(d).normalize('NFC').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/^[\s\-•*+]+/, '').replace(/^gia vị[^:]*:/, '');
    sach.split(/[,;+]|\svà\s/).forEach(phan => {
      const p = phan.trim().replace(/\.+$/, '');
      if (!p) return;
      // Có ghi cân nặng thì tin cân nặng hơn (vd "1 con gà 1.3 kg")
      const m = /(\d+(?:[.,]\d+)?)\s*(kg|gram|gr|g|lạng)(?![\p{L}])/u.exec(p) || reSo.exec(p);
      const so = m ? soTu(m[1]) : 0, dv = m ? m[2] || '' : '';
      const chu = (m ? p.slice(0, m.index) + ' ' + p.slice(m.index + m[0].length) : p).replace(/\s+/g, ' ').trim();
      if (!chu || BO_QUA.test(chu)) return;
      let ten = timTen(chu);
      let sl = 0;
      if (ten) sl = doiDonVi(ten, so, dv);
      else ten = chu.replace(/[:,.]/g, '').slice(0, 40).trim();
      if (!ten) return;
      gom[ten] = (gom[ten] || 0) + sl;
    });
  });
  return Object.keys(gom).map(ten => {
    const t = NGUYEN_LIEU[ten];
    let sl = gom[ten];
    if (t && t[4] === 'gv') sl = 1;
    else if (sl) sl = t && t[1] === 1 ? Math.max(10, Math.round(sl * tiLe / 10) * 10) : Math.max(1, Math.round(sl * tiLe));
    return [ten, sl];
  });
}

// ---------- Đoán loại món từ tên (và nguyên liệu nếu đã tìm được) ----------
function phanLoai(ten, nl, buaSang) {
  const t = ' ' + ten.toLowerCase().normalize('NFC') + ' ';
  const co = (...a) => a.some(x => t.includes(' ' + x + ' '));
  let loai = 'man';
  if (buaSang) loai = 'sang';
  else if (co('lẩu', 'bánh xèo', 'bánh bèo', 'nem lụi', 'bún bò', 'mì quảng', 'bò kho')) loai = 'cn';
  else if (co('canh', 'súp')) loai = 'canh';
  else if (co('bún', 'phở', 'mì', 'miến', 'cơm', 'bánh', 'cháo', 'xôi', 'hủ tiếu', 'gỏi cuốn', 'nui')) loai = 'mot';
  const gram = {};
  (nl || []).forEach(([n, sl]) => {
    const x = NGUYEN_LIEU[n];
    if (x) gram[n] = sl * x[1];
  });
  const nhom = n => /^(cá|bao tử cá|lươn|chả cá)/.test(n) ? 'ca' : /^(tôm|mực|nghêu|ốc|râu bạch|ếch|cua|ghẹ|sò|hàu|chả viên tôm)/.test(n) ? 'hs' : /^(thịt bò|bắp bò|gân bò)/.test(n) ? 'bo' : /(gà|^vịt)/.test(n) && !/^(trứng|nấm)/.test(n) ? 'ga' : /^(thịt|cốt|sườn|giò|thăn|tim|chả lụa)/.test(n) ? 'heo' : /^trứng/.test(n) ? 'trung' : '';
  // Đạm chính: ưu tiên chữ trong tên món, rồi đến nguyên liệu nhiều nhất
  let nguon = co('cá') ? 'ca' : co('tôm', 'mực', 'cua', 'ốc', 'nghêu', 'ghẹ', 'riêu', 'hải sản') ? 'hs' : co('bò') ? 'bo' : co('gà', 'vịt') ? 'ga' : co('heo', 'thịt', 'sườn', 'giò', 'chả') ? 'heo' : co('trứng') ? 'trung' : '';
  if (!nguon) {
    const a = Object.keys(gram).filter(nhom).sort((x, y) => gram[y] - gram[x]);
    nguon = a.length ? nhom(a[0]) : 'chay';
  }
  if (loai === 'man' && nguon === 'chay' && co('rau', 'gỏi', 'salad', 'luộc', 'xào')) loai = 'rau';
  const vi = co('luộc', 'hấp', 'canh', 'súp', 'salad', 'gỏi', 'cuốn', 'cháo') ? 't' : 'd';
  return { loai: loai, vi: loai === 'sang' ? '-' : vi, nguon: nguon };
}
// Khi không tìm được trên mạng: lấy nguyên liệu có trong tên món + gia vị theo cách nấu
function doanNguyenLieu(ten) {
  const t = ' ' + ten.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  const co = k => t.includes(' ' + k + ' ');
  const thay = [];
  Object.keys(NGUYEN_LIEU).concat(Object.keys(TEN_KHAC)).sort((a, b) => b.length - a.length).reduce((con, k) => {
    if (!con.includes(' ' + k + ' ')) return con;
    const chuan = NGUYEN_LIEU[k] ? k : TEN_KHAC[k];
    if (NGUYEN_LIEU[chuan] && !thay.includes(chuan)) thay.push(chuan);
    return con.replace(' ' + k + ' ', ' | ');
  }, t);
  const nl = thay.map(n => {
    const x = NGUYEN_LIEU[n];
    return [n, x[4] === 'gv' ? 1 : x[4] === 'tc' ? 210 : x[1] === 1 ? 200 : 3];
  });
  const them = a => a.forEach(n => { if (!nl.some(x => x[0] === n)) nl.push([n, 1]); });
  if (co('kho') || co('rim')) them(['nước mắm', 'đường', 'hành tỏi', 'ớt', 'tiêu']);
  else if (co('xào')) them(['hành tỏi', 'nước mắm', 'dầu ăn']);
  else if (co('canh') || co('luộc')) them(['muối']);
  else them(['nước mắm', 'hành tỏi']);
  return nl;
}

if (typeof module !== 'undefined') {
  module.exports = { lyDoKhongHop, NGUOI, chiaPhan, laBanhMi, THU, BUA, sangChuoi, congNgay, thuHai, cachNgay, taoKhoMon, dinhDuongNgay, dinhDuongMon, taoTuan, monThayThe, gomDiCho, tinhTrang, docNguyenLieu, docCongThuc, phanLoai, doanNguyenLieu };
}
