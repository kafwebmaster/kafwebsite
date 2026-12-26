// content.js のマッピングを microCMS のモック応答で検証する
//
// 実行: node scripts/test-content-mapping.mjs
// 目的: microCMS (フィールドID 20 文字制限で短縮した平坦な形) からの応答が、
//        site.json と同じ入れ子構造に正しく復元されることを、実キー無しで保証する
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveSitePdf, committeeNameOf, mapSiteSettings, mapNews, mapArchives, mapEventInfo, instagramOf, mapContests, mergeContests, staticContestsOf, mergeEditions, splitArchiveIndex, shortNameOf, slugOf, editionNumberOf, toTextArea, parseRules } from '../src/lib/content.js';

const local = JSON.parse(fs.readFileSync('src/data/site.json', 'utf8'));

// --- 1. site-settings: FIELD_MAP の全フィールドを埋めたモック応答 ---
const RENAMES = {
    'edition.displayName': 'edition_name',
    'edition.displayNameShort': 'edition_nameShort',
    'edition.displayNameCompact': 'edition_nameCompact',
    'edition.fiscalYearLabel': 'edition_fiscalYear',
    'contest.entryDeadline': 'contest_deadlineFull',
    'contest.entryDeadlineShort': 'contest_deadline',
    'contest.exhibitionPeriod': 'contest_exhibPeriod',
    'contest.exhibitionPeriodFull': 'contest_exhibFull',
    'contest.deliveryPeriod': 'contest_delivery',
    'images.entryThumbnail': 'images_entryThumb',
    'marche.displayName': 'marche_name',
    'visibility.eventInfoPage': 'event_infoPageShow',
    'visibility.mainVisual': 'main_visualShow',
    'siteText.about': 'site_aboutText',
    'links.mainVisual': 'link_mainVisual',
    // KAF7 対応で追加したフィールド
    'contest.entryPeriodNotes': 'contest_periodNotes',
    'contest.entryFeeNotes': 'contest_feeNotes',
    'contest.docNotesOnline': 'contest_docNotesOnl',
    'contest.exhibitIntro': 'contest_exhibIntro',
    'siteText.intro': 'site_introText',
    'siteText.mainEvent': 'site_mainEvent',
    'mmg.contents': 'event_contents',
};
const mock = {};
for (const [section, obj] of Object.entries(local)) {
    if (section === 'news') continue;
    for (const [key, value] of Object.entries(obj)) {
        const cmsId = RENAMES[`${section}.${key}`] ?? `${section}_${key}`;
        if (cmsId === 'contest_entryPdf') {
            mock[cmsId] = value; // PDF はサイト内パス (テキスト)
        } else if (section === 'images') {
            // メディアは { url } オブジェクトで返る
            mock[cmsId] = { url: `https://images.microcms-assets.io/x/${key}.jpg`, width: 100, height: 100 };
        } else if (cmsId === 'contest_status') {
            mock[cmsId] = [value]; // select は配列
        } else {
            // 配列・規約は管理画面と同じテキストエリア表記 (1 行 1 項目 / ◆見出し) にして渡す
            mock[cmsId] = toTextArea(cmsId, value);
        }
    }
}

// 1-a: マニフェストありの場合 → ローカルパスに解決
const manifest = Object.fromEntries(
    Object.keys(mock).filter(k => k.startsWith('images_'))
        .map(k => [mock[k].url, `/cms-assets/${k}.bin`])
);
const mapped = mapSiteSettings(mock, local, manifest);
for (const [section, obj] of Object.entries(local)) {
    if (section === 'news' || section === 'images') continue;
    if (section === 'contest') {
        const { entryPdf, ...rest } = obj;
        for (const k of Object.keys(rest)) assert.deepEqual(mapped.contest[k], obj[k], `contest.${k}`);
        assert.equal(mapped.contest.entryPdf, local.contest.entryPdf, 'PDF はサイト内パスがそのまま通る');
        continue;
    }
    assert.deepEqual(mapped[section], obj, section);
}
for (const k of Object.keys(local.images)) {
    assert.ok(String(mapped.images[k]).startsWith('/cms-assets/'), `images.${k} はミラーパスのはず`);
}
console.log('OK 1: 全項目入力 + マニフェストあり → site.json と同形 / メディアはローカルパス');

// 1-b: CMS 未入力フィールドはローカル値へフォールバック
const partial = { edition_name: 'テスト大会名' };
const mapped2 = mapSiteSettings(partial, local, {});
assert.equal(mapped2.edition.displayName, 'テスト大会名');
assert.equal(mapped2.edition.displayNameShort, local.edition.displayNameShort);
assert.equal(mapped2.images.flyerFront, local.images.flyerFront);
assert.equal(mapped2.contest.entryPdf, local.contest.entryPdf);
console.log('OK 2: 部分入力 → 未入力はローカル値でフォールバック');

// --- 2b. 応募用紙 PDF: サイト内パスのみ。外部 URL・不正・不存在はローカル値へ (警告つき) ---
{
    const fb = local.contest.entryPdf;
    const warned = []; const orig = console.warn; console.warn = (m) => warned.push(String(m));
    assert.equal(resolveSitePdf(fb, fb), fb);
    assert.equal(resolveSitePdf('files/KAF7entry.pdf', fb), fb, '先頭のスラッシュは補う');
    assert.equal(resolveSitePdf('https://drive.google.com/file/d/xxx/view', fb), fb, '外部 URL は拒否');
    assert.equal(resolveSitePdf({ url: 'https://files.microcms-assets.io/x.pdf' }, fb), fb, '旧ファイルフィールド形式も拒否');
    assert.equal(resolveSitePdf('/files/nai.pdf', fb), fb, '存在しないファイルはローカル値');
    assert.equal(resolveSitePdf('/files/../secret.txt', fb), fb, '不正なパスはローカル値');
    assert.equal(resolveSitePdf('', fb), fb); assert.equal(resolveSitePdf(undefined, fb), fb);
    console.warn = orig;
    assert.equal(warned.length, 4, '外部 URL / 旧形式 / 不存在 / 不正 で警告');
    assert.ok(fs.existsSync('public' + fb), '既定の PDF が public/files/ に存在する');
}
console.log('OK 2b: 応募用紙 PDF → サイト内パスのみ受け付け、それ以外はローカル値');

// --- 2. news ---
const newsMock = local.news.map(n => ({
    date: n.date, category: [n.category], text: n.text, link: n.link ?? '',
}));
assert.deepEqual(mapNews(newsMock), local.news);
console.log('OK 3: news → select 配列の展開・空リンクの null 化を含め同形');

// --- 3. 協賛者一覧 (サイト設定のテキストエリア。1 行 1 件) ---
{
    const s = (v) => mapSiteSettings({ support_sponsors: v }, local, {}).support;
    assert.deepEqual(s('B社\r\n\n 珈琲館 大和田店 \nA社\n').sponsors, ['B社', '珈琲館 大和田店', 'A社'], '入力順・空行は無視・名前の中の空白は残す');
    assert.deepEqual(s('').sponsors, local.support.sponsors, '空欄は site.json の一覧');
    assert.equal(s('A社').appeal, local.support.appeal, 'support の他のキーは site.json のまま');
}
console.log('OK 4: 協賛者一覧 → 1 行 1 件・入力順 / 空欄は site.json');

// --- 4. FIELD_MAP に無いキー (JSON のみで管理) のパススルー ---
// siteText や contest の配列項目は CMS 側にフィールドが無いため、
// CMS 応答が空でも site.json の値がそのまま通ること
const mapped3 = mapSiteSettings({}, local, {});
// 実行委員会名: 「主催」に「・」で共同主催者を繋げても、著作権表記・問い合わせ先は「・」より前だけ
assert.equal(committeeNameOf('門真市文化芸術推進基本計画パイロットプロジェクト実行委員会・門真市・NPO法人トイボックス'), '門真市文化芸術推進基本計画パイロットプロジェクト実行委員会');
assert.equal(committeeNameOf('  実行委員会のみ '), '実行委員会のみ');
assert.equal(committeeNameOf(''), '');
assert.equal(committeeNameOf(undefined), '');
console.log('OK 2c: committeeNameOf は「主催」の「・」より前 (実行委員会名) を返す');
assert.deepEqual(mapped3.siteText, local.siteText, 'siteText はローカル値のまま');
assert.deepEqual(mapped3.contest.rules, local.contest.rules, 'contest.rules はローカル値のまま');
assert.deepEqual(mapped3.contest.eligibility, local.contest.eligibility, 'contest.eligibility はローカル値のまま');
assert.equal(mapped3.contest.editionName, local.contest.editionName);
assert.equal(mapped3.contest.entryFee, local.contest.entryFee);
console.log('OK 5: FIELD_MAP に無いキー → site.json の値をパススルー');

// --- 4-b. テキストエリア → 配列 / 規約の変換 (KAF7 で追加した CMS フィールド) ---
const ta = mapSiteSettings({
    contest_eligibility: '・一行目\n\n  ・二行目 (前後の空白は除く)  \r\n・三行目\n',
    contest_rules: '◆出品に関して\n１．条文A\n２．条文B\n\n◆作品に関して\n３．条文C',
    event_contents: '項目1\n項目2',
}, local, {});
assert.deepEqual(ta.contest.eligibility, ['・一行目', '・二行目 (前後の空白は除く)', '・三行目'], '空行を無視し前後空白を除いて 1 行 1 項目');
assert.deepEqual(ta.contest.rules, [
    { heading: '◆出品に関して', items: ['１．条文A', '２．条文B'] },
    { heading: '◆作品に関して', items: ['３．条文C'] },
], '◆ 行を見出しに規約を組み立てる');
assert.deepEqual(ta.mmg.contents, ['項目1', '項目2']);
assert.deepEqual(ta.contest.judging, local.contest.judging, '未入力の配列フィールドはローカル値');
// 空文字・空白のみはローカル値へ
const blank = mapSiteSettings({ contest_eligibility: '  \n ', contest_rules: '' }, local, {});
assert.deepEqual(blank.contest.eligibility, local.contest.eligibility, '空白のみ → ローカル値');
assert.deepEqual(blank.contest.rules, local.contest.rules, '空文字 → ローカル値');
// 先頭が ◆ でない規約は想定外としてローカル値へ
const bad = mapSiteSettings({ contest_rules: '１．見出しなしで始まる' }, local, {});
assert.deepEqual(bad.contest.rules, local.contest.rules, '見出しなしの規約 → ローカル値');
assert.equal(parseRules('１．見出しなし'), undefined);
// site.json → テキストエリア → 配列 の往復で元に戻ること (投入スクリプトの正しさ)。
// フォールバック側を汚染して渡し、「CMS 値が採用された結果」として一致することを保証する
const polluted = JSON.parse(JSON.stringify(local));
for (const key of Object.keys(polluted.contest)) if (Array.isArray(polluted.contest[key])) polluted.contest[key] = ['__X__'];
polluted.mmg.contents = ['__X__'];
for (const [section, fields] of Object.entries({ contest: ['intro','entryPeriodNotes','entryFeeNotes','eligibility','judging','awards','entryNotes','docNotes','docNotesOnline','rules','mailingAddr','bankInfo'], mmg: ['contents'] })) {
    for (const key of fields) {
        const cmsId = RENAMES[`${section}.${key}`] ?? `${section}_${key}`;
        const round = mapSiteSettings({ [cmsId]: toTextArea(cmsId, local[section][key]) }, polluted, {});
        assert.deepEqual(round[section][key], local[section][key], `${section}.${key} の往復 (CMS 値が採用されること)`);
    }
}
// 文字列フィールドの空文字は「未入力」と同じくローカル値へ
const emptyStr = mapSiteSettings({ contest_editionName: '', edition_name: '   ', site_introText: '' }, local, {});
assert.equal(emptyStr.contest.editionName, local.contest.editionName, '空文字 → ローカル値');
assert.equal(emptyStr.edition.displayName, local.edition.displayName, '空白のみ → ローカル値 (既存フィールドも同様)');
assert.equal(emptyStr.siteText.intro, local.siteText.intro);
console.log('OK 5b: テキストエリア → 配列/規約の変換、空・想定外はローカル値、往復一致');

console.log('\n全テスト合格');

// --- 4. archives (mapArchives) ---
const A = (year, title, galleryCount, publishedAt, extra = {}) => ({
    year, title, publishedAt,
    dateRange: `${year}年開催`, description: `${title} の記録`,
    heroImage: { url: `https://images.microcms-assets.io/assets/svc/hero${year}/hero.jpg` },
    gallery: Array.from({ length: galleryCount }, (_, i) =>
        ({ url: `https://images.microcms-assets.io/assets/svc/g${year}-${i}/p.jpg` })),
    ...extra,
});
const rawArchives = [
    A(2024, 'KADOMA ART FES 4', 3, '2026-08-01T00:00:00Z'),
    A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
    A(2027, 'KADOMA ART FES 7', 0, '2026-08-03T00:00:00Z'),          // 写真ゼロ → 除外
    A(2024, 'KADOMA ART FES 4', 5, '2025-01-01T00:00:00Z'),          // 同じ大会番号の重複 (古い) → 除外
    A(2026.5, '小数year', 2, '2026-08-01T00:00:00Z'),                 // 非整数 → 除外
];
const mappedA = mapArchives(rawArchives);
assert.deepEqual(mappedA.map(a => a.year), [2026, 2024], 'year 降順・無効エントリ除外');
assert.equal(mappedA[1].gallery.length, 3, '重複は公開が新しい方を採用');
assert.equal(mappedA[0].gallery.length, 2);
assert.ok(mappedA[0].heroImage.startsWith('https://'), 'マニフェスト無しでは CMS URL のまま');
// マニフェスト解決
const aManifest = { 'https://images.microcms-assets.io/assets/svc/hero2026/hero.jpg': '/cms-assets/archive/2026/hero.jpg' };
const mappedA2 = mapArchives(rawArchives, aManifest);
assert.equal(mappedA2[0].heroImage, '/cms-assets/archive/2026/hero.jpg');
console.log('OK 6: archives → 降順ソート / 写真ゼロ・重複・非整数の除外 / マニフェスト解決');

// --- 5. 表示用の短縮名 (メニューの「KAF5イベント風景Photoギャラリー」) と URL 用 slug ---
assert.equal(shortNameOf('KADOMA ART FES 5', 2026), 'KAF5');
assert.equal(shortNameOf('KADOMA ART FES 6', 2026), 'KAF6');
assert.equal(shortNameOf('KADOMA ART FES 10', 2031), 'KAF10');
assert.equal(shortNameOf('KADOMAARTFES7', 2027), 'KAF7', '詰めた表記でも導出できる');
assert.equal(shortNameOf('kadoma art fes 8', 2028), 'KAF8', '小文字でも導出できる');
assert.equal(shortNameOf('門真アートフェス', 2029), '2029', '想定外の表記は開催年で代替する');
assert.equal(shortNameOf(undefined, 2030), '2030', '大会名が無い場合も開催年で代替する');
assert.equal(mappedA[0].shortName, 'KAF5', 'mapArchives が shortName を持つ');
assert.equal(editionNumberOf('KADOMA ART FES 05'), 5, '先頭ゼロは無視');
assert.equal(editionNumberOf('門真アートフェス'), null);
assert.equal(slugOf('KADOMA ART FES 5', 2026), 'kaf5', 'slug は小文字');
assert.equal(slugOf('門真アートフェス', 2029), '2029', '想定外の表記は開催年が slug');
assert.equal(mappedA[0].slug, 'kaf5');
assert.equal(mappedA[0].edition, 5);
console.log('OK 7: 短縮名・slug の導出 → 大会名から KAF◯ / 想定外は開催年で代替');

// --- 6. 同じ開催年に 2 大会 (KAF5 = 2026年3月 / KAF6 = 2026年9月) ---
// 開催年キーでは片方が消えていた事故の再発防止。キーは大会番号で、年はソートと表示にのみ使う
const sameYear = mapArchives([
    A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
    A(2026, 'KADOMA ART FES 6', 4, '2026-11-10T00:00:00Z'),
    A(2024, 'KADOMA ART FES 4', 3, '2026-08-01T00:00:00Z'),
]);
assert.deepEqual(sameYear.map(a => a.slug), ['kaf6', 'kaf5', 'kaf4'], '同年の 2 大会が両方残り、番号の大きい方が最新');
assert.deepEqual(sameYear.map(a => a.year), [2026, 2026, 2024]);
assert.equal(sameYear[0].shortName, 'KAF6', '最新枠は KAF6');
// 想定外の大会名は開催年で代替し、他の大会と共存する (消えない)
const mixed = mapArchives([
    A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
    A(2029, '門真アートフェス', 1, '2029-12-01T00:00:00Z'),
]);
assert.deepEqual(mixed.map(a => a.slug), ['2029', 'kaf5'], '番号が取れない大会は年が slug になり、年順で並ぶ');
assert.equal(mixed[0].edition, null);
// 番号の後ろに語が続く大会名は同じ大会 (KAF7 はコンテスト展示が本体)
assert.equal(slugOf('KADOMA ART FES 7 CONTEST', 2027), 'kaf7');
// 想定外の表記はすべて開催年に落ちる (運用ガイドの NG 例と対応)
for (const bad of ['KAF6', '第6回 KADOMA ART FES', 'KADOMA ART FES ６', 'ＫＡＤＯＭＡ ART FES 6']) {
    assert.equal(slugOf(bad, 2026), '2026', `NG 例「${bad}」は開催年で代替`);
}
// 極端な桁数でも slug は英数字のまま (Number 経由の指数表記にならない)
assert.equal(slugOf('KADOMA ART FES 1000000000000000000000', 2030), 'kaf1000000000000000000000');
// 同じ番号・別の年 = 番号の打ち間違い: 公開が新しい方が残り、警告に両方の情報が出る
{
    const warned = [];
    const orig = console.warn; console.warn = (m) => warned.push(String(m));
    const dup = mapArchives([
        A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
        A(2027, 'KADOMA ART FES 5', 1, '2027-06-01T00:00:00Z'),   // 番号を直し忘れた KAF7 のつもり
    ]);
    console.warn = orig;
    assert.deepEqual(dup.map(a => [a.slug, a.year]), [['kaf5', 2027]], '公開が新しい方を採用');
    assert.ok(warned.some(m => m.includes('year=2026') && m.includes('year=2027') && m.includes('開催年が違う')), '両方の year と注意喚起が警告に含まれる');
}
// 番号が大きいのに年が古い = 開催年の入力ミスの可能性: 年順が優先されるが警告する
{
    const warned = [];
    const orig = console.warn; console.warn = (m) => warned.push(String(m));
    const odd = mapArchives([
        A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
        A(2025, 'KADOMA ART FES 8', 1, '2026-09-01T00:00:00Z'),
    ]);
    console.warn = orig;
    assert.deepEqual(odd.map(a => a.slug), ['kaf5', 'kaf8'], '最新判定は開催年が優先 (意図した挙動)');
    assert.ok(warned.some(m => m.includes('順序が食い違って')), '食い違いを警告する');
}
console.log('OK 8: 同一開催年の 2 大会が共存 / 番号なし大会名は開催年キーで代替 / 重複・順序矛盾の警告');

// --- 7. 大会別アーカイブ索引 (イベント風景 + コンテスト受賞作品の突き合わせ) ---
const contests = [
    { slug: 'kaf5', year: 2026, title: 'KADOMA ART FES 5', contestTitle: 'KAF5 受賞作品', page: '/contest/kaf5.html' },
    { slug: 'kaf4', year: 2024, title: 'KADOMA ART FES 4', contestTitle: '2024 受賞作品', page: '/contest/kaf4.html' },
    { slug: '', year: 2020, title: '壊れた行', page: '' },   // slug/page が無い行は無視
];
const idxArchives = mapArchives([
    A(2026, 'KADOMA ART FES 6', 3, '2026-11-10T00:00:00Z'),
    A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
]);
const merged = mergeEditions(idxArchives, contests);
assert.deepEqual(merged.map(e => e.slug), ['kaf6', 'kaf5', 'kaf4'], '年降順→番号降順。片方にしかない大会も載る');
assert.equal(merged[0].contest, null, 'KAF6 はコンテストなし');
assert.ok(merged[0].event, 'KAF6 はイベント風景あり');
assert.ok(merged[1].event && merged[1].contest, 'KAF5 は両方');
assert.equal(merged[2].event, null, '2024 はイベント風景なし (写真未登録)');
assert.equal(merged[2].contest.page, '/contest/kaf4.html');
assert.equal(merged[2].shortName, 'KAF4', '台帳だけの大会も短縮名を導出');
assert.equal(merged[1].title, 'KADOMA ART FES 5', 'CMS の大会名を優先');
// 最新 (CMS の写真あり最新) は一覧から除く。台帳のみの大会は最新にならない
const latest = idxArchives[0];
const past = merged.filter(e => e.slug !== latest.slug);
assert.deepEqual(past.map(e => e.slug), ['kaf5', 'kaf4']);
// 台帳のみ (CMS 0 件) でも一覧が成立する (休眠にならない)
const onlyContests = mergeEditions([], contests);
assert.deepEqual(onlyContests.map(e => e.slug), ['kaf5', 'kaf4']);
// 最新大会 (写真あり) に受賞作品があっても、一覧からは大会ごと除かれる (意図した挙動を固定。
// その大会の受賞作品はイベント風景ページ内の相互リンクからのみ辿れる)
{
    const m = mergeEditions(mapArchives([A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z')]), contests);
    const lt = m[0];
    assert.equal(lt.slug, 'kaf5'); assert.ok(lt.contest, '最新 KAF5 には受賞作品がある');
    assert.deepEqual(m.filter(e => e.slug !== lt.slug).map(e => e.slug), ['kaf4'], '一覧は KAF4 のみ');
}
// 台帳の不正な行: slug の大文字は小文字に正規化して CMS と結合、year 非数値・slug 重複は警告して除外
{
    const warned = [];
    const orig = console.warn; console.warn = (m) => warned.push(String(m));
    const m = mergeEditions(idxArchives, [
        { slug: 'KAF5', year: 2026, title: 'KADOMA ART FES 5', page: '/contest/kaf5.html' },
        { slug: 'kaf5', year: 2026, title: '重複', page: '/contest/dup.html' },
        { slug: 'kaf3', year: 'abc', title: 'KADOMA ART FES 3', page: '/contest/kaf3.html' },
    ]);
    console.warn = orig;
    assert.deepEqual(m.map(e => e.slug), ['kaf6', 'kaf5'], '大文字 slug は kaf5 に結合され、不正行は除外');
    assert.equal(m[1].contest.page, '/contest/kaf5.html', '重複は先の行を採用');
    assert.ok(warned.some(w => w.includes('重複')) && warned.some(w => w.includes('year が正の整数')), '警告が出る');
}
// site.json の台帳: page に対応するページと thumb の実ファイルが存在する (追加時の置き忘れ防止)
for (const c of local.contests) {
    assert.ok(fs.existsSync(`src/contest-static/${c.slug}.astro`), `contests: ${c.slug} のページ src/contest-static/${c.slug}.astro が無い`);
    assert.equal(c.page, `/contest/${c.slug}.html`, `contests: ${c.slug} の page は /contest/${c.slug}.html のはず`);
    if (c.thumb) assert.ok(fs.existsSync(`public${c.thumb}`), `contests: ${c.slug} の thumb ${c.thumb} が無い`);
}
console.log('OK 9: 大会別アーカイブ索引 → CMS と contests 台帳の突き合わせ / 片方のみの大会 / 最新除外 / 台帳の検査');

// --- 8. 訴求枠とアーカイブ一覧の振り分け (splitArchiveIndex) ---
{
    const eds = mergeEditions(mapArchives([A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z')]), contests);
    const lt = eds[0];
    // KAF6 期 (コンテストなし・メニューオフ・写真は KAF5 のみ): KAF5 の写真は訴求枠、受賞作品は一覧に残る
    let r = splitArchiveIndex(eds, lt, { edition: { displayName: 'KADOMA ART FES 6', eventYear: 2026 }, contest: { winnersMenu: false } });
    assert.equal(r.featuredContest, null);
    assert.deepEqual(r.past.map(e => [e.slug, !!e.contest, !!e.event]), [['kaf5', true, false], ['kaf4', true, false]], 'KAF5 は受賞作品タイルだけで一覧に載る');
    // メニューをオンにしても現在大会 (KAF6) に受賞作品が無ければ出さない (警告のみ)
    const warned = []; const orig = console.warn; console.warn = (m) => warned.push(String(m));
    r = splitArchiveIndex(eds, lt, { edition: { displayName: 'KADOMA ART FES 6', eventYear: 2026 }, contest: { winnersMenu: true } });
    console.warn = orig;
    assert.equal(r.featuredContest, null); assert.ok(warned.some(w => w.includes('contest_winnersMenu')));
    // KAF7 期 (コンテストあり・メニューオン): KAF7 の受賞作品は訴求枠、一覧からは除く。写真が入れば写真も訴求枠
    const eds7 = mergeEditions(mapArchives([
        A(2027, 'KADOMA ART FES 7', 3, '2027-05-10T00:00:00Z'),
        A(2026, 'KADOMA ART FES 6', 2, '2026-11-10T00:00:00Z'),
        A(2026, 'KADOMA ART FES 5', 2, '2026-08-02T00:00:00Z'),
    ]), [...contests, { slug: 'kaf7', year: 2027, title: 'KADOMA ART FES 7', page: '/contest/kaf7.html' }]);
    r = splitArchiveIndex(eds7, eds7[0], { edition: { displayName: 'KADOMA ART FES 7', eventYear: 2027 }, contest: { winnersMenu: true } });
    assert.equal(r.featuredContest.slug, 'kaf7');
    assert.deepEqual(r.past.map(e => [e.slug, !!e.contest, !!e.event]), [['kaf6', false, true], ['kaf5', true, true], ['kaf4', true, false]], 'KAF7 は両方とも訴求枠なので一覧に出ない');
    // 写真がまだ無い KAF7 (受賞作品だけ先に公開): 受賞作品は訴求枠、写真の訴求枠は KAF6 のまま
    const eds7b = mergeEditions(mapArchives([A(2026, 'KADOMA ART FES 6', 2, '2026-11-10T00:00:00Z')]), [...contests, { slug: 'kaf7', year: 2027, title: 'KADOMA ART FES 7', page: '/contest/kaf7.html' }]);
    r = splitArchiveIndex(eds7b, eds7b.find(e => e.event), { edition: { displayName: 'KADOMA ART FES 7', eventYear: 2027 }, contest: { winnersMenu: true } });
    assert.equal(r.featuredContest.slug, 'kaf7'); assert.equal(r.latest.slug, 'kaf6');
    assert.deepEqual(r.past.map(e => e.slug), ['kaf5', 'kaf4'], 'KAF7 (受賞作品のみ・訴求枠) と KAF6 (写真のみ・訴求枠) は一覧に出ない');
    // CMS 0 件: 写真の訴求枠なし、一覧は台帳のみ
    r = splitArchiveIndex(mergeEditions([], contests), null, { edition: { displayName: 'KADOMA ART FES 6', eventYear: 2026 }, contest: { winnersMenu: false } });
    assert.deepEqual(r.past.map(e => e.slug), ['kaf5', 'kaf4']);
}
console.log('OK 10: 訴求枠 (写真の最新大会 / 受賞作品メニュー) とアーカイブ一覧の振り分け');

// --- 9. コンテスト受賞作品 (microCMS contests) ---
{
    const warned = []; const orig = console.warn; console.warn = (m) => warned.push(String(m));
    const award = { fieldId: 'award', awardName: '「審査委員長賞」', artist: ' 作家 ', workTitle: '作品', images: [{ url: 'https://x/a.jpg' }, { url: 'https://x/b.jpg' }] };
    const got = mapContests([
        { title: 'KADOMA ART FES 5', year: 2026, publishedAt: '2026-12-01', awards: [award],
          judges: [{ fieldId: 'judge', role: '審査委員長', name: '宮脇　修一', kana: 'みやわき　しゅういち', profile: '一行目\n　字下げ\n\n三行目' }, { fieldId: 'judge' }] },
        { title: 'KADOMA ART FES 5', year: 2026, publishedAt: '2026-11-01', awards: [award] },   // 重複 (古い方)
        { title: 'KADOMA ART FES 7', year: 2027, publishedAt: '2026-12-02' },                     // 受賞作品なし = 準備中
        { title: 'KADOMA ART FES 8', year: null, publishedAt: '2026-12-02', awards: [award] },
    ], { 'https://x/a.jpg': '/cms-assets/a.jpg' });
    console.warn = orig;
    assert.deepEqual(got.map((c) => c.slug), ['kaf5']);
    assert.equal(warned.length, 3);
    const [c] = got;
    assert.equal(c.page, '/contest/kaf5.html');
    assert.equal(c.contestTitle, 'KADOMA ART FES CONTEST KAF5 受賞作品', '未入力なら自動');
    assert.equal(c.thumb, '/cms-assets/a.jpg', 'サムネイル未設定は最初の作品画像');
    assert.deepEqual(c.awards[0], { awardName: '審査委員長賞', artist: '作家', workTitle: '作品', images: ['/cms-assets/a.jpg', 'https://x/b.jpg'], comment: [] });
    assert.equal(c.judges.length, 1);
    assert.equal(c.judges[0].name, '宮脇 修一'); assert.equal(c.judges[0].kana, 'みやわき しゅういち');
    assert.deepEqual(c.judges[0].profile, ['一行目', '　字下げ', '三行目']);
    // CMS を優先し、CMS に無い大会は台帳
    const m = mergeContests(got, contests);
    assert.deepEqual(m.map((x) => [x.slug, !!x.awards]), [['kaf5', true], ['kaf4', false], ['', false]]);
    assert.deepEqual(mergeContests([], contests), contests, 'CMS 0 件なら台帳のまま');
    // 台帳の不正な行 (ファイルなし・slug なし) は無視し、大文字は小文字に揃える
    console.warn = () => {};
    assert.deepEqual(staticContestsOf([{ slug: 'KAF5' }, { slug: 'kaf99' }, {}]).map((x) => x.slug), ['kaf5']);
    // 壊れた入力 (null の行・画像だけの賞)
    const [w] = mapContests([{ title: 'KADOMA ART FES 7', year: 2027, awards: [null, { images: [{ url: 'https://x/a.jpg' }] }], judges: [null] }]);
    console.warn = orig;
    assert.equal(w.slug, 'kaf7'); assert.equal(w.awards.length, 1); assert.equal(w.judges.length, 0);
}
console.log('OK 11: contests (CMS) の正規化 / CMS 優先・無い大会は静的ページ');

// --- 10. イベント情報 (microCMS event-info) ---
{
    const warned = []; const orig = console.warn; console.warn = (m) => warned.push(String(m));
    // 既定の内容を CMS の入力形式に直して渡すと、同じ形に戻る
    const cms = {
        intro: local.mmg.intro.join('\n'),
        sections: local.mmg.exhibition.map((r) => ({ fieldId: 'section', label: r.label, place: r.venue, period: r.period, note: r.note })),
        venues: local.mmg.exhibition.flatMap((r) => (r.stores ?? []).map((s) => ({ fieldId: 'venue', section: r.label, name: s.name, address: s.address, hours: s.lines.join('\n'), instagram: s.instagram }))),
        specials: local.mmg.specials.map((e) => ({ fieldId: 'special', title: e.title, place: e.venue, schedule: e.schedule.join('\n'), note: e.note })),
    };
    const got = mapEventInfo(cms);
    assert.deepEqual(got.intro, local.mmg.intro);
    assert.deepEqual(got.specials, local.mmg.specials);
    assert.deepEqual(got.exhibition, local.mmg.exhibition.map((r) => ({ ...r, stores: (r.stores ?? []).map((s) => ({ ...s, works: [], instagram: s.instagram ?? null })) })));
    assert.equal(warned.length, 0);
    // 空欄は空のまま (前の大会の内容で補わない)
    for (const v of [{}, undefined, { intro: ' ', sections: [], venues: [null, {}], specials: [{}] }]) assert.deepEqual(mapEventInfo(v), { intro: [], exhibition: [], specials: [] });
    // 区分名: 空は先頭へ / 一致しない会場も消えない
    const g = mapEventInfo({ sections: [{ label: '平面作品' }], venues: [{ name: 'A' }, { section: '平面', name: 'B' }, { section: ' 平面作品 ', name: 'C', works: '作家/作品\n' }] }).exhibition;
    assert.deepEqual(g.map((r) => [r.label, r.stores.map((s) => s.name)]), [['平面作品', ['A', 'C']], ['平面', ['B']]]);
    assert.deepEqual(g[0].stores[1].works, ['作家/作品']);
    for (const v of ['@a.b_c', 'a.b_c', 'https://www.instagram.com/a.b_c/', 'https://instagram.com/a.b_c?igsh=x']) assert.equal(instagramOf(v), '@a.b_c', v);
    assert.equal(instagramOf(''), null); assert.equal(instagramOf('https://example.com/a'), null); assert.equal(instagramOf('準備中'), null);
    console.warn = orig;
}
console.log('OK 12: イベント情報 (CMS) → 入力した内容だけを表示 / 区分名の不一致でも会場は消えない');

console.log('\n全テスト合格 (archives 含む)');
