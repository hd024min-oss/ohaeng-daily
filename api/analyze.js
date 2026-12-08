/**
 * 오행 데일리 비공개 백엔드 API (Vercel Serverless Function)
 * - 식재료 기미론/오행 독자 DB, 주재료 가중치 알고리즘, 궁합 점수 계산식, AI 프롬프트 내장
 * - 클라이언트에는 최종 분석 결과 JSON만 반환하여 내부 자산 노출을 차단합니다.
 */

const ELEMENT_KEYS = ['wood', 'fire', 'earth', 'metal', 'water'];

const OHAENG_META = {
  wood:  { name: '목(木)', short: '목' },
  fire:  { name: '화(火)', short: '화' },
  earth: { name: '토(土)', short: '토' },
  metal: { name: '금(金)', short: '금' },
  water: { name: '수(水)', short: '수' }
};

const PAIR_HINTS = {
  wood:  '부추·깻잎·키위·들깨·보리차·닭고기 등 청색/산미 기운을 곁들이면 간기 소통에 좋습니다.',
  fire:  '고사리·취나물·인삼·옥수수·토마토·상추 등 양기를 돋우는 식재료를 함께 드세요.',
  earth: '시금치·당근·양배추·미나리·단호박·대추차 등 비위를 편안하게 하는 토기 음식이 좋습니다.',
  metal: '배추·표고버섯·고추냉이·달래·복숭아·수정과 등 폐기와 수렴을 돕는 식재료를 추천합니다.',
  water: '검은콩·검은깨·두부·된장·메밀·미역·가지 등 신장의 진액을 보충하는 음식을 곁들이세요.'
};

// ==========================================
// 1. 비공개 식재료 오행 DB 및 복합 요리 가중치 DB
// ==========================================
const INGREDIENT_TOKENS = [
  {
    kw: ['고사리', '고사리나물', '복령', '영지', '영지버섯', '영지차', '맥문동', '참당귀', '인삼', '홍삼', '생지황', '취나물', '두릅', '냉이', '해바라기씨', '도토리', '도토리묵', '술', '소주', '맥주', '막걸리', '와인', '포도주', '팥', '팥죽', '커피', '아메리카노', '에스프레소', '홍차', '양고기', '양꼬치', '염소', '석류'],
    ratios: { wood: 15, fire: 60, earth: 15, metal: 5, water: 5 },
    note: '고미(쓴맛)·적색·온열 발산 입심(入心) — 정화(火) 주축'
  },
  {
    kw: ['수수', '조', '자몽', '살구', '살구씨', '하귤', '붕깡', '당유자', '은행', '쑥갓', '상추', '양상추', '셀러리', '케일', '결명자', '결명자차', '도라지', '더덕', '풋고추', '근대', '쑥', '쑥차', '씀바귀', '고추나물', '고들빼기', '유채나물', '익모초', '비트', '곱창', '대창', '막창', '염통', '순대', '칠면조', '참새', '작설차', '초콜릿', '우롱차', '양갱', '짜장', '짜장면', '면실유', '메뚜기', '불개미', '숯'],
    ratios: { wood: 15, fire: 55, earth: 15, metal: 10, water: 5 },
    note: '고미·불맛·혈맥 순환 촉진 입심(入心) — 정화(火) 주축'
  },
  {
    kw: ['옥수수', '옥수수기름', '좁쌀', '녹두', '녹두전', '숙주', '숙주나물', '콩나물', '콩나물국', '오이', '우엉', '우무', '뽕잎', '토란', '죽순', '토마토', '방울토마토', '비파', '으름', '버찌', '무화과', '오디', '곶감', '아몬드', '비자', '오리고기', '오리로스', '훈제오리', '오리알', '번데기', '장어', '장어구이', '북어', '북엇국', '황태', '상어', '요구르트', '요거트', '버섯', '느타리버섯', '팽이버섯', '새송이버섯', '송이버섯', '양송이', '동충하초', '아가리쿠스', '상황버섯', '차가버섯', '노루궁뎅이버섯', '솔잎', '솔잎차', '감잎차', '코코아', '콜라', '올리브', '올리브유', '콘샐러드', '율피', '알로에', '선인장', '로얄젤리', '화분', '송화가루', '키토산', '타닌', '스쿠알렌'],
    ratios: { wood: 15, fire: 45, earth: 20, metal: 10, water: 10 },
    note: '담백·떫은맛 심포·삼초 순환 — 상화(相火·화 보조) 주축'
  },
  {
    kw: ['단감', '감', '홍시', '참외', '바나나', '멜론', '찹쌀', '멥쌀', '쌀', '쌀밥', '백미', '떡', '기장', '황기장', '피쌀', '메조', '차조', '탱자', '후박', '보리싹', '새싹보리', '시금치', '시금치나물', '당근', '홍당무', '양배추', '브로콜리', '미나리', '감자', '돌나물', '청경채', '파프리카', '호박잎', '수세미', '콜리플라워', '고구마줄기', '연'],
    ratios: { wood: 15, fire: 10, earth: 55, metal: 10, water: 10 },
    note: '감미(단맛)·황색·둥근 형태 입비(入脾) — 토(土) 주축'
  },
  {
    kw: ['소고기', '쇠고기', '한우', '불고기', '갈비', '스테이크', '육회', '토끼고기', '미꾸라지', '추어탕', '문어', '대추', '대추차', '고구마', '호박', '단호박', '애호박', '꿀', '꿀시럽', '설탕', '연근', '버터', '인삼차', '둥글레차', '칡차', '구기자차', '식혜', '두충차', '감초차', '국화차', '컴프리차', '자스민차', '아이스크림', '쌀국수', '월남쌈', '당면', '카레', '엿', '연유', '마시멜로우', '야콘'],
    ratios: { wood: 10, fire: 15, earth: 55, metal: 10, water: 10 },
    note: '비위 보익·감미 온중 — 토(土) 주축'
  },
  {
    kw: ['배추', '배춧국', '백김치', '겉절이', '표고버섯', '고추냉이', '와사비', '겨자', '겨자싹', '달래', '후추', '박하', '박하차', '박하사탕', '수정과', '말고기', '무', '무국', '깍두기', '무싹', '배', '마늘', '양파', '파', '대파', '쪽파', '생강', '생강차', '고추', '고춧가루', '고추장', '복숭아', '머위', '머위나물', '피망', '원추리', '이질풀', '신선초', '아욱', '양하', '염교', '쌍화차', '계피', '계피차', '칠리소스'],
    ratios: { wood: 5, fire: 15, earth: 15, metal: 60, water: 5 },
    note: '신미(매운맛)·백색·발산 수렴 입폐(入肺) — 금(金) 주축'
  },
  {
    kw: ['현미', '현미찹쌀', '배아미', '율무', '율무차', '우유', '조개', '조개류', '바지락', '백합', '백합조개', '어패류', '생선회', '회', '흰색생선', '광어', '우럭', '도미', '갈치', '조기', '굴비', '명태', '아귀', '아구', '도다리', '민물고기', '어묵'],
    ratios: { wood: 5, fire: 5, earth: 20, metal: 55, water: 15 },
    note: '백색·비린내·수렴 성질 입폐(入肺) — 금(金) 주축'
  },
  {
    kw: ['검은콩', '서리태', '흑태', '시목태', '쥐눈이콩', '검은깨', '흑임자', '메밀', '메밀국수', '메밀묵', '냉면', '흑미', '흑미밥', '대두', '노란콩', '백태', '두부', '순두부', '콩비지', '두유', '베지밀', '된장', '청국장', '나또', '막장', '젓갈', '젓갈류', '새우젓', '명란젓', '오징어젓', '창란젓', '짠지', '콩잎지', '마늘지', '오이지', '가지', '가지나물', '밤', '마', '파래', '수박', '간장', '소금', '천일염', '죽염', '액젓', '치즈', '옥수수수염', '다시마차', '두향차'],
    ratios: { wood: 5, fire: 0, earth: 20, metal: 10, water: 65 },
    note: '흑색·함미(짠맛)·콩발효 진액 보충 입신(入腎) — 수(水) 주축'
  },
  {
    kw: ['돼지고기', '삼겹살', '목살', '수육', '족발', '보쌈', '하몽', '햄', '베이컨', '장조림', '오골계', '자라', '해구신', '굼벵이', '개구리', '지렁이', '오징어', '낙지', '해삼', '굴', '전복', '홍합', '오분자기', '어란', '생선알', '명란', '날치알', '고래', '고래고기', '가물치', '새우', '게', '연어', '멸치', '해산물', '생선', '생선구이', '생선조림', '미역', '미역국', '다시마', '김', '톳', '매생이', '콩잎', '함초', '청각', '클로렐라', '블루베리'],
    ratios: { wood: 5, fire: 5, earth: 15, metal: 15, water: 60 },
    note: '수생(水生)·한량·신장 정혈 보익 — 수(水) 주축'
  },
  {
    kw: ['작약', '차전자피', '치자', '신김치', '묵은지', '김치', '동치미', '민들레'],
    ratios: { wood: 60, fire: 5, earth: 15, metal: 5, water: 15 },
    note: '산미·발효·소간청열 생발 입간(入肝) — 목(木) 주축'
  },
  {
    kw: ['참깨', '들깨', '참기름', '들기름', '깻묵', '땅콩', '땅콩차', '피스타치오', '캐슈넛', '캐슈', '유채기름', '카놀라유', '팜유', '포도씨유', '식초', '구연산', '비타민C'],
    ratios: { wood: 55, fire: 0, earth: 25, metal: 0, water: 20 },
    note: '종자·견과·산미 생발 간혈 윤택 — 목(木) 주축'
  },
  {
    kw: ['파인애플', '딸기', '호두', '잣', '보이차', '녹차', '오미자', '오미자차', '칡', '오가피', '사이다', '커피크림', '키위', '골드키위', '참다래', '다래', '보리', '보리밥', '보리차', '밀', '밀가루', '라면', '국수', '우동', '잠두콩', '강낭콩', '피자', '스파게티', '파스타', '마카로니'],
    ratios: { wood: 55, fire: 15, earth: 20, metal: 0, water: 10 },
    note: '산미(신맛)·청색·곡류 생발 입간(入肝) — 목(木) 주축'
  },
  {
    kw: ['닭고기', '삼계탕', '치킨', '계란', '달걀', '등푸른생선', '고등어', '꽁치', '삼치', '청어', '참치', '노루', '사슴', '개고기', '꿩', '메추리', '소간', '돼지간', '쓸개'],
    ratios: { wood: 55, fire: 15, earth: 15, metal: 5, water: 10 },
    note: '간담 보익·등푸른어류·조류 — 목(木) 주축'
  },
  {
    kw: ['완두콩', '청태', '부추', '깻잎', '열무', '포도', '청포도', '샤인머스캣', '건포도', '복분자', '망고', '체리', '모과', '자두', '오렌지', '밀감', '앵두', '유자', '유자차', '매실', '레몬', '라임', '귤', '한라봉', '천혜향', '사과', '나물'],
    ratios: { wood: 60, fire: 10, earth: 15, metal: 5, water: 10 },
    note: '청색 엽채·산미 과일 간기 소통 — 목(木) 주축'
  }
];

const COMPOUND_DISH_DB = [
  { kw: ['짬뽕'], ratios: { wood: 40, fire: 15, earth: 5, metal: 25, water: 15 }, note: '주재료 밀가루 면(목) 중심 + 매운 양념·파·양파(금·화) + 해물·국물(수) 조화' },
  { kw: ['짜장면', '자장면'], ratios: { wood: 40, fire: 35, earth: 5, metal: 10, water: 10 }, note: '주재료 밀가루 면(목) + 춘장·볶음 열기(화) + 돼지고기·양파(수·금)' },
  { kw: ['칼국수', '수제비', '잔치국수'], ratios: { wood: 50, fire: 5, earth: 10, metal: 15, water: 20 }, note: '주재료 밀가루 면(목) 중심 + 멸치·조개 육수(수·금) + 호박 고명(토)' },
  { kw: ['비빔국수', '쫄면'], ratios: { wood: 45, fire: 10, earth: 15, metal: 25, water: 5 }, note: '주재료 밀가루 면(목) + 고추장·마늘 양념(금) + 채소·단맛(토)' },
  { kw: ['라멘'], ratios: { wood: 45, fire: 10, earth: 0, metal: 15, water: 30 }, note: '주재료 밀가루 면(목) + 돼지 육수·차슈·간장(수) + 파·마늘(금)' },
  { kw: ['콩국수'], ratios: { wood: 45, fire: 10, earth: 5, metal: 0, water: 40 }, note: '주재료 밀가루 면(목) + 대두 콩국물·소금(수) + 오이 고명(화)' },
  { kw: ['김치찌개'], ratios: { wood: 35, fire: 10, earth: 5, metal: 15, water: 35 }, note: '주재료 신김치(목) + 돼지고기·두부·국물(수) + 매운 양념(금·화)' },
  { kw: ['된장찌개'], ratios: { wood: 5, fire: 10, earth: 25, metal: 15, water: 45 }, note: '주재료 된장·두부·국물(수) + 애호박·감자(토) + 대파·마늘(금)' },
  { kw: ['순두부찌개'], ratios: { wood: 15, fire: 15, earth: 5, metal: 20, water: 45 }, note: '주재료 순두부·해물·국물(수) + 고추기름·파(금·화) + 계란(목)' },
  { kw: ['부대찌개'], ratios: { wood: 25, fire: 10, earth: 10, metal: 15, water: 40 }, note: '주재료 햄·소시지·두부(수) + 라면사리·김치(목) + 양념(금·화)' },
  { kw: ['설렁탕', '곰탕', '갈비탕'], ratios: { wood: 0, fire: 10, earth: 50, metal: 15, water: 25 }, note: '주재료 소고기·사골(토) 중심 + 국물·소금(수) + 대파·무·후추(금)' },
  { kw: ['육개장'], ratios: { wood: 5, fire: 25, earth: 35, metal: 25, water: 10 }, note: '주재료 소고기(토) + 고사리·열기(화) + 대파·고춧가루(금)' },
  { kw: ['순대국', '순댓국'], ratios: { wood: 10, fire: 35, earth: 0, metal: 15, water: 40 }, note: '주재료 돼지국물·내장(수) + 순대(화) + 파·다대기·들깨(금·목)' },
  { kw: ['감자탕', '뼈해장국'], ratios: { wood: 15, fire: 5, earth: 25, metal: 10, water: 45 }, note: '주재료 돼지등뼈·된장 국물(수) + 감자·우거지(토) + 들깨·깻잎(목)' },
  { kw: ['비빔밥'], ratios: { wood: 15, fire: 20, earth: 45, metal: 15, water: 5 }, note: '주재료 쌀밥·시금치·당근·소고기(토) + 고사리·콩나물(화) + 고추장·참기름(금·목)' },
  { kw: ['김밥'], ratios: { wood: 15, fire: 10, earth: 45, metal: 5, water: 25 }, note: '주재료 쌀밥·당근·시금치(토) + 김·햄(수) + 계란·참기름(목)' },
  { kw: ['볶음밥'], ratios: { wood: 20, fire: 10, earth: 45, metal: 15, water: 10 }, note: '주재료 쌀밥(토) 중심 + 계란·기름(목) + 파·양파(금)' },
  { kw: ['떡볶이'], ratios: { wood: 5, fire: 10, earth: 45, metal: 35, water: 5 }, note: '주재료 쌀떡·단맛(토) + 고추장·고춧가루·어묵·대파(금)' },
  { kw: ['돈까스', '돈가스'], ratios: { wood: 25, fire: 15, earth: 10, metal: 5, water: 45 }, note: '주재료 돼지고기(수) 중심 + 밀가루·빵가루 튀김(목·화) + 양배추(토)' },
  { kw: ['제육볶음'], ratios: { wood: 0, fire: 15, earth: 10, metal: 30, water: 45 }, note: '주재료 돼지고기(수) 중심 + 고추장·고춧가루·양파·파(금) + 볶음 열기(화)' },
  { kw: ['탕수육'], ratios: { wood: 25, fire: 10, earth: 20, metal: 5, water: 40 }, note: '주재료 돼지고기(수) + 밀가루·식초(목) + 전분·단맛·당근(토)' },
  { kw: ['잡채'], ratios: { wood: 10, fire: 10, earth: 50, metal: 10, water: 20 }, note: '주재료 당면·소고기·시금치·당근(토) + 간장(수) + 참기름·양파(목·금)' },
  { kw: ['초밥', '스시'], ratios: { wood: 15, fire: 0, earth: 40, metal: 25, water: 20 }, note: '주재료 쌀밥(토) + 흰살생선·와사비(금) + 해산물·간장(수) + 식초(목)' },
  { kw: ['햄버거'], ratios: { wood: 35, fire: 15, earth: 35, metal: 10, water: 5 }, note: '주재료 밀가루 번(목) + 소고기 패티(토) + 양상추·토마토·구이 열기(화)' },
  { kw: ['샌드위치'], ratios: { wood: 45, fire: 20, earth: 15, metal: 5, water: 15 }, note: '주재료 밀가루 식빵(목) 중심 + 채소·토마토(화) + 햄·치즈·버터(수·토)' },
  { kw: ['마라탕'], ratios: { wood: 5, fire: 25, earth: 20, metal: 35, water: 15 }, note: '매운 마라·고추·배추(금) + 열기·고추기름·버섯(화) + 당면·청경채·소고기(토)' }
];

const PRIMARY_INGREDIENT_REGEX = /(쌀|밥|떡|밀|면|국수|라면|우동|파스타|피자|빵|보리|현미|메밀|소고기|쇠고기|한우|돼지고기|삼겹살|목살|닭고기|치킨|오리고기|양고기|말고기|생선|고등어|연어|광어|참치|장어|문어|오징어|낙지|두부)/;

// ==========================================
// 2. 보안 유틸리티 (Rate Limit & Origin 검사)
// ==========================================
const ipRequestMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQ = 30;

function checkRateLimit(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : (req.socket?.remoteAddress || 'unknown');

  const now = Date.now();
  const record = ipRequestMap.get(ip);

  if (!record || now > record.resetAt) {
    ipRequestMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (record.count >= RATE_LIMIT_MAX_REQ) {
    return false;
  }
  record.count += 1;
  return true;
}

function isOriginAllowed(req) {
  const allowedEnv = process.env.ALLOWED_ORIGINS;
  if (!allowedEnv) return true; // 환경변수 미설정 시 기본 허용 (배포 후 도메인 설정 권장)

  const allowedList = allowedEnv.split(',').map(s => s.trim()).filter(Boolean);
  if (allowedList.length === 0) return true;

  const origin = req.headers.origin || '';
  const referer = req.headers.referer || '';
  return allowedList.some(domain => origin.startsWith(domain) || referer.startsWith(domain));
}

// ==========================================
// 3. 핵심 분석 및 점수 계산 엔진 (비공개)
// ==========================================
function sanitizeElement(el, fallback) {
  return ELEMENT_KEYS.includes(el) ? el : fallback;
}

function normalizeRatios(raw) {
  const obj = {};
  let sum = 0;
  ELEMENT_KEYS.forEach(k => {
    const v = Math.max(0, Number(raw?.[k]) || 0);
    obj[k] = v;
    sum += v;
  });
  if (sum <= 0) return { wood: 20, fire: 20, earth: 20, metal: 20, water: 20 };

  let acc = 0;
  ELEMENT_KEYS.forEach((k, idx) => {
    if (idx === ELEMENT_KEYS.length - 1) {
      obj[k] = Math.max(0, 100 - acc);
    } else {
      obj[k] = Math.round((obj[k] / sum) * 100);
      acc += obj[k];
    }
  });
  return obj;
}

function isKeywordValidMatch(cleanText, kw) {
  if (!cleanText.includes(kw)) return false;
  if (kw === '고추' && cleanText.replace(/고추냉이|풋고추|고추나물/g, '').indexOf('고추') === -1) return false;
  if (kw === '나물' && cleanText.replace(/취나물|고사리나물|머위나물|시금치나물|가지나물|숙주나물|콩나물|고추나물|유채나물|돌나물/g, '').indexOf('나물') === -1) return false;
  if (kw === '배추' && cleanText.replace(/양배추|배추김치/g, '').indexOf('배추') === -1) return false;
  if (kw === '보리' && cleanText.replace(/보리싹|새싹보리/g, '').indexOf('보리') === -1) return false;
  if (kw === '쌀' && cleanText.replace(/찹쌀|현미찹쌀|좁쌀/g, '').indexOf('쌀') === -1) return false;
  if (kw === '버섯' && cleanText.replace(/영지버섯|표고버섯/g, '').indexOf('버섯') === -1) return false;
  if (kw === '감' && cleanText.replace(/감자|감귤|곶감|감잎차|감초차|밀감/g, '').indexOf('감') === -1) return false;
  if (kw === '무' && cleanText.replace(/무화과|무침|열무|단무지|우무|율무|무싹/g, '').indexOf('무') === -1) return false;
  if (kw === '배' && cleanText.replace(/양배추|배추|배춧국|배추김치|배아미/g, '').indexOf('배') === -1) return false;
  if (kw === '김' && cleanText.replace(/김치|배추김치|신김치|백김치|김치찌개/g, '').indexOf('김') === -1) return false;
  if (kw === '김치' && cleanText.replace(/백김치|김치찌개/g, '').indexOf('김치') === -1) return false;
  if (kw === '파' && cleanText.replace(/파인애플|파래|파프리카|양파|파스타|비파|허파/g, '').indexOf('파') === -1) return false;
  if (kw === '마' && cleanText.replace(/마늘|마라탕|고구마|마육|마카로니|마시멜로우|다시마|토마토/g, '').indexOf('마') === -1) return false;
  if (kw === '회' && cleanText.replace(/육회/g, '').indexOf('회') === -1) return false;
  if (kw === '밀' && cleanText.replace(/메밀|베지밀|밀감/g, '').indexOf('밀') === -1) return false;
  if (kw === '칡' && cleanText.replace(/칡차/g, '').indexOf('칡') === -1) return false;
  if (kw === '인삼' && cleanText.replace(/인삼차/g, '').indexOf('인삼') === -1) return false;
  if (kw === '옥수수' && cleanText.replace(/옥수수수염|옥수수엿/g, '').indexOf('옥수수') === -1) return false;
  if (kw === '마늘' && cleanText.replace(/마늘지|마늘엿/g, '').indexOf('마늘') === -1) return false;
  if (kw === '포도' && cleanText.replace(/포도주/g, '').indexOf('포도') === -1) return false;
  if (kw === '오이' && cleanText.replace(/오이지/g, '').indexOf('오이') === -1) return false;
  if (kw === '생선' && cleanText.replace(/등푸른생선|흰색생선|생선회|생선알/g, '').indexOf('생선') === -1) return false;
  return true;
}

function analyzeFoodTextLocal(text) {
  const cleanText = String(text || '').trim();
  const compactText = cleanText.replace(/\s+/g, '');
  const sum = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  const matchedNotes = [];
  let matchCount = 0;

  // 1) 대표 복합 요리 매칭 (주재료 우선 가중치 적용)
  const matchedDish = COMPOUND_DISH_DB.find(dish => dish.kw.some(k => compactText.includes(k)));
  if (matchedDish) {
    const isExactDish = matchedDish.kw.some(k => compactText === k);
    if (isExactDish) {
      return {
        matched: true,
        ratios: normalizeRatios(matchedDish.ratios),
        notes: [matchedDish.note]
      };
    }
    matchCount++;
    matchedNotes.push(matchedDish.note);
    ELEMENT_KEYS.forEach(el => sum[el] += matchedDish.ratios[el] * 2.2);

    const dishStripped = matchedDish.kw.reduce((acc, k) => acc.replace(k, ''), compactText);
    INGREDIENT_TOKENS.forEach(group => {
      if (group.kw.some(k => isKeywordValidMatch(dishStripped, k))) {
        matchCount++;
        matchedNotes.push(group.note);
        ELEMENT_KEYS.forEach(el => sum[el] += group.ratios[el] * 0.9);
      }
    });
    return { matched: true, ratios: normalizeRatios(sum), notes: matchedNotes };
  }

  // 2) 단일·조합 식재료 매칭 (주재료 1.6배 · 부재료 1.0배 가중치)
  INGREDIENT_TOKENS.forEach(group => {
    const hitKw = group.kw.find(k => isKeywordValidMatch(cleanText, k));
    if (hitKw) {
      matchCount++;
      matchedNotes.push(group.note);
      const weight = PRIMARY_INGREDIENT_REGEX.test(hitKw) ? 1.6 : 1.0;
      ELEMENT_KEYS.forEach(el => sum[el] += group.ratios[el] * weight);
    }
  });

  if (matchCount === 0) {
    return {
      matched: false,
      ratios: { wood: 20, fire: 20, earth: 30, metal: 15, water: 15 },
      notes: ['일반 복합 식단 (중앙 토기 중심 오행 균형)']
    };
  }
  return { matched: true, ratios: normalizeRatios(sum), notes: matchedNotes };
}

function evaluateHarmony(ratios, needEl, excessEl) {
  const needVal = ratios[needEl] || 0;
  const excessVal = ratios[excessEl] || 0;
  const domKey = Object.entries(ratios).sort((a, b) => b[1] - a[1])[0][0];

  let score = 58 + Math.round(needVal * 0.65) - Math.round(excessVal * 0.45);
  if (domKey === needEl) score += 8;
  if (domKey === excessEl && excessVal >= 45) score -= 10;
  return Math.max(32, Math.min(98, score));
}

function getBadgeInfo(score) {
  if (score >= 78) return { level: 'high', label: '✨ 부족 기운을 채워주는 최상의 궁합' };
  if (score >= 58) return { level: 'mid',  label: '👍 무난하고 조화로운 식단' };
  return { level: 'low', label: '⚖️ 과잉 기운 조절이 필요한 식단' };
}

function buildFoodResponse({ name, ratios, notes, serverTip, needEl, excessEl, userName }) {
  const normalized = normalizeRatios(ratios);
  const dominantKey = Object.entries(normalized).sort((a, b) => b[1] - a[1])[0][0];
  const dominantMeta = OHAENG_META[dominantKey];
  const score = evaluateHarmony(normalized, needEl, excessEl);
  const badge = getBadgeInfo(score);
  const needMeta = OHAENG_META[needEl];
  const exMeta = OHAENG_META[excessEl];
  const safeName = (userName || '사용자').trim();

  const desc = `판독 근거: ${notes.join(' · ')}. ${safeName}님의 보완 목표(${needMeta.name})와 주의 오행(${exMeta.name}) 기준으로 ${dominantMeta.name} 기운이 중심을 이룹니다.`;
  const tip = serverTip || PAIR_HINTS[needEl];

  return {
    name,
    ratios: normalized,
    dominantKey,
    dominantLabel: `주축: ${dominantMeta.name} (${normalized[dominantKey]}%)`,
    harmonyScore: score,
    badge,
    analysisDesc: desc,
    pairingTip: tip
  };
}

function buildLocationFallback(locText, envType) {
  const envRatios = {
    city:   { wood: 10, fire: 35, earth: 20, metal: 25, water: 10 },
    nature: { wood: 50, fire: 15, earth: 20, metal: 5,  water: 10 },
    water:  { wood: 15, fire: 5,  earth: 15, metal: 15, water: 50 }
  };
  const base = { ...(envRatios[envType] || envRatios.city) };
  if (/산|숲|공원|수목원/.test(locText)) { base.wood += 20; base.fire -= 10; base.metal -= 10; }
  if (/강|바다|해운대|호수|천|해변/.test(locText)) { base.water += 20; base.fire -= 10; base.earth -= 10; }
  if (/강남|여의도|종로|빌딩|역/.test(locText)) { base.metal += 15; base.fire += 10; base.wood -= 15; base.water -= 10; }
  return normalizeRatios(base);
}

// ==========================================
// 4. Gemini AI 호출 래퍼 (비공개 프롬프트 포함)
// ==========================================
async function callGeminiJSON(apiKey, parts, temperature = 0.2) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature }
      })
    }
  );
  if (!response.ok) return null;
  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

// ==========================================
// 5. 메인 핸들러
// ==========================================
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!isOriginAllowed(req)) {
    return res.status(403).json({ error: '허용되지 않은 접근입니다.' });
  }

  if (!checkRateLimit(req)) {
    return res.status(429).json({ error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  try {
    const body = req.body || {};
    const type = body.type || 'food';
    const needEl = sanitizeElement(body.needEl, 'water');
    const excessEl = sanitizeElement(body.excessEl, 'fire');
    const userName = String(body.userName || '나 (본인)').slice(0, 20);

    // ---------------------------------------------------------
    // [A] 위치·공간 기운 측정 모드
    // ---------------------------------------------------------
    if (type === 'location') {
      const { query, lat, lng, envType } = body;
      const hasCoords = typeof lat === 'number' && typeof lng === 'number';
      const rawLocText = String(query || '').trim();
      let place = rawLocText || '현재 머무는 공간';
      let ratios = null;
      let summary = null;
      let tip = null;

      if (apiKey && (rawLocText || hasCoords)) {
        const targetDesc = hasCoords
          ? `위도 ${lat.toFixed(5)}, 경도 ${lng.toFixed(5)} (대한민국 GPS 좌표)`
          : `지역명: ${rawLocText}`;

        const locPrompt = `당신은 대한민국 지리·풍수지리·명리학 기반 공간 오행 분석 전문가입니다.
주어진 GPS 위경도 좌표 또는 지역명을 바탕으로, 해당 좌표가 속한 대한민국의 정확한 '시/도 구/군 동/읍/면' 행정동 이름을 먼저 특정하고, 그 동네의 실제 지형(산세, 한강/하천/바다 수계 인접성, 공원/녹지, 오피스/상권 밀도)을 분석하여 오행 비율(wood, fire, earth, metal, water 합계 100)을 JSON으로 반환하세요.
- 산·구릉·주거 안정 지형 중심: 토(土) 높음
- 한강·하천·바다·수변 인접 지역: 수(水) 높음
- 공원·숲·창작·대학가·생동감 상권: 목(木) 높음
- 고층 오피스·번화가·열기 밀집 상권: 화(火)·금(金) 높음

반드시 아래 JSON 형식으로만 응답하세요:
{
  "place": "특정된 정확한 한국 행정동 주소 (예: 서울특별시 마포구 합정동)",
  "ratios": { "wood": 20, "fire": 20, "earth": 20, "metal": 20, "water": 20 },
  "summary": "해당 동네의 실제 지형과 기운 특징 설명 2문장",
  "tip": "이 공간에서 오행 균형을 맞추는 실용 팁 1문장"
}`;

        try {
          const aiLoc = await callGeminiJSON(apiKey, [{ text: `${locPrompt}\n\n대상 위치: ${targetDesc}` }], 0.1);
          if (aiLoc && aiLoc.ratios) {
            place = aiLoc.place || place;
            ratios = normalizeRatios(aiLoc.ratios);
            summary = aiLoc.summary || null;
            tip = aiLoc.tip || null;
          }
        } catch (_) {
          // AI 호출 실패 시 서버 내부 폴백으로 안전 전환
        }
      }

      if (!ratios) {
        ratios = buildLocationFallback(place, envType);
      }

      const dominantKey = Object.entries(ratios).sort((a, b) => b[1] - a[1])[0][0];
      const dominantMeta = OHAENG_META[dominantKey];
      const needMeta = OHAENG_META[needEl];
      const harmonyScore = evaluateHarmony(ratios, needEl, excessEl);

      return res.status(200).json({
        place,
        ratios,
        dominantKey,
        dominantLabel: `주축: ${dominantMeta.name} (${ratios[dominantKey]}%)`,
        harmonyScore,
        analysisDesc: summary || `선택하신 '${place}' 공간은 ${dominantMeta.name} 기운이 강하게 흐르는 지형입니다. ${userName}님의 보완 오행(${needMeta.name})과 상호작용하여 에너지 순환을 돕습니다.`,
        actionTip: tip
          ? `💡 ${tip}`
          : `💡 추천 개운 행동: ${needMeta.name} 방위(목=동, 화=남, 토=중앙, 금=서, 수=북)를 바라보며 잠시 심호흡하거나 해당 오행 차를 마셔보세요.`
      });
    }

    // ---------------------------------------------------------
    // [B] 걸신 · 음식/식재료 오행 판독 모드
    // ---------------------------------------------------------
    const { imageBase64, mimeType, query } = body;
    const cleanQuery = String(query || '').trim();

    if (!cleanQuery && !imageBase64) {
      return res.status(400).json({ error: '음식 이름 또는 사진을 입력해 주세요.' });
    }

    // 1) 텍스트 단독 조회 시 비공개 로컬 DB 우선 매칭 (초고속 응답 & API 비용 절감)
    if (!imageBase64 && cleanQuery) {
      const localRes = analyzeFoodTextLocal(cleanQuery);
      if (localRes.matched) {
        return res.status(200).json(buildFoodResponse({
          name: cleanQuery,
          ratios: localRes.ratios,
          notes: localRes.notes,
          serverTip: null,
          needEl,
          excessEl,
          userName
        }));
      }
    }

    // 2) 이미지 판독 또는 로컬 DB 미등록 음식 -> Gemini 비공개 프롬프트 호출
    if (apiKey) {
      const foodPrompt = `당신은 한의학 기미론(氣味論)·본초학 및 오행(五行: 목·화·토·금·수) 식재료 판독 전문가입니다.
제공된 음식 사진(또는 음식명)을 정확히 식별하여 반드시 아래 기준과 JSON 형식으로만 응답하세요.

[주재료 우선 가중치 규칙 (군신좌사 원리 · 복합 요리 필수 적용)]
- 여러 재료가 섞인 요리는 실제 섭취량과 무게 중심을 기준으로 다음 가중치를 적용하세요:
  1) 주재료 (면·밥·떡·빵·메인 육류·생선): 50~55% 가중치
  2) 국물·양념·소스 (고춧가루·된장·간장·육수·조리 열기): 25~30% 가중치
  3) 부재료·고명 (채소·해물 토핑): 15~20% 가중치

[필수 준수 오행 식재료 기준]
- 정화(火) 주축 (55~60%): 고사리, 복령, 영지버섯, 인삼, 홍삼, 취나물, 두릅, 냉이, 도토리, 술, 팥, 커피, 홍차, 양고기, 석류, 수수, 자몽, 살구, 쑥갓, 상추, 셀러리, 케일, 도라지, 더덕, 쑥, 씀바귀, 비트, 곱창, 순대, 초콜릿, 짜장
- 상화(相火) 주축 (45~50%): 옥수수, 녹두, 숙주, 콩나물, 오이, 우엉, 토란, 토마토, 무화과, 아몬드, 오리고기, 장어, 북어, 요거트, 버섯류(표고·영지 제외), 코코아, 올리브유
- 토(土) 주축 (50~55%): 감, 참외, 바나나, 멜론, 쌀·밥·떡, 시금치, 당근, 양배추, 브로콜리, 미나리, 감자, 청경채, 파프리카, 소고기, 추어탕, 문어, 대추, 고구마, 호박, 꿀, 연근, 버터, 쌀국수, 당면, 카레
- 금(金) 주축 (50~60%): 배추, 표고버섯, 와사비, 겨자, 달래, 후추, 박하, 말고기, 무, 배, 마늘, 양파, 파, 생강, 고추·고추장, 복숭아, 피망, 현미, 율무, 우유, 조개류, 흰살생선, 어묵
- 수(水) 주축 (60~65%): 검은콩, 검은깨, 메밀, 흑미, 대두, 두부, 두유, 된장, 청국장, 젓갈류, 가지, 밤, 마, 수박, 간장, 소금, 치즈, 돼지고기, 햄·베이컨, 오징어, 낙지, 굴, 전복, 홍합, 미역, 다시마, 김
- 목(木) 주축 (55~60%): 키위, 참깨, 들깨, 땅콩, 파인애플, 딸기, 호두, 잣, 녹차, 오미자, 보리, 밀(면·빵·파스타·피자), 완두콩, 닭고기, 계란, 등푸른생선(고등어·참치), 부추, 깻잎, 김치, 포도, 망고, 오렌지, 귤, 레몬, 사과, 식초

반드시 아래 JSON 형식으로만 응답하세요 (ratios 5개 합계는 반드시 100):
{
  "name": "식별된 정확한 한국어 품목명",
  "stateType": "raw 또는 cooked",
  "ratios": { "wood": 20, "fire": 20, "earth": 20, "metal": 20, "water": 20 },
  "summary": "핵심 기미론·본초 근거 1~2문장",
  "tip": "섭취 및 균형 식재료 팁 1문장"
}`;

      const parts = [{ text: `${foodPrompt}\n\n사용자 입력 텍스트: ${cleanQuery || '사진 기반 자동 판별'}` }];
      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: imageBase64
          }
        });
      }

      try {
        const aiRes = await callGeminiJSON(apiKey, parts, 0.2);
        if (aiRes && aiRes.ratios) {
          const identifiedName = aiRes.name || cleanQuery || '이미지 판독 음식';
          const localCheck = analyzeFoodTextLocal(identifiedName);
          const useLocalRatios = localCheck.matched && aiRes.stateType !== 'cooked';

          return res.status(200).json(buildFoodResponse({
            name: identifiedName,
            ratios: useLocalRatios ? localCheck.ratios : aiRes.ratios,
            notes: useLocalRatios
              ? [aiRes.summary, ...localCheck.notes].filter(Boolean)
              : [aiRes.summary || 'AI 기미론·오행 정밀 판독 결과'],
            serverTip: aiRes.tip || null,
            needEl,
            excessEl,
            userName
          }));
        }
      } catch (_) {
        // AI 호출 실패 시 안전 폴백
      }
    }

    // 3) 최종 안전 폴백
    return res.status(200).json(buildFoodResponse({
      name: cleanQuery || '첨부한 식단',
      ratios: { wood: 20, fire: 20, earth: 30, metal: 15, water: 15 },
      notes: ['일반 복합 식단 (중앙 토기 중심 오행 균형)'],
      serverTip: null,
      needEl,
      excessEl,
      userName
    }));
  } catch (err) {
    return res.status(500).json({ error: '분석 처리 중 일시적인 오류가 발생했습니다.' });
  }
}