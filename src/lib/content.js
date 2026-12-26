// データ取得層
//
// microCMS の接続情報 (環境変数) が設定されていれば microCMS から取得し、
// 未設定・取得失敗時はローカルの src/data/site.json にフォールバックする。
// どちらの場合も同じ構造 (site.json と同形) のオブジェクトを返すため、
// ページ側は取得元を意識しない。
//
// 環境変数 (Cloudflare Pages の Variables and secrets に設定):
//   MICROCMS_SERVICE_DOMAIN … サービスID (kadoma-artfes)
//   MICROCMS_API_KEY        … 読み取り (GET) 権限の API キー
//
// メディア (画像 / PDF) について:
//   microCMS のメディア URL を直接使うと無料枠の転送量 (20GB/月) を消費するため、
//   ビルド前に scripts/sync-cms-assets.mjs がファイルを取得し、
//   public/cms-assets/ に配置 + src/data/cms-assets.json に対応表を書き出す。
//   本モジュールは対応表があればローカルパスを、無ければ CMS URL を使う。
import fs from 'node:fs';
import path from 'node:path';

// site.json は静的 import ではなく fs で読む。
// パスはプロジェクトルート基準 (process.cwd())。
// import.meta.url 基準にするとバンドル後の実行位置 (dist/.prerender/) を
// 指してしまうため使わない。
const fromRoot = (p) => path.resolve(process.cwd(), p);
const localData = JSON.parse(fs.readFileSync(fromRoot('src/data/site.json'), 'utf8'));

// microCMS のフィールド ID は 20 文字以内の制限があるため、
// site.json のキー名と一部異なる (docs/microcms-schema.md 7 章の対応表と同期)
// この表は「実際に microCMS に存在するフィールド」だけを持つ。
// site.json にしか無いキー (siteText や contest の配列項目など) は
// mapSiteSettings の末尾でローカル値をそのまま通す (CMS 化は KAF7 対応時)。
export const FIELD_MAP = {
    edition: {
        displayName: 'edition_name',
        displayNameShort: 'edition_nameShort',
        displayNameCompact: 'edition_nameCompact',
        fiscalYearLabel: 'edition_fiscalYear',
        eventYear: 'edition_eventYear',
        yearsRunning: 'edition_yearsRunning',
        slug: 'edition_slug',
        number: 'edition_number',
    },
    event: {
        dateRange: 'event_dateRange',
        dateRangeLong: 'event_dateRangeLong',
        time: 'event_time',
        timeShort: 'event_timeShort',
        venue: 'event_venue',
        admission: 'event_admission',
    },
    contest: {
        status: 'contest_status',
        statusLabel: 'contest_statusLabel',
        entryDeadline: 'contest_deadlineFull',
        entryDeadlineShort: 'contest_deadline',
        exhibitionPeriod: 'contest_exhibPeriod',
        exhibitionPeriodFull: 'contest_exhibFull',
        deliveryPeriod: 'contest_delivery',
        entryPdf: 'contest_entryPdf',
        entryFormUrl: 'contest_entryFormUrl',
        // --- KAF7 対応で追加 (募集要項の文面を管理画面から編集できるように) ---
        // organizer はほぼ変わらないため CMS 化せず site.json で管理する。
        // 展示場所は既存の venue (contest_venue) 1 つを 2 箇所で表示する (二重管理による食い違いを避ける)
        editionName: 'contest_editionName',
        venue: 'contest_venue',
        entryFee: 'contest_entryFee',
        entryStart: 'contest_entryStart',
        exhibitIntro: 'contest_exhibIntro',
        intro: 'contest_intro',
        entryPeriodNotes: 'contest_periodNotes',
        entryFeeNotes: 'contest_feeNotes',
        eligibility: 'contest_eligibility',
        judging: 'contest_judging',
        awards: 'contest_awards',
        entryNotes: 'contest_entryNotes',
        docNotes: 'contest_docNotes',
        docNotesOnline: 'contest_docNotesOnl',
        rules: 'contest_rules',
        mailingAddr: 'contest_mailingAddr',
        bankInfo: 'contest_bankInfo',
        // 「{大会}コンテスト受賞作品」メニュー (訴求枠) の表示 (真偽値)。
        // コンテストを開催した大会の期間中だけオンにする。オフの間はその大会の受賞作品もアーカイブ側に載る
        winnersMenu: 'contest_winnersMenu',
    },
    siteText: {
        intro: 'site_introText',
        mainEvent: 'site_mainEvent',
        // 「KAFとは」ロゴ下の文章 (1 行 1 段落。差込み記法可)
        about: 'site_aboutText',
    },
    mmg: {
        contents: 'event_contents',
    },
    marche: {
        displayName: 'marche_name',
        dateRange: 'marche_dateRange',
        time: 'marche_time',
        venue: 'marche_venue',
    },
    images: {
        flyerFront: 'images_flyerFront',
        flyerBack: 'images_flyerBack',
        flyerFull: 'images_flyerFull',
        mainVisual: 'images_mainVisual',
        supportList: 'images_supportList',
        webBanner: 'images_webBanner',
        entryThumbnail: 'images_entryThumb',
        contestBanner: 'images_contestBanner',
        supportPoster: 'images_supportPoster',
    },
    gallery: {
        latestYear: 'gallery_latestYear',
        latestPage: 'gallery_latestPage',
        latestLabel: 'gallery_latestLabel',
    },
    contact: {
        email: 'contact_email',
        entryEmail: 'contact_entryEmail',
    },
    organization: {
        host: 'organization_host',
        coHost: 'organization_coHost',
        support: 'organization_support',
    },
    support: {
        // 協賛者の一覧 (1 行 1 件、上から掲載順)。協賛・応援ページに出る
        sponsors: 'support_sponsors',
    },
    social: {
        youtube: 'social_youtube',
        instagram: 'social_instagram',
    },
    // リンク先 (任意)。空ならリンクなし
    links: {
        // トップのメインビジュアルをクリックしたときのリンク先 (サイト内のページ名 or https:// の URL)
        mainVisual: 'link_mainVisual',
    },
    // 表示のオン/オフ (真偽値)。CMS 未作成・未入力なら site.json の既定 (表示) を使う
    visibility: {
        // 「イベント開催情報」ページ (kaf_mmg.html)。オフにするとメニュー項目・トップのボタンを隠し、
        // URL への直接アクセスはトップへ 302 (postbuild-redirects)。詳細がまとまるまでの一時非公開用
        eventInfoPage: 'event_infoPageShow',
        // トップページのメインビジュアル (上から 2 番目の画像)。次の大会のバナーができるまで、
        // 募集フライヤーと同じ内容の画像が連なって見えるのを避けるための一時非表示用
        mainVisual: 'main_visualShow',
    },
};

// メディア系フィールド (値が { url } オブジェクトで返るもの)
const MEDIA_SECTIONS = new Set(['images']);
// 応募用紙 PDF: CMS にはサイト内のパス (例 /files/KAF7entry.pdf) を入れる。
// PDF 本体はリポジトリ public/files/ に置く (microCMS のファイルアップロードは有料のため)。
// 外部 URL (Google ドライブ等) は権限変更・仕様変更・配信制限でリンク切れになりうるので受け付けない
const FILE_FIELDS = new Set(['contest_entryPdf']);

// テキストエリア (複数行) を「1 行 = 1 項目」の配列として扱うフィールド。
// 管理画面では箇条書きを 1 行ずつ書くだけでよく、空行は無視される
export const LIST_FIELDS = new Set([
    'contest_intro', 'contest_periodNotes', 'contest_feeNotes', 'contest_eligibility',
    'contest_judging', 'contest_awards', 'contest_entryNotes', 'contest_docNotes',
    'contest_docNotesOnl', 'contest_mailingAddr', 'contest_bankInfo', 'event_contents', 'site_aboutText',
    'support_sponsors',
]);

// 出展規約: テキストエリアの「◆」で始まる行を見出し、それ以外を条文として
// [{ heading, items[] }] に組み立てる (site.json の rules と同じ形)
export const RULES_FIELDS = new Set(['contest_rules']);

const isBlank = (v) => v == null || String(v).trim() === '';
export const splitLines = (v) => String(v).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

export function parseRules(v) {
    const sections = [];
    for (const line of splitLines(v)) {
        if (line.startsWith('◆')) {
            sections.push({ heading: line, items: [] });
        } else if (sections.length) {
            sections[sections.length - 1].items.push(line);
        } else {
            // 先頭が見出しでない = 想定外の書き方。ローカル値へ戻す (呼び出し側で undefined 扱い)
            console.warn('[content] contest_rules: 先頭行が「◆」で始まっていないためローカル値を使います');
            return undefined;
        }
    }
    return sections.length ? sections : undefined;
}

// 配列/規約を管理画面のテキストエリア表記へ戻す (投入スクリプトが使う)
export function toTextArea(cmsId, value) {
    if (RULES_FIELDS.has(cmsId)) {
        return value.map((s) => [s.heading, ...s.items].join('\n')).join('\n\n');
    }
    if (LIST_FIELDS.has(cmsId)) return value.join('\n');
    return value;
}

const env = () => ({
    domain: import.meta.env?.MICROCMS_SERVICE_DOMAIN ?? process.env.MICROCMS_SERVICE_DOMAIN,
    apiKey: import.meta.env?.MICROCMS_API_KEY ?? process.env.MICROCMS_API_KEY,
});

async function fetchCms(domain, apiKey, endpoint, query = '') {
    const url = `https://${domain}.microcms.io/api/v1/${endpoint}${query}`;
    const res = await fetch(url, { headers: { 'X-MICROCMS-API-KEY': apiKey } });
    if (!res.ok) {
        throw new Error(`microCMS ${endpoint}: HTTP ${res.status}`);
    }
    return res.json();
}

// 一時的な失敗 (通信エラー・429・5xx) は 3 回まで取り直す。それ以外の 4xx はすぐ諦める
async function fetchCmsRetry(domain, apiKey, endpoint, query = '') {
    for (let attempt = 1; ; attempt++) {
        try {
            return await fetchCms(domain, apiKey, endpoint, query);
        } catch (e) {
            if (attempt >= 3 || /HTTP 4(?!29)/.test(e.message)) throw e;
            await new Promise((r) => setTimeout(r, attempt * 1000));
        }
    }
}

// ビルド前ミラー (scripts/sync-cms-assets.mjs) の対応表を読む
function loadAssetManifest() {
    try {
        return JSON.parse(fs.readFileSync(fromRoot('src/data/cms-assets.json'), 'utf8'));
    } catch {
        return {}; // 未生成なら空 (CMS URL をそのまま使う)
    }
}

// select フィールドは配列で返る (multipleSelect=false でも)
const unwrapSelect = (v) => (Array.isArray(v) ? v[0] : v);

// メディア / ファイルの値をローカルパス or CMS URL に解決
// マニフェストは「CMS の URL → ローカルパス」の対応表 (配列メディアにも対応できる形)
// サイト内 PDF パスの検証。不正ならローカルの現行値に戻す (リンク切れを出さない)
export function resolveSitePdf(value, fallback) {
    const raw = value && typeof value === 'object' ? value.url : value;
    if (raw == null || String(raw).trim() === '') return fallback;
    const p = String(raw).trim();
    if (/^[a-z]+:\/\//i.test(p) || p.startsWith('//')) {
        console.warn(`[content] 応募用紙 PDF に外部 URL は使えません (${p})。サイト内のパス (/files/…) を入れてください。前回の PDF を出します`);
        return fallback;
    }
    const path = p.startsWith('/') ? p : `/${p}`;
    if (path.includes('..') || !/\.pdf$/i.test(path)) {
        console.warn(`[content] 応募用紙 PDF のパスが不正です (${p})。前回の PDF を出します`);
        return fallback;
    }
    if (!fs.existsSync(fromRoot(`public${path}`))) {
        console.warn(`[content] 応募用紙 PDF が見つかりません (public${path})。GitHub の public/files/ にアップロード済みか、パスの綴りを確認してください。前回の PDF を出します`);
        return fallback;
    }
    return path;
}

function resolveMedia(value, manifest, fallback) {
    const url = value && typeof value === 'object' ? value.url : value;
    if (!url) return fallback; // CMS 側が未入力ならローカルの現行値を使う
    return manifest[url] ?? url;
}

// 文中の差込み記法 {contest.entryDeadlineShort} を実際の値へ置換する。
//
// 「※受付期間◯◯までに…」のように、CMS で管理する値が文章の途中に現れる箇所で使う。
// 日付を文章に直接書いてしまうと CMS で締切を変更しても追従しないため、
// site.json 側は必ず差込み記法で書くこと。
// 未定義のパスはそのまま残し、ビルドログに警告を出す (記述ミスの検知用)。
export function fillFields(str, data) {
    return String(str).replace(/\{([a-zA-Z0-9_.]+)\}/g, (whole, path) => {
        const value = path.split('.').reduce((o, k) => (o == null ? o : o[k]), data);
        if (value == null) {
            console.warn(`[content] 差込み ${whole} に対応する値がありません (そのまま出力します)`);
            return whole;
        }
        return String(value);
    });
}

// site-settings (フラット) → site.json と同じ入れ子構造へ復元
export function mapSiteSettings(cms, fallback, manifest = {}) {
    const out = {};
    for (const [section, fields] of Object.entries(FIELD_MAP)) {
        out[section] = {};
        for (const [key, cmsId] of Object.entries(fields)) {
            const fb = fallback[section]?.[key];
            let v = cms[cmsId];
            if (FILE_FIELDS.has(cmsId)) {
                v = resolveSitePdf(v, fb);
            } else if (MEDIA_SECTIONS.has(section)) {
                v = resolveMedia(v, manifest, fb);
            } else if (cmsId === 'contest_status') {
                v = unwrapSelect(v);
            } else if (LIST_FIELDS.has(cmsId)) {
                v = isBlank(v) ? undefined : splitLines(v);
            } else if (RULES_FIELDS.has(cmsId)) {
                v = isBlank(v) ? undefined : parseRules(v);
            } else if (typeof v === 'string' && isBlank(v)) {
                // 一度入力して消した場合などに空文字が返ることがある。
                // 「空ならローカル値」を全フィールドで統一する (空見出しの表示を防ぐ)
                v = undefined;
            }
            out[section][key] = v ?? fb; // CMS 未入力はローカル値で補完
        }
    }
    // FIELD_MAP に無いセクション・キーは site.json の値をそのまま通す
    // (news は CMS の別 API で置き換えるため対象外。
    //  contests のような JSON 専用の配列セクションはそのまま通す)
    for (const [section, obj] of Object.entries(fallback)) {
        if (section === 'news') continue;
        if (typeof obj !== 'object' || obj === null) continue;
        if (Array.isArray(obj)) { out[section] ??= obj; continue; }
        out[section] ??= {};
        for (const [key, value] of Object.entries(obj)) {
            if (!(key in out[section])) out[section][key] = value;
        }
    }
    return out;
}

// 「主催」の値から実行委員会名だけを取り出す (「・」より前。「・」が無ければそのまま)。
// 「主催」には「…実行委員会・門真市・NPO法人トイボックス」のように共同の主催者を「・」で繋げて書く運用のため、
// 著作権表記 (Footer) や協賛ページの問い合わせ先など、実行委員会名だけを使う場所でこれを通す
// (CMS フィールドは増やさない方針)
export function committeeNameOf(host) {
    const s = String(host ?? '').trim();
    const i = s.indexOf('・');
    return i > 0 ? s.slice(0, i).trim() : s;
}

// news 一覧 → site.json の news 配列と同形へ
export function mapNews(contents) {
    return contents.map((item) => ({
        date: item.date,
        category: unwrapSelect(item.category),
        text: item.text,
        link: item.link || null,
    }));
}

// ===== イベント情報 (microCMS event-info・オブジェクト形式) =====

// Instagram 欄 (「@id」「id」「プロフィールの URL」のどれでも可) → 「@id」。読み取れなければ null
export function instagramOf(v) {
    const s = String(v ?? '').trim();
    if (!s) return null;
    const m = s.match(/^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/|[@＠])?([A-Za-z0-9._]+)\/?(?:\?.*)?$/);
    if (!m) console.warn(`[content] event-info: Instagram の書き方が読み取れないためリンクを出しません (${s})`);
    return m ? `@${m[1]}` : null;
}

// event-info の生データ → site.json の mmg と同じ形 (intro / exhibition / specials)。
// CMS に入力した内容だけを出し、空欄は site.json で補わない。
// (前の大会の会場や日程が、新しい大会名のページに残って出るのを防ぐため)
export function mapEventInfo(cms) {
    const text = (v) => String(v ?? '').trim();
    const lines = (v) => (isBlank(v) ? [] : splitLines(v));
    const rows = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
    const exhibition = rows(cms?.sections).map((r) => ({
        label: text(r.label), venue: text(r.place), period: text(r.period), note: text(r.note), stores: [],
    })).filter((r) => r.label || r.venue || r.period);
    for (const v of rows(cms?.venues)) {
        const name = text(v.name);
        if (!name) continue;
        const label = text(v.section);
        // 区分名が空なら先頭の区分へ。一致する区分が無ければ、その名前の行を足して必ず表示する
        let row = label ? exhibition.find((r) => r.label === label) : exhibition[0];
        if (!row) {
            if (label) console.warn(`[content] event-info: 会場「${name}」の区分名「${label}」が展示区分にありません。別の行として表示します`);
            exhibition.push(row = { label, venue: '', period: '', note: '', stores: [] });
        }
        row.stores.push({
            name, address: text(v.address), lines: lines(v.hours), works: lines(v.works), instagram: instagramOf(v.instagram),
        });
    }
    const specials = rows(cms?.specials).map((e) => ({
        title: text(e.title), venue: text(e.place), schedule: lines(e.schedule), note: text(e.note),
    })).filter((e) => e.title || e.venue || e.schedule.length);
    return { intro: lines(cms?.intro), exhibition, specials };
}

// 取得できないとき (API 未作成・未公開・障害) は空 = 欄を出さない
async function fetchEventInfo(domain, apiKey) {
    try {
        const info = mapEventInfo(await fetchCmsRetry(domain, apiKey, 'event-info'));
        const stores = info.exhibition.reduce((n, r) => n + r.stores.length, 0);
        console.log(`[content] event-info を取得しました (展示区分 ${info.exhibition.length} / 会場 ${stores} / 特別イベント ${info.specials.length} 件)`);
        return info;
    } catch (e) {
        console.warn(`[content] event-info を取得できないため、紹介文・展示期間・特別イベントは表示しません: ${e.message}`);
        return mapEventInfo({});
    }
}

let cache = null;

export async function getSiteData() {
    if (cache) return cache;
    const { domain, apiKey } = env();

    if (!domain || !apiKey) {
        cache = localData;
        return cache;
    }

    // 失敗しても例外にならない (空になる) ので、ほかの取得の成否に関係なく使える
    const eventInfoPromise = fetchEventInfo(domain, apiKey);
    try {
        const manifest = loadAssetManifest();
        const [settings, news] = await Promise.all([
            fetchCmsRetry(domain, apiKey, 'site-settings'),
            fetchCmsRetry(domain, apiKey, 'news', '?limit=100&orders=-publishedAt'),
        ]);
        const mapped = mapSiteSettings(settings, localData, manifest);
        cache = {
            ...mapped,
            mmg: { ...mapped.mmg, ...await eventInfoPromise },
            news: news.contents?.length ? mapNews(news.contents) : localData.news,
        };
        console.log(`[content] microCMS から取得しました (news ${news.contents?.length ?? 0} 件 / 協賛 ${cache.support.sponsors.length} 件)`);
    } catch (e) {
        // 取得失敗でビルドを止めない (ローカルデータで成立させる)。ログで検知する
        console.warn(`[content] microCMS 取得に失敗したためローカルデータで続行します: ${e.message}`);
        cache = { ...localData, mmg: { ...localData.mmg, ...await eventInfoPromise } };
    }
    return cache;
}

// ===== 過去大会アーカイブ =====

// 生データ → 有効エントリの正規化 (docs/archive-feature-design.md 3-2)
// - year が正の整数でないものは警告して除外
// - gallery (写真) が空のものは「準備中」とみなし除外
//   (翌年大会の先行登録で空ギャラリーが最新枠を奪う事故の防止)
// - 大会の識別キー (slug) は大会番号 (「kaf5」)。同じ開催年に 2 大会ある
//   (KAF5=2026年3月 / KAF6=2026年9月) ため、開催年はキーにできない。
//   大会番号は大会名「KADOMA ART FES N」から導出し、導出できなければ開催年で代替する
// - slug 重複は警告し、公開が新しい方 (publishedAt 降順で先勝ち) を採用
// - 開催年 降順 → 大会番号 降順 に整列して返す (同年なら番号の大きい方が新しい)
//
// 大会名から大会番号 (半角数字の文字列。先頭ゼロは除く) を取り出す。想定外の表記なら null。
// 番号の後ろに語が続いてもよい (「KADOMA ART FES 7 CONTEST」= KAF7。
// KAF7 はコンテスト展示そのものが本体なので同じ大会として扱う)
const editionDigitsOf = (title) => {
    const m = String(title ?? '').match(/KADOMA\s*ART\s*FES\s*(\d+)/i);
    return m ? (m[1].replace(/^0+/, '') || '0') : null;
};

// 大会番号 (数値)。並び順の判定に使う。想定外の表記なら null
export const editionNumberOf = (title) => {
    const d = editionDigitsOf(title);
    return d == null ? null : Number(d);
};

// 表示用の短縮名 (「KAF5」など)。メニューと詳細ページの見出しに使う。
// 大会名が想定の形式でなければ開催年を使う (表示が空にならないように)。
// 数字は文字列のまま連結する (Number 経由だと極端な桁数で指数表記になり slug が壊れる)
export const shortNameOf = (title, year) => {
    const d = editionDigitsOf(title);
    return d != null ? `KAF${d}` : String(year);
};

// URL 用の識別子 (/archive/{slug}.html)。「kaf5」、導出できなければ「2026」
export const slugOf = (title, year) => shortNameOf(title, year).toLowerCase();

export function mapArchives(contents, manifest = {}) {
    const seen = new Map();
    // publishedAt 降順で処理し、重複 slug は最初 (=公開が新しい方) を採用
    const byNewest = [...contents].sort((a, b) =>
        String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')));
    for (const item of byNewest) {
        const year = item.year;
        if (!Number.isInteger(year) || year <= 0) {
            console.warn(`[content] editions-archive: year が正の整数ではないため除外します (year=${year}, title=${item.title})`);
            continue;
        }
        const gallery = Array.isArray(item.gallery) ? item.gallery : [];
        if (gallery.length === 0) {
            console.warn(`[content] editions-archive: 写真が未登録のため準備中として除外します (year=${year}, title=${item.title})`);
            continue;
        }
        const edition = editionNumberOf(item.title);
        if (edition == null) {
            console.warn(`[content] editions-archive: 大会名から大会番号を導出できないため開催年をキーにします (year=${year}, title=${item.title})`);
        }
        const slug = slugOf(item.title, year);
        if (seen.has(slug)) {
            // 同じ大会番号が 2 件 = 大会名の番号の打ち間違い (前回の登録を複製して番号を
            // 直し忘れる等) の可能性が高い。どちらが残りどちらが消えたかをログで特定できるようにする
            const kept = seen.get(slug);
            console.warn(`[content] editions-archive: ${slug} が重複しています。公開が新しい方を採用します`
                + ` (採用: year=${kept.year} title=${kept.title} publishedAt=${kept.publishedAt}`
                + ` / 除外: year=${year} title=${item.title} publishedAt=${item.publishedAt ?? ''})`
                + (kept.year !== year ? ' ⚠️ 開催年が違うのに同じ大会番号です。大会名の番号を確認してください' : ''));
            continue;
        }
        seen.set(slug, {
            slug,
            year,
            edition,
            title: item.title ?? '',
            shortName: shortNameOf(item.title, year),
            dateRange: item.dateRange ?? '',
            description: item.description ?? '',
            heroImage: resolveMedia(item.heroImage, manifest, null),
            gallery: gallery.map((g) => resolveMedia(g, manifest, null)).filter(Boolean),
            publishedAt: item.publishedAt ?? '',
        });
    }
    // 開催年が第一キー (番号を導出できない大会も年で並べられるように)。同年なら番号の大きい方が新しい
    const sorted = [...seen.values()].sort((a, b) => (b.year - a.year) || ((b.edition ?? 0) - (a.edition ?? 0)));
    // 年の順と番号の順が食い違う (番号が大きいのに年が古い) データは入力ミスの可能性が高いので警告する。
    // 最新枠は年で決まるため、黙って「番号の小さい方が最新」になるのを防ぐ
    const numbered = sorted.filter((a) => a.edition != null);
    for (let i = 1; i < numbered.length; i++) {
        if (numbered[i].edition > numbered[i - 1].edition) {
            console.warn(`[content] editions-archive: 大会番号と開催年の順序が食い違っています`
                + ` (${numbered[i].slug} year=${numbered[i].year} が ${numbered[i - 1].slug} year=${numbered[i - 1].year} より古い扱い)。開催年を確認してください`);
        }
    }
    return sorted;
}

const loadLocalArchives = () => {
    try {
        return JSON.parse(fs.readFileSync(fromRoot('src/data/archives.json'), 'utf8'));
    } catch {
        return [];
    }
};

let archivesCache = null;

// アーカイブ全件 (year 降順・正規化済み)。
// 優先順: ARCHIVES_FIXTURE (テスト用) > microCMS > archives.json スナップショット
export async function getArchives() {
    if (archivesCache) return archivesCache;

    const fixture = process.env.ARCHIVES_FIXTURE;
    if (fixture) {
        console.log(`[content] ARCHIVES_FIXTURE からアーカイブを読み込みます: ${fixture}`);
        archivesCache = mapArchives(JSON.parse(fs.readFileSync(fixture, 'utf8')), loadAssetManifest());
        return archivesCache;
    }

    const { domain, apiKey } = env();
    if (!domain || !apiKey) {
        archivesCache = mapArchives(loadLocalArchives());
        return archivesCache;
    }
    try {
        const res = await fetchCms(domain, apiKey, 'editions-archive', '?limit=100');
        archivesCache = mapArchives(res.contents ?? [], loadAssetManifest());
        console.log(`[content] editions-archive を取得しました (有効 ${archivesCache.length} 件)`);
    } catch (e) {
        // 取得失敗を「アーカイブ 0 件」と混同しない: スナップショットへフォールバック
        console.warn(`[content] editions-archive の取得に失敗したためスナップショット (archives.json) で続行します: ${e.message}`);
        archivesCache = mapArchives(loadLocalArchives());
    }
    return archivesCache;
}

// 最新大会 (メニューの訴求枠) と過去大会 (アーカイブ一覧) への分割
export async function getArchiveSplit() {
    const archives = await getArchives();
    return {
        archives,
        latest: archives[0] ?? null,
        past: archives.slice(1),
    };
}

// ===== コンテスト受賞作品 (microCMS contests) =====

// 複数行テキスト → 段落の配列。行頭の全角スペース (字下げ) は残し、空行は捨てる
const paragraphsOf = (v) => String(v ?? '').split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
const textOf = (v) => String(v ?? '').trim();
// 審査員の苗字と名前の間は半角スペースに揃える (委員会の表記ルール)
const personNameOf = (v) => textOf(v).replace(/[\s\u3000]+/g, ' ');

// contests API の生データ → 受賞作品ページ 1 件ずつの正規化済みデータ (公開が新しい順に先勝ち)。
// 年が不正・受賞作品が 0 件のものは「準備中」とみなして除外する (除外した大会は静的ページがあればそれを出す)
export function mapContests(contents, manifest = {}) {
    const seen = new Map();
    const byNewest = [...contents].sort((a, b) =>
        String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')));
    for (const item of byNewest) {
        const { year } = item;
        if (!Number.isInteger(year) || year <= 0) {
            console.warn(`[content] contests: 開催年が正の整数ではないため除外します (year=${year}, title=${item.title})`);
            continue;
        }
        const awards = (Array.isArray(item.awards) ? item.awards : []).filter(Boolean).map((a) => ({
            // 「」はページ側で付けるので、入力されていても二重にしない
            awardName: textOf(a.awardName).replace(/^「([^「」]*)」$/, '$1'),
            artist: textOf(a.artist),
            workTitle: textOf(a.workTitle),
            images: (Array.isArray(a.images) ? a.images : []).map((i) => resolveMedia(i, manifest, null)).filter(Boolean),
            comment: paragraphsOf(a.comment),
        })).filter((a) => a.awardName || a.artist || a.workTitle || a.images.length);
        if (awards.length === 0) {
            console.warn(`[content] contests: 受賞作品が未登録のため準備中として除外します (year=${year}, title=${item.title})`);
            continue;
        }
        if (editionNumberOf(item.title) == null) {
            console.warn(`[content] contests: 大会名から大会番号を導出できないため開催年をキーにします (year=${year}, title=${item.title})`);
        }
        const slug = slugOf(item.title, year);
        if (seen.has(slug)) {
            console.warn(`[content] contests: ${slug} が重複しています。公開が新しい方を採用します (除外: year=${year}, title=${item.title})`);
            continue;
        }
        const shortName = shortNameOf(item.title, year);
        seen.set(slug, {
            slug, year,
            title: textOf(item.title),
            shortName,
            contestTitle: textOf(item.contestTitle) || `KADOMA ART FES CONTEST ${shortName} 受賞作品`,
            page: `/contest/${slug}.html`,
            thumb: resolveMedia(item.thumb, manifest, null) ?? awards.find((a) => a.images.length)?.images[0] ?? null,
            awards,
            judges: (Array.isArray(item.judges) ? item.judges : []).filter(Boolean).map((j) => ({
                role: textOf(j.role),
                name: personNameOf(j.name),
                kana: personNameOf(j.kana),
                photo: resolveMedia(j.photo, manifest, null),
                profile: paragraphsOf(j.profile),
                message: paragraphsOf(j.message),
            })).filter((j) => j.name),
        });
    }
    return [...seen.values()];
}

// site.json の台帳のうち、静的ページのファイルが実在する行だけを返す (ビルド失敗と 404 リンクの防止)
export function staticContestsOf(ledger = []) {
    return ledger.map((c) => ({ ...c, slug: String(c?.slug ?? '').toLowerCase() })).filter((c) => {
        const ok = /^[a-z0-9-]+$/.test(c.slug) && fs.existsSync(fromRoot(`src/contest-static/${c.slug}.astro`));
        if (!ok) console.warn(`[content] contests 台帳: 静的ページ src/contest-static/${c.slug}.astro が無い行を無視します`);
        return ok;
    });
}

// CMS の大会を優先し、CMS に無い大会は site.json の台帳 (静的ページ) を使う
export function mergeContests(cmsContests, ledger = []) {
    const inCms = new Set(cmsContests.map((c) => c.slug));
    return [...cmsContests, ...ledger.filter((c) => !inCms.has(String(c?.slug ?? '').toLowerCase()))];
}

let contestsCache = null;

// CMS の受賞作品 (正規化済み)。CONTESTS_FIXTURE はテスト用。
// CMS にしか無い大会 (KAF7 以降) は取得に失敗するとページが出せないため、数回取り直す
export async function getCmsContests() {
    if (contestsCache) return contestsCache;
    const fixture = process.env.CONTESTS_FIXTURE;
    if (fixture) {
        contestsCache = mapContests(JSON.parse(fs.readFileSync(fixture, 'utf8')), loadAssetManifest());
        return contestsCache;
    }
    const { domain, apiKey } = env();
    if (!domain || !apiKey) return (contestsCache = []);
    try {
        const res = await fetchCmsRetry(domain, apiKey, 'contests', '?limit=100');
        contestsCache = mapContests(res.contents ?? [], loadAssetManifest());
        console.log(`[content] contests を取得しました (有効 ${contestsCache.length} 件)`);
    } catch (e) {
        console.warn(`[content] contests の取得に失敗したため静的ページだけで続行します: ${e.message}`);
        contestsCache = [];
    }
    return contestsCache;
}

// ===== 大会別アーカイブ索引 (イベント風景 + コンテスト受賞作品) =====
//
// アーカイブ一覧は「大会 (年号) が親、その中にコンテスト受賞作品 / イベント風景」の形。
// 2 つの情報源を大会番号 (slug: "kaf5") で突き合わせて 1 つの索引にする。
//   - イベント風景: microCMS editions-archive (写真あり = 有効。上の mapArchives と同じ)
//   - コンテスト受賞作品: microCMS contests (優先) + site.json の contests 台帳 (静的ページ)。/contest/{slug}.html
// 片方にしかない大会も索引に載る (2024 は受賞作品のみ、KAF6 は写真のみ、など)。
// 年・大会名は CMS の値を優先し、無ければ台帳の値を使う。
// 「最新」はメニューの訴求枠 = CMS の最新大会 (写真あり) で、一覧には載せない (重複を避ける)。
export function mergeEditions(archives, contests = []) {
    const map = new Map();
    for (const a of archives) {
        map.set(a.slug, { slug: a.slug, year: a.year, edition: a.edition, title: a.title, shortName: a.shortName, event: a, contest: null });
    }
    const seenContest = new Set();
    for (const c of contests) {
        // 台帳の行は mapArchives と同じ水準で検査する (不正な行は警告して除外)
        if (!c?.slug || !c.page) {
            console.warn(`[content] contests: slug または page が無い行を無視します (${JSON.stringify(c)})`);
            continue;
        }
        const slug = String(c.slug).toLowerCase();   // CMS 側の slug (小文字) と確実に結合する
        const year = Number(c.year);
        if (!Number.isInteger(year) || year <= 0) {
            console.warn(`[content] contests: year が正の整数ではないため無視します (slug=${slug}, year=${c.year})`);
            continue;
        }
        if (seenContest.has(slug)) {
            console.warn(`[content] contests: slug=${slug} が重複しています。先に書かれた行を採用します`);
            continue;
        }
        seenContest.add(slug);
        const cur = map.get(slug);
        if (cur) {
            cur.contest = { ...c, slug };
        } else {
            map.set(slug, {
                slug, year, edition: editionNumberOf(c.title),
                title: c.title ?? slug, shortName: shortNameOf(c.title, year), event: null, contest: { ...c, slug },
            });
        }
    }
    return [...map.values()].sort((a, b) => (b.year - a.year) || ((b.edition ?? 0) - (a.edition ?? 0)));
}

// 訴求枠とアーカイブ一覧の振り分け (純粋関数。テスト対象)
//   - イベント風景の訴求枠 (latest): 写真がある最新大会。メニュー「KAF◯イベント風景Photoギャラリー」
//   - コンテスト受賞作品の訴求枠 (featuredContest): CMS の contest_winnersMenu がオンで、
//     現在大会 (edition_name から導出) の受賞作品ページが台帳にあるとき。メニュー「KAF◯コンテスト受賞作品」。
//     コンテストが無い大会 (KAF6) ではオフにしておく → 前回 (KAF5) の受賞作品はアーカイブ側に載る
//   - 一覧 (past): 訴求枠に出ているタイルを除いたもの。タイルが残らない大会は載せない (重複させない)
export function splitArchiveIndex(editions, latest, site = {}) {
    const currentSlug = site.edition?.displayName ? slugOf(site.edition.displayName, site.edition.eventYear) : null;
    let featuredContest = null;
    if (site.contest?.winnersMenu) {
        const cur = editions.find((e) => e.slug === currentSlug);
        if (cur?.contest) featuredContest = cur;
        else console.warn(`[content] contest_winnersMenu がオンですが、現在大会 (${currentSlug}) の受賞作品が CMS にも contests 台帳にもありません。メニューには出しません`);
    }
    const past = editions
        .map((e) => ({
            ...e,
            contest: e.slug === featuredContest?.slug ? null : e.contest,
            event: e.slug === latest?.slug ? null : e.event,
        }))
        .filter((e) => e.contest || e.event);
    return { latest, featuredContest, past };
}

export async function getArchiveIndex() {
    const [archives, site, cmsContests] = await Promise.all([getArchives(), getSiteData(), getCmsContests()]);
    const editions = mergeEditions(archives, mergeContests(cmsContests, staticContestsOf(site.contests)));
    const latest = archives[0] ?? null;
    return {
        editions,
        ...splitArchiveIndex(editions, latest, site),
        bySlug: Object.fromEntries(editions.map((e) => [e.slug, e])),
    };
}
