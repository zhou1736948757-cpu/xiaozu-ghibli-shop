import * as THREE from '../vendor/three/three.module.min.js';
import { createMaterialKit } from './materials.js';
import { SHOP_CONFIG } from './shop-data.js';
import { buildIslandAndShell } from './build-island.js';
import { buildInterior } from './build-interior.js';
import {
  createGhibliSkyDome,
  createCloudSea,
  attachZoneEdgeGlow,
  createSunbeamsAndMotes,
} from './scene-fx.js';

function invokeBuilder(fn, threeNS, matKit) {
  const sig = Function.prototype.toString.call(fn);
  const paramMatch = sig.match(/^[^(]*\(\s*([^)]*)\)/);
  const firstParam = (paramMatch?.[1] || '').split(',')[0].trim();
  if (firstParam.startsWith('{')) {
    return fn({ THREE: threeNS, mats: matKit, kit: matKit, materialKit: matKit, SHOP_CONFIG });
  }
  if (/^(kit|mat)/i.test(firstParam)) {
    return fn(matKit, threeNS);
  }
  return fn(threeNS, matKit);
}

function runAnimators(animators, elapsed, delta) {
  if (!animators) return;
  if (typeof animators === 'function') {
    animators(elapsed, delta);
    return;
  }
  if (Array.isArray(animators)) {
    for (const item of animators) {
      if (typeof item === 'function') item(elapsed, delta);
      else if (item && typeof item.update === 'function') item.update(elapsed, delta);
    }
  } else if (typeof animators.update === 'function') {
    animators.update(elapsed, delta);
  }
}

const STORAGE_KEY = 'xiaozu_unlocked_v5';
function loadUnlockedSet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}
function saveUnlockedSet(setObj) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(setObj)));
  } catch {
    // ignore
  }
}

// --- Application State ---
// Note: `materialsView` starts at 'shelf' (wooden bookshelf catalog overview) and enters 'detail' when clicking any book!
const state = {
  lang: 'zh',
  sceneMode: 'home',
  materialsView: 'shelf', // 'shelf' | 'detail'
  shelfFilter: 'all', // 'all' | 'free' | 'code' | 'paid'
  shelfQuery: '',
  activeMaterialId: 'how-to-live-better',
  domesticTrayOpen: false,
  sampleIndex: 0,
  faqPage: 0,
  selectedTipId: null,
  hoveredZone: null,
  unlockedIds: loadUnlockedSet(),
};

const BOOK_SPINE_COLORS = {
  'how-to-live-better': '#7E9672',
  'free-toolkit': '#C47B52',
  'rag-handbook': '#58728C',
  'apa7-pack': '#8E7B62',
};

const SCENE_COPY = {
  zh: {
    brandSub: '浮岛书屋与造物工坊',
    poeticTitle: '少而精的东西，放在云上的小屋里。',
    poeticMeta: '774 条实证 · 1 款开源软件 · 一杯午后茶',
    diveCue: '向下 · 潜入云海',
    ascendCue: '↑ 升回云上书屋',
    lblMaterials: '整理的资料',
    lblSoftware: '我做的软件',
    lblFollow: '关注小祖',
    lblTip: '午后茶歇',
    backHome: '返回全景 ×',
    backShelf: '← 放回货架',
    kickerShelf: '01 整理的资料 · 货架陈列',
    kickerDetail: '01 整理的资料 · 书架',
    kickerSoftware: '02 我做的软件 · 书桌',
    shelfHeading: '云上书屋 · 藏品货架',
    shelfSearchPlaceholder: '检索藏品...',
    shelfFilters: [
      { id: 'all', label: '全部' },
      { id: 'free', label: '免费' },
      { id: 'code', label: '暗号' },
      { id: 'paid', label: '手账' },
    ],
    detailTabs: {
      'how-to-live-better': '资料',
      'free-toolkit': '方法',
      'rag-handbook': '工具',
      'apa7-pack': '母版',
    },
    enterBook: '取下翻阅 →',
    rightChecklistHead: '要点速览',
    prevSample: '‹ 上一页',
    nextSample: '下一页 ›',
    ticketDomestic: '国内通道 · 直链',
    ticketGlobal: '海外通道 · GitHub',
    waxPlaceholder: '输入暗号「木漏日」解锁效率手册',
    waxUnlockedMsg: '火漆已启封 · 常备册已开放免费下载',
    waxWrong: '暗号未对上，试试雲上局明信片上的「木漏日」',
    micaSub: '一款专注于个性化 AI 角色创建与长期对话的本地桌面应用：延续清爽网页手感，内置 25+ 免费模型池零元畅聊。',
    micaFeats: [
      {
        title: '本地优先记忆库',
        desc: '导入旧长窗对话与设定生成本机 Raw RAG，永无 7 天锁窗，隐私可控且长聊不易遗忘。',
      },
      {
        title: '24题深度性格工坊',
        desc: '通过 24 道结构化情境问题与 MBTI，生成细腻、稳定、可编辑的角色人格。',
      },
      {
        title: '短音频声音克隆',
        desc: '仅需数秒干净音频，即可生成自然、温暖、贴合角色的专属声音。',
      },
    ],
    btnWin: 'Windows 安装包',
    btnMirror: '国内高速镜像',
    btnGithub: 'GitHub 源码',
    postcardTitle: '关注 @callme小祖',
    postcardCodeLine: '回复暗号「木漏日」免费解锁',
    copiedCode: '已复制暗号「木漏日」，可在书架直接启封',
    teaTitle: '午后茶歇 · 请小祖喝杯茶',
    teaThanks: '谢谢你的暖心茶点，小祖收到啦',
    faqTitle: '常见问题',
    faqNext: '换一组 ↻',
  },
  en: {
    brandSub: 'Floating Island Study & Indie Workshop',
    poeticTitle: 'A few carefully crafted things, kept in a house above the clouds.',
    poeticMeta: '774 Cited Entries · 1 Open Source App · Afternoon Tea',
    diveCue: 'Scroll · Dive Into the Cloud Sea',
    ascendCue: '↑ Ascend to the Island Study',
    lblMaterials: 'Curated Notes',
    lblSoftware: 'My Software',
    lblFollow: 'Follow XiaoZu',
    lblTip: 'Afternoon Tea',
    backHome: 'Overview ×',
    backShelf: '← Back to Shelf',
    kickerShelf: '01 Curated Notes · Bookshelf',
    kickerDetail: '01 Curated Notes · Volume',
    kickerSoftware: '02 Indie Software · Study Desk',
    shelfHeading: 'Cloud Study · Curated Shelf',
    shelfSearchPlaceholder: 'Filter volumes by title or topic...',
    shelfFilters: [
      { id: 'all', label: 'All' },
      { id: 'free', label: 'Free' },
      { id: 'code', label: 'Gift' },
      { id: 'paid', label: 'Guides' },
    ],
    detailTabs: {
      'how-to-live-better': 'Guide',
      'free-toolkit': 'Tools',
      'rag-handbook': 'RAG',
      'apa7-pack': 'APA7',
    },
    enterBook: 'Open Volume →',
    rightChecklistHead: 'Key Takeaways',
    prevSample: '‹ Prev',
    nextSample: 'Next ›',
    ticketDomestic: 'China Direct',
    ticketGlobal: 'Global · GitHub',
    waxPlaceholder: 'Enter code 木漏日 to unseal handbook',
    waxUnlockedMsg: 'Wax seal opened · Offline handbook unlocked',
    waxWrong: 'Invalid code · Try 木漏日 from the Cloud Postcard',
    micaSub: 'A local first desktop app for crafting nuanced AI personas and long term memory with 25+ built in free models.',
    micaFeats: [
      {
        title: 'Local First Memory Vault',
        desc: 'Import long chat histories into local Raw RAG with zero 7 day lockouts and full privacy.',
      },
      {
        title: '24 Question Persona Studio',
        desc: 'Build subtle, consistent character voices through 24 situational prompts and MBTI.',
      },
      {
        title: 'Short Audio Voice Cloning',
        desc: 'Synthesize warm character voices from just a few seconds of reference audio.',
      },
    ],
    btnWin: 'Windows Setup',
    btnMirror: 'Bilibili Bundle',
    btnGithub: 'GitHub Source',
    postcardTitle: 'Follow @callme小祖',
    postcardCodeLine: 'Copy gift code "木漏日" to unlock',
    copiedCode: 'Copied code "木漏日" to clipboard',
    teaTitle: 'Afternoon Tea · Support XiaoZu',
    teaThanks: 'Thank you for the warm afternoon tea',
    faqTitle: 'FAQ',
    faqNext: 'More ↻',
  },
  ja: {
    brandSub: '浮島の書斎とものづくり工房',
    poeticTitle: '選び抜いた少しのものだけを、雲の上の小さな家に。',
    poeticMeta: '774項目の実証ガイド · 自作ソフト1本 · 午後のお茶',
    diveCue: '下へ · 雲海へ潜る',
    ascendCue: '↑ 雲上の書斎へ戻る',
    lblMaterials: '整理した資料',
    lblSoftware: '自作ソフト',
    lblFollow: '小祖をフォロー',
    lblTip: '午後のお茶',
    backHome: '全景へ ×',
    backShelf: '← 本棚一覧へ戻る',
    kickerShelf: '01 整理した資料 · 本棚一覧',
    kickerDetail: '01 整理した資料 · 書架',
    kickerSoftware: '02 自作ソフト · 書斎机',
    shelfHeading: '雲上の書棚 · 蔵書一覧',
    shelfSearchPlaceholder: '書名やテーマで絞り込む...',
    shelfFilters: [
      { id: 'all', label: '全冊' },
      { id: 'free', label: '無料' },
      { id: 'code', label: '合言葉' },
      { id: 'paid', label: '手帖' },
    ],
    detailTabs: {
      'how-to-live-better': '指針',
      'free-toolkit': '常備',
      'rag-handbook': '手帖',
      'apa7-pack': '組版',
    },
    enterBook: '手に取って読む →',
    rightChecklistHead: '要点プレビュー',
    prevSample: '‹ 前頁',
    nextSample: '次頁 ›',
    ticketDomestic: '国内ルート · 直リンク',
    ticketGlobal: '海外ルート · GitHub',
    waxPlaceholder: '合言葉「木漏日」を入力して開封',
    waxUnlockedMsg: '封蝋が開かれました · 常備録をダウンロードできます',
    waxWrong: '合言葉が違います。「木漏日」をお試しください',
    micaSub: '個性豊かなAIキャラクター設計と長期対話のためのローカル優先デスクトップアプリ（25種以上の無料モデル内蔵）。',
    micaFeats: [
      {
        title: 'ローカル優先記憶庫',
        desc: '過去の会話ログを取り込み、期限ロックなしで長く記憶を保持します。',
      },
      {
        title: '24問キャラクター工房',
        desc: '24の構造化質問とMBTIで繊細で安定した人格を生成します。',
      },
      {
        title: '短尺音声クローン',
        desc: '数秒の音声から温かみのあるキャラクター専用ボイスを生成します。',
      },
    ],
    btnWin: 'Windows版',
    btnMirror: 'Bilibili版',
    btnGithub: 'GitHub ソース',
    postcardTitle: '@callme小祖 をフォロー',
    postcardCodeLine: '合言葉「木漏日」で無料解禁',
    copiedCode: '合言葉「木漏日」をコピーしました',
    teaTitle: '午後のお茶 · 小祖を応援',
    teaThanks: '温かいお茶の差し入れありがとうございます',
    faqTitle: 'よくある質問',
    faqNext: '次へ ↻',
  },
  ko: {
    brandSub: '부유섬 서재와 인디 공방',
    poeticTitle: '적지만 단단한 것들만 골라, 구름 위 작은 집에 두었습니다.',
    poeticMeta: '774개 실증 제안 · 오픈소스 앱 1종 · 오후의 차 한잔',
    diveCue: '아래로 · 운해 속으로',
    ascendCue: '↑ 구름 위 서재로 복귀',
    lblMaterials: '정리한 자료',
    lblSoftware: '만든 소프트웨어',
    lblFollow: '샤오주 팔로우',
    lblTip: '오후의 차',
    backHome: '전경으로 ×',
    backShelf: '← 책장 진열대로',
    kickerShelf: '01 정리한 자료 · 책장 진열대',
    kickerDetail: '01 정리한 자료 · 서재',
    kickerSoftware: '02 인디 소프트웨어 · 책상',
    shelfHeading: '구름 위 서가 · 장서 목록',
    shelfSearchPlaceholder: '제목이나 주제로 검색...',
    shelfFilters: [
      { id: 'all', label: '전체' },
      { id: 'free', label: '무료' },
      { id: 'code', label: '암호' },
      { id: 'paid', label: '수첩' },
    ],
    detailTabs: {
      'how-to-live-better': '자료',
      'free-toolkit': '방법',
      'rag-handbook': '도구',
      'apa7-pack': '서식',
    },
    enterBook: '펼쳐보기 →',
    rightChecklistHead: '핵심 미리보기',
    prevSample: '‹ 이전',
    nextSample: '다음 ›',
    ticketDomestic: '국내 채널 · 직링크',
    ticketGlobal: '글로벌 · GitHub',
    waxPlaceholder: '암호 「木漏日」 입력하여 개봉',
    waxUnlockedMsg: '봉인이 해제되었습니다 · 바로 내려받을 수 있습니다',
    waxWrong: '암호가 일치하지 않습니다. 木漏日를 확인하세요',
    micaSub: '개성 있는 AI 페르소나 제작과 장기 기억 대화를 위한 로컬 우선 데스크톱 앱(25개 이상 무료 모델 내장).',
    micaFeats: [
      {
        title: '로컬 우선 기억 보관소',
        desc: '이전 대화 기록을 PC에 저장하여 7일 잠금 없이 오래 기억을 유지합니다.',
      },
      {
        title: '24문항 심층 성격 공방',
        desc: '24가지 구조화 질문과 MBTI로 섬세하고 일관된 캐릭터를 만듭니다.',
      },
      {
        title: '짧은 오디오 음성 클로닝',
        desc: '몇 초 분량의 음성만으로 자연스럽고 따뜻한 목소리를 합성합니다.',
      },
    ],
    btnWin: 'Windows 설치판',
    btnMirror: 'Bilibili 패키지',
    btnGithub: 'GitHub 소스',
    postcardTitle: '@callme小祖 팔로우',
    postcardCodeLine: '암호 「木漏日」 무료 잠금해제',
    copiedCode: '암호 「木漏日」가 복사되었습니다',
    teaTitle: '오후의 차 · 샤오주 후원',
    teaThanks: '따뜻한 오후의 차 마음 감사합니다',
    faqTitle: '자주 묻는 질문',
    faqNext: '다음 ↻',
  },
};

// Artisanal Botanical & Craft Inline SVGs matching Opus + Codex Masterframes
const SVG_OLIVE_SPRIG = `<svg width="34" height="24" viewBox="0 0 42 30" fill="none" stroke="#8C7A5B" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M4 26 C16 20, 26 12, 38 4"/><path d="M14 20 C12 14, 15 10, 20 11 C19 16, 16 19, 14 20 Z" fill="rgba(156,168,122,0.35)"/><path d="M24 13 C22 7, 25 4, 30 5 C29 10, 26 12, 24 13 Z" fill="rgba(156,168,122,0.35)"/><path d="M19 18 C24 20, 28 18, 30 14 C25 13, 21 15, 19 18 Z" fill="rgba(156,168,122,0.35)"/></svg>`;

const SVG_BOOK_WATERCOLOR = `<svg viewBox="0 0 220 112" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="220" height="112" fill="#BBDDF6"/>
  <circle cx="168" cy="36" r="26" fill="#FFF8E8" opacity="0.88"/>
  <circle cx="145" cy="46" r="22" fill="#FFF6E4" opacity="0.85"/>
  <circle cx="188" cy="48" r="20" fill="#E3EAF6" opacity="0.82"/>
  <!-- Ghibli Cottage Roof -->
  <polygon points="18,112 18,78 58,58 96,78 96,112" fill="#EFE4CE" stroke="#7A6248" stroke-width="1.2"/>
  <polygon points="12,80 58,54 102,80" fill="#7C6E62" stroke="#5A4E44" stroke-width="1.2"/>
  <!-- Sunlit Green Canopy -->
  <circle cx="72" cy="34" r="32" fill="#6E9E52"/>
  <circle cx="104" cy="28" r="28" fill="#84B462"/>
  <circle cx="42" cy="26" r="26" fill="#5B8B44"/>
  <circle cx="88" cy="18" r="22" fill="#A6CE74"/>
  <circle cx="184" cy="96" r="24" fill="#88B666" opacity="0.85"/>
</svg>`;

function getWaxSealSvg(unlocked) {
  const cTop = unlocked ? '#639671' : '#CF5340';
  const cMid = unlocked ? '#497856' : '#B43C2B';
  const cDeep = unlocked ? '#2F5239' : '#822317';
  const gradId = unlocked ? 'waxGradOk' : 'waxGradRed';
  return `<svg class="wax-svg-wrap" viewBox="0 0 56 56" aria-hidden="true">
    <defs>
      <radialGradient id="${gradId}" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="${cTop}" />
        <stop offset="58%" stop-color="${cMid}" />
        <stop offset="100%" stop-color="${cDeep}" />
      </radialGradient>
    </defs>
    <path d="M28 3 C35 2,44 5,49 12 C54 19,54 28,52 36 C49 44,43 50,35 52 C26 54,17 53,10 47 C4 42,2 34,4 25 C5 16,10 8,18 4 C22 2.5,25 3,28 3 Z" fill="url(#${gradId})"/>
    <circle cx="28" cy="28" r="18.2" fill="none" stroke="${cDeep}" stroke-width="1.8"/>
    <circle cx="28" cy="28" r="16.4" fill="none" stroke="rgba(255,235,216,0.52)" stroke-width="0.9"/>
    <path d="M20 36 C25 30, 30 25, 36 18" stroke="#FCEAD9" stroke-width="1.35" stroke-linecap="round"/>
    <path d="M24 31 C23 26,26 23,30 24 C29 28,27 31,24 31 Z" fill="#FCEAD9"/>
    <path d="M29 26 C33 26,36 24,36 20 C32 20,30 23,29 26 Z" fill="#FCEAD9"/>
    <path d="M22 33 C25 34,28 33,29 30 C26 30,24 31,22 33 Z" fill="rgba(252,234,217,0.85)"/>
  </svg>`;
}

const MICA_ICONS = [
  '<svg width="30" height="30" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="14 3 3 8.5 14 14 25 8.5 14 3"/><polyline points="3 14 14 19.5 25 14"/><polyline points="3 19.5 14 25 25 19.5"/></svg>',
  '<svg width="30" height="30" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="8" x2="24" y2="8"/><circle cx="10" cy="8" r="2.3" fill="#F2F7FF"/><line x1="4" y1="14" x2="24" y2="14"/><circle cx="18" cy="14" r="2.3" fill="#F2F7FF"/><line x1="4" y1="20" x2="24" y2="20"/><circle cx="12" cy="20" r="2.3" fill="#F2F7FF"/></svg>',
  '<svg width="30" height="30" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="11" x2="5" y2="17"/><line x1="9.5" y1="8" x2="9.5" y2="20"/><line x1="14" y1="4" x2="14" y2="24"/><line x1="18.5" y1="8" x2="18.5" y2="20"/><line x1="23" y1="11" x2="23" y2="17"/></svg>',
];

function getQrMatrixSvg(centerChar) {
  return `<svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
    <rect width="52" height="52" fill="#FFFDF7"/>
    <rect x="3" y="3" width="13" height="13" fill="none" stroke="#A63A28" stroke-width="2"/>
    <rect x="7" y="7" width="5" height="5" fill="#A63A28"/>
    <rect x="36" y="3" width="13" height="13" fill="none" stroke="#A63A28" stroke-width="2"/>
    <rect x="40" y="7" width="5" height="5" fill="#A63A28"/>
    <rect x="3" y="36" width="13" height="13" fill="none" stroke="#A63A28" stroke-width="2"/>
    <rect x="7" y="40" width="5" height="5" fill="#A63A28"/>
    <path d="M20 5h3v4h-3zM26 7h4v3h-4zM20 13h5v3h-5zM5 21h4v4H5zM13 22h4v3h-4zM36 21h4v4h-4zM44 20h4v5h-4zM22 36h4v4h-4zM30 38h5v4h-5zM38 36h4v5h-4zM44 43h5v5h-5zM21 44h6v4h-6z" fill="#A63A28"/>
    <rect x="18" y="18" width="16" height="16" rx="3" fill="#A63A28"/>
    <text x="26" y="30" text-anchor="middle" fill="#FFFDF7" font-size="10" font-family="serif">${centerChar}</text>
  </svg>`;
}

// --- DOM Elements ---
const canvasWrap = document.getElementById('canvas-wrap');
const leaderSvg = document.getElementById('leader-svg');
const cloudVeil = document.getElementById('cloud-veil');
const toastBanner = document.getElementById('toast-banner');
const washiStage = document.getElementById('washi-stage');
const washiTabsEl = document.getElementById('washi-spine-tabs');
const washiSheetEl = document.getElementById('washi-sheet-content');
const micaStage = document.getElementById('mica-stage');
const micaCardEl = document.getElementById('mica-card-content');
const cloudCardsMount = document.getElementById('cloud-cards-mount');
const washiFaqHead = document.getElementById('washi-faq-head');
const washiFaqRows = document.getElementById('washi-faq-rows');

let toastTimer = null;
function showToast(msg) {
  if (!toastBanner) return;
  toastBanner.textContent = msg;
  toastBanner.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBanner.classList.remove('visible'), 3000);
}

function isMobileViewport() {
  return window.innerWidth < 860;
}

function getTargetPixelRatio() {
  return Math.min(window.devicePixelRatio || 1, isMobileViewport() ? 1.5 : 2);
}

// --- Three.js Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6ca9df);
scene.fog = new THREE.FogExp2(0xeff2f5, 0.0008);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(getTargetPixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
canvasWrap.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 3.0, 245);

const hemiLight = new THREE.HemisphereLight(0xfffdf6, 0x8db6dc, 1.24);
hemiLight.position.set(0, 24, 0);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1da, 1.72);
sunLight.position.set(9.5, 14.5, 5.5);
sunLight.castShadow = true;
const shadowSize = isMobileViewport() ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowSize, shadowSize);
sunLight.shadow.camera.near = 4.0;
sunLight.shadow.camera.far = 30.0;
sunLight.shadow.camera.left = -9.5;
sunLight.shadow.camera.right = 9.5;
sunLight.shadow.camera.top = 9.5;
sunLight.shadow.camera.bottom = -9.5;
sunLight.shadow.bias = -0.0012;
sunLight.shadow.normalBias = 0.036;
scene.add(sunLight);
scene.add(sunLight.target);

const fillLight = new THREE.DirectionalLight(0xc2dcf5, 0.44);
fillLight.position.set(-9, 6, 10);
scene.add(fillLight);

const mats = createMaterialKit(THREE);
const skyDome = createGhibliSkyDome(THREE);
scene.add(skyDome.mesh);

const cloudSea = createCloudSea(THREE, mats, skyDome.uniforms);
scene.add(cloudSea.group);

const islandRoot = new THREE.Group();
islandRoot.name = 'FloatingIslandRoot';
scene.add(islandRoot);

const islandData = invokeBuilder(buildIslandAndShell, THREE, mats) || {};
if (islandData.group) islandRoot.add(islandData.group);

const interiorData = invokeBuilder(buildInterior, THREE, mats) || {};
if (interiorData.group) islandRoot.add(interiorData.group);

const interactiveZones = interiorData.interactiveZones || {};
const glowControllers = {
  materials: attachZoneEdgeGlow(THREE, interactiveZones.materials, 'materials', 0xffe09e),
  software: attachZoneEdgeGlow(THREE, interactiveZones.software, 'software', 0xd8ecff),
  tip: attachZoneEdgeGlow(THREE, interactiveZones.tip, 'tip', 0xffe4aa),
  follow: attachZoneEdgeGlow(THREE, islandData.postboxGroup, 'follow', 0xffc8a2),
};

const raycastTargets = [
  interactiveZones.materials,
  interactiveZones.software,
  interactiveZones.tip,
  islandData.postboxGroup,
].filter(Boolean);

const atmosphereFX = createSunbeamsAndMotes(THREE);
islandRoot.add(atmosphereFX.group);

// Merge static ink-edge lines into 1 draw call
{
  islandRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(islandRoot.matrixWorld).invert();
  const relM = new THREE.Matrix4();
  const vTmp = new THREE.Vector3();
  const inkLinesToRemove = [];
  const inkChunks = [];
  let totalInkFloats = 0;
  let sharedInkMat = null;

  islandRoot.traverse((obj) => {
    if (obj.isLineSegments && obj.userData.isInkEdge && obj.geometry?.attributes?.position) {
      sharedInkMat = sharedInkMat || obj.material;
      relM.multiplyMatrices(invRoot, obj.matrixWorld);
      const pAttr = obj.geometry.attributes.position;
      const arr = new Float32Array(pAttr.count * 3);
      for (let i = 0; i < pAttr.count; i++) {
        vTmp.fromBufferAttribute(pAttr, i).applyMatrix4(relM);
        arr[i * 3] = vTmp.x;
        arr[i * 3 + 1] = vTmp.y;
        arr[i * 3 + 2] = vTmp.z;
      }
      inkChunks.push(arr);
      totalInkFloats += arr.length;
      inkLinesToRemove.push(obj);
    } else if (obj.isMesh && obj.castShadow && obj.geometry) {
      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      const r = obj.geometry.boundingSphere?.radius || 0;
      const s = Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.y), Math.abs(obj.scale.z));
      if (r * s < 0.24) obj.castShadow = false;
    }
  });

  for (const ln of inkLinesToRemove) {
    if (ln.parent) ln.parent.remove(ln);
    ln.geometry.dispose();
  }
  if (totalInkFloats > 0 && sharedInkMat) {
    const mergedArr = new Float32Array(totalInkFloats);
    let off = 0;
    for (const chunk of inkChunks) {
      mergedArr.set(chunk, off);
      off += chunk.length;
    }
    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(mergedArr, 3));
    const batchedInk = new THREE.LineSegments(mergedGeo, sharedInkMat);
    batchedInk.raycast = () => {};
    batchedInk.userData.isInkEdge = true;
    islandRoot.add(batchedInk);
  }
}

// --- 4-Scene Camera Keyframes ---
const SCENE_KEYFRAMES = {
  home: {
    target: new THREE.Vector3(0.15, 0.72, 0.20),
    azimuth: 0.65,
    polar: 1.09,
    radius: 26.8,
    mobileRadius: 25.5,
    offsetFracX: 0.055,
    offsetFracY: 0.0,
    mobileOffsetFracY: 0.05,
  },
  materials: {
    target: new THREE.Vector3(0.65, 1.65, -0.35),
    azimuth: 0.72,
    polar: 1.13,
    radius: 16.4,
    mobileRadius: 24.5,
    offsetFracX: 0.215,
    offsetFracY: 0.0,
    mobileOffsetFracY: 0.22,
  },
  software: {
    target: new THREE.Vector3(2.35, 1.38, -0.35),
    azimuth: 0.42,
    polar: 1.17,
    radius: 15.6,
    mobileRadius: 24.2,
    offsetFracX: 0.225,
    offsetFracY: 0.0,
    mobileOffsetFracY: 0.22,
  },
  post: {
    target: new THREE.Vector3(-0.35, -1.55, 1.35),
    azimuth: 0.56,
    polar: 1.33,
    radius: 19.6,
    mobileRadius: 24.8,
    offsetFracX: 0.0,
    offsetFracY: 0.23,
    mobileOffsetFracY: 0.23,
  },
};

const camRig = {
  lookAt: SCENE_KEYFRAMES.home.target.clone(),
  targetLookAt: SCENE_KEYFRAMES.home.target.clone(),
  azimuth: SCENE_KEYFRAMES.home.azimuth,
  polar: SCENE_KEYFRAMES.home.polar,
  radius: SCENE_KEYFRAMES.home.radius,
  baseAzimuth: SCENE_KEYFRAMES.home.azimuth,
  basePolar: SCENE_KEYFRAMES.home.polar,
  targetRadius: SCENE_KEYFRAMES.home.radius,
  userDeltaAz: 0,
  userDeltaPol: 0,
  offsetX: SCENE_KEYFRAMES.home.offsetFracX,
  offsetY: 0,
  targetOffsetX: SCENE_KEYFRAMES.home.offsetFracX,
  targetOffsetY: 0,
};

function applySceneKeyframe(mode, instant = false) {
  const kf = SCENE_KEYFRAMES[mode] || SCENE_KEYFRAMES.home;
  const mobile = isMobileViewport();
  camRig.targetLookAt.copy(mobile && mode !== 'post' ? SCENE_KEYFRAMES.home.target : kf.target);
  camRig.baseAzimuth = kf.azimuth;
  camRig.basePolar = mobile && mode !== 'post' ? SCENE_KEYFRAMES.home.polar : kf.polar;
  camRig.targetRadius = mobile ? (kf.mobileRadius || kf.radius) : kf.radius;
  camRig.userDeltaAz = 0;
  camRig.userDeltaPol = 0;

  if (mobile) {
    camRig.targetOffsetX = 0;
    camRig.targetOffsetY = kf.mobileOffsetFracY;
  } else {
    camRig.targetOffsetX = kf.offsetFracX;
    camRig.targetOffsetY = kf.offsetFracY;
  }

  if (instant) {
    camRig.lookAt.copy(camRig.targetLookAt);
    camRig.azimuth = camRig.baseAzimuth;
    camRig.polar = camRig.basePolar;
    camRig.radius = camRig.targetRadius;
    camRig.offsetX = camRig.targetOffsetX;
    camRig.offsetY = camRig.targetOffsetY;
    updateCameraMatrix();
  }
}

function updateCameraMatrix() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  const aspectFit = aspect < 1.2 ? Math.min(1.68, 1.2 / Math.max(0.46, aspect)) : 1.0;
  const r = camRig.radius * aspectFit;

  const sinP = Math.sin(camRig.polar);
  const cosP = Math.cos(camRig.polar);
  camera.position.set(
    camRig.lookAt.x + r * sinP * Math.sin(camRig.azimuth),
    camRig.lookAt.y + r * cosP,
    camRig.lookAt.z + r * sinP * Math.cos(camRig.azimuth)
  );
  camera.lookAt(camRig.lookAt);
  camera.aspect = aspect;

  if (Math.abs(camRig.offsetX) > 0.001 || Math.abs(camRig.offsetY) > 0.001) {
    camera.setViewOffset(w, h, camRig.offsetX * w, camRig.offsetY * h, w, h);
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}

applySceneKeyframe('home', true);

// --- 3D World Anchors & SVG Hairlines ---
const ANCHORS_LOCAL = {
  materials: new THREE.Vector3(0.95, 2.42, -0.46),
  software: new THREE.Vector3(3.42, 1.56, -0.82),
  follow: new THREE.Vector3(-4.15, 1.08, 4.48),
  tip: new THREE.Vector3(-1.92, 1.04, 0.14),
};

const tmpProj = new THREE.Vector3();
function projectIslandPoint(localVec) {
  tmpProj.copy(localVec);
  tmpProj.y += islandRoot.position.y;
  tmpProj.project(camera);
  return {
    x: (tmpProj.x * 0.5 + 0.5) * window.innerWidth,
    y: (-tmpProj.y * 0.5 + 0.5) * window.innerHeight,
    visible: tmpProj.z < 1.0,
  };
}

const svgNS = 'http://www.w3.org/2000/svg';
const svgNodes = {};
for (const key of ['materials', 'software', 'follow', 'tip', 'activeLink']) {
  const g = document.createElementNS(svgNS, 'g');
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('class', key === 'materials' || key === 'software' ? 'leader-path dark-ink' : 'leader-path');
  const halo = document.createElementNS(svgNS, 'circle');
  halo.setAttribute('class', 'beacon-halo');
  halo.setAttribute('r', '8');
  const core = document.createElementNS(svgNS, 'circle');
  core.setAttribute('class', 'beacon-core');
  core.setAttribute('r', '3.4');
  g.append(path, halo, core);
  leaderSvg.appendChild(g);
  svgNodes[key] = { g, path, halo, core };
}

const labelEls = {
  materials: document.getElementById('lbl-materials'),
  software: document.getElementById('lbl-software'),
  follow: document.getElementById('lbl-follow'),
  tip: document.getElementById('lbl-tip'),
};

function updateSvgLeaderLines(elapsed) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const mobile = isMobileViewport();
  const pulseR = 6.8 + Math.sin(elapsed * 2.6) * 2.2;

  if (state.sceneMode === 'home') {
    svgNodes.activeLink.g.style.display = 'none';
    const specs = [
      { key: 'materials', side: 'right', dx: Math.min(340, w * 0.22), dy: -46 },
      { key: 'software', side: 'right', dx: Math.min(205, w * 0.14), dy: -14 },
      { key: 'follow', side: 'left', dx: -Math.min(160, w * 0.11), dy: -8 },
      { key: 'tip', side: 'left', dx: -Math.min(310, w * 0.20), dy: -135 },
    ];

    for (const sp of specs) {
      const node = svgNodes[sp.key];
      const p = projectIslandPoint(ANCHORS_LOCAL[sp.key]);
      if (!p.visible) {
        node.g.style.display = 'none';
        continue;
      }
      node.g.style.display = '';
      node.halo.setAttribute('cx', p.x.toFixed(1));
      node.halo.setAttribute('cy', p.y.toFixed(1));
      node.halo.setAttribute('r', pulseR.toFixed(1));
      node.core.setAttribute('cx', p.x.toFixed(1));
      node.core.setAttribute('cy', p.y.toFixed(1));

      if (mobile) {
        node.path.setAttribute('d', '');
        continue;
      }

      const endX = THREE.MathUtils.clamp(p.x + sp.dx, 130, w - 180);
      const endY = THREE.MathUtils.clamp(p.y + sp.dy, 84, h - 110);
      const elbowX = p.x + sp.dx * 0.34;
      node.path.setAttribute(
        'd',
        `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${elbowX.toFixed(1)} ${endY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`
      );
      node.path.classList.toggle('active', state.hoveredZone === sp.key);

      const lbl = labelEls[sp.key];
      if (lbl) {
        lbl.classList.toggle('hovered', state.hoveredZone === sp.key);
        if (sp.side === 'right') {
          lbl.style.transform = `translate3d(${Math.round(endX + 6)}px, ${Math.round(endY - 16)}px, 0)`;
        } else {
          lbl.style.transform = `translate3d(${Math.round(endX - lbl.offsetWidth - 6)}px, ${Math.round(endY - 16)}px, 0)`;
        }
      }
    }
    return;
  }

  for (const k of ['materials', 'software', 'follow', 'tip']) {
    svgNodes[k].g.style.display = 'none';
  }

  if (!mobile && (state.sceneMode === 'materials' || state.sceneMode === 'software')) {
    const anchorKey = state.sceneMode;
    const p = projectIslandPoint(ANCHORS_LOCAL[anchorKey]);
    const targetEl = state.sceneMode === 'materials' ? washiStage : micaStage;
    const rect = targetEl.getBoundingClientRect();

    if (p.visible && rect.width > 40) {
      const node = svgNodes.activeLink;
      node.g.style.display = '';
      node.halo.setAttribute('cx', p.x.toFixed(1));
      node.halo.setAttribute('cy', p.y.toFixed(1));
      node.halo.setAttribute('r', (pulseR + 1.5).toFixed(1));
      node.core.setAttribute('cx', p.x.toFixed(1));
      node.core.setAttribute('cy', p.y.toFixed(1));

      const cardLeftX = rect.left - (state.sceneMode === 'materials' ? 34 : 2);
      const cardAttachY = THREE.MathUtils.clamp(p.y - 16, rect.top + 52, rect.bottom - 52);
      const midX = p.x + (cardLeftX - p.x) * 0.72;
      node.path.setAttribute(
        'd',
        `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${midX.toFixed(1)} ${p.y.toFixed(1)} L ${(midX + 16).toFixed(1)} ${cardAttachY.toFixed(1)} L ${cardLeftX.toFixed(1)} ${cardAttachY.toFixed(1)}`
      );
      node.path.classList.add('active');
    } else {
      svgNodes.activeLink.g.style.display = 'none';
    }
  } else {
    svgNodes.activeLink.g.style.display = 'none';
  }
}

// =============================================================================
// STATE 2: TWO-LEVEL BOOKSHOP FLOW
//   LEVEL 1 ('shelf'): 3D-Shaded Hinoki & Walnut Shop Display Rack with Physical Merchandise & Brass Price Tags!
//   LEVEL 2 ('detail'): Hand-Torn Deckle Washi Open-Book Detail Sheet (opus_codex_02 1:1!)
// =============================================================================
function renderMerchPhysicalCover(item, lang, unlocked) {
  const shortTitle = (item.title[lang] || item.title.zh).replace(/（.*?）|\(.*?\)/g, '');
  if (item.id === 'how-to-live-better') {
    return `
      <div class="merch-cover-tome">
        <div class="merch-tome-frame">
          <svg width="34" height="28" viewBox="0 0 36 30" fill="none" stroke="#F3D999" stroke-width="1.2" aria-hidden="true">
            <circle cx="18" cy="14" r="10" stroke-dasharray="2 2"/>
            <path d="M18 22 V10 M18 14 L13 10 M18 16 L23 12"/>
            <circle cx="18" cy="8" r="2.2" fill="rgba(243,217,153,0.45)"/>
          </svg>
          <div class="merch-cover-title-light">${shortTitle}</div>
          <span style="font-size:9.5px; color:rgba(255,244,218,0.78); letter-spacing:0.08em;">EVIDENCE MANUAL</span>
        </div>
        <div class="merch-obi-band">
          <div class="merch-obi-text">774 条实证指南<br/><span style="font-weight:400; font-size:8.5px; color:#725A3C;">PDF · HTML · EPUB</span></div>
          <span class="merch-obi-seal">免</span>
        </div>
      </div>`;
  }

  if (item.id === 'free-toolkit') {
    return `
      <div class="merch-cover-dossier">
        <div class="merch-dossier-flap"></div>
        <!-- Brass Figure-8 String Tie Buttons & Red Twine -->
        <svg width="78" height="26" viewBox="0 0 78 26" style="margin-top:-6px; z-index:2;" aria-hidden="true">
          <circle cx="39" cy="6" r="4.2" fill="#D9A84E" stroke="#7A5218" stroke-width="1.1"/>
          <circle cx="39" cy="20" r="4.2" fill="#D9A84E" stroke="#7A5218" stroke-width="1.1"/>
          <path d="M39 6 C46 11, 32 15, 39 20 C47 16, 56 18, 63 22" fill="none" stroke="#B63A28" stroke-width="1.3"/>
        </svg>
        <div class="merch-pasted-label">
          <div style="font-size:9px; color:#8A6E4B; letter-spacing:0.1em; margin-bottom:2px;">ARCHIVE NO.02</div>
          <div class="merch-cover-title-dark">${shortTitle}</div>
        </div>
        <span class="merch-red-stamp">${unlocked ? '已启封' : '暗号【木漏日】'}</span>
      </div>`;
  }

  if (item.id === 'rag-handbook') {
    return `
      <div class="merch-cover-stabbook">
        <div class="merch-stab-stitches"></div>
        <div style="display:flex; flex-direction:column; justify-content:space-between; align-items:center; padding:4px 0; color:#DCE8F5;">
          <svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="#E8C67A" stroke-width="1.1" aria-hidden="true">
            <polygon points="15,3 27,15 15,27 3,15"/>
            <circle cx="15" cy="15" r="5"/>
          </svg>
          <span style="font-size:9.5px; color:rgba(232,198,122,0.88); font-family:var(--serif);">四章手记</span>
        </div>
        <div class="merch-tanzaku-slip">角色与记忆手账</div>
      </div>`;
  }

  return `
    <div class="merch-cover-boxkit">
      <div style="width:100%; background:#FCF7EB; border:1px solid #C6AE88; padding:8px 6px; text-align:center; box-shadow:0 2px 5px rgba(32,14,6,0.28);">
        <div style="font-size:9px; color:#8C583A; letter-spacing:0.08em;">TEMPLATE KIT</div>
        <div class="merch-cover-title-dark" style="margin-top:3px;">${shortTitle}</div>
      </div>
      <svg width="74" height="32" viewBox="0 0 74 32" fill="none" stroke="rgba(255,235,204,0.72)" stroke-width="1" aria-hidden="true">
        <line x1="6" y1="6" x2="68" y2="6"/><line x1="6" y1="13" x2="68" y2="13"/><line x1="6" y1="26" x2="68" y2="26"/>
        <text x="37" y="22" text-anchor="middle" fill="#F5DFB5" stroke="none" font-size="9" font-family="serif">APA 7th · N / SD / p</text>
      </svg>
    </div>`;
}

function renderRackMiniProp(tierIdx) {
  if (tierIdx === 0) {
    // Tier 1 Prop: Miniature Terracotta Potted Fern + Brass L-Bookend
    return `
      <div class="rack-mini-prop" aria-hidden="true">
        <svg width="56" height="86" viewBox="0 0 56 86">
          <path d="M8 84 H22 V36 H18 V80 H8 Z" fill="#C9963E" stroke="#7A5618" stroke-width="1"/>
          <path d="M34 54 C24 42, 22 28, 28 18 M36 54 C36 38, 42 24, 50 18 M35 54 C28 46, 18 42, 14 34" fill="none" stroke="#6B9E4E" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="28" cy="20" r="4" fill="#82B660"/><circle cx="48" cy="20" r="4" fill="#74A854"/><circle cx="16" cy="34" r="3.5" fill="#8CC06A"/>
          <polygon points="24,54 48,54 44,84 28,84" fill="#C46B4B" stroke="#7D3E28" stroke-width="1.2"/>
          <rect x="22" y="51" width="28" height="6" rx="1.5" fill="#D27858" stroke="#7D3E28" stroke-width="1"/>
        </svg>
      </div>`;
  }
  // Tier 2 Prop: Glass Ink Bottle with Feather Quill & Tiny Tied Scroll
  return `
    <div class="rack-mini-prop" aria-hidden="true">
      <svg width="56" height="84" viewBox="0 0 56 84">
        <path d="M28 56 C32 36, 40 20, 48 8 C46 22, 40 36, 31 56 Z" fill="#FAF3E3" stroke="#9A8466" stroke-width="1"/>
        <line x1="28" y1="60" x2="47" y2="10" stroke="#7A6244" stroke-width="1.1"/>
        <rect x="16" y="56" width="22" height="26" rx="4" fill="rgba(196,222,238,0.78)" stroke="#5A7286" stroke-width="1.2"/>
        <rect x="18" y="66" width="18" height="14" rx="2" fill="#2C435A"/>
        <rect x="22" y="50" width="10" height="6" rx="1" fill="#B88648" stroke="#6E4A1E" stroke-width="1"/>
      </svg>
    </div>`;
}

function renderWashiScroll() {
  const lang = state.lang;
  const copy = SCENE_COPY[lang] || SCENE_COPY.zh;
  const matItems = SHOP_CONFIG.items.filter((i) => i.zone === 'materials');
  washiStage.dataset.view = state.materialsView;

  if (state.materialsView === 'shelf') {
    // Left vertical wooden index tags ('all' | 'free' | 'code' | 'paid')
    washiTabsEl.innerHTML = '';
    for (const f of copy.shelfFilters) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `spine-tab${state.shelfFilter === f.id ? ' active' : ''}`;
      tab.textContent = f.label;
      tab.addEventListener('click', () => {
        state.shelfFilter = f.id;
        renderWashiScroll();
      });
      washiTabsEl.appendChild(tab);
    }

    const q = state.shelfQuery.trim().toLowerCase();
    const filtered = matItems.filter((item) => {
      if (state.shelfFilter !== 'all' && item.pricing !== state.shelfFilter) return false;
      if (!q) return true;
      const t = (item.title[lang] || item.title.zh || '').toLowerCase();
      const s = (item.summary[lang] || item.summary.zh || '').toLowerCase();
      return t.includes(q) || s.includes(q);
    });

    const tiers = [];
    for (let i = 0; i < filtered.length; i += 2) {
      tiers.push(filtered.slice(i, i + 2));
    }
    if (tiers.length === 0) tiers.push([]);

    const rackTiersHtml = tiers
      .map((pair, tierIdx) => {
        const slotsHtml = [0, 1]
          .map((slotIdx) => {
            const item = pair[slotIdx];
            if (!item) return `<div class="rack-merch-slot"></div>`;
            const unlocked = state.unlockedIds.has(item.id);
            return `
              <div class="rack-merch-slot">
                <button type="button" class="merch-object-btn" data-open-book="${item.id}" aria-label="${item.title[lang] || item.title.zh}">
                  <span class="merch-pull-hint">${copy.enterBook}</span>
                  ${renderMerchPhysicalCover(item, lang, unlocked)}
                </button>
              </div>`;
          })
          .join('');

        const tagsHtml = [0, 1]
          .map((slotIdx) => {
            const item = pair[slotIdx];
            if (!item) return `<div></div>`;
            const unlocked = state.unlockedIds.has(item.id);
            const shortName = (item.title[lang] || item.title.zh)
              .replace(/（.*?）|\(.*?\)/g, '')
              .replace(/^小祖的/, '');
            const tagBadge = unlocked
              ? '已启封'
              : item.pricing === 'free'
                ? '¥0 直下'
                : item.pricing === 'code'
                  ? '暗号领'
                  : '可试读';
            return `
              <button type="button" class="brass-shelf-tag" data-open-book="${item.id}">
                <span class="shelf-tag-name">${shortName}</span>
                <span class="shelf-tag-price">${tagBadge}</span>
              </button>`;
          })
          .join('');

        return `
          <div class="rack-cubby-tier">
            <div class="rack-merch-stage">
              ${slotsHtml}
              ${renderRackMiniProp(tierIdx)}
            </div>
            <div class="rack-wood-beam">
              <div class="rack-plank-top"></div>
              <div class="rack-plank-face">
                ${tagsHtml}
                <div class="rack-prop-spacer"></div>
              </div>
            </div>
          </div>`;
      })
      .join('');

    const isToolkitUnlocked = state.unlockedIds.has('free-toolkit');

    washiSheetEl.innerHTML = `
      <div class="shop-rack-cornice">
        <div class="rack-sign-plaque">${copy.shelfHeading}</div>
        <div class="rack-search-box">
          <span style="color:#F5DEC0; font-size:12px;">⌕</span>
          <input type="search" id="shelf-search-input" value="${state.shelfQuery}" placeholder="${copy.shelfSearchPlaceholder}" autocomplete="off" />
        </div>
        <button type="button" class="rack-close-btn" data-close-scene>${copy.backHome}</button>
      </div>

      ${rackTiersHtml}

      <div class="rack-drawer-apron">
        <div class="rack-drawer-inner">
          ${getWaxSealSvg(isToolkitUnlocked)}
          ${
            isToolkitUnlocked
              ? `<div style="font-size: 13px; color: #356340; font-family: var(--serif); font-weight:600;">${copy.waxUnlockedMsg}</div>`
              : `<div class="wax-calligraphy-line" style="border-bottom-color: rgba(78,52,24,0.38);">
                  <input type="text" id="wax-code-input" placeholder="${copy.waxPlaceholder}" />
                  <button type="button" class="wax-arrow-btn" id="wax-submit-btn" aria-label="验证暗号">→</button>
                </div>`
          }
        </div>
      </div>
    `;

    washiSheetEl.querySelector('[data-close-scene]')?.addEventListener('click', () => setScene('home'));

    const sInput = washiSheetEl.querySelector('#shelf-search-input');
    sInput?.addEventListener('input', (e) => {
      state.shelfQuery = e.target.value || '';
      const pos = e.target.selectionStart || state.shelfQuery.length;
      renderWashiScroll();
      const nextInput = washiSheetEl.querySelector('#shelf-search-input');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    washiSheetEl.querySelectorAll('[data-open-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeMaterialId = btn.dataset.openBook;
        state.materialsView = 'detail';
        state.sampleIndex = 0;
        state.domesticTrayOpen = false;
        renderWashiScroll();
      });
    });

    bindWaxInput();
    return;
  }

  // --- LEVEL 2 ('detail'): Single Volume Detail View (Matching opus_codex_02 1:1!) ---
  const current = matItems.find((i) => i.id === state.activeMaterialId) || matItems[0];
  if (!current) return;

  washiTabsEl.innerHTML = '';
  for (const item of matItems) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `spine-tab${item.id === current.id ? ' active' : ''}`;
    tab.textContent = copy.detailTabs[item.id] || '藏书';
    tab.addEventListener('click', () => {
      state.activeMaterialId = item.id;
      state.sampleIndex = 0;
      state.domesticTrayOpen = false;
      renderWashiScroll();
    });
    washiTabsEl.appendChild(tab);
  }

  const samples = current.previewSamples || [];
  const sIdx = samples.length > 0 ? ((state.sampleIndex % samples.length) + samples.length) % samples.length : 0;
  const sample = samples[sIdx] || { heading: '', cost: '', plain: '' };
  const tocLines = (current.previewToc || []).slice(0, 4);

  const isToolkitUnlocked = state.unlockedIds.has('free-toolkit');
  const isLocked =
    (current.pricing === 'code' || current.pricing === 'paid') && !state.unlockedIds.has(current.id);

  const domList = current.channels?.domestic || [];
  const glbPrimary = current.channels?.global?.[0];

  const cleanShortTitle = (current.title[lang] || current.title.zh).replace(/（.*?）|\(.*?\)/g, '');

  const stampsHtml = state.domesticTrayOpen
    ? `<div class="format-stamps-tray">
        ${domList
          .map((ch) =>
            ch.url
              ? `<a class="format-stamp-link" href="${ch.url}" ${ch.download ? `download="${ch.download}"` : 'target="_blank" rel="noopener noreferrer"'}>${ch.label}</a>`
              : `<span class="format-stamp-link" style="opacity:0.7;">${ch.slotPlaceholder || ''}</span>`
          )
          .join('')}
      </div>`
    : '';

  washiSheetEl.innerHTML = `
    <div class="editorial-kicker">
      <button type="button" class="quiet-text-btn" id="back-to-shelf-btn" style="font-weight:600; color:#6B441E;">${copy.backShelf}</button>
      <span class="editorial-kicker-line"></span>
      <button type="button" class="quiet-text-btn" data-close-scene>${copy.backHome}</button>
    </div>

    <div class="detail-title-wrap">
      <h2 class="washi-detail-title">${cleanShortTitle}</h2>
      ${SVG_OLIVE_SPRIG}
    </div>
    <p class="washi-detail-meta">${current.metaStat || ''}</p>

    <div class="open-book-3d">
      <div class="book-leaf">
        <div class="book-leaf-header">${sample.heading || tocLines[0] || ''}</div>
        <div class="book-watercolor-plate" style="background-position:${
          current.id === 'how-to-live-better'
            ? '46% 36%'
            : current.id === 'free-toolkit'
              ? '56% 44%'
              : current.id === 'rag-handbook'
                ? '42% 54%'
                : '54% 34%'
        };"></div>
      </div>

      <div class="book-leaf">
        <div>
          <div class="book-leaf-header">${copy.rightChecklistHead}</div>
          <ul class="book-checklist">
            ${tocLines.map((line) => `<li><span class="chk-sq"></span><span>${line.replace(/^\d+\s*/, '')}</span></li>`).join('')}
          </ul>
        </div>
        <div class="book-turn-bar">
          ${
            samples.length > 1
              ? `<button type="button" class="quiet-text-btn" id="sample-prev-btn">${copy.prevSample}</button>
                 <span>${sIdx + 1} / ${samples.length}</span>
                 <button type="button" class="quiet-text-btn" id="sample-next-btn">${copy.nextSample}</button>`
              : `<span>${sample.plain.slice(0, 32)}…</span>`
          }
        </div>
      </div>
    </div>

    <div class="kraft-tickets-grid">
      <button type="button" class="kraft-ticket-btn" id="domestic-ticket-btn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12"/><polyline points="7 11 12 16 17 11"/><line x1="5" y1="20" x2="19" y2="20"/></svg>
        <span>${copy.ticketDomestic}</span>
      </button>

      ${
        glbPrimary?.url && !isLocked
          ? `<a class="kraft-ticket-btn" href="${glbPrimary.url}" ${glbPrimary.download ? `download="${glbPrimary.download}"` : 'target="_blank" rel="noopener noreferrer"'}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.38 6.84 9.74.5.09.68-.22.68-.49v-1.71c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9v2.82c0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"/></svg>
              <span>${copy.ticketGlobal}</span>
            </a>`
          : `<button type="button" class="kraft-ticket-btn" id="global-locked-btn"><span>${copy.ticketGlobal}</span></button>`
      }
    </div>

    ${stampsHtml}

    <div class="wax-seal-footer">
      ${getWaxSealSvg(isToolkitUnlocked && !isLocked)}
      ${
        isToolkitUnlocked && !isLocked
          ? `<div style="font-size: 13.5px; color: #3D6B48;">${copy.waxUnlockedMsg}</div>`
          : `<div class="wax-calligraphy-line">
              <input type="text" id="wax-code-input" placeholder="${copy.waxPlaceholder}" />
              <button type="button" class="wax-arrow-btn" id="wax-submit-btn" aria-label="验证暗号">→</button>
            </div>`
      }
    </div>
  `;

  washiSheetEl.querySelector('#back-to-shelf-btn')?.addEventListener('click', () => {
    state.materialsView = 'shelf';
    renderWashiScroll();
  });
  washiSheetEl.querySelector('[data-close-scene]')?.addEventListener('click', () => setScene('home'));
  washiSheetEl.querySelector('#sample-prev-btn')?.addEventListener('click', () => {
    state.sampleIndex--;
    renderWashiScroll();
  });
  washiSheetEl.querySelector('#sample-next-btn')?.addEventListener('click', () => {
    state.sampleIndex++;
    renderWashiScroll();
  });
  washiSheetEl.querySelector('#domestic-ticket-btn')?.addEventListener('click', () => {
    if (isLocked) {
      showToast(copy.waxPlaceholder);
      washiSheetEl.querySelector('#wax-code-input')?.focus();
      return;
    }
    state.domesticTrayOpen = !state.domesticTrayOpen;
    renderWashiScroll();
  });
  washiSheetEl.querySelector('#global-locked-btn')?.addEventListener('click', () => {
    showToast(glbPrimary?.slotPlaceholder || copy.waxPlaceholder);
  });

  bindWaxInput(current.id);
}

function bindWaxInput(targetId = 'free-toolkit') {
  const copy = SCENE_COPY[state.lang] || SCENE_COPY.zh;
  const waxInput = washiSheetEl.querySelector('#wax-code-input');
  const verify = () => {
    const val = (waxInput?.value || '').trim();
    if (val === SHOP_CONFIG.secretCode || val.toUpperCase() === 'XIAOZU2026') {
      state.unlockedIds.add('free-toolkit');
      state.unlockedIds.add(targetId);
      saveUnlockedSet(state.unlockedIds);
      state.activeMaterialId = targetId === 'how-to-live-better' ? 'free-toolkit' : targetId;
      state.materialsView = 'detail';
      state.domesticTrayOpen = true;
      showToast(copy.waxUnlockedMsg);
      renderWashiScroll();
    } else {
      showToast(copy.waxWrong);
    }
  };
  washiSheetEl.querySelector('#wax-submit-btn')?.addEventListener('click', verify);
  waxInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') verify();
  });
}

// =============================================================================
// STATE 3: CHAMFERED OCTAGONAL PRISMATIC MICA GLASS CARD (opus_codex_03 1:1!)
// =============================================================================
function renderMicaCard() {
  const lang = state.lang;
  const copy = SCENE_COPY[lang] || SCENE_COPY.zh;

  const featsHtml = copy.micaFeats
    .map(
      (f, idx) => `
      <div class="mica-feature-item">
        <div class="mica-icon-cell">${MICA_ICONS[idx % MICA_ICONS.length]}</div>
        <div class="mica-copy-cell">
          <div class="mica-feat-head">${f.title}</div>
          <p class="mica-feat-sub">${f.desc}</p>
        </div>
      </div>
    `
    )
    .join('');

  micaCardEl.innerHTML = `
    <div class="editorial-kicker">
      <span>${copy.kickerSoftware}</span>
      <span class="editorial-kicker-line"></span>
      <button type="button" class="quiet-text-btn" data-close-scene>${copy.backHome}</button>
    </div>

    <div class="mica-title-row">
      <h2 class="mica-main-title">DeepSeek Persona</h2>
      <span class="mica-pill-badge">v0.1.5 · MIT 开源</span>
    </div>

    <p class="mica-lead">${copy.micaSub}</p>

    <div class="mica-feature-list">${featsHtml}</div>

    <div class="mica-btn-grid">
      <a class="mica-crystal-btn" href="https://github.com/zhou1736948757-cpu/deepseek-persona-chat/releases/download/v0.1.5/DeepSeek-Persona-Setup-v0.1.5-win-x64.exe" target="_blank" rel="noopener noreferrer">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.5 10.5 4.5v7H3v-6Zm0 13 7.5 1v-7H3v6Zm8.5 1.15L21 21v-8.5h-9.5v7.15Zm0-15.3V11.5H21V3l-9.5 1.35Z"/></svg>
        <span>${copy.btnWin} ↓</span>
      </a>
      <a class="mica-crystal-btn" href="https://github.com/zhou1736948757-cpu/deepseek-persona-chat/releases/download/v0.1.5/DeepSeek-Persona-Bilibili-Toy-v0.1.5.zip" target="_blank" rel="noopener noreferrer">
        <span>⚡ ${copy.btnMirror} ↓</span>
      </a>
      <a class="mica-crystal-btn" href="https://github.com/zhou1736948757-cpu/deepseek-persona-chat/releases/tag/v0.1.5" target="_blank" rel="noopener noreferrer">
        <span>${copy.btnGithub} ↗</span>
      </a>
    </div>
  `;

  micaCardEl.querySelector('[data-close-scene]')?.addEventListener('click', () => setScene('home'));
}

// =============================================================================
// STATE 4: CLOUD POSTCARD, SLATTED HINOKI TEA TRAY & FLORAL WASHI FAQ
// =============================================================================
function renderCloudPostStage() {
  const lang = state.lang;
  const copy = SCENE_COPY[lang] || SCENE_COPY.zh;

  document.getElementById('ascend-home-btn').textContent = copy.ascendCue;

  const socialIcons = {
    bilibili: `<svg width="22" height="20" viewBox="0 0 24 22" fill="none" stroke="#D2685A" stroke-width="1.7" stroke-linecap="round"><line x1="8" y1="2" x2="11" y2="5"/><line x1="16" y1="2" x2="13" y2="5"/><rect x="3" y="5" width="18" height="13" rx="3"/><line x1="8" y1="10" x2="8" y2="13"/><line x1="16" y1="10" x2="16" y2="13"/></svg>`,
    xiaohongshu: `<span style="display:inline-block; background:#C84638; color:#FFF8EE; font-size:10px; padding:2px 5px; border-radius:2px;">小红书</span>`,
    github: `<svg width="20" height="20" viewBox="0 0 24 24" fill="#323842"><path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.54 2.87 8.38 6.84 9.74.5.09.68-.22.68-.49v-1.71c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9v2.82c0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"/></svg>`,
  };

  const stampsHtml = SHOP_CONFIG.socials
    .map((s) => {
      const label = s.id === 'bilibili' ? 'Bilibili' : s.id === 'xiaohongshu' ? '小红书' : 'GitHub';
      const icon = socialIcons[s.id] || '';
      if (s.url) {
        return `<a class="perforated-stamp-btn" href="${s.url}" target="_blank" rel="noopener noreferrer">${icon}<span>${label}</span></a>`;
      }
      return `<button type="button" class="perforated-stamp-btn" data-social-slot="${s.slotNote || label}">${icon}<span>${label}</span></button>`;
    })
    .join('');

  const tagIllustrations = [
    `<svg width="26" height="22" viewBox="0 0 28 24" fill="none" stroke="#7A8F56" stroke-width="1.4"><path d="M6 19 C12 15,18 10,23 5"/><path d="M11 15 C10 10,13 8,16 9 C15 13,13 15,11 15 Z" fill="rgba(138,168,96,0.4)"/></svg>`,
    `<svg width="26" height="22" viewBox="0 0 28 24" fill="none"><ellipse cx="14" cy="17" rx="9" ry="3.5" fill="#DDA04B"/><ellipse cx="14" cy="14" rx="8.5" ry="3.2" fill="#E8B45E"/><ellipse cx="14" cy="11" rx="8" ry="3" fill="#F2C874"/><rect x="12" y="8" width="4" height="2.5" rx="0.8" fill="#FFF8E2"/></svg>`,
    `<svg width="26" height="22" viewBox="0 0 28 24" fill="none" stroke="#B67E38" stroke-width="1.3"><path d="M10 6h8l2 4-2 9h-8l-2-9 2-4Z" fill="rgba(248,214,132,0.52)"/><line x1="14" y1="3" x2="14" y2="6"/><line x1="11" y1="19" x2="17" y2="19"/></svg>`,
  ];

  const teaTagsHtml = SHOP_CONFIG.tipTiers
    .map(
      (t, idx) => `
      <button type="button" class="luggage-tea-tag${state.selectedTipId === t.id ? ' selected' : ''}" data-tip-id="${t.id}">
        ${tagIllustrations[idx % tagIllustrations.length]}
        <span class="tag-label-cn">${t.label}</span>
        <span class="tag-price-cn">${t.price}</span>
      </button>
    `
    )
    .join('');

  cloudCardsMount.innerHTML = `
    <article class="airmail-postcard">
      <div class="postcard-inner">
        <div class="postcard-painting" role="img" aria-label="浮岛书屋水彩画"></div>
        <div class="postcard-right">
          <div class="postage-corner">
            <svg class="wavy-postmark-svg" viewBox="0 0 92 64">
              <circle cx="30" cy="32" r="25" fill="none" stroke="rgba(186,62,46,0.78)" stroke-width="1.4"/>
              <circle cx="30" cy="32" r="21" fill="none" stroke="rgba(186,62,46,0.55)" stroke-width="0.9"/>
              <text x="30" y="27" text-anchor="middle" fill="rgba(186,62,46,0.88)" font-size="9.5" font-family="serif">雲上局</text>
              <line x1="13" y1="32" x2="47" y2="32" stroke="rgba(186,62,46,0.65)" stroke-width="0.9"/>
              <text x="30" y="43" text-anchor="middle" fill="rgba(186,62,46,0.88)" font-size="8.5" font-family="serif">2026</text>
              <path d="M52 22 Q62 19 72 22 T90 22 M52 31 Q62 28 72 31 T90 31 M52 40 Q62 37 72 40 T90 40" fill="none" stroke="rgba(186,62,46,0.65)" stroke-width="1.1"/>
            </svg>
            <div class="island-stamp-box"><div class="island-stamp-art"></div></div>
          </div>

          <h3 class="postcard-title">${copy.postcardTitle}</h3>
          <button type="button" class="postcard-secret-btn" id="copy-postcard-code">${copy.postcardCodeLine}</button>
          <div class="stamp-socials">${stampsHtml}</div>
        </div>
      </div>
    </article>

    <article class="slatted-tea-tray">
      <!-- Steaming Celadon Matcha Cup Ornament -->
      <svg class="tray-cup-ornament" viewBox="0 0 92 68" aria-hidden="true">
        <ellipse cx="44" cy="56" rx="30" ry="7" fill="#C99B62" stroke="#8C5F32" stroke-width="1.5"/>
        <path d="M22 28 C22 50, 66 50, 66 28 Z" fill="#B8CBB8" stroke="#6E826E" stroke-width="1.3"/>
        <ellipse cx="44" cy="28" rx="22" ry="6" fill="#E8EFE4" stroke="#6E826E" stroke-width="1.2"/>
        <ellipse cx="44" cy="29" rx="18" ry="4" fill="#7FA45A"/>
        <path d="M38 18 Q35 11 40 5 M48 20 Q51 12 46 6" fill="none" stroke="rgba(255,255,255,0.78)" stroke-width="1.6" stroke-linecap="round"/>
      </svg>

      <!-- Brass Binder Clip -->
      <svg class="brass-clip-svg" viewBox="0 0 28 26" aria-hidden="true">
        <circle cx="14" cy="6" r="4.5" fill="none" stroke="#C8963E" stroke-width="2.2"/>
        <rect x="5" y="10" width="18" height="11" rx="2" fill="#D9A84E" stroke="#8F6320" stroke-width="1.2"/>
      </svg>

      <div class="pinned-tea-sign">
        <h3 class="tea-sign-title">${copy.teaTitle}</h3>
        <span style="color:#C87A72; font-size:15px;">❀</span>
      </div>

      <div class="tray-items-grid">
        ${teaTagsHtml}
        <button type="button" class="qr-stamp-card" data-qr="微信">
          ${getQrMatrixSvg('微')}
          <span class="qr-stamp-label">微信</span>
        </button>
        <button type="button" class="qr-stamp-card" data-qr="支付宝">
          ${getQrMatrixSvg('支')}
          <span class="qr-stamp-label">支付宝</span>
        </button>
      </div>
    </article>
  `;

  cloudCardsMount.querySelector('#copy-postcard-code')?.addEventListener('click', () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(SHOP_CONFIG.secretCode).catch(() => {});
    }
    showToast(copy.copiedCode);
  });

  cloudCardsMount.querySelectorAll('[data-social-slot]').forEach((btn) => {
    btn.addEventListener('click', () => showToast(btn.dataset.socialSlot));
  });

  cloudCardsMount.querySelectorAll('[data-tip-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedTipId = btn.dataset.tipId;
      renderCloudPostStage();
      showToast(copy.teaThanks);
    });
  });

  cloudCardsMount.querySelectorAll('[data-qr]').forEach((btn) => {
    btn.addEventListener('click', () => showToast(`${btn.dataset.qr} · ${copy.teaThanks}`));
  });

  renderFaqStrip();
}

function renderFaqStrip() {
  const lang = state.lang;
  const copy = SCENE_COPY[lang] || SCENE_COPY.zh;
  const allFaqs = SHOP_CONFIG.faqs || [];
  const pageSize = 3;
  const start = (state.faqPage * pageSize) % Math.max(1, allFaqs.length);
  const visible = [];
  for (let i = 0; i < Math.min(pageSize, allFaqs.length); i++) {
    visible.push(allFaqs[(start + i) % allFaqs.length]);
  }

  washiFaqHead.innerHTML = `
    <h3 class="faq-ribbon-title">${copy.faqTitle}</h3>
    <button type="button" class="quiet-text-btn" id="faq-cycle-btn" style="align-self:flex-start;">${copy.faqNext}</button>
  `;

  washiFaqRows.innerHTML = visible
    .map(
      (f) => `
      <div class="faq-ribbon-row">
        <div style="font-weight:600; color:#2B241B;">Q: ${f.q[lang] || f.q.zh}</div>
        <div style="color:#4D5866;">A: ${f.a[lang] || f.a.zh}</div>
      </div>
    `
    )
    .join('');

  washiFaqHead.querySelector('#faq-cycle-btn')?.addEventListener('click', () => {
    state.faqPage++;
    renderFaqStrip();
  });
}

// --- Scene Transitions ---
let veilTimer = null;
function setScene(nextMode, opts = {}) {
  const valid = ['home', 'materials', 'software', 'post'].includes(nextMode) ? nextMode : 'home';
  const prev = state.sceneMode;

  if (!opts.instant && ((prev === 'post' && valid !== 'post') || (prev !== 'post' && valid === 'post'))) {
    cloudVeil?.classList.add('passing');
    clearTimeout(veilTimer);
    veilTimer = setTimeout(() => cloudVeil?.classList.remove('passing'), 380);
  }

  // Whenever entering 'materials' fresh from another scene, open at Level 1 Wooden Shelf Catalog first!
  if (valid === 'materials' && prev !== 'materials' && !opts.keepDetail) {
    state.materialsView = 'shelf';
  }

  state.sceneMode = valid;
  document.body.dataset.scene = valid;

  interiorData.setMaterialsBookOpen?.(valid === 'materials');
  cloudSea.setPostMode?.(valid === 'post');
  if (islandData.group?.userData?.underCloudDecor) {
    islandData.group.userData.underCloudDecor.visible = valid === 'post';
  }
  applySceneKeyframe(valid, Boolean(opts.instant));
  if (valid === 'materials') renderWashiScroll();

  document.querySelectorAll('[data-mobile-scene]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mobileScene === valid);
  });

  if (!opts.skipHash) {
    const hashTarget = valid === 'home' ? '#/' : `#/${valid}`;
    if (window.location.hash !== hashTarget) {
      history.replaceState(null, '', hashTarget);
    }
  }
}

function syncLangUI() {
  const copy = SCENE_COPY[state.lang] || SCENE_COPY.zh;
  const setTxt = (id, t) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t;
  };
  setTxt('brand-sub-text', copy.brandSub);
  setTxt('home-poetic-title', copy.poeticTitle);
  setTxt('home-poetic-meta', copy.poeticMeta);
  setTxt('dive-cue-label', copy.diveCue);
  setTxt('lbl-txt-materials', copy.lblMaterials);
  setTxt('lbl-txt-software', copy.lblSoftware);
  setTxt('lbl-txt-follow', copy.lblFollow);
  setTxt('lbl-txt-tip', copy.lblTip);

  document.querySelectorAll('.sky-lang-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === state.lang);
  });

  renderWashiScroll();
  renderMicaCard();
  renderCloudPostStage();
}

function setLang(lang) {
  if (!SCENE_COPY[lang]) return;
  state.lang = lang;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  syncLangUI();
}

// --- Raycasting & Orbit ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let isDragging = false;
let activePid = null;
let lastX = 0;
let lastY = 0;
let dragDist = 0;

function findZone(obj) {
  let cur = obj;
  while (cur) {
    if (cur.userData?.zone) return cur.userData.zone;
    cur = cur.parent;
  }
  return null;
}

function pickZone(clientX, clientY) {
  pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(raycastTargets, true);
  for (const h of hits) {
    if (h.object.userData?.isInkEdge || h.object.userData?.isGlowHelper) continue;
    const z = findZone(h.object);
    if (z) return z;
  }
  return null;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  isDragging = true;
  activePid = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
  dragDist = 0;
  renderer.domElement.style.cursor = 'grabbing';
  renderer.domElement.setPointerCapture?.(e.pointerId);
});

window.addEventListener('pointermove', (e) => {
  if (isDragging && e.pointerId === activePid) {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    dragDist += Math.hypot(dx, dy);

    camRig.userDeltaAz = THREE.MathUtils.clamp(camRig.userDeltaAz - dx * 0.0042, -0.36, 0.36);
    camRig.userDeltaPol = THREE.MathUtils.clamp(camRig.userDeltaPol - dy * 0.0032, -0.18, 0.16);
    return;
  }

  if (e.target === renderer.domElement) {
    const z = pickZone(e.clientX, e.clientY);
    state.hoveredZone = z;
    interiorData.setMaterialsBookOpen?.(state.sceneMode === 'materials' || z === 'materials');
    renderer.domElement.style.cursor = z ? 'pointer' : 'grab';
  } else if (state.hoveredZone) {
    state.hoveredZone = null;
    interiorData.setMaterialsBookOpen?.(state.sceneMode === 'materials');
  }
});

function onPointerEnd(e) {
  if (!isDragging || e.pointerId !== activePid) return;
  isDragging = false;
  renderer.domElement.releasePointerCapture?.(e.pointerId);
  renderer.domElement.style.cursor = 'grab';

  if (dragDist < 6 && e.target === renderer.domElement) {
    const clicked = pickZone(e.clientX, e.clientY);
    if (clicked === 'materials') setScene('materials');
    else if (clicked === 'software') setScene('software');
    else if (clicked === 'follow' || clicked === 'tip') setScene('post');
    else if (state.sceneMode !== 'home') setScene('home');
  }
}

window.addEventListener('pointerup', onPointerEnd);
window.addEventListener('pointercancel', onPointerEnd);

let wheelCooldown = 0;
window.addEventListener(
  'wheel',
  (e) => {
    if (e.target.closest?.('.washi-scroll-inner, .mica-crystal-shell, .cloud-post-stage')) {
      if (state.sceneMode !== 'post' || isMobileViewport()) return;
    }
    const now = performance.now();
    if (now < wheelCooldown) return;
    if (state.sceneMode === 'home' && e.deltaY > 28) {
      wheelCooldown = now + 900;
      setScene('post');
    } else if (state.sceneMode === 'post' && e.deltaY < -28) {
      wheelCooldown = now + 900;
      setScene('home');
    }
  },
  { passive: true }
);

document.getElementById('brand-home-btn')?.addEventListener('click', () => setScene('home'));
document.getElementById('dive-cloud-btn')?.addEventListener('click', () => setScene('post'));
document.getElementById('ascend-home-btn')?.addEventListener('click', () => setScene('home'));

document.querySelectorAll('[data-goto]').forEach((btn) => {
  const z = btn.id.replace('lbl-', '');
  btn.addEventListener('mouseenter', () => {
    state.hoveredZone = z;
    if (z === 'materials') interiorData.setMaterialsBookOpen?.(true);
  });
  btn.addEventListener('mouseleave', () => {
    state.hoveredZone = null;
    interiorData.setMaterialsBookOpen?.(state.sceneMode === 'materials');
  });
  btn.addEventListener('click', () => setScene(btn.dataset.goto));
});

document.querySelectorAll('[data-mobile-scene]').forEach((btn) => {
  btn.addEventListener('click', () => setScene(btn.dataset.mobileScene));
});

document.querySelectorAll('.sky-lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => setLang(btn.dataset.lang));
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.sceneMode === 'materials' && state.materialsView === 'detail') {
      state.materialsView = 'shelf';
      renderWashiScroll();
    } else if (state.sceneMode !== 'home') {
      setScene('home');
    }
  }
});

window.addEventListener('resize', () => {
  renderer.setPixelRatio(getTargetPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  applySceneKeyframe(state.sceneMode, false);
  updateCameraMatrix();
});

syncLangUI();
{
  const initHash = window.location.hash.replace(/^#\/?/, '');
  if (['materials', 'software', 'post'].includes(initHash)) {
    setScene(initHash, { instant: true });
  }
}

window.__islandDebug = {
  setScene: (m, opts) => setScene(m, opts),
  openBookDetail: (id) => {
    state.activeMaterialId = id || 'how-to-live-better';
    state.materialsView = 'detail';
    setScene('materials', { instant: true, keepDetail: true });
    renderWashiScroll();
  },
  openShelf: () => {
    state.materialsView = 'shelf';
    setScene('materials', { instant: true, keepDetail: true });
    renderWashiScroll();
  },
  setLang: (l) => setLang(l),
  getStats: () => ({
    triangles: renderer.info.render.triangles,
    calls: renderer.info.render.calls,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  }),
  getState: () => ({
    lang: state.lang,
    sceneMode: state.sceneMode,
    materialsView: state.materialsView,
    activeMaterialId: state.activeMaterialId,
  }),
};

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  const camLerp = 1 - Math.exp(-delta * 5.6);
  const targetAz = camRig.baseAzimuth + camRig.userDeltaAz;
  const targetPol = THREE.MathUtils.clamp(camRig.basePolar + camRig.userDeltaPol, 0.45, 1.50);

  camRig.lookAt.lerp(camRig.targetLookAt, camLerp);
  camRig.azimuth += (targetAz - camRig.azimuth) * camLerp;
  camRig.polar += (targetPol - camRig.polar) * camLerp;
  camRig.radius += (camRig.targetRadius - camRig.radius) * camLerp;
  camRig.offsetX += (camRig.targetOffsetX - camRig.offsetX) * camLerp;
  camRig.offsetY += (camRig.targetOffsetY - camRig.offsetY) * camLerp;

  updateCameraMatrix();

  islandRoot.position.y = Math.sin(elapsed * 0.95) * 0.055;
  sunLight.position.y = 14.5 + islandRoot.position.y;
  sunLight.target.position.y = islandRoot.position.y;
  sunLight.target.updateMatrixWorld();

  runAnimators(islandData.animators, elapsed, delta);
  runAnimators(interiorData.animators, elapsed, delta);

  cloudSea.update(elapsed, delta);
  atmosphereFX.update(elapsed, delta);

  for (const [zoneKey, ctrl] of Object.entries(glowControllers)) {
    const isSel =
      (zoneKey === 'materials' && state.sceneMode === 'materials') ||
      (zoneKey === 'software' && state.sceneMode === 'software') ||
      ((zoneKey === 'follow' || zoneKey === 'tip') && state.sceneMode === 'post');
    ctrl.update(elapsed, delta, state.hoveredZone === zoneKey, isSel);
  }

  renderer.render(scene, camera);
  updateSvgLeaderLines(elapsed);
}

animate();
