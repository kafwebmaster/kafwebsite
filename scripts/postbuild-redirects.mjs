// 旧ギャラリー URL のリダイレクト生成 (ビルド後に実行)
//
// 転送先 (dist/archive/{slug}.html) が実際に存在するビルドのときだけ、
// dist/_redirects に旧 URL → 新 URL の 302 を出力する。
//
// 設計判断 (docs/archive-feature-design.md 7 章):
// - 拡張子なし URL (/2024gallery) を必ず含める (Cloudflare Pages は
//   .html 付きを拡張子なしへ 308 するため、実トラフィックの正規 URL はこちら)
// - 転送先も拡張子なし (リダイレクトチェーンの回避)
// - 302 を使う (301 の恒久キャッシュは転送先消滅時に 404 が焼き付くため。
//   運用が安定してから 301 への引き上げを検討)
// - CMS への再フェッチはせず「dist にファイルが実在するか」で判定
//   (ビルド本体との取得結果のズレを構造的に排除)
// - 既存の _redirects there には追記 (上書きしない)
import fs from 'node:fs';
import { getSiteData } from '../src/lib/content.js';

// 旧 URL → アーカイブ詳細ページの slug (大会番号) の対応
// - /2024gallery: 移行前からある KAF4 の固定ページ (KAF4 をアーカイブ登録したら転送)
// - /archive/2026: アーカイブのキーが開催年だった時期の KAF5 の URL
//   (KAF5/KAF6 が同じ 2026 年のため、キーを大会番号に変更した。旧 URL は本番メニューに
//    載っていたので転送で救う)
//   ただし /archive/{year}.html は「大会名から番号を導出できない大会」の URL としても
//   生成されうる (content.js の代替規則)。_redirects は実ファイルより優先されるため、
//   転送元のページが実在するビルドではその大会が到達不能になる。転送元が実在する場合は
//   ルールを出力しない (unlessSourceExists)
// - /contest, /contest2024: 受賞作品ページを /contest/{slug}.html に移設した (アーカイブを
//   「大会 → コンテスト / イベント風景」の構成にしたため)。旧 URL の中身と 1 対 1 で対応する
//   新 URL へ送る (旧 /contest = KAF5 受賞作品 → /contest/kaf5、旧 /contest2024 → /contest/kaf4)
const LEGACY = [
    { from: '/2024gallery', to: '/archive/kaf4' },
    { from: '/archive/2026', to: '/archive/kaf5', unlessSourceExists: true },
    { from: '/contest2024', to: '/contest/kaf4' },
    { from: '/contest', to: '/contest/kaf5' },
];

const lines = [];
for (const { from, to, unlessSourceExists } of LEGACY) {
    if (!fs.existsSync(`dist${to}.html`)) continue;   // 転送先が実在するビルドのときだけ
    if (unlessSourceExists && fs.existsSync(`dist${from}.html`)) {
        console.warn(`[postbuild-redirects] ${from}.html が実在するため ${from} → ${to} の転送は出力しません`);
        continue;
    }
    lines.push(`${from} ${to} 302`);
    lines.push(`${from}.html ${to} 302`);
}

// イベント開催情報ページ (kaf_mmg.html) の一時非公開 (CMS「イベント開催情報ページの表示」がオフのとき)
// メニュー項目・トップのボタンは Menubar / index 側で同じフラグにより非表示。直接アクセスはトップへ 302。
// ページ自体はビルドに含めたままなので、オンに戻せば即復活する。
// 判定は取得層 (content.js) 経由 = CMS 優先・取得失敗時は site.json の既定 (表示)
const site = await getSiteData();
if (site.visibility?.eventInfoPage === false) {
    lines.push('/kaf_mmg / 302');
    lines.push('/kaf_mmg.html / 302');
    console.log('[postbuild-redirects] イベント開催情報ページは非公開設定のためトップへ転送します');
}

// アートラウンジのページ (kaf_marche.html) の一時非公開 (site.json の visibility.artLoungePage が false のとき)。
// どのメニューからもリンクされておらず、内容が未確定のため。開催内容が決まったら文章を直して true に戻す
if (site.visibility?.artLoungePage === false) {
    lines.push('/kaf_marche / 302');
    lines.push('/kaf_marche.html / 302');
    console.log('[postbuild-redirects] アートラウンジのページは非公開設定のためトップへ転送します');
}

// 応募用紙 PDF の固定 URL (/KAF7entry.pdf。フライヤー等に記載) → CMS で指定した現在のファイル (/files/…)。
// PDF 本体は public/files/ に版ごとに置き、CMS「応募用紙 PDF の URL」で切り替える。
// 固定 URL のファイルが dist に実在せず、転送先が実在するときだけ出力する
const pdfPath = site.contest?.entryPdf;
if (pdfPath && pdfPath !== '/KAF7entry.pdf' && !fs.existsSync('dist/KAF7entry.pdf') && fs.existsSync(`dist${pdfPath}`)) {
    lines.push(`/KAF7entry.pdf ${pdfPath} 302`);
}

if (lines.length === 0) {
    console.log('[postbuild-redirects] 対象のアーカイブページが無いためリダイレクトは出力しません');
    process.exit(0);
}

const existing = fs.existsSync('dist/_redirects')
    ? fs.readFileSync('dist/_redirects', 'utf8').replace(/\s*$/, '\n')
    : '';
fs.writeFileSync('dist/_redirects', existing + lines.join('\n') + '\n');
console.log(`[postbuild-redirects] ${lines.length} 行を出力しました:\n  ${lines.join('\n  ')}`);
