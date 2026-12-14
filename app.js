// Giao diện và đồng bộ
'use strict';

const $ = id => document.getElementById(id);
const kv = {
  lay: (k, md) => { try { const v = localStorage.getItem('bep_' + k); return v ? JSON.parse(v) : md; } catch (e) { return md; } },
  ghi: (k, v) => { try { localStorage.setItem('bep_' + k, JSON.stringify(v)); } catch (e) {} }
};

// db: mỗi mục một khóa (tuan:..., tl:..., gc:...). choGui: thay đổi chưa đẩy lên được
let db = kv.lay('db', {});
let choGui = kv.lay('choGui', []);
let ma = kv.lay('ma', '');
let vapid = kv.lay('vapid', '');
let KHO = {};

// Lịch sử cũ: khi chạy trên mạng đã được chép sẵn vào bảng dữ liệu
const CU = typeof LICH_SU === 'object' ? LICH_SU : {};
const homNay = () => sangChuoi(new Date());
const moi = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const xep = (tienTo) => Object.keys(db).filter(k => k.startsWith(tienTo)).map(k => Object.assign({ khoa: k }, db[k]));
const veKho = () => { KHO = taoKhoMon(xep('mon:').map(m => Object.assign(m, { id: m.khoa }))); };

// ---------- Lưu và đồng bộ ----------
function ghi(k, v) {
  if (v === null) delete db[k]; else db[k] = v;
  choGui = choGui.filter(o => o[0] !== k).concat([[k, v]]);
  kv.ghi('db', db); kv.ghi('choGui', choGui);
  if (k.startsWith('mon:')) veKho();
  henDongBo();
}
let hen = null, dangDongBo = false, daDongBo = false;
function henDongBo() { if (API) { clearTimeout(hen); hen = setTimeout(dongBo, 700); } }
async function goiMay(ops) {
  const r = await fetch(API, { method: 'POST', credentials: 'omit', body: JSON.stringify({ ma: ma, ops: ops }) });
  const j = await r.json();
  if (j.e) throw new Error(j.e);
  if (j.vapid) { vapid = j.vapid; kv.ghi('vapid', vapid); }
  return j;
}
async function dongBo() {
  if (!API || !ma || dangDongBo) return;
  dangDongBo = true;
  baoMaChoSW();
  const gui = choGui.slice();
  try {
    const moiVe = (await goiMay(gui)).db;
    // Giữ lại các thay đổi phát sinh trong lúc đang gửi
    choGui = choGui.filter(o => !gui.includes(o));
    choGui.forEach(([k, v]) => { if (v === null) delete moiVe[k]; else moiVe[k] = v; });
    const khac = JSON.stringify(moiVe) !== JSON.stringify(db);
    db = moiVe;
    daDongBo = true;
    kv.ghi('db', db); kv.ghi('choGui', choGui);
    if (khac) { veKho(); if ($('nen').hidden && !dangGo()) ve(); }
  } catch (e) {
    if (e.message.includes('SAI_MA')) { ma = ''; kv.ghi('ma', ''); ve(); bao('Mã gia đình chưa đúng.'); }
    else bao('Chưa đồng bộ được, máy vẫn nhớ thay đổi của bạn.');
  } finally {
    dangDongBo = false;
    if (choGui.length && choGui.some(o => !gui.includes(o))) henDongBo();
  }
}
// Gửi mã gia đình cho phần chạy ngầm để hiện thông báo hết hạn
function baoMaChoSW() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage({ ma: ma }));
}
const dangGo = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement || {}).tagName);

// ---------- Tiện ích giao diện ----------
function el(ten, thuoc, ...con) {
  const e = document.createElement(ten);
  Object.assign(e, thuoc || {});
  e.append(...con.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const the = (...con) => el('div', { className: 'the' }, ...con);
const nut = (chu, lam, lop) => el('button', { type: 'button', textContent: chu, className: lop || '', onclick: lam });
function bao(s) {
  $('bao').textContent = s; $('bao').style.display = 'block';
  clearTimeout(bao.t); bao.t = setTimeout(() => $('bao').style.display = 'none', 3500);
}
function moHop(...con) { $('hop').replaceChildren(...con.flat().filter(Boolean)); $('nen').hidden = false; $('hop').scrollTop = 0; }
function dongHop() { $('nen').hidden = true; ve(); }
const dauHop = chu => el('div', { className: 'hang' }, el('h1', { className: 'gian', textContent: chu }), nut('✕ Đóng', dongHop));

// ---------- Tuần ----------
let man = 'thucdon';
let tuan = thuHai(homNay());
let doan = ''; // đi chợ: đợt 1, đợt 2, cả tuần ('' = tự chọn theo hôm nay)
let loaiCho = 'an'; // đi chợ: đồ ăn hay đồ khác
let moNgayCu = false;
const muonAn = () => xep('muon:').map(x => x.khoa.slice(5));

const tuanGoc = t => db['tuan:' + t] || CU[t] || TUAN_CHON_SAN[t] || null;
function cacTuan() {
  const c = Object.assign({}, TUAN_CHON_SAN, CU);
  Object.keys(db).forEach(k => { if (k.startsWith('tuan:')) c[k.slice(5)] = db[k]; });
  return c;
}
const diemMon = () => { const d = {}; xep('diem:').forEach(x => { d[x.khoa.slice(5)] = x.d; }); return d; };
function suaTuan(t, lam) {
  const ban = chuanTuan(JSON.parse(JSON.stringify(tuanGoc(t) || THU.map(() => ({})))));
  lam(ban);
  ghi('tuan:' + t, ban);
}
const tenTuan = t => {
  const n = cachNgay(thuHai(homNay()), t) / 7;
  return n === 0 ? 'Tuần này' : n === 1 ? 'Tuần sau' : n === -1 ? 'Tuần trước' : 'Tuần ' + ngayNgan(t);
};
function thanhTuan() {
  const nay = thuHai(homNay());
  return the(
    el('div', { className: 'hang' },
      nut('◀', () => { tuan = congNgay(tuan, -7); ve(); }),
      el('div', { className: 'gian' }, el('h2', { textContent: tenTuan(tuan), style: 'text-align:center;margin:0' }),
        el('div', { className: 'mo', textContent: ngayNgan(tuan) + ' – ' + ngayNgan(congNgay(tuan, 6)), style: 'text-align:center' })),
      nut('▶', () => { tuan = congNgay(tuan, 7); ve(); })),
    el('div', { className: 'hang', style: 'margin-top:8px;justify-content:center' },
      nut('Tuần này', () => { tuan = nay; ve(); }, tuan === nay ? 'on nho' : 'nho'),
      nut('Tuần sau', () => { tuan = congNgay(nay, 7); ve(); }, tuan === congNgay(nay, 7) ? 'on nho' : 'nho')));
}

// ---------- Góp ý ----------
// Ghi chú hiện khi: đúng món đó, hoặc đánh dấu "mọi món" và món có nguyên liệu đó
const ghiChuMon = mon => xep('gc:').filter(g => g.mon === mon.id || (g.moiMon && g.nl && mon.nl.some(x => x[0] === g.nl)));

// ---------- Màn Thực đơn ----------
function veThucDon() {
  const ds = chuanTuan(tuanGoc(tuan));
  const ra = [thanhTuan()];
  const sapHet = xep('tl:').filter(x => cachNgay(homNay(), x.han) <= 2);
  if (sapHet.length) ra.push(el('div', { className: 'canhbao nguy', onclick: () => chuyen('tulanh') },
    '⏰ Sắp hết hạn: ' + sapHet.map(x => x.ten).join(', ') + '. Bấm để xem.'));
  const cho = muonAn().filter(id => KHO[id]);
  if (cho.length) ra.push(el('div', { className: 'canhbao' }, '💛 Đang chờ xếp vào thực đơn: ' + cho.map(id => KHO[id].ten).join(', ') + '. Sẽ được ưu tiên khi bấm gợi ý.'));
  if (!ds) {
    ra.push(the(el('p', { textContent: 'Tuần này chưa có thực đơn.' }), el('label'), nut('✨ Gợi ý thực đơn', goiY, 'chinh')));
    return ra;
  }
  const daQua = ds.map((_, i) => i).filter(i => congNgay(tuan, i) < homNay() && tuan === thuHai(homNay()));
  if (daQua.length) ra.push(el('div', { style: 'margin-bottom:12px' }, nut(moNgayCu ? 'Ẩn các ngày đã qua' : 'Xem ' + daQua.length + ' ngày đã qua', () => { moNgayCu = !moNgayCu; ve(); }, 'nho')));

  ds.forEach((ng, i) => {
    if (daQua.includes(i) && !moNgayCu) return;
    const d = congNgay(tuan, i);
    const chinh = (ng.c || []).map(id => KHO[id]).find(m => m && (m.loai === 'man' || m.loai === 'mot' || m.loai === 'cn'));
    const dd = dinhDuongNgay(ng, KHO);
    const coDu = BUA.filter(([b]) => (ng[b] || []).some(id => KHO[id])).length === 2;
    const the_ = the(
      el('div', { className: 'hang' },
        el('h2', { className: 'gian', textContent: (d === homNay() ? 'Hôm nay · ' : '') + THU[i] + ' ' + ngayNgan(d), style: 'margin:0' }),
        chinh && el('span', { className: 'nhan ' + (chinh.loai === 'cn' ? 'cn' : chinh.vi), textContent: chinh.loai === 'cn' ? 'Món lớn' : chinh.vi === 'd' ? 'Đậm đà' : 'Thanh đạm' })),
      coDu && el('small', { textContent: NGUOI.map((p, k) => p.ten + ' ' + chiaPhan(dd.dam)[k] + ' g đạm, ' + chiaPhan(dd.xo)[k] + ' g xơ').join(' · ') }),
      BUA.map(([b, ten]) => el('div', { className: 'bua' },
        el('span', { textContent: b === 'c' && ng.mot ? '1 bữa' : ten }),
        el('div', { className: 'chon' },
          (ng[b] || []).map((id, j) => {
            if (id === 'ngoai') return nut('🍽️ Ăn ngoài ✕', () => { suaTuan(tuan, x => x[i][b].splice(j, 1)); ve(); }, 'mon');
            const m = KHO[id];
            if (!m) return null;
            const luuY = ghiChuMon(m).length;
            return nut((luuY ? '⚠️ ' : '') + m.ten, () => xemMon(m.id, { i: i, b: b, j: j }), 'mon' + (luuY ? ' luuy' : ''));
          }),
          nut('＋', () => chonMon({ i: i, b: b }), 'cong')))),
      (() => {
        const a = (ng.c || []).map(id => KHO[id]).filter(Boolean);
        const canh = a.find(m => m.loai === 'canh'), man = a.find(m => m.loai === 'man');
        const ly = lyDoKhongHop(man, canh);
        return ly && d >= homNay() ? el('small', { textContent: '💡 ' + ly + '.', style: 'display:block' }) : null;
      })(),
      (ng.c || []).some(id => KHO[id]) && d >= homNay() && el('label', { className: 'hang', style: 'margin:4px 0 0' },
        el('input', { type: 'checkbox', checked: !!ng.mot, onchange: e => { const v = e.target.checked; suaTuan(tuan, x => { if (v) x[i].mot = 1; else delete x[i].mot; }); ve(); } }),
        el('span', { textContent: 'Chỉ ăn ở nhà 1 bữa (nấu một nửa)' })));
    the_.classList.add('ngay');
    if (d === homNay()) the_.classList.add('homnay');
    ra.push(the_);
  });
  if (tuan > thuHai(homNay())) ra.push(nut('🔄 Gợi ý lại cả tuần', e => {
    // Bấm hai lần để không lỡ tay mất thực đơn đã chỉnh
    const b = e.currentTarget;
    if (!b.dataset.chac) { b.dataset.chac = '1'; b.textContent = 'Bấm lần nữa để thay cả tuần'; return; }
    goiY();
  }, 'chinh'));
  ra.push(el('p', { className: 'mo', textContent: 'Trưa và tối ăn chung một lần nấu. Số đạm, chất xơ là ước tính (gồm cơm và trái cây), chia nữ 40%, nam 60%. Mỗi ngày nên đạt khoảng ' + NGUOI.map(p => p.ten.toLowerCase() + ' ' + p.dam + ' g đạm').join(', ') + '; chất xơ 20 g trở lên.', style: 'margin-top:10px' }));
  return ra;
}
// Xếp thực đơn cho một tuần, ưu tiên món đang muốn ăn
function xepTuan(t) {
  const muon = muonAn();
  const moiXep = taoTuan(t, cacTuan(), KHO, diemMon(), null, muon);
  ghi('tuan:' + t, moiXep);
  const daCo = moiXep.flatMap(n => n.s.concat(n.c));
  muon.filter(id => daCo.includes(id)).forEach(id => ghi('muon:' + id, null));
}
function goiY() {
  xepTuan(tuan);
  ve(); bao('Đã xếp thực đơn mới. Bấm vào món để đổi nếu chưa ưng.');
}

// ---------- Xem một món ----------
function xemMon(id, cho) {
  const m = KHO[id];
  const gc = ghiChuMon(m);
  const diem = (db['diem:' + id] || {}).d || 0;
  const q = encodeURIComponent('cách nấu ' + m.ten);
  const lien = (chu, url) => el('a', { className: 'nut', textContent: chu, href: url, target: '_blank', rel: 'noopener' });
  const nlSel = el('select', null, el('option', { value: '', textContent: 'Cả món' }), m.nl.map(([t]) => el('option', { value: t, textContent: t })));
  const chuIn = el('textarea', { rows: 2, placeholder: 'vd: mặn quá, lần sau không bỏ muối' });
  const moiMon = el('input', { type: 'checkbox' });
  const n = cho ? soBua((chuanTuan(tuanGoc(tuan)) || [])[cho.i], cho.b) : (m.loai === 'sang' ? 1 : 2);
  const muon = !!db['muon:' + id];
  const nhanh = ['Mặn quá, bớt mắm muối', 'Không bỏ muối', 'Nhạt, nêm thêm', 'Cay quá, bớt ớt', 'Ngọt quá, bớt đường', 'Nhiều quá, mua ít lại'];

  moHop(
    dauHop(m.ten),
    gc.length ? gc.map(g => el('div', { className: 'canhbao' },
      el('div', { className: 'hang' },
        el('div', { className: 'gian' }, el('b', { textContent: '⚠️ ' + (g.nl ? g.nl + ': ' : '') }), g.chu, el('br'),
          el('small', { textContent: 'ghi ngày ' + ngayNgan(g.ngay) + (g.moiMon ? ' · nhắc ở mọi món có ' + g.nl : '') })),
        nut('Xóa', () => { ghi(g.khoa, null); xemMon(id, cho); }, 'nho')))) : null,
    the(el('h2', { textContent: 'Nguyên liệu cho 2 người' + (n === 2 ? ', đủ cả trưa + tối' : '') }),
      m.nl.map(([ten, sl]) => {
        const luu = gc.filter(g => g.nl === ten);
        const g = { ten: ten, sl: sl * n, quay: (NGUYEN_LIEU[ten] || [])[4], dv: (NGUYEN_LIEU[ten] || [''])[0] };
        return el('div', { className: 'dong' },
          el('div', null, ten, luu.map(x => el('div', { className: 'gap', textContent: '⚠️ ' + x.chu }))),
          el('span', { className: 'mo', textContent: ghiSoLuong(g) || (g.quay === 'gv' ? 'nêm vừa' : '') }));
      }),
      el('small', { textContent: 'Chia phần: nam khoảng 60%, nữ khoảng 40%.', style: 'display:block;margin-top:6px' }),
      m.cuaNha ? el('div', { className: 'chon', style: 'margin-top:8px' },
        nut('✏️ Sửa nguyên liệu', () => suaMon(id), 'nho'),
        nut('🔎 Tìm công thức khác', () => timLai(id), 'nho')) : null,
      m.nguonCT ? el('small', { textContent: 'Nguyên liệu lấy từ công thức trên Cookpad, đã chia cho 2 người. Bạn xem lại cho đúng ý.', style: 'display:block;margin-top:6px' }) : null),
    the(el('h2', { textContent: 'Cách làm' }), el('p', { textContent: m.lam || 'Bấm vào công thức hoặc video bên dưới để xem cách làm.' }),
      el('div', { className: 'chon', style: 'margin-top:10px' },
        m.nguonCT ? lien('Công thức Cookpad', m.nguonCT) : null,
        m.link && /^https?:\/\//.test(m.link) ? lien('Xem công thức đã lưu', m.link) : null,
        lien('Video TikTok', 'https://www.tiktok.com/search?q=' + q),
        lien('YouTube', 'https://www.youtube.com/results?search_query=' + q),
        lien('Google', 'https://www.google.com/search?q=' + q))),
    the(el('h2', { textContent: 'Ăn xong thấy sao?' }),
      el('div', { className: 'chon' },
        nut('👍 Ngon, gợi ý nhiều hơn', () => { ghi('diem:' + id, diem === 1 ? null : { d: 1 }); xemMon(id, cho); }, diem === 1 ? 'on' : ''),
        nut('👎 Đừng gợi ý nữa', () => { ghi('diem:' + id, diem === -2 ? null : { d: -2 }); xemMon(id, cho); }, diem === -2 ? 'on' : '')),
      el('label', { textContent: 'Lần sau cần chú ý gì?' }),
      el('div', { className: 'chon' }, nhanh.map(c => nut(c, () => { chuIn.value = c; }, 'nho'))),
      el('label', { textContent: 'Về nguyên liệu nào' }), nlSel,
      el('label', { textContent: 'Ghi chú' }), chuIn,
      el('label', { className: 'hang' }, moiMon, el('span', { textContent: 'Nhắc cả ở món khác có nguyên liệu này' })),
      el('label'),
      nut('Lưu lưu ý', () => {
        if (!chuIn.value.trim()) return bao('Bạn ghi vài chữ nhé.');
        ghi('gc:' + moi(), { mon: id, nl: nlSel.value, chu: chuIn.value.trim(), moiMon: moiMon.checked && !!nlSel.value, ngay: homNay() });
        xemMon(id, cho); bao('Đã nhớ. Lần sau nấu món này sẽ hiện nhắc.');
      }, 'chinh')),
    el('div', { style: 'margin-bottom:12px' }, nut(muon ? '💛 Đang chờ xếp vào thực đơn (bấm để bỏ)' : '💛 Muốn ăn món này tuần tới', () => { ghi('muon:' + id, muon ? null : { ngay: homNay() }); xemMon(id, cho); }, muon ? 'on' : '')),
    cho ? el('div', { className: 'chon' },
      nut('🔁 Đổi món khác', () => chonMon(cho)),
      nut('Bỏ khỏi bữa này', () => { suaTuan(tuan, x => x[cho.i][cho.b].splice(cho.j, 1)); dongHop(); })) : null
  );
}

// cho = { i: ngày, b: bữa, j: vị trí đang đổi (không có = thêm mới) }
function chonMon(cho) {
  const doi = cho.j !== undefined;
  const cu = doi ? KHO[((tuanGoc(tuan)[cho.i] || {})[cho.b] || [])[cho.j]] : null;
  const datVao = id => {
    let them = '';
    suaTuan(tuan, x => {
      const a = x[cho.i][cho.b] || (x[cho.i][cho.b] = []);
      if (doi) a[cho.j] = id; else if (id === 'ngoai') x[cho.i][cho.b] = ['ngoai']; else a.push(id);
      if (cho.b !== 's' || !laBanhMi(KHO[id])) return;
      const coBanhMi = i => !!x[i] && (x[i].s || []).some(k => laBanhMi(KHO[k]));
      if (coBanhMi(cho.i - 1) || coBanhMi(cho.i + 1)) return;
      // Ngày kế bên để ăn nốt bịch: hôm sau, nếu là Chủ nhật thì hôm trước
      const ke = cho.i < 6 ? cho.i + 1 : cho.i - 1;
      const khac = Object.values(KHO).find(m => laBanhMi(m) && m.id !== id);
      if (khac) { x[ke].s = [khac.id]; them = THU[ke]; }
    });
    dongHop();
    if (them) bao('Một bịch bánh mì ăn 2 sáng, nên đã xếp luôn sáng ' + them.toLowerCase() + '.');
  };
  const boDau = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  const theoTen = (a, b) => a.mon.ten.localeCompare(b.mon.ten, 'vi');
  const tatCa = Object.values(KHO).filter(m => cho.b === 's' ? m.loai === 'sang' : m.loai !== 'sang').map(m => ({ mon: m })).sort(theoTen);
  const goiYThay = cu ? monThayThe(cu, tuan, cacTuan(), KHO, diemMon(), (chuanTuan(tuanGoc(tuan))[cho.i][cho.b] || []).filter((_, j) => j !== cho.j)) : null;
  const nhom = cho.b === 's' ? [] : [['man', 'Món mặn'], ['canh', 'Canh'], ['mot', 'Một món'], ['rau', 'Rau'], ['cn', 'Món lớn']];
  if (goiYThay) nhom.unshift(['goiy', 'Gợi ý thay']);
  nhom.push(['tatca', 'Tất cả']);
  let dang = goiYThay ? 'goiy' : 'tatca';
  const tim = el('input', { placeholder: 'Gõ tên món bất kỳ, hoặc nguyên liệu' });
  const hop = el('div');
  const hang = el('div', { className: 'chon', style: 'margin:8px 0' });
  const veNhom = () => hang.replaceChildren(...(nhom.length > 1 ? nhom.map(([k, c]) => nut(c, () => { dang = k; tim.value = ''; veNhom(); loc(); }, 'nho' + (dang === k ? ' on' : ''))) : []));
  const loc = () => {
    const chu = tim.value.trim();
    const t = boDau(chu);
    let ds = dang === 'goiy' ? goiYThay : dang === 'tatca' ? tatCa : tatCa.filter(x => x.mon.loai === dang);
    if (t) ds = tatCa.filter(x => boDau(x.mon.ten + ' ' + x.mon.nl.map(n => n[0]).join(' ')).includes(t));
    const coRoi = Object.values(KHO).some(m => boDau(m.ten) === t);
    hop.replaceChildren(
      ...(chu && !coRoi ? [el('div', { style: 'margin-bottom:8px' }, nut('➕ Nấu "' + chu + '" (app tự tìm nguyên liệu)', e => { e.currentTarget.disabled = true; monTuDo(chu); }, 'chinh'))] : []),
      ...ds.map(x => el('div', { className: 'dong', onclick: () => datVao(x.mon.id) },
        el('div', null, x.mon.ten, el('br'), el('small', { textContent: x.mon.phut + ' phút' + (x.ganDay ? ' · mới ăn gần đây' : '') })),
        el('span', { className: 'nhan ' + (x.mon.vi === '-' ? '' : x.mon.vi), textContent: NGUON[x.mon.nguon] || '' }))));
  };
  // Món chưa có trong kho: tìm nguyên liệu, lưu lại rồi đặt vào bữa đang chọn
  const monTuDo = async ten => {
    const t = tuan;
    bao('Đang tìm nguyên liệu cho "' + ten + '"…');
    let kq = null;
    try { kq = await timCongThuc(ten); } catch (e) {}
    const id = 'mon:' + moi();
    ghi(id, banGhiMon(ten, cho.b === 's', kq, ''));
    if (t !== tuan || $('nen').hidden) return bao('Đã lưu "' + ten + '" vào kho món.');
    datVao(id);
    bao(kq ? 'Đã đổi sang "' + ten + '". Bấm vào món để xem nguyên liệu.' : 'Đã đổi. Chưa tìm được công thức, bạn bấm vào món để sửa nguyên liệu.');
  };
  tim.oninput = loc; veNhom(); loc();
  moHop(dauHop(doi ? 'Đổi món' : 'Thêm món'), the(!doi && nut('🍽️ Bữa này ăn ngoài', () => datVao('ngoai')), el('label'), tim, hang, hop));
}

// ---------- Đi chợ ----------
const DO_HAY_MUA = ['nước rửa chén', 'giấy vệ sinh', 'khăn giấy', 'bột giặt', 'nước xả vải', 'kem đánh răng', 'dầu gội', 'sữa tắm', 'túi rác', 'nước lau sàn', 'gạo', 'dầu ăn', 'nước mắm'];
function veDiCho() {
  const chuaMua = xep('mh:').filter(x => !x.x).length;
  const tab = el('div', { className: 'chon', style: 'margin-bottom:12px' },
    nut('🥬 Đồ ăn theo thực đơn', () => { loaiCho = 'an'; ve(); }, loaiCho === 'an' ? 'on' : ''),
    nut('🛍️ Đồ khác' + (chuaMua ? ' (' + chuaMua + ')' : ''), () => { loaiCho = 'khac'; ve(); }, loaiCho === 'khac' ? 'on' : ''));
  return [tab].concat(loaiCho === 'khac' ? veDoKhac() : veDoAn());
}
function veDoKhac() {
  const ds = xep('mh:').sort((a, b) => (a.x || 0) - (b.x || 0) || a.luc - b.luc);
  const o = el('input', { placeholder: 'Cần mua gì? vd: nước rửa chén' });
  const them = chu => {
    chu = String(chu || '').trim();
    if (!chu) return;
    ghi('mh:' + moi(), { chu: chu, x: 0, luc: Date.now() });
    if (document.activeElement) document.activeElement.blur();
    ve();
  };
  o.onkeydown = e => { if (e.key === 'Enter') them(o.value); };
  const dangCo = ds.map(x => x.chu.toLowerCase());
  return [
    the(el('h2', { textContent: 'Đồ cần mua ở siêu thị' }),
      el('div', { className: 'hang' }, el('div', { className: 'gian' }, o), nut('Thêm', () => them(o.value), 'on')),
      el('div', { className: 'chon', style: 'margin-top:8px' }, DO_HAY_MUA.filter(c => !dangCo.includes(c)).map(c => nut('＋ ' + c, () => them(c), 'nho')))),
    the(ds.length ? ds.map(x => {
      const c = el('input', { type: 'checkbox', checked: !!x.x });
      c.onchange = () => { ghi(x.khoa, { chu: x.chu, x: c.checked ? 1 : 0, luc: x.luc }); ve(); };
      return el('div', { className: 'dong' + (x.x ? ' xong' : '') }, c, el('div', { className: 'ten', textContent: x.chu }), nut('✕', () => { ghi(x.khoa, null); ve(); }, 'nho'));
    }) : el('small', { textContent: 'Chưa có gì. Gõ ở ô trên, hoặc bấm các gợi ý. Danh sách này giữ đến khi bạn mua xong.' }),
    ds.some(x => x.x) ? el('div', { style: 'margin-top:8px' }, nut('Dọn các món đã mua', () => { ds.filter(x => x.x).forEach(x => ghi(x.khoa, null)); ve(); }, 'nho')) : null),
    ds.some(x => !x.x) ? nut('📤 Gửi danh sách qua Zalo, tin nhắn', () => guiDanhSach('Cần mua ở siêu thị:', ds.filter(x => !x.x).map(x => x.chu)), 'chinh') : null
  ];
}
async function guiDanhSach(tieuDe, dong) {
  const chu = tieuDe + '\n' + dong.map(x => '• ' + x).join('\n');
  try {
    if (navigator.share) await navigator.share({ text: chu });
    else { await navigator.clipboard.writeText(chu); bao('Đã chép danh sách, dán vào Zalo là được.'); }
  } catch (e) {}
}
function veDoAn() {
  const ds = tuanGoc(tuan);
  const ra = [thanhTuan()];
  if (!ds) { ra.push(the('Tuần này chưa có thực đơn. Qua tab Thực đơn bấm "Gợi ý thực đơn".')); return ra; }
  const dang = doan || (tuan === thuHai(homNay()) && cachNgay(tuan, homNay()) >= 3 ? 'cuoi' : 'dau');
  ra.push(el('div', { className: 'chon', style: 'margin-bottom:12px' },
    [['dau', 'Đợt 1: T2–T4'], ['cuoi', 'Đợt 2: T5–CN'], ['ca', 'Cả tuần']].map(([k, c]) => nut(c, () => { doan = k; ve(); }, dang === k ? 'on' : ''))));
  const khoang = dang === 'dau' ? [0, 2] : dang === 'cuoi' ? [3, 6] : [0, 6];
  const gom = gomDiCho(ds, KHO, khoang[0], khoang[1]);
  const trongTu = {};
  xep('tl:').filter(x => x.han >= homNay() && !x.tuMua).forEach(x => { trongTu[x.ten.toLowerCase()] = x; });
  const daMua = g => db['mua:' + tuan + ':' + g.ten];
  const can = gom.filter(g => g.quay !== 'gv');
  ra.push(el('p', { className: 'mo', style: 'margin-bottom:8px', textContent: 'Đã có ' + can.filter(daMua).length + '/' + can.length + ' món (không tính gia vị). Tick là cho luôn vào Tủ lạnh.' }));

  Object.keys(QUAY).forEach(q => {
    const a = gom.filter(g => g.quay === q);
    if (!a.length) return;
    a.sort((x, y) => (daMua(x) ? 1 : 0) - (daMua(y) ? 1 : 0));
    ra.push(the(el('h2', { textContent: QUAY[q] }), a.map(g => {
      const o = el('input', { type: 'checkbox', checked: !!daMua(g) });
      o.onchange = () => tickMua(g, o.checked);
      const luuY = xep('gc:').filter(x => x.nl === g.ten && (x.moiMon || g.mon.includes((KHO[x.mon] || {}).ten)));
      return el('label', { className: 'dong' + (daMua(g) ? ' xong' : ''), style: 'margin:0;color:inherit;font-size:16px' },
        o,
        el('div', null, el('span', { className: 'ten', textContent: g.ten + (ghiSoLuong(g) ? ' · ' + ghiSoLuong(g) : '') }),
          trongTu[g.ten] ? el('div', { className: 'gap', textContent: '🧊 Tủ lạnh đang có' + (trongTu[g.ten].sl ? ' ' + trongTu[g.ten].sl : '') }) : null,
          luuY.map(x => el('div', { className: 'gap', textContent: '⚠️ ' + x.chu })),
          el('small', { textContent: (g.ten === 'bánh mì đen' ? 'Ăn 2 sáng liền nhau · ' : '') + g.mon.join(', '), style: 'display:block' })));
    })));
  });
  const conLai = can.filter(g => !daMua(g));
  if (conLai.length) ra.push(nut('📤 Gửi danh sách qua Zalo, tin nhắn', () => guiDanhSach('Đi chợ ' + ngayNgan(tuan) + ':', conLai.map(g => g.ten + (ghiSoLuong(g) ? ' ' + ghiSoLuong(g) : ''))), 'chinh'));
  return ra;
}
function tickMua(g, co) {
  const k = 'mua:' + tuan + ':' + g.ten;
  if (co) {
    let tl = '';
    // Đồ tươi, mau hư thì cho vào tủ lạnh kèm hạn dự kiến
    const han = soNgayDeDuoc(g.ten);
    if (g.quay !== 'gv' && han <= 30) {
      tl = 'tl:' + moi();
      ghi(tl, { ten: g.ten, sl: ghiSoLuong(g), han: congNgay(homNay(), 7), ngay: homNay(), tuMua: 1 });
      bao(g.ten + ' vào tủ lạnh, hạn ' + ngayNgan(db[tl].han) + (g.quay === 'tc' ? '. Chưa nấu trong 1–2 ngày thì cất ngăn đá.' : '. Sửa được ở tab Tủ lạnh.'));
    }
    ghi(k, { tl: tl });
  } else {
    const cu = db[k];
    if (cu && cu.tl && db[cu.tl]) ghi(cu.tl, null);
    ghi(k, null);
  }
  ve();
}

// ---------- Tủ lạnh ----------
function veTuLanh() {
  const ds = xep('tl:').sort((a, b) => a.han.localeCompare(b.han));
  const ten = el('input', { placeholder: 'vd: thịt bằm, sữa chua' });
  ten.setAttribute('list', 'dsnl');
  const goiYTen = el('datalist', { id: 'dsnl' }, Object.keys(NGUYEN_LIEU).filter(k => NGUYEN_LIEU[k][4] !== 'gv').map(k => el('option', { value: k })));
  const sl = el('input', { placeholder: 'vd: 300 g, 6 quả' });
  const han = el('input', { type: 'date', value: congNgay(homNay(), 3) });
  ten.onchange = () => { const k = ten.value.trim().toLowerCase(); if (NGUYEN_LIEU[k]) han.value = congNgay(homNay(), soNgayDeDuoc(k)); };
  const gap = ds.filter(x => cachNgay(homNay(), x.han) <= 2);

  const dong = x => {
    const t = tinhTrang(x.han, homNay());
    const xong = cach => { ghi('bo:' + moi(), { ten: x.ten, ngay: homNay(), cach: cach }); ghi(x.khoa, null); ve(); };
    const d = el('input', { type: 'date', value: x.han, style: 'width:auto;padding:4px 6px;font-size:13px' });
    d.onchange = () => { if (d.value) { const v = Object.assign({}, x, { han: d.value }); delete v.khoa; ghi(x.khoa, v); d.blur(); ve(); } };
    return el('div', { className: 'dong', style: 'flex-wrap:wrap' },
      el('div', { style: 'flex:1 0 100%' }, x.ten + (x.sl ? ' · ' + x.sl : ''), el('br'), el('span', { className: t.muc === 'on' ? 'mo' : t.muc, textContent: t.chu })),
      x.tuMua && (NGUYEN_LIEU[x.ten] || [])[4] === 'tc' ? el('small', { textContent: '❄️ Thịt cá chưa nấu trong 1–2 ngày thì cất ngăn đá.', style: 'flex:1 0 100%' }) : null,
      d, nut('Đã dùng', () => xong('dung'), 'nho'), nut('Bỏ đi', () => xong('bo'), 'nho'),
      t.muc === 'gap' ? nut('Nấu gì?', () => goiYTuDo(x.ten), 'nho on') : null);
  };
  return [
    el('h1', { textContent: 'Tủ lạnh nhà mình' }),
    gap.length ? el('div', { className: 'canhbao nguy', textContent: '⏰ ' + gap.length + ' món sắp hoặc đã hết hạn.' }) : null,
    the(el('h2', { textContent: 'Đang có ' + ds.length + ' món' }),
      ds.length ? ds.map(dong) : el('small', { textContent: 'Chưa có gì. Tick đồ ở tab Đi chợ, hoặc thêm bên dưới.' })),
    the(el('h2', { textContent: 'Thêm đồ vào tủ' }), goiYTen,
      el('p', { className: 'mo', textContent: 'Dành cho đồ mua ngoài thực đơn. Hạn dùng bạn chỉnh theo bao bì.' }),
      el('div', { className: 'chon', style: 'margin-top:8px' }, [['sữa chua', 14], ['sữa tươi', 7], ['bánh', 5], ['trái cây', 7], ['trứng gà', 21], ['phô mai', 30]].map(([c, n]) => nut('＋ ' + c, () => { ten.value = c; han.value = congNgay(homNay(), n); }, 'nho'))),
      el('label', { textContent: 'Tên' }), ten,
      el('label', { textContent: 'Số lượng (không bắt buộc)' }), sl,
      el('label', { textContent: 'Hạn dùng (theo bao bì nếu có)' }), han,
      el('label'),
      nut('Cho vào tủ', () => {
        if (!ten.value.trim() || !han.value) return bao('Bạn nhập tên và hạn dùng nhé.');
        ghi('tl:' + moi(), { ten: ten.value.trim().toLowerCase(), sl: sl.value.trim(), han: han.value, ngay: homNay() });
        document.activeElement.blur(); ve(); bao('Đã thêm.');
      }, 'chinh'))
  ];
}
function goiYTuDo(ten) {
  const a = Object.values(KHO).filter(m => m.nl.some(x => x[0] === ten));
  moHop(dauHop('Món dùng ' + ten), the(a.length ? a.map(m => el('div', { className: 'dong', onclick: () => xemMon(m.id) },
    el('div', null, m.ten, el('br'), el('small', { textContent: m.phut + ' phút' })))) : 'Chưa có món nào trong kho dùng nguyên liệu này.'));
}

// ---------- Thống kê ----------
let kyTK = 'thang', thangTK = homNay().slice(0, 7);
let xemTK = 'bang', bangKy = 'tuan', bangMoc = homNay();
function veThongKe() {
  const tab = el('div', { className: 'chon', style: 'margin-bottom:12px' },
    nut('📋 Đã ăn gì', () => { xemTK = 'bang'; ve(); }, xemTK === 'bang' ? 'on' : ''),
    nut('📊 Số liệu', () => { xemTK = 'so'; ve(); }, xemTK === 'so' ? 'on' : ''));
  return [tab].concat(xemTK === 'bang' ? veBangAn() : veSoLieu());
}
// Tên các món của một bữa
const tenMon = (ng, b) => (ng[b] || []).map(id => id === 'ngoai' ? 'Ăn ngoài' : (KHO[id] || {}).ten).filter(Boolean);
function moiNgay() {
  const a = {};
  const cac = cacTuan();
  Object.keys(cac).forEach(t => (chuanTuan(cac[t]) || []).forEach((ng, i) => {
    if (tenMon(ng, 's').length || tenMon(ng, 'c').length) a[congNgay(t, i)] = ng;
  }));
  return a;
}
function veBangAn() {
  const ngay = moiNgay();
  const nam = bangMoc.slice(0, 4), thang = bangMoc.slice(0, 7), tuanXem = thuHai(bangMoc);
  const doiThang = n => { const d = sangNgay(thang + '-15'); d.setMonth(d.getMonth() + n); return sangChuoi(d); };
  const lui = () => { bangMoc = bangKy === 'tuan' ? congNgay(bangMoc, -7) : bangKy === 'thang' ? doiThang(-1) : (Number(nam) - 1) + '-06-15'; ve(); };
  const toi = () => { bangMoc = bangKy === 'tuan' ? congNgay(bangMoc, 7) : bangKy === 'thang' ? doiThang(1) : (Number(nam) + 1) + '-06-15'; ve(); };
  const tieuDe = bangKy === 'tuan' ? 'Tuần ' + ngayNgan(tuanXem) + ' – ' + ngayNgan(congNgay(tuanXem, 6)) : bangKy === 'thang' ? 'Tháng ' + Number(thang.slice(5)) + '/' + nam : 'Năm ' + nam;
  const ra = [
    el('div', { className: 'chon', style: 'margin-bottom:8px' }, [['tuan', 'Tuần'], ['thang', 'Tháng'], ['nam', 'Năm']].map(([k, c]) => nut(c, () => { bangKy = k; bangMoc = homNay(); ve(); }, bangKy === k ? 'on' : ''))),
    the(el('div', { className: 'hang' }, nut('◀', lui), el('h2', { className: 'gian', textContent: tieuDe, style: 'text-align:center;margin:0' }), nut('▶', toi)))
  ];

  if (bangKy !== 'nam') {
    const ds = bangKy === 'tuan' ? [0, 1, 2, 3, 4, 5, 6].map(i => congNgay(tuanXem, i))
      : Object.keys(ngay).filter(d => d.slice(0, 7) === thang).sort();
    const o = (d, b) => el('td', { style: 'text-align:left;white-space:normal;vertical-align:top' }, tenMon(ngay[d] || {}, b).map(t => el('div', { textContent: t, style: 'margin-bottom:3px' })));
    ra.push(the(ds.length ? el('table', null,
      el('tr', null, ['Ngày', 'Sáng', 'Trưa + Tối'].map(c => el('th', { textContent: c, style: 'text-align:left' }))),
      ds.map(d => el('tr', { style: d > homNay() ? 'color:#8d8075' : d === homNay() ? 'background:#fbe9dd' : '' },
        el('td', { style: 'vertical-align:top' }, el('b', { textContent: THU[(sangNgay(d).getDay() + 6) % 7].replace('Thứ ', 'T').replace('Chủ nhật', 'CN') }), el('br'), ngayNgan(d)),
        o(d, 's'), o(d, 'c')))) : el('small', { textContent: 'Tháng này chưa có gì.' })));
    ra.push(el('p', { className: 'mo', textContent: 'Chữ mờ là món dự kiến, chưa tới ngày.' }));
    return ra;
  }

  // Cả năm: mỗi món ăn mấy lần trong từng tháng
  const dem = {};
  const thangCo = new Set();
  Object.keys(ngay).filter(d => d.slice(0, 4) === nam && d <= homNay()).forEach(d => {
    thangCo.add(Number(d.slice(5, 7)));
    BUA.forEach(([b]) => (ngay[d][b] || []).forEach(id => {
      const m = KHO[id];
      if (!m) return;
      const x = dem[id] || (dem[id] = { m: m, thang: {}, tong: 0 });
      x.thang[Number(d.slice(5, 7))] = (x.thang[Number(d.slice(5, 7))] || 0) + 1;
      x.tong++;
    }));
  });
  const cot = [...thangCo].sort((a, b) => a - b);
  const NHOM = [['Món mặn', ['man']], ['Canh và rau', ['canh', 'rau']], ['Một món, món lớn', ['mot', 'cn']], ['Bữa sáng', ['sang']]];
  if (!cot.length) return ra.concat(the(el('small', { textContent: 'Năm này chưa có gì.' })));
  NHOM.forEach(([ten, loai]) => {
    const a = Object.values(dem).filter(x => loai.includes(x.m.loai)).sort((x, y) => y.tong - x.tong || x.m.ten.localeCompare(y.m.ten, 'vi'));
    if (a.length) ra.push(the(el('h2', { textContent: ten + ' (' + a.length + ' món)' }), el('div', { className: 'cuon' }, el('table', null,
      el('tr', null, el('th', { textContent: 'Món' }), el('th', { textContent: 'Cả năm' }), cot.map(t => el('th', { textContent: 'T' + t }))),
      a.map(x => el('tr', null, el('td', { textContent: x.m.ten, style: 'white-space:normal;min-width:150px' }), el('td', null, el('b', { textContent: x.tong })), cot.map(t => el('td', { textContent: x.thang[t] || '' }))))))));
  });
  ra.push(el('p', { className: 'mo', textContent: 'Chỉ đếm các ngày đã qua và hôm nay.' }));
  return ra;
}
function veSoLieu() {
  const cac = cacTuan();
  let tuans;
  if (kyTK === 'tuan') tuans = [tuan];
  else if (kyTK === '4') tuans = [0, 1, 2, 3].map(n => congNgay(thuHai(homNay()), -7 * n)).reverse();
  else tuans = Object.keys(cac).filter(t => t.slice(0, 7) === thangTK || congNgay(t, 6).slice(0, 7) === thangTK).sort();

  const ngays = [];
  tuans.forEach(t => (chuanTuan(cac[t]) || []).forEach((ng, i) => {
    const d = congNgay(t, i);
    if (kyTK !== 'thang' || d.slice(0, 7) === thangTK) ngays.push({ d: d, t: t, ng: ng });
  }));
  const mons = [], nguon = {}, dem = {};
  let ngoai = 0, dam = 0, tDam = 0;
  ngays.forEach(x => BUA.forEach(([b]) => ((x.ng || {})[b] || []).forEach(id => {
    if (id === 'ngoai') { ngoai++; return; }
    const m = KHO[id];
    if (!m) return;
    mons.push(m);
    dem[m.ten] = (dem[m.ten] || 0) + 1;
    if (m.loai === 'man' || m.loai === 'mot' || m.loai === 'cn') {
      nguon[NGUON[m.nguon] || 'Khác'] = (nguon[NGUON[m.nguon] || 'Khác'] || 0) + 1;
      if (m.vi === 'd') dam++; else if (m.vi === 't') tDam++;
    }
  })));
  // Chỉ tính trung bình cho ngày ghi đủ từ 2 bữa trở lên, ngày ghi thiếu sẽ làm số thấp giả
  const tb = a => {
    const du = a.filter(x => BUA.filter(([b]) => ((x.ng || {})[b] || []).some(id => KHO[id])).length >= 2).map(x => dinhDuongNgay(x.ng, KHO));
    return du.length ? { dam: Math.round(du.reduce((s, v) => s + v.dam, 0) / du.length), xo: Math.round(du.reduce((s, v) => s + v.xo, 0) / du.length) } : null;
  };
  const chung = tb(ngays);
  const vach = (obj, gioiHan) => {
    const a = Object.entries(obj).sort((x, y) => y[1] - x[1]).slice(0, gioiHan);
    return a.length ? a.map(([t, v]) => {
      const i = el('i'); i.style.width = (v / a[0][1] * 100) + '%';
      return el('div', { style: 'margin-bottom:8px' }, el('div', { className: 'hang' }, el('span', { className: 'gian', textContent: t }), el('b', { textContent: v + ' lần' })), el('div', { className: 'vach' }, i));
    }) : el('small', { textContent: 'Chưa có dữ liệu.' });
  };
  const chonThang = el('input', { type: 'month', value: thangTK });
  chonThang.onchange = () => { if (chonThang.value) { thangTK = chonThang.value; chonThang.blur(); ve(); } };
  const o = (ten, so) => el('div', { className: 'the' }, el('small', { textContent: ten }), el('b', { textContent: so }));
  const bo = xep('bo:').filter(x => x.cach === 'bo' && ngays.some(n => n.d === x.ngay));
  const gc = xep('gc:').sort((a, b) => b.ngay.localeCompare(a.ngay));

  return [
    el('h1', { textContent: 'Thống kê' }),
    el('div', { className: 'chon', style: 'margin-bottom:12px' },
      [['tuan', tenTuan(tuan)], ['4', '4 tuần gần đây'], ['thang', 'Theo tháng']].map(([k, c]) => nut(c, () => { kyTK = k; ve(); }, kyTK === k ? 'on' : ''))),
    kyTK === 'thang' ? the(chonThang) : null,
    el('div', { className: 'so' }, o('Lượt món', String(mons.length)), o('Đạm / ngày (nữ / nam)', chung ? chiaPhan(chung.dam).join(' / ') + ' g' : '–'), o('Chất xơ / ngày (nữ / nam)', chung ? chiaPhan(chung.xo).join(' / ') + ' g' : '–')),
    el('div', { className: 'so' }, o('Món đậm đà', String(dam)), o('Món thanh đạm', String(tDam)), o('Bữa ăn ngoài', String(ngoai))),
    the(el('h2', { textContent: 'Đạm đến từ đâu' }), vach(nguon, 8)),
    the(el('h2', { textContent: 'Ăn nhiều nhất' }), vach(dem, 7)),
    the(el('h2', { textContent: 'Từng tuần' }), el('div', { className: 'cuon' }, el('table', null,
      el('tr', null, ['Tuần', 'Đạm nữ/nam', 'Xơ nữ/nam', 'Bữa cá, hải sản'].map(c => el('th', { textContent: c }))),
      tuans.filter(t => cac[t]).map(t => {
        const a = ngays.filter(x => x.t === t), v = tb(a);
        const ca = a.reduce((s, x) => s + BUA.filter(([b]) => ((x.ng || {})[b] || []).some(id => KHO[id] && ['ca', 'hs'].includes(KHO[id].nguon))).length, 0);
        return el('tr', null, el('td', { textContent: ngayNgan(t) + ' – ' + ngayNgan(congNgay(t, 6)) }), el('td', { textContent: v ? chiaPhan(v.dam).join(' / ') : '–' }), el('td', { textContent: v ? chiaPhan(v.xo).join(' / ') : '–' }), el('td', { textContent: ca }));
      })))),
    el('p', { className: 'mo', style: 'margin-bottom:12px', textContent: 'Đạm, chất xơ là ước tính. Tuần chép từ ghi chú cũ đa số chỉ có bữa tối nên chưa tính được trung bình.' }),
    the(el('h2', { textContent: 'Đồ phải bỏ đi: ' + bo.length }), el('small', { textContent: bo.map(x => x.ten).join(', ') || 'Không có. Tốt lắm!' })),
    the(el('h2', { textContent: 'Những lưu ý đã ghi' }), gc.length ? gc.map(g => el('div', { className: 'dong' },
      el('div', null, (KHO[g.mon] || {}).ten || '', el('br'), el('small', { textContent: (g.nl ? g.nl + ': ' : '') + g.chu })),
      nut('Xóa', () => { ghi(g.khoa, null); ve(); }, 'nho'))) : el('small', { textContent: 'Chưa có. Bấm vào một món để ghi.' }))
  ];
}

// ---------- Tìm công thức trên mạng ----------
async function timCongThuc(ten, bo) {
  let ct = null;
  if (API && ma) ct = (await goiMay([['_tim', { ten: ten, bo: bo || [] }]])).ct;
  else if (!API) ct = (await (await fetch('tim?q=' + encodeURIComponent(ten) + '&bo=' + encodeURIComponent((bo || []).join(',')))).json()).ct;
  if (!ct) return null;
  const nl = docCongThuc(ct.nl, ct.khauPhan);
  return nl.length >= 2 ? { nl: nl, url: ct.url } : null;
}
const chuoiNL = nl => nl.map(([t, s]) => t + ':' + s).join(', ');
function banGhiMon(ten, buaSang, kq, link) {
  const nl = kq ? kq.nl : doanNguyenLieu(ten);
  const v = Object.assign({ ten: ten, phut: 30, nl: chuoiNL(nl), lam: '', link: link || '' }, phanLoai(ten, nl, buaSang));
  if (kq) v.nguonCT = kq.url;
  return v;
}
async function themMon(ten, buaSang, link, muon) {
  const trung = Object.values(KHO).find(m => m.ten.toLowerCase() === ten.toLowerCase());
  if (trung) {
    if (muon) ghi('muon:' + trung.id, { ngay: homNay() });
    xemMon(trung.id);
    return bao('Món này có sẵn trong kho rồi' + (muon ? ', đã ghi là muốn ăn.' : '.'));
  }
  bao('Đang tìm nguyên liệu cho "' + ten + '"…');
  let kq = null;
  try { kq = await timCongThuc(ten); } catch (e) {}
  const id = 'mon:' + moi();
  ghi(id, banGhiMon(ten, buaSang, kq, link));
  if (muon) ghi('muon:' + id, { ngay: homNay() });
  ve(); xemMon(id);
  bao(kq ? 'Đã tìm được nguyên liệu. Bạn xem lại nhé.' : 'Chưa tìm được trên mạng, app tạm đoán theo tên món. Bạn xem và sửa giúp.');
}
async function timLai(id) {
  const m = db[id];
  bao('Đang tìm công thức khác…');
  const bo = (m.daXem || []).concat(m.nguonCT ? [m.nguonCT] : []);
  let kq = null;
  try { kq = await timCongThuc(m.ten, bo); } catch (e) {}
  if (!kq) return bao('Không tìm thêm được công thức nào khác.');
  ghi(id, Object.assign({}, m, { nl: chuoiNL(kq.nl), nguonCT: kq.url, daXem: bo }));
  xemMon(id);
}
function suaMon(id) {
  const m = db[id];
  const chon = (a, v) => { const s = el('select', null, a.map(([k, c]) => el('option', { value: k, textContent: c }))); s.value = v; return s; };
  const loai = chon([['man', 'Món mặn'], ['mot', 'Một món đủ bữa (bún, mì, cơm…)'], ['canh', 'Canh'], ['rau', 'Rau'], ['cn', 'Món lớn Chủ nhật'], ['sang', 'Bữa sáng']], m.loai);
  const vi = chon([['d', 'Đậm đà'], ['t', 'Thanh đạm'], ['-', 'Không xét (bữa sáng)']], m.vi);
  const nl = el('textarea', { rows: 7, value: m.nl.split(',').map(x => x.trim()).join('\n') });
  moHop(dauHop('Sửa: ' + m.ten), the(
    el('label', { textContent: 'Mỗi dòng một nguyên liệu, dạng tên:số lượng (thịt, cá, rau tính bằng gam; đủ cho 2 người ăn 1 bữa)' }), nl,
    el('label', { textContent: 'Loại món' }), loai,
    el('label', { textContent: 'Vị' }), vi,
    el('label'),
    nut('Lưu', () => { ghi(id, Object.assign({}, m, { nl: nl.value.split('\n').map(x => x.trim()).filter(Boolean).join(', '), loai: loai.value, vi: vi.value })); xemMon(id); }, 'chinh')));
}

// ---------- Thêm: món muốn ăn, thông báo ----------
let buaMoi = 'c';
function veThem() {
  const ten = el('input', { placeholder: 'vd: Bún riêu cua' });
  const link = el('input', { placeholder: 'Dán link TikTok hoặc web (nếu có)' });
  const muon = el('input', { type: 'checkbox', checked: true });
  const nutBua = [['c', 'Trưa + Tối'], ['s', 'Ăn sáng']].map(([k, c]) => {
    const b = nut(c, () => { buaMoi = k; nutBua.forEach(x => x.className = x === b ? 'on' : ''); }, buaMoi === k ? 'on' : '');
    return b;
  });
  const nha = xep('mon:');
  return [
    the(el('h2', { textContent: '💛 Nhà mình muốn ăn món gì?' }),
      el('p', { className: 'mo', textContent: 'Chỉ cần gõ tên, app tự tìm nguyên liệu trên mạng.' }),
      el('label', { textContent: 'Tên món' }), ten,
      el('label', { textContent: 'Ăn vào bữa' }), el('div', { className: 'chon' }, nutBua),
      el('label', { textContent: 'Link video (không bắt buộc)' }), link,
      el('label', { className: 'hang' }, muon, el('span', { textContent: 'Xếp vào thực đơn lần gợi ý tới' })),
      el('label'),
      nut('Lưu món', e => {
        if (!ten.value.trim()) return bao('Bạn gõ tên món nhé.');
        e.currentTarget.disabled = true;
        themMon(ten.value.trim(), buaMoi === 's', link.value.trim(), muon.checked);
      }, 'chinh')),
    nha.length ? the(el('h2', { textContent: 'Món nhà đã lưu' }), nha.map(m => el('div', { className: 'dong' },
      el('div', { textContent: (db['muon:' + m.khoa] ? '💛 ' : '') + m.ten, onclick: () => xemMon(m.khoa) }),
      nut('Xóa', () => { ghi(m.khoa, null); ghi('muon:' + m.khoa, null); ve(); }, 'nho')))) : null,
    the(el('h2', { textContent: '🔔 Thông báo hết hạn' }), el('p', { className: 'mo', textContent: 'Mỗi sáng, nếu có đồ hết hạn trong 2 ngày tới, điện thoại sẽ báo. Bật trên cả hai máy.' }), el('label'),
      nut('Bật thông báo trên máy này', batThongBao, 'chinh'),
      el('label'), nut('Gửi thử một thông báo', thuThongBao)),
    API && ma ? nut('Đăng xuất khỏi máy này', () => { ma = ''; kv.ghi('ma', ''); ve(); }) : null
  ];
}

// ---------- Thông báo đẩy ----------
async function batThongBao() {
  if (!API || !vapid) return bao('Thông báo sẽ dùng được sau khi app được đưa lên mạng.');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return bao('Máy này không hỗ trợ. Hãy mở bằng Chrome.');
  try {
    if (await Notification.requestPermission() !== 'granted') return bao('Bạn chưa cho phép thông báo trong Chrome.');
    const sw = await navigator.serviceWorker.ready;
    const khoa = Uint8Array.from(atob(vapid.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const dk = await sw.pushManager.getSubscription() || await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: khoa });
    // Mã riêng cho từng máy, để bật lại không bị đăng ký trùng
    ghi('push:' + dk.endpoint.slice(-24), { url: dk.endpoint });
    await dongBo();
    bao('Đã bật. Bấm "Gửi thử" để kiểm tra.');
  } catch (e) { bao('Chưa bật được: ' + e.message); }
}
async function thuThongBao() {
  if (!API) return bao('Gửi thử được sau khi app được đưa lên mạng.');
  try { await dongBo(); await goiMay([['_thu', 1]]); bao('Đã gửi. Vài giây nữa điện thoại sẽ báo.'); }
  catch (e) { bao('Chưa gửi được: ' + e.message); }
}

// ---------- Khung chung ----------
function veDangNhap() {
  const o = el('input', { inputMode: 'numeric', autocomplete: 'off' });
  return [the(el('h1', { textContent: 'Bếp nhà mình' }), el('label', { textContent: 'Nhập mã gia đình (chỉ một lần trên máy này)' }), o, el('label'),
    nut('Vào bếp', async () => { ma = o.value.trim(); if (!ma) return; kv.ghi('ma', ma); o.blur(); await dongBo(); ve(); }, 'chinh'))];
}
function ve() {
  const canMa = API && !ma;
  $('menu').hidden = !!canMa;
  const cuon = window.scrollY;
  const noiDung = canMa ? veDangNhap() : { thucdon: veThucDon, dicho: veDiCho, tulanh: veTuLanh, thongke: veThongKe, them: veThem }[man]();
  $('man').replaceChildren(...noiDung.flat().filter(Boolean));
  window.scrollTo(0, cuon);
  document.querySelectorAll('nav button').forEach(b => b.className = b.dataset.t === man ? 'on' : '');
}
function chuyen(t) { man = t; ve(); window.scrollTo(0, 0); }

document.querySelectorAll('nav button').forEach(b => b.onclick = () => chuyen(b.dataset.t));
$('nen').onclick = e => { if (e.target === $('nen')) dongHop(); };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
document.addEventListener('visibilitychange', () => { if (!document.hidden) dongBo(); });

// Cuối tuần mà tuần sau chưa có thực đơn thì xếp sẵn
veKho();
if (location.hash === '#tulanh') man = 'tulanh';
ve();
(async () => {
  await dongBo();
  const sau = congNgay(thuHai(homNay()), 7);
  if ((!API || (daDongBo && !choGui.length)) && sangNgay(homNay()).getDay() % 6 === 0 && !tuanGoc(sau)) {
    xepTuan(sau);
    ve();
  }
})();
