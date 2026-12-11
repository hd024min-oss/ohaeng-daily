/**
 * 오행 데일리 비공개 백엔드 API v3 (Vercel Serverless Function)
 * ------------------------------------------------------------
 * [음식 엔진 v2 유지]
 *  - 황제내경 육장육부·오행식 단일 기준표(SSOT)
 *  - 조리법(포제) · 섭취 온도 · 사용자 보정 칩 매트릭스
 *  - 상생(相生)·상극(相克) 정밀 궁합 점수 및 군신좌사 분해 리포트
 *  - 사용자 1초 피드백 수집 (Supabase 선택 연동 / 서버 로그 폴백)
 *
 * [위치·공간 엔진 v3 — 풍수 본질 중심 + 실측 GIS 보조]
 *  - '산=무조건 목' 단순 물리 공식 및 환경 칩 왜곡 완전 제거
 *  - 1계층: 대한민국 주요 명산·권역 풍수 SSOT 기준표 (남산·관악산=화, 북한산=금·화 등)
 *  - 2계층: 광역 중심축(서울 도성 기준) 거시 방위 자동 산출 (남=주작 화, 동=청룡 목, 서=백호 금, 북=현무 수)
 *  - 3계층: 미등록 지역은 Gemini 풍수 3축(방위·오성산체·인문물상) 구조화 판독 수행
 *  - 4계층: Open-Meteo 8방위 실측 고도·기상 + 국토부 V-World를 객관적 팩트 및 15% 미세 보정으로 결합
 */

export const ELEMENT_KEYS = ['wood', 'fire', 'earth', 'metal', 'water'];

export const OHAENG_META = {
  wood:  { name: '목(木)', short: '목', hanja: '木', dir: '동쪽' },
  fire:  { name: '화(火)', short: '화', hanja: '火', dir: '남쪽' },
  earth: { name: '토(土)', short: '토', hanja: '土', dir: '중앙' },
  metal: { name: '금(金)', short: '금', hanja: '金', dir: '서쪽' },
  water: { name: '수(水)', short: '수', hanja: '水', dir: '북쪽' }
};

// 오행 상생(相生) · 상극(相克) 관계표
const SANGSAENG_PARENT = {
  wood: 'water',
  fire: 'wood',
  earth: 'fire',
  metal: 'earth',
  water: 'metal'
};

const SANGGEUK_CONTROLLER = {
  wood: 'metal',
  fire: 'water',
  earth: 'wood',
  metal: 'fire',
  water: 'earth'
};

const SANGSAENG_CHILD = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood'
};

const PAIR_HINTS = {
  wood:  '부추·깻잎·키위·들깨·보리차·닭고기 등 청색/산미 기운을 곁들이면 간기 소통에 좋습니다.',
  fire:  '고사리·취나물·인삼·옥수수·토마토·상추 등 양기를 돋우는 식재료를 함께 드세요.',
  earth: '시금치·당근·양배추·미나리·단호박·대추차 등 비위를 편안하게 하는 토기 음식이 좋습니다.',
  metal: '배추·표고버섯·고추냉이·달래·복숭아·수정과 등 폐기와 수렴을 돕는 식재료를 추천합니다.',
  water: '검은콩·검은깨·두부·된장·메밀·미역·가지 등 신장의 진액을 보충하는 음식을 곁들이세요.'
};

// 공간 × 음식 교차 추천용 대표 메뉴 풀 (SSOT 기준)
const RECOMMENDED_MENU_POOL = {
  wood:  ['닭고기 샐러드', '보리밥 나물 비빔', '부추전', '고등어구이'],
  fire:  ['고사리 육개장', '토마토 오리구이', '취나물 비빔밥', '옥수수 샐러드'],
  earth: ['소고기 미나리 전골', '단호박 죽', '비빔밥', '설렁탕'],
  metal: ['배추 표고버섯 전골', '광어 회', '무국', '현미밥'],
  water: ['메밀국수', '된장찌개', '미역국', '순두부찌개']
};

// ==========================================
// 1. 비공개 식재료 오행 SSOT DB 및 복합 요리 DB
// ==========================================
const INGREDIENT_TOKENS = [
  {
    id: 'fire_pure_1',
    primaryEl: 'fire',
    kw: ['고사리', '고사리나물', '복령', '영지', '영지버섯', '영지차', '맥문동', '참당귀', '인삼', '홍삼', '생지황', '취나물', '두릅', '냉이', '해바라기씨', '도토리', '도토리묵', '술', '소주', '맥주', '막걸리', '와인', '포도주', '팥', '팥죽', '커피', '아메리카노', '에스프레소', '홍차', '양고기', '양꼬치', '염소', '석류'],
    ratios: { wood: 15, fire: 60, earth: 15, metal: 5, water: 5 },
    note: '고미(쓴맛)·적색·온열 발산 입심(入心) — 정화(火) 주축'
  },
  {
    id: 'fire_pure_2',
    primaryEl: 'fire',
    kw: ['수수', '조', '자몽', '살구', '살구씨', '하귤', '붕깡', '당유자', '은행', '쑥갓', '상추', '양상추', '셀러리', '케일', '결명자', '결명자차', '도라지', '더덕', '풋고추', '근대', '쑥', '쑥차', '씀바귀', '고추나물', '고들빼기', '유채나물', '익모초', '비트', '곱창', '대창', '막창', '염통', '순대', '칠면조', '참새', '작설차', '초콜릿', '우롱차', '양갱', '짜장', '짜장면', '면실유', '메뚜기', '불개미', '숯'],
    ratios: { wood: 15, fire: 55, earth: 15, metal: 10, water: 5 },
    note: '고미·불맛·혈맥 순환 촉진 입심(入心) — 정화(火) 주축'
  },
  {
    id: 'fire_minister',
    primaryEl: 'fire',
    kw: ['옥수수', '옥수수기름', '좁쌀', '녹두', '녹두전', '숙주', '숙주나물', '콩나물', '콩나물국', '오이', '우엉', '우무', '뽕잎', '토란', '죽순', '토마토', '방울토마토', '비파', '으름', '버찌', '무화과', '오디', '곶감', '아몬드', '비자', '오리고기', '오리로스', '훈제오리', '오리알', '번데기', '장어', '장어구이', '북어', '북엇국', '황태', '상어', '요구르트', '요거트', '버섯', '느타리버섯', '팽이버섯', '새송이버섯', '송이버섯', '양송이', '동충하초', '아가리쿠스', '상황버섯', '차가버섯', '노루궁뎅이버섯', '솔잎', '솔잎차', '감잎차', '코코아', '콜라', '올리브', '올리브유', '콘샐러드', '율피', '알로에', '선인장', '로얄젤리', '화분', '송화가루', '키토산', '타닌', '스쿠알렌'],
    ratios: { wood: 15, fire: 45, earth: 20, metal: 10, water: 10 },
    note: '담백·떫은맛 심포·삼초 순환 — 상화(相火·화 보조) 주축'
  },
  {
    id: 'earth_1',
    primaryEl: 'earth',
    kw: ['단감', '감', '홍시', '참외', '바나나', '멜론', '찹쌀', '멥쌀', '쌀', '쌀밥', '백미', '떡', '기장', '황기장', '피쌀', '메조', '차조', '탱자', '후박', '보리싹', '새싹보리', '시금치', '시금치나물', '당근', '홍당무', '양배추', '브로콜리', '미나리', '감자', '돌나물', '청경채', '파프리카', '호박잎', '수세미', '콜리플라워', '고구마줄기', '연'],
    ratios: { wood: 15, fire: 10, earth: 55, metal: 10, water: 10 },
    note: '감미(단맛)·황색·둥근 형태 입비(入脾) — 토(土) 주축'
  },
  {
    id: 'earth_2',
    primaryEl: 'earth',
    kw: ['소고기', '쇠고기', '한우', '불고기', '갈비', '스테이크', '육회', '토끼고기', '미꾸라지', '추어탕', '문어', '대추', '대추차', '고구마', '호박', '단호박', '애호박', '꿀', '꿀시럽', '설탕', '연근', '버터', '인삼차', '둥글레차', '칡차', '구기자차', '식혜', '두충차', '감초차', '국화차', '컴프리차', '자스민차', '아이스크림', '쌀국수', '월남쌈', '당면', '카레', '엿', '연유', '마시멜로우', '야콘'],
    ratios: { wood: 10, fire: 15, earth: 55, metal: 10, water: 10 },
    note: '비위 보익·감미 온중 — 토(土) 주축'
  },
  {
    id: 'metal_1',
    primaryEl: 'metal',
    kw: ['배추', '배춧국', '백김치', '겉절이', '표고버섯', '고추냉이', '와사비', '겨자', '겨자싹', '달래', '후추', '박하', '박하차', '박하사탕', '수정과', '말고기', '무', '무국', '깍두기', '무싹', '배', '마늘', '양파', '파', '대파', '쪽파', '생강', '생강차', '고추', '고춧가루', '고추장', '복숭아', '머위', '머위나물', '피망', '원추리', '이질풀', '신선초', '아욱', '양하', '염교', '쌍화차', '계피', '계피차', '칠리소스'],
    ratios: { wood: 5, fire: 15, earth: 15, metal: 60, water: 5 },
    note: '신미(매운맛)·백색·발산 수렴 입폐(入肺) — 금(金) 주축'
  },
  {
    id: 'metal_2',
    primaryEl: 'metal',
    kw: ['현미', '현미찹쌀', '배아미', '율무', '율무차', '우유', '조개', '조개류', '바지락', '백합', '백합조개', '어패류', '생선회', '회', '흰색생선', '광어', '우럭', '도미', '갈치', '조기', '굴비', '명태', '아귀', '아구', '도다리', '민물고기', '어묵'],
    ratios: { wood: 5, fire: 5, earth: 20, metal: 55, water: 15 },
    note: '백색·비린내·수렴 성질 입폐(入肺) — 금(金) 주축'
  },
  {
    id: 'water_1',
    primaryEl: 'water',
    kw: ['검은콩', '서리태', '흑태', '시목태', '쥐눈이콩', '검은깨', '흑임자', '메밀', '메밀국수', '메밀묵', '냉면', '흑미', '흑미밥', '대두', '노란콩', '백태', '두부', '순두부', '콩비지', '두유', '베지밀', '된장', '청국장', '나또', '막장', '젓갈', '젓갈류', '새우젓', '명란젓', '오징어젓', '창란젓', '짠지', '콩잎지', '마늘지', '오이지', '가지', '가지나물', '밤', '마', '파래', '수박', '간장', '소금', '천일염', '죽염', '액젓', '치즈', '옥수수수염', '다시마차', '두향차'],
    ratios: { wood: 5, fire: 0, earth: 20, metal: 10, water: 65 },
    note: '흑색·함미(짠맛)·콩발효 진액 보충 입신(入腎) — 수(水) 주축'
  },
  {
    id: 'water_2',
    primaryEl: 'water',
    kw: ['돼지고기', '삼겹살', '목살', '수육', '족발', '보쌈', '하몽', '햄', '베이컨', '장조림', '오골계', '자라', '해구신', '굼벵이', '개구리', '지렁이', '오징어', '낙지', '해삼', '굴', '전복', '홍합', '오분자기', '어란', '생선알', '명란', '날치알', '고래', '고래고기', '가물치', '새우', '게', '연어', '멸치', '해산물', '생선', '생선구이', '생선조림', '미역', '미역국', '다시마', '김', '톳', '매생이', '콩잎', '함초', '청각', '클로렐라', '블루베리'],
    ratios: { wood: 5, fire: 5, earth: 15, metal: 15, water: 60 },
    note: '수생(水生)·한량·신장 정혈 보익 — 수(水) 주축'
  },
  {
    id: 'wood_1',
    primaryEl: 'wood',
    kw: ['작약', '차전자피', '치자', '신김치', '묵은지', '김치', '동치미', '민들레'],
    ratios: { wood: 60, fire: 5, earth: 15, metal: 5, water: 15 },
    note: '산미·발효·소간청열 생발 입간(入肝) — 목(木) 주축'
  },
  {
    id: 'wood_2',
    primaryEl: 'wood',
    kw: ['참깨', '들깨', '참기름', '들기름', '깻묵', '땅콩', '땅콩차', '피스타치오', '캐슈넛', '캐슈', '유채기름', '카놀라유', '팜유', '포도씨유', '식초', '구연산', '비타민C'],
    ratios: { wood: 55, fire: 0, earth: 25, metal: 0, water: 20 },
    note: '종자·견과·산미 생발 간혈 윤택 — 목(木) 주축'
  },
  {
    id: 'wood_3',
    primaryEl: 'wood',
    kw: ['파인애플', '딸기', '호두', '잣', '보이차', '녹차', '오미자', '오미자차', '칡', '오가피', '사이다', '커피크림', '키위', '골드키위', '참다래', '다래', '보리', '보리밥', '보리차', '밀', '밀가루', '라면', '국수', '우동', '잠두콩', '강낭콩', '피자', '스파게티', '파스타', '마카로니'],
    ratios: { wood: 55, fire: 15, earth: 20, metal: 0, water: 10 },
    note: '산미(신맛)·청색·곡류 생발 입간(入肝) — 목(木) 주축'
  },
  {
    id: 'wood_4',
    primaryEl: 'wood',
    kw: ['닭고기', '삼계탕', '치킨', '계란', '달걀', '등푸른생선', '고등어', '꽁치', '삼치', '청어', '참치', '노루', '사슴', '개고기', '꿩', '메추리', '소간', '돼지간', '쓸개'],
    ratios: { wood: 55, fire: 15, earth: 15, metal: 5, water: 10 },
    note: '간담 보익·등푸른어류·조류 — 목(木) 주축'
  },
  {
    id: 'wood_5',
    primaryEl: 'wood',
    kw: ['완두콩', '청태', '부추', '깻잎', '열무', '포도', '청포도', '샤인머스캣', '건포도', '복분자', '망고', '체리', '모과', '자두', '오렌지', '밀감', '앵두', '유자', '유자차', '매실', '레몬', '라임', '귤', '한라봉', '천혜향', '사과', '나물'],
    ratios: { wood: 60, fire: 10, earth: 15, metal: 5, water: 10 },
    note: '청색 엽채·산미 과일 간기 소통 — 목(木) 주축'
  }
];

const COMPOUND_DISH_DB = [
  {
    kw: ['짬뽕'],
    ratios: { wood: 40, fire: 15, earth: 5, metal: 25, water: 15 },
    note: '주재료 밀가루 면(목) 중심 + 매운 양념·파·양파 육수(금·화) + 해산물(수) 조화',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 면', element: 'wood', note: '곡류 생발(목)' },
      { role: '국물·양념(신)', item: '고춧가루·파·양파 매운 육수', element: 'metal', note: '신미 발산·열기(금·화)' },
      { role: '부재료(좌사)', item: '해산물(오징어·홍합 등)', element: 'water', note: '수생 식재료(수)' }
    ]
  },
  {
    kw: ['짜장면', '자장면'],
    ratios: { wood: 40, fire: 35, earth: 5, metal: 10, water: 10 },
    note: '주재료 밀가루 면(목) + 춘장·볶음 열기(화) + 돼지고기·양파(수·금)',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 면', element: 'wood', note: '밀 곡류(목)' },
      { role: '국물·양념(신)', item: '볶은 춘장 소스', element: 'fire', note: '불맛·볶음 열기(화)' },
      { role: '부재료(좌사)', item: '돼지고기·양파', element: 'water', note: '수·금 보조' }
    ]
  },
  {
    kw: ['칼국수', '수제비', '잔치국수'],
    ratios: { wood: 50, fire: 5, earth: 10, metal: 15, water: 20 },
    note: '주재료 밀가루 면(목) 중심 + 멸치·조개·함미 육수(수·금) + 애호박 고명(토)',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 면·반죽', element: 'wood', note: '밀 주축(목)' },
      { role: '국물·양념(신)', item: '멸치·바지락·간장 육수', element: 'water', note: '해산물·함미(수·금)' },
      { role: '부재료(좌사)', item: '애호박·대파 고명', element: 'earth', note: '토·금 보조' }
    ]
  },
  {
    kw: ['비빔국수', '쫄면'],
    ratios: { wood: 45, fire: 10, earth: 15, metal: 25, water: 5 },
    note: '주재료 밀가루 면(목) + 고추장·마늘 양념(금) + 채소·단맛(토)',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 면', element: 'wood', note: '면 주축(목)' },
      { role: '국물·양념(신)', item: '고추장·식초 양념', element: 'metal', note: '신미·산미(금·목)' },
      { role: '부재료(좌사)', item: '채소·단맛', element: 'earth', note: '감미 중화(토)' }
    ]
  },
  {
    kw: ['라멘'],
    ratios: { wood: 45, fire: 10, earth: 0, metal: 15, water: 30 },
    note: '주재료 밀가루 면(목) + 돼지 육수·차슈·간장(수) + 파·마늘(금)',
    breakdown: [
      { role: '주재료(군)', item: '생면(밀)', element: 'wood', note: '밀 주축(목)' },
      { role: '국물·양념(신)', item: '돈코츠·간장 육수', element: 'water', note: '돼지·함미(수)' },
      { role: '부재료(좌사)', item: '대파·마늘', element: 'metal', note: '신미(금)' }
    ]
  },
  {
    kw: ['콩국수'],
    ratios: { wood: 45, fire: 10, earth: 5, metal: 0, water: 40 },
    note: '주재료 밀가루 면(목) + 대두 콩국물·소금(수) + 오이 고명(화)',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 면', element: 'wood', note: '면 주축(목)' },
      { role: '국물·양념(신)', item: '대두 콩국물·소금', element: 'water', note: '콩·진액 보충(수)' },
      { role: '부재료(좌사)', item: '오이 채', element: 'fire', note: '상화 순환(화)' }
    ]
  },
  {
    kw: ['김치찌개'],
    ratios: { wood: 35, fire: 10, earth: 5, metal: 15, water: 35 },
    note: '주재료 신김치(목) + 돼지고기·두부(수) + 매운 양념(금·화)',
    breakdown: [
      { role: '주재료(군)', item: '신김치', element: 'wood', note: '발효 산미(목)' },
      { role: '주재료(군)', item: '돼지고기·두부', element: 'water', note: '돼지·대두 진액(수)' },
      { role: '국물·양념(신)', item: '고춧가루·대파 양념', element: 'metal', note: '매운 발산(금)' }
    ]
  },
  {
    kw: ['된장찌개'],
    ratios: { wood: 5, fire: 10, earth: 25, metal: 15, water: 45 },
    note: '주재료 된장·두부(수) + 애호박·감자(토) + 대파·마늘(금)',
    breakdown: [
      { role: '주재료(군)', item: '된장·두부', element: 'water', note: '대두 발효·함미(수)' },
      { role: '부재료(좌사)', item: '애호박·감자', element: 'earth', note: '비위 감미(토)' },
      { role: '국물·양념(신)', item: '대파·마늘·고추', element: 'metal', note: '신미 보조(금)' }
    ]
  },
  {
    kw: ['순두부찌개'],
    ratios: { wood: 15, fire: 15, earth: 5, metal: 20, water: 45 },
    note: '주재료 순두부·바지락(수) + 고추기름·파(금·화) + 계란(목)',
    breakdown: [
      { role: '주재료(군)', item: '순두부·바지락', element: 'water', note: '대두·해산물(수)' },
      { role: '국물·양념(신)', item: '고추기름·대파 양념', element: 'metal', note: '신미·열기(금·화)' },
      { role: '부재료(좌사)', item: '계란', element: 'wood', note: '간혈 보익(목)' }
    ]
  },
  {
    kw: ['부대찌개'],
    ratios: { wood: 25, fire: 10, earth: 10, metal: 15, water: 40 },
    note: '주재료 햄·소시지(돼지)·두부(수) + 라면사리·김치(목) + 매운 양념(금·화)',
    breakdown: [
      { role: '주재료(군)', item: '햄·소시지·두부', element: 'water', note: '돼지고기·대두(수)' },
      { role: '주재료(군)', item: '라면사리·김치', element: 'wood', note: '밀·발효 산미(목)' },
      { role: '국물·양념(신)', item: '고춧가루·마늘 양념', element: 'metal', note: '매운 발산(금)' }
    ]
  },
  {
    kw: ['설렁탕', '곰탕', '갈비탕'],
    ratios: { wood: 0, fire: 10, earth: 55, metal: 15, water: 20 },
    note: '주재료 소고기·사골 육수(토) 중심 + 소금 간(수) + 대파·무·후추(금)',
    breakdown: [
      { role: '주재료(군)', item: '소고기·사골 육수', element: 'earth', note: '비위 온중·감미(토)' },
      { role: '국물·양념(신)', item: '소금 간(함미)', element: 'water', note: '짠맛 조화(수)' },
      { role: '부재료(좌사)', item: '대파·무·후추', element: 'metal', note: '신미 수렴(금)' }
    ]
  },
  {
    kw: ['육개장'],
    ratios: { wood: 5, fire: 25, earth: 35, metal: 25, water: 10 },
    note: '주재료 소고기(토) + 고사리·열기(화) + 대파·고춧가루(금)',
    breakdown: [
      { role: '주재료(군)', item: '소고기', element: 'earth', note: '비위 보익(토)' },
      { role: '부재료(좌사)', item: '고사리·숙주', element: 'fire', note: '고미·열기(화)' },
      { role: '국물·양념(신)', item: '대파·고춧가루', element: 'metal', note: '신미 발산(금)' }
    ]
  },
  {
    kw: ['순대국', '순댓국'],
    ratios: { wood: 10, fire: 35, earth: 0, metal: 15, water: 40 },
    note: '주재료 돼지뼈 육수·고기(수) + 순대(화) + 대파·다대기·들깨(금·목)',
    breakdown: [
      { role: '주재료(군)', item: '돼지뼈 육수·돼지고기', element: 'water', note: '돼지·새우젓 함미(수)' },
      { role: '주재료(군)', item: '순대', element: 'fire', note: '혈맥 순환(화)' },
      { role: '부재료(좌사)', item: '대파·들깨가루', element: 'metal', note: '금·목 조화' }
    ]
  },
  {
    kw: ['감자탕', '뼈해장국'],
    ratios: { wood: 15, fire: 5, earth: 25, metal: 10, water: 45 },
    note: '주재료 돼지등뼈·된장 양념(수) + 감자·우거지(토) + 들깨·깻잎(목)',
    breakdown: [
      { role: '주재료(군)', item: '돼지등뼈·된장 양념', element: 'water', note: '돼지·콩발효(수)' },
      { role: '부재료(좌사)', item: '감자·시래기', element: 'earth', note: '비위 보강(토)' },
      { role: '부재료(좌사)', item: '들깨·깻잎', element: 'wood', note: '간기 소통(목)' }
    ]
  },
  {
    kw: ['비빔밥'],
    ratios: { wood: 15, fire: 20, earth: 45, metal: 15, water: 5 },
    note: '주재료 쌀밥·시금치·당근·소고기(토) + 고사리·콩나물(화) + 고추장·참기름(금·목)',
    breakdown: [
      { role: '주재료(군)', item: '쌀밥·시금치·당근·소고기', element: 'earth', note: '오행 중앙(토)' },
      { role: '부재료(좌사)', item: '고사리·콩나물', element: 'fire', note: '양기 순환(화)' },
      { role: '국물·양념(신)', item: '고추장·참기름', element: 'metal', note: '금·목 균형' }
    ]
  },
  {
    kw: ['김밥'],
    ratios: { wood: 15, fire: 10, earth: 45, metal: 5, water: 25 },
    note: '주재료 쌀밥·당근·시금치(토) + 김·햄(수) + 계란·참기름(목)',
    breakdown: [
      { role: '주재료(군)', item: '쌀밥·당근·시금치', element: 'earth', note: '토 주축' },
      { role: '부재료(좌사)', item: '김·햄', element: 'water', note: '해조·돼지(수)' },
      { role: '부재료(좌사)', item: '계란·참기름', element: 'wood', note: '목 보조' }
    ]
  },
  {
    kw: ['볶음밥'],
    ratios: { wood: 20, fire: 10, earth: 45, metal: 15, water: 10 },
    note: '주재료 쌀밥(토) 중심 + 계란·기름(목) + 파·양파(금)',
    breakdown: [
      { role: '주재료(군)', item: '쌀밥', element: 'earth', note: '곡류 감미(토)' },
      { role: '부재료(좌사)', item: '계란·식용유', element: 'wood', note: '목 보강' },
      { role: '국물·양념(신)', item: '파·양파·볶음 열기', element: 'metal', note: '금·화 조화' }
    ]
  },
  {
    kw: ['떡볶이'],
    ratios: { wood: 5, fire: 10, earth: 45, metal: 35, water: 5 },
    note: '주재료 쌀떡·단맛(토) + 고추장·고춧가루·어묵·대파(금)',
    breakdown: [
      { role: '주재료(군)', item: '쌀떡·물엿 단맛', element: 'earth', note: '감미 주축(토)' },
      { role: '국물·양념(신)', item: '고추장·고춧가루·어묵', element: 'metal', note: '신미·백색(금)' },
      { role: '조리 성질', item: '졸임 열기', element: 'fire', note: '온열 보조(화)' }
    ]
  },
  {
    kw: ['돈까스', '돈가스'],
    ratios: { wood: 25, fire: 15, earth: 10, metal: 5, water: 45 },
    note: '주재료 돼지고기(수) 중심 + 밀가루·빵가루 튀김(목·화) + 양배추(토)',
    breakdown: [
      { role: '주재료(군)', item: '돼지고기 등심', element: 'water', note: '수 주축' },
      { role: '부재료(좌사)', item: '밀가루·빵가루 튀김옷', element: 'wood', note: '밀·튀김 열기(목·화)' },
      { role: '부재료(좌사)', item: '양배추 샐러드', element: 'earth', note: '위장 완화(토)' }
    ]
  },
  {
    kw: ['제육볶음'],
    ratios: { wood: 0, fire: 15, earth: 10, metal: 30, water: 45 },
    note: '주재료 돼지고기(수) 중심 + 고추장·고춧가루·양파·파(금) + 볶음 열기(화)',
    breakdown: [
      { role: '주재료(군)', item: '돼지고기', element: 'water', note: '수 주축' },
      { role: '국물·양념(신)', item: '고추장·양파·대파', element: 'metal', note: '신미 발산(금)' },
      { role: '조리 성질', item: '강불 볶음 열기', element: 'fire', note: '화 보정' }
    ]
  },
  {
    kw: ['탕수육'],
    ratios: { wood: 25, fire: 10, earth: 20, metal: 5, water: 40 },
    note: '주재료 돼지고기(수) + 밀가루·식초(목) + 전분·단맛·당근(토)',
    breakdown: [
      { role: '주재료(군)', item: '돼지고기', element: 'water', note: '수 주축' },
      { role: '국물·양념(신)', item: '식초·튀김옷', element: 'wood', note: '산미·밀(목)' },
      { role: '부재료(좌사)', item: '전분 소스·당근', element: 'earth', note: '감미(토)' }
    ]
  },
  {
    kw: ['잡채'],
    ratios: { wood: 10, fire: 10, earth: 50, metal: 10, water: 20 },
    note: '주재료 당면·소고기·시금치·당근(토) + 간장(수) + 참기름·양파(목·금)',
    breakdown: [
      { role: '주재료(군)', item: '당면·소고기·시금치·당근', element: 'earth', note: '토 주축' },
      { role: '국물·양념(신)', item: '간장 양념', element: 'water', note: '함미(수)' },
      { role: '부재료(좌사)', item: '참기름·양파', element: 'wood', note: '목·금 보조' }
    ]
  },
  {
    kw: ['초밥', '스시'],
    ratios: { wood: 15, fire: 0, earth: 40, metal: 25, water: 20 },
    note: '주재료 쌀밥(토) + 흰살생선·와사비(금) + 해산물·간장(수) + 식초(목)',
    breakdown: [
      { role: '주재료(군)', item: '초밥 쌀밥', element: 'earth', note: '쌀 주축(토)' },
      { role: '주재료(군)', item: '흰살생선·와사비', element: 'metal', note: '수렴·신미(금)' },
      { role: '부재료(좌사)', item: '간장·해산물·식초', element: 'water', note: '수·목 조화' }
    ]
  },
  {
    kw: ['햄버거'],
    ratios: { wood: 35, fire: 15, earth: 35, metal: 10, water: 5 },
    note: '주재료 밀가루 번(목) + 소고기 패티(토) + 양상추·토마토·구이 열기(화)',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 번', element: 'wood', note: '밀(목)' },
      { role: '주재료(군)', item: '소고기 패티', element: 'earth', note: '소고기(토)' },
      { role: '부재료(좌사)', item: '양상추·토마토·그릴 열기', element: 'fire', note: '화 보조' }
    ]
  },
  {
    kw: ['샌드위치'],
    ratios: { wood: 45, fire: 20, earth: 15, metal: 5, water: 15 },
    note: '주재료 밀가루 식빵(목) 중심 + 채소·토마토(화) + 햄·치즈·버터(수·토)',
    breakdown: [
      { role: '주재료(군)', item: '밀가루 식빵', element: 'wood', note: '밀 주축(목)' },
      { role: '부재료(좌사)', item: '양상추·토마토', element: 'fire', note: '화 보조' },
      { role: '부재료(좌사)', item: '햄·치즈·버터', element: 'water', note: '수·토 보강' }
    ]
  },
  {
    kw: ['마라탕'],
    ratios: { wood: 5, fire: 25, earth: 20, metal: 35, water: 15 },
    note: '매운 마라·고추·배추(금) + 열기·고추기름·버섯(화) + 당면·청경채·소고기(토)',
    breakdown: [
      { role: '국물·양념(신)', item: '마라·화자오·고추·배추', element: 'metal', note: '강한 신미(금)' },
      { role: '국물·양념(신)', item: '고추기름·열기·버섯', element: 'fire', note: '열기(화)' },
      { role: '부재료(좌사)', item: '당면·청경채·소고기', element: 'earth', note: '토 보강' }
    ]
  },
  {
    kw: ['토마토파스타', '토마토스파게티', '아라비아따'],
    ratios: { wood: 45, fire: 35, earth: 10, metal: 5, water: 5 },
    note: '주재료 듀럼밀 면(목) + 토마토·올리브유 소스(화) + 마늘·허브(금)',
    breakdown: [
      { role: '주재료(군)', item: '듀럼밀 파스타면', element: 'wood', note: '밀 곡류(목)' },
      { role: '국물·양념(신)', item: '토마토·올리브유 소스', element: 'fire', note: '적색·상화(화)' },
      { role: '부재료(좌사)', item: '마늘·양파', element: 'metal', note: '신미 보조(금)' }
    ]
  },
  {
    kw: ['크림파스타', '까르보나라', '알프레도'],
    ratios: { wood: 40, fire: 5, earth: 15, metal: 25, water: 15 },
    note: '주재료 듀럼밀 면(목) + 우유·생크림(금) + 버터·치즈·베이컨(토·수)',
    breakdown: [
      { role: '주재료(군)', item: '듀럼밀 파스타면', element: 'wood', note: '밀 곡류(목)' },
      { role: '국물·양념(신)', item: '우유·생크림 소스', element: 'metal', note: '백색 유제품(금)' },
      { role: '부재료(좌사)', item: '치즈·베이컨·버터', element: 'water', note: '수·토 보강' }
    ]
  },
  {
    kw: ['알리오올리오', '오일파스타', '봉골레'],
    ratios: { wood: 45, fire: 20, earth: 5, metal: 20, water: 10 },
    note: '주재료 듀럼밀 면(목) + 올리브유(화) + 마늘·페페론치노·조개(금)',
    breakdown: [
      { role: '주재료(군)', item: '듀럼밀 파스타면', element: 'wood', note: '밀 곡류(목)' },
      { role: '국물·양념(신)', item: '마늘·고추·바지락', element: 'metal', note: '신미·패류(금)' },
      { role: '국물·양념(신)', item: '올리브유', element: 'fire', note: '상화 순환(화)' }
    ]
  }
];

const PRIMARY_INGREDIENT_REGEX = /(쌀|밥|떡|밀|면|국수|라면|우동|파스타|피자|빵|보리|현미|메밀|소고기|쇠고기|한우|돼지고기|삼겹살|목살|닭고기|치킨|오리고기|양고기|말고기|생선|고등어|연어|광어|참치|장어|문어|오징어|낙지|두부)/;

// ==========================================
// 2. 조리법(포제) · 섭취 온도 · 사용자 보정 매트릭스
// ==========================================
const COOKING_MODIFIERS = [
  {
    id: 'grilled_fried',
    label: '직화·구이·튀김 조리',
    regex: /(구이|직화|숯불|바베큐|BBQ|튀김|후라이드|로스트|스테이크|꼬치|에어프라이)/i,
    delta: { wood: -4, fire: 18, earth: 0, metal: -2, water: -12 },
    element: 'fire',
    note: '강한 화기(火氣)와 조열 성질 가미'
  },
  {
    id: 'stir_fried',
    label: '볶음·전·부침 조리',
    regex: /(볶음|부침|지짐|전$|\s전\b|팬구이)/i,
    delta: { wood: 4, fire: 10, earth: 0, metal: -4, water: -10 },
    element: 'fire',
    note: '기름(목)과 불 열기(화)의 결합'
  },
  {
    id: 'broth_steamed',
    label: '삶기·찜·탕 조리 (조열 완화)',
    regex: /(수육|보쌈|백숙|샤브샤브|전골|국$|탕$|찌개|찜$|조림|죽$)/i,
    delta: { wood: 0, fire: -6, earth: 4, metal: -2, water: 4 },
    element: 'earth',
    note: '직화 대비 건조한 화기를 누그러뜨리고 부드럽게 익힘 (국물 오행은 우려낸 재료·맛 기준)'
  },
  {
    id: 'raw_cold',
    label: '생식·냉채·샐러드·회 조리',
    regex: /(샐러드|생채|냉채|냉국|냉면|빙수|스무디|물회|사시미|아이스)/i,
    delta: { wood: 2, fire: -14, earth: -2, metal: 6, water: 10 },
    element: 'water',
    note: '화기를 거치지 않은 한량(寒凉) 성질'
  },
  {
    id: 'fermented_sour',
    label: '발효·절임·초무침 조리',
    regex: /(초무침|무침|절임|장아찌|피클|묵은지|식초)/i,
    delta: { wood: 12, fire: -6, earth: -6, metal: 0, water: 4 },
    element: 'wood',
    note: '산미·발효에 의한 간기 소통'
  }
];

const TEMP_MODIFIERS = {
  hot:  { label: '🔥 뜨겁게 섭취', delta: { wood: 0, fire: 9, earth: 1, metal: -2, water: -8 }, element: 'fire', note: '온열 기운 상승' },
  warm: { label: '🌤️ 보통 온도', delta: { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 }, element: 'earth', note: '기본 성질 유지' },
  cold: { label: '🧊 차갑게 섭취', delta: { wood: 0, fire: -10, earth: -2, metal: 4, water: 8 }, element: 'water', note: '한량 기운 상승' }
};

const USER_ADJUSTMENT_CHIPS = {
  more_broth:    { label: '짠맛·진한 육수(함미)', delta: { wood: -2, fire: -4, earth: 0, metal: -4, water: 10 }, element: 'water' },
  spicier:       { label: '매운맛 강함',          delta: { wood: -4, fire: 6, earth: -4, metal: 12, water: -6 }, element: 'metal' },
  grilled_fried: { label: '구이·튀김 열기',       delta: { wood: -4, fire: 14, earth: 0, metal: -2, water: -8 }, element: 'fire' },
  cold_served:   { label: '차갑게 섭취',          delta: { wood: 0, fire: -10, earth: -2, metal: 4, water: 8 }, element: 'water' },
  sour_ferment:  { label: '신맛·발효 강함',       delta: { wood: 12, fire: -4, earth: -6, metal: -2, water: 2 }, element: 'wood' },
  sweeter:       { label: '단맛·고소함 강함',     delta: { wood: -4, fire: -2, earth: 12, metal: -4, water: -2 }, element: 'earth' }
};

// ==========================================
// 3. 대한민국 주요 명산·권역 풍수 기준표 (SSOT v3)
//    - 단순 '산=목' 오류를 없애고 전통 풍수(거시 방위·오성산체·인문 물상)로 정립
// ==========================================
const FENGSHUI_LANDMARK_SSOT = [
  {
    id: 'namsan',
    label: '남산 (목멱산 · N서울타워)',
    kw: ['남산', 'n서울타워', '엔서울타워', '남산타워', '남산공원', '목멱산'],
    center: { lat: 37.5512, lng: 126.9882, radiusM: 1100 },
    ratios: { wood: 16, fire: 58, earth: 12, metal: 10, water: 4 },
    factors: [
      { axis: '거시 방위', title: '한양 도성 정남방(南 · 주작)', element: 'fire', note: '서울 중심축의 정남향 안산으로 화기(火氣)가 집중됨' },
      { axis: '인문·물상', title: '봉수대 · N서울타워 첨탑 · 방송전파', element: 'fire', note: '예부터 불을 올리던 봉수대와 현대의 첨탑·조명·전파는 대표적 화(火) 물상' },
      { axis: '자연 지형', title: '도심 산림 녹지대', element: 'wood', note: '소나무·산림 식생이 목생화(木生火)로 화기를 생조함' }
    ],
    summary: '남산은 한양 도성의 정남방(주작)에 자리하고 조선 봉수대와 현대의 N서울타워·방송 전파가 모인 서울 최고의 화(火) 기운 명산입니다. 울창한 산림의 목기(木氣)마저 목생화(木生火)로 밝고 상승하는 양기(火)를 더욱 북돋아 줍니다.'
  },
  {
    id: 'gwanaksan',
    label: '관악산 (서울 남방 화산)',
    kw: ['관악산', '연주대', '관악구'],
    center: { lat: 37.4450, lng: 126.9640, radiusM: 2200 },
    ratios: { wood: 8, fire: 60, earth: 10, metal: 18, water: 4 },
    factors: [
      { axis: '오성산체', title: '화성산체(火星山體 · 불꽃 바위산)', element: 'fire', note: '봉우리가 뾰족하고 기암괴석이 솟구쳐 고전 풍수에서 대표적 화산(火山)으로 판정' },
      { axis: '거시 방위', title: '서울 최남단 주작 방위', element: 'fire', note: '경복궁 정면에서 마주하는 조산(朝山)으로 화기가 매우 강함' },
      { axis: '지질·암반', title: '화강암 노출 암반 지세', element: 'metal', note: '단단한 암석 골격이 금(金) 기운을 함께 형성' }
    ],
    summary: '관악산은 불꽃처럼 뾰족하게 솟은 전형적인 화성산체(火星山體)이자 서울 정남방의 외안산으로, 조선 시대 경복궁 앞에 해태를 세울 만큼 화(火) 기운이 압도적으로 강한 곳입니다. 단단한 바위 골격(금)이 결합되어 결단력과 추진력이 극대화되는 지세입니다.'
  },
  {
    id: 'bukhansan',
    label: '북한산 · 도봉산 (삼각산)',
    kw: ['북한산', '삼각산', '도봉산', '백운대', '인수봉'],
    center: { lat: 37.6584, lng: 126.9780, radiusM: 2600 },
    ratios: { wood: 14, fire: 28, earth: 20, metal: 34, water: 4 },
    factors: [
      { axis: '오성산체', title: '거대 화강암 봉우리 (금성·화성 복합)', element: 'metal', note: '백운대·인수봉의 웅장한 백색 화강암 암봉은 금(金)과 화(火)의 기상이 강함' },
      { axis: '형기·지세', title: '한양의 진산(鎭山) 대맥', element: 'earth', note: '수도권을 북쪽에서 든든히 받치는 웅장한 산맥의 토(土) 기반' },
      { axis: '자연 지형', title: '국립공원 산림대', element: 'wood', note: '사계절 산림 식생이 목(木) 기운을 보조' }
    ],
    summary: '북한산(삼각산)은 단순한 숲산이 아니라 거대한 백색 화강암 암봉(인수봉·백운대)이 치솟은 금성(金星)·화성(火星) 복합 산체입니다. 서울을 북쪽에서 지키는 웅장한 지세로, 강직한 금(金)·화(火) 기상과 든든한 토(土)의 무게감이 공존합니다.'
  },
  {
    id: 'inwang_bugak',
    label: '북악산 · 인왕산 (한양 내사산)',
    kw: ['인왕산', '북악산', '백악산', '부암동', '평창동'],
    center: { lat: 37.5890, lng: 126.9680, radiusM: 1200 },
    ratios: { wood: 18, fire: 12, earth: 30, metal: 32, water: 8 },
    factors: [
      { axis: '거시 방위', title: '한양의 현무(북)·우백호(서)', element: 'metal', note: '서쪽 인왕산의 백호 암반과 위엄 있는 산세가 금(金) 기운을 주도' },
      { axis: '오성산체', title: '도성을 감싸는 주산·안정 구릉', element: 'earth', note: '기운을 모으고 지키는 배산(背山)의 토(土) 기운이 두터움' },
      { axis: '자연 지형', title: '능선 산림과 계곡', element: 'wood', note: '산림 녹지가 목(木) 기운으로 생기를 더함' }
    ],
    summary: '북악산과 인왕산은 한양 도성의 주산(현무)과 우백호 역할을 하는 핵심 내사산으로, 드러난 화강암 바위의 금(金) 기상과 도성을 감싸 안는 토(土)의 안정감이 조화를 이룹니다.'
  },
  {
    id: 'umyeon_bangbae',
    label: '방배동 · 우면산권',
    kw: ['우면산', '방배동', '방배', '서리풀'],
    ratios: { wood: 24, fire: 12, earth: 42, metal: 14, water: 8 },
    factors: [
      { axis: '오성산체', title: '소 누운 형상(와우형) 완만한 육산', element: 'earth', note: '바위가 적고 흙이 두터운 우면산·서리풀 구릉은 대표적 토성산체(土星山體)' },
      { axis: '자연 지형', title: '도심 인접 공원·산림 녹지', element: 'wood', note: '서리풀공원과 우면산 숲이 목(木) 기운을 안정적으로 공급' },
      { axis: '인문·물상', title: '고급 정주·주거 기반', element: 'earth', note: '오랜 주거 안정성과 차분한 생활권이 토(土) 기운을 강화' }
    ],
    summary: '우면산과 서리풀 구릉에 안긴 방배권은 바위보다 흙이 두터운 완만한 육산(토성산체)과 차분한 정주 환경이 어우러져 토(土) 기운이 중심을 이룹니다. 인접한 숲의 목(木) 기운이 부드럽게 순환하는 안정적인 공간입니다.'
  },
  {
    id: 'yeouido',
    label: '여의도 (금융·한강 수계 중심)',
    kw: ['여의도', '여의도동', '국회의사당', 'ifc몰', '더현대서울'],
    center: { lat: 37.5240, lng: 126.9245, radiusM: 1200 },
    ratios: { wood: 6, fire: 22, earth: 10, metal: 36, water: 26 },
    factors: [
      { axis: '인문·물상', title: '대한민국 금융·증권·정치 핵심 (금)', element: 'metal', note: '자본·금융기관·초고층 철골 오피스 밀집은 전형적인 금(金) 물상' },
      { axis: '자연 지형', title: '한강·샛강으로 둘러싸인 하중도 (수)', element: 'water', note: '사방이 강물로 감싸인 득수 지형으로 금생수(金生水) 재물 순환 형성' },
      { axis: '거시 방위', title: '서울 서남부 역동 상권·방송', element: 'fire', note: '방송국·복합쇼핑몰·조명이 화(火) 활력을 보강' }
    ],
    summary: '여의도는 대한민국 금융·증권과 초고층 오피스의 금(金) 기운이 한강과 샛강의 풍부한 수(水) 기운을 만나 금생수(金生水)로 순환하는 대표적인 재물·결단 공간입니다.'
  },
  {
    id: 'teheran_gangnam',
    label: '강남 테헤란로 · 역삼 · 삼성 업무지구',
    kw: ['테헤란로', '강남역', '역삼동', '삼성동', '코엑스', '선릉', '판교테크노밸리', '판교'],
    ratios: { wood: 6, fire: 36, earth: 12, metal: 40, water: 6 },
    factors: [
      { axis: '인문·물상', title: '초고층 철골 오피스·IT·금융 밀집', element: 'metal', note: '강한 경쟁·정밀 시스템·고층 유리/금속 구조가 금(金) 기운 주도' },
      { axis: '인문·물상', title: '초고밀 상권·교통·열섬 에너지', element: 'fire', note: '밤낮 없는 유동인구와 조명·정보 열기가 화(火) 기운을 극대화' },
      { axis: '거시 방위', title: '서울 강남권 평탄 업무 축', element: 'earth', note: '대규모 도시 기반이 토(土)로 받쳐주나 녹지·수기는 부족함' }
    ],
    summary: '초고층 오피스와 IT·금융·상권이 압축된 테헤란로·판교형 업무지구는 날카로운 금(金) 기운과 뜨거운 화(火) 기운이 가장 강하게 교차하는 역동적 공간입니다. 수(水)·목(木) 기운의 휴식으로 과열을 식혀주는 균형이 중요합니다.'
  },
  {
    id: 'seokchon_jamsil',
    label: '잠실 · 석촌호수 (수계·초고층 교차)',
    kw: ['석촌호수', '잠실동', '잠실역', '롯데월드타워', '송파나루'],
    center: { lat: 37.5085, lng: 127.1025, radiusM: 950 },
    ratios: { wood: 10, fire: 20, earth: 14, metal: 24, water: 32 },
    factors: [
      { axis: '자연 지형', title: '석촌호수 · 한강 수계 인접 (득수)', element: 'water', note: '도심 속 대규모 수면과 한강 물길이 수(水) 기운을 중심으로 형성' },
      { axis: '인문·물상', title: '초고층 타워·광역 교통·상업 허브', element: 'metal', note: '초고층 첨탑 구조와 대형 상권이 금(金)·화(火) 기운을 강하게 부여' },
      { axis: '거시 방위', title: '서울 동남권 평탄 대지', element: 'earth', note: '넓은 평지 기반이 토(土)로 수기와 금화를 완충' }
    ],
    summary: '잠실·석촌호수 일대는 석촌호수와 한강의 풍부한 수(水) 기운을 중심축으로, 초고층 타워와 대형 상권의 금(金)·화(火) 에너지가 균형 있게 맞물린 역동적인 수변 도심 공간입니다.'
  },
  {
    id: 'garak_songpa',
    label: '송파 가락동 · 문정권',
    kw: ['가락동', '가락시장', '경찰병원', '문정동'],
    ratios: { wood: 14, fire: 12, earth: 36, metal: 16, water: 22 },
    factors: [
      { axis: '자연 지형', title: '평탄 대지 · 탄천/성내천 수계 배후', element: 'earth', note: '기복이 적은 안정된 충적 평야 지반으로 토(土) 기운이 두터움' },
      { axis: '인문·물상', title: '대규모 정주 주거 + 농수산 유통 물상', element: 'water', note: '탄천 수계와 대규모 유통·교역 흐름이 수(水) 순환을 만듦' },
      { axis: '거시 방위', title: '서울 동남권 청룡·법조 업무축', element: 'metal', note: '동측 생기(목)와 문정 법조·업무지구(금)가 균형 보조' }
    ],
    summary: '송파 가락·문정권은 평탄하고 넉넉한 충적 평야 지반의 토(土) 기운이 바탕을 이루고, 탄천 수계와 활발한 유통 흐름의 수(水) 기운이 어우러진 안정적·실용적 공간입니다.'
  },
  {
    id: 'daechi',
    label: '대치동 (교육·수생목 주거권)',
    kw: ['대치동', '은마아파트', '대치역', '한티역'],
    ratios: { wood: 34, fire: 10, earth: 26, metal: 12, water: 18 },
    factors: [
      { axis: '인문·물상', title: '대한민국 최대 교육·성장·육성 물상', element: 'wood', note: '배움·성장·인재 육성이 집중된 인문 환경은 대표적 목(木) 기운' },
      { axis: '자연 지형', title: '양재천 · 탄천 합류 수계 인접', element: 'water', note: '남·동측 하천의 수기가 수생목(水生木)으로 학문·성장을 생조함' },
      { axis: '지형·주거', title: '평탄 대규모 정주 단지', element: 'earth', note: '평탄한 저지대 대지와 밀집 주거지가 토(土) 기반을 형성' }
    ],
    summary: '대치동은 평탄한 주거 지반(토) 위에 양재천·탄천의 수기(수)가 감돌며, 대한민국 최대의 교육·성장 인문 물상(목)을 키워내는 수생목(水生木) 구조의 목(木)·토(土) 중심 공간입니다.'
  },
  {
    id: 'myeongdong_hongdae_seongsu',
    label: '명동 · 홍대 · 성수 · 이태원 (문화·트렌드 상권)',
    kw: ['명동', '홍대', '홍익대', '연남동', '성수동', '성수', '이태원', '한남동', '가로수길', '압구정', '청담동'],
    ratios: { wood: 22, fire: 46, earth: 10, metal: 14, water: 8 },
    factors: [
      { axis: '인문·물상', title: '패션·예술·야간 조명·트렌드 발신', element: 'fire', note: '시각적 화려함·표현·문화 확산과 유동 열기는 전형적인 화(火) 물상' },
      { axis: '인문·물상', title: '창작·브랜드·청년 활력', element: 'wood', note: '새로운 기획과 창작 생태계가 목생화(木生火)로 트렌드를 밀어 올림' },
      { axis: '도시 기반', title: '세련된 상업·소비 인프라', element: 'metal', note: '트렌드 소비와 결실이 금(金)으로 보조됨' }
    ],
    summary: '문화·패션·조명과 젊은 유동 에너지가 집약된 대표 트렌드 상권으로, 표현과 확산의 화(火) 기운이 가장 왕성하며 창작·기획의 목(木) 기운이 이를 밀어 올리는 활기찬 공간입니다.'
  },
  {
    id: 'jongno_gwanghwamun',
    label: '광화문 · 경복궁 · 종로 (한양 도성 중앙)',
    kw: ['광화문', '경복궁', '종로', '시청', '서촌', '북촌', '안국', '청와대'],
    center: { lat: 37.5759, lng: 126.9769, radiusM: 1000 },
    ratios: { wood: 12, fire: 14, earth: 40, metal: 26, water: 8 },
    factors: [
      { axis: '거시 방위', title: '한양 도성 중앙축 (중앙 토)', element: 'earth', note: '사방 내사산이 감싸고 기운이 모이는 대한민국 수도의 중심 토(土) 혈처' },
      { axis: '인문·물상', title: '행정·관청·역사 권위 중심', element: 'metal', note: '법도·행정·질서를 관장하는 관청가는 금(金) 기운이 뚜렷함' },
      { axis: '자연 지형', title: '북악 배산 · 청계천 임수', element: 'fire', note: '역사 문화와 정남향 개방축이 조화롭게 어우러짐' }
    ],
    summary: '광화문·종로 일대는 북악산을 등지고 청계천을 바라보는 한양 도성의 정중앙으로, 모든 기운을 품고 조율하는 토(土) 기운과 행정·질서의 금(金) 기운이 중심을 잡는 공간입니다.'
  },
  {
    id: 'waterfront_major',
    label: '한강 · 해운대 · 광안리 · 수변/해안권',
    kw: ['한강', '반포한강', '뚝섬한강', '망원한강', '해운대', '광안리', '송도해수욕장', '강릉해변', '경포대', '속초해변', '청계천', '양재천'],
    ratios: { wood: 10, fire: 8, earth: 12, metal: 12, water: 58 },
    factors: [
      { axis: '자연 지형', title: '대규모 강·바다·수계 직접 인접', element: 'water', note: '탁 트인 수면과 물길의 순환이 압도적인 수(水) 기운을 형성' },
      { axis: '천기·미기후', title: '수변 습윤·냉각 및 개방풍', element: 'wood', note: '물 위를 스치는 바람과 수변 산책로가 기운 소통을 도움' },
      { axis: '지반 특성', title: '수변 평탄·모래 지반', element: 'earth', note: '물가 지반이 수기를 완충해 안정감을 제공' }
    ],
    summary: '대규모 물길과 탁 트인 수변에 맞닿아 수(水) 기운이 압도적으로 풍부한 득수(得水) 공간입니다. 막힌 열기를 식히고 유연한 사고와 휴식을 되찾기에 매우 좋습니다.'
  },
  {
    id: 'urban_forest',
    label: '서울숲 · 올림픽공원 · 수목원 (평지 녹지)',
    kw: ['서울숲', '올림픽공원', '보라매공원', '수목원', '화담숲', '선유도공원', '어린이대공원'],
    ratios: { wood: 54, fire: 8, earth: 20, metal: 4, water: 14 },
    factors: [
      { axis: '자연 지형', title: '울창한 평지 숲·수목 생태계', element: 'wood', note: '바위산이 아닌 생장·치유 중심의 대규모 녹지로 순수 목(木) 기운이 매우 강함' },
      { axis: '지형·지반', title: '평탄한 공원 대지', element: 'earth', note: '걷기 좋은 넓은 평지 지반이 토(土)의 편안함을 제공' },
      { axis: '수계 보조', title: '연못·강변 인접 수분 공급', element: 'water', note: '수생목(水生木)으로 숲의 생명력을 지탱함' }
    ],
    summary: '험준한 암산과 달리 평탄한 대지 위에 생명력 있는 수목이 넓게 펼쳐진 공간으로, 간기 소통과 재충전에 최적화된 순수 목(木) 기운이 중심을 이룹니다.'
  }
];

// ==========================================
// 4. 보안 유틸리티 (Rate Limit & Origin 검사)
// ==========================================
const ipRequestMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQ = 45;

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
  if (record.count >= RATE_LIMIT_MAX_REQ) return false;
  record.count += 1;
  return true;
}

function isOriginAllowed(req) {
  const allowedEnv = process.env.ALLOWED_ORIGINS;
  if (!allowedEnv) return true;
  const allowedList = allowedEnv.split(',').map(s => s.trim()).filter(Boolean);
  if (allowedList.length === 0) return true;
  const origin = req.headers.origin || '';
  const referer = req.headers.referer || '';
  return allowedList.some(domain => origin.startsWith(domain) || referer.startsWith(domain));
}

// ==========================================
// 5. 음식 오행 핵심 연산 엔진 (SSOT + 검증용 export)
// ==========================================
function sanitizeElement(el, fallback) {
  return ELEMENT_KEYS.includes(el) ? el : fallback;
}

export function normalizeRatios(raw) {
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

function applyDeltaVector(baseRatios, delta) {
  const next = {};
  ELEMENT_KEYS.forEach(k => {
    next[k] = Math.max(0, (Number(baseRatios[k]) || 0) + (Number(delta?.[k]) || 0));
  });
  return normalizeRatios(next);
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

export function analyzeFoodTextLocal(text, { servingTemp = 'warm', adjustments = [] } = {}) {
  const cleanText = String(text || '').trim();
  const compactText = cleanText.replace(/\s+/g, '');
  const sum = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  const matchedNotes = [];
  const breakdown = [];
  let matchCount = 0;
  let isExactCompound = false;

  const matchedDish = COMPOUND_DISH_DB.find(dish => dish.kw.some(k => compactText.includes(k)));
  if (matchedDish) {
    isExactCompound = matchedDish.kw.some(k => compactText === k);
    matchCount++;
    matchedNotes.push(matchedDish.note);
    if (Array.isArray(matchedDish.breakdown)) {
      breakdown.push(...matchedDish.breakdown);
    }

    if (isExactCompound) {
      ELEMENT_KEYS.forEach(el => sum[el] = matchedDish.ratios[el]);
    } else {
      ELEMENT_KEYS.forEach(el => sum[el] += matchedDish.ratios[el] * 2.2);
      const dishStripped = matchedDish.kw.reduce((acc, k) => acc.replace(k, ''), compactText);
      INGREDIENT_TOKENS.forEach(group => {
        const hitKw = group.kw.find(k => isKeywordValidMatch(dishStripped, k));
        if (hitKw) {
          matchCount++;
          matchedNotes.push(`${hitKw}(${OHAENG_META[group.primaryEl].short})`);
          breakdown.push({
            role: '추가 재료',
            item: hitKw,
            element: group.primaryEl,
            note: group.note
          });
          ELEMENT_KEYS.forEach(el => sum[el] += group.ratios[el] * 0.9);
        }
      });
    }
  } else {
    INGREDIENT_TOKENS.forEach(group => {
      const hitKw = group.kw.find(k => isKeywordValidMatch(cleanText, k));
      if (hitKw) {
        matchCount++;
        const isPrimary = PRIMARY_INGREDIENT_REGEX.test(hitKw);
        const weight = isPrimary ? 1.6 : 1.0;
        matchedNotes.push(group.note);
        breakdown.push({
          role: isPrimary ? '주재료(군)' : '부재료(신·좌사)',
          item: hitKw,
          element: group.primaryEl,
          note: group.note
        });
        ELEMENT_KEYS.forEach(el => sum[el] += group.ratios[el] * weight);
      }
    });
  }

  if (matchCount === 0) {
    return {
      matched: false,
      ratios: { wood: 20, fire: 20, earth: 30, metal: 15, water: 15 },
      notes: ['일반 복합 식단 (중앙 토기 중심 오행 균형)'],
      breakdown: [{ role: '기본 추정', item: cleanText || '복합 식단', element: 'earth', note: '미등록 식단 기본 균형' }]
    };
  }

  let ratios = normalizeRatios(sum);

  if (!isExactCompound) {
    const matchedCook = COOKING_MODIFIERS.find(m => m.regex.test(cleanText));
    if (matchedCook) {
      ratios = applyDeltaVector(ratios, matchedCook.delta);
      matchedNotes.push(`조리법 보정(${matchedCook.label})`);
      breakdown.push({
        role: '조리법(포제)',
        item: matchedCook.label,
        element: matchedCook.element,
        note: matchedCook.note
      });
    }
  }

  const tempMod = TEMP_MODIFIERS[servingTemp];
  if (tempMod && servingTemp !== 'warm') {
    ratios = applyDeltaVector(ratios, tempMod.delta);
    matchedNotes.push(`온도 보정(${tempMod.label})`);
    breakdown.push({
      role: '섭취 온도',
      item: tempMod.label,
      element: tempMod.element,
      note: tempMod.note
    });
  }

  if (Array.isArray(adjustments) && adjustments.length > 0) {
    adjustments.forEach(adjKey => {
      const chip = USER_ADJUSTMENT_CHIPS[adjKey];
      if (chip) {
        ratios = applyDeltaVector(ratios, chip.delta);
        breakdown.push({
          role: '사용자 보정',
          item: chip.label,
          element: chip.element,
          note: '실제 체감 특성 반영'
        });
      }
    });
  }

  return {
    matched: true,
    ratios,
    notes: [...new Set(matchedNotes)],
    breakdown: breakdown.slice(0, 6)
  };
}

export function evaluateHarmony(ratios, needEl, excessEl) {
  const needVal = ratios[needEl] || 0;
  const excessVal = ratios[excessEl] || 0;
  const parentEl = SANGSAENG_PARENT[needEl];
  const controllerEl = SANGGEUK_CONTROLLER[excessEl];
  const drainEl = SANGSAENG_CHILD[excessEl];
  const domKey = Object.entries(ratios).sort((a, b) => b[1] - a[1])[0][0];

  const parentVal = parentEl !== excessEl ? (ratios[parentEl] || 0) : 0;
  const controlVal = (controllerEl !== excessEl && controllerEl !== needEl) ? (ratios[controllerEl] || 0) : 0;
  const drainVal = (drainEl !== excessEl && drainEl !== needEl && drainEl !== parentEl) ? (ratios[drainEl] || 0) : 0;

  let score = 55
    + Math.round(needVal * 0.62)
    + Math.round(parentVal * 0.22)
    + Math.round(controlVal * 0.12)
    + Math.round(drainVal * 0.08)
    - Math.round(excessVal * 0.48);

  if (domKey === needEl) score += 7;
  if (domKey === excessEl && excessVal >= 40) score -= 9;

  const finalScore = Math.max(30, Math.min(98, score));

  const harmonyTags = [];
  if (needVal >= 25) {
    harmonyTags.push(`✨ ${OHAENG_META[needEl].name} 직접 보완 (+${needVal}%)`);
  }
  if (parentVal >= 20 && parentEl !== excessEl) {
    harmonyTags.push(`🔄 ${OHAENG_META[parentEl].short}생${OHAENG_META[needEl].short} 상생 보조`);
  }
  if (controllerEl && ratios[controllerEl] >= 25 && excessVal < 35) {
    harmonyTags.push(`⚖️ ${OHAENG_META[controllerEl].short}극${OHAENG_META[excessEl].short} 과잉 조절`);
  }
  if (excessVal >= 35) {
    harmonyTags.push(`⚠️ ${OHAENG_META[excessEl].name} 비중 높음 (${excessVal}%)`);
  }
  if (harmonyTags.length === 0) {
    harmonyTags.push(`🌿 오행 중립·균형 분포`);
  }

  return { score: finalScore, harmonyTags: harmonyTags.slice(0, 3) };
}

function getBadgeInfo(score) {
  if (score >= 78) return { level: 'high', label: '✨ 부족 기운을 채워주는 최상의 궁합' };
  if (score >= 58) return { level: 'mid',  label: '👍 무난하고 조화로운 식단' };
  return { level: 'low', label: '⚖️ 과잉 기운 조절이 필요한 식단' };
}

function buildFoodResponse({ name, ratios, notes, breakdown, serverTip, needEl, excessEl, userName, source }) {
  const normalized = normalizeRatios(ratios);
  const dominantKey = Object.entries(normalized).sort((a, b) => b[1] - a[1])[0][0];
  const dominantMeta = OHAENG_META[dominantKey];
  const { score, harmonyTags } = evaluateHarmony(normalized, needEl, excessEl);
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
    harmonyTags,
    badge,
    breakdown: breakdown || [],
    analysisDesc: desc,
    pairingTip: tip,
    source: source || 'ssot_local',
    standardLabel: '황제내경 육장육부·오행식 기미론 기준(SSOT)'
  };
}

// ==========================================
// 6. 위치·공간 풍수 v3 엔진 (SSOT + 거시방위 + AI 3축 + GIS 보조)
// ==========================================
async function fetchJsonSafe(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = deg => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calcBearingDeg(lat1, lng1, lat2, lng2) {
  const toRad = deg => (deg * Math.PI) / 180;
  const toDeg = rad => (rad * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2))
          - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function destinationPoint(lat, lng, distanceMeters, bearingDeg) {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distanceMeters * Math.cos(rad)) / 111320;
  const dLng = (distanceMeters * Math.sin(rad)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

// 서울 도성 중심(광화문) 기준 거시 방위 산출
function calcSeoulMacroDirection(lat, lng) {
  if (lat === null || lng === null) return null;
  const SEOUL_CENTER = { lat: 37.5720, lng: 126.9769 };
  const distM = haversineMeters(SEOUL_CENTER.lat, SEOUL_CENTER.lng, lat, lng);
  if (distM > 28000) return null; // 수도권 외곽은 거시 서울 방위 미적용

  const km = (distM / 1000).toFixed(1);
  if (distM <= 1800) {
    return {
      dirLabel: '중앙(中央)',
      element: 'earth',
      fact: `거시 방위: 서울 도성 중심권 (광화문 반경 ${km}km · 중앙 토기)`
    };
  }

  const deg = calcBearingDeg(SEOUL_CENTER.lat, SEOUL_CENTER.lng, lat, lng);
  if (deg >= 337.5 || deg < 22.5)   return { dirLabel: '정북방(北 · 현무)', element: 'water', fact: `거시 방위: 서울 중심축 기준 정북방 ${km}km (현무 · 수기)` };
  if (deg >= 22.5 && deg < 67.5)    return { dirLabel: '북동방(東北)',      element: 'wood',  fact: `거시 방위: 서울 중심축 기준 북동방 ${km}km (간방 · 목토)` };
  if (deg >= 67.5 && deg < 112.5)   return { dirLabel: '정동방(東 · 청룡)', element: 'wood',  fact: `거시 방위: 서울 중심축 기준 정동방 ${km}km (청룡 · 목기)` };
  if (deg >= 112.5 && deg < 157.5)  return { dirLabel: '남동방(東南)',      element: 'wood',  fact: `거시 방위: 서울 중심축 기준 남동방 ${km}km (손방 · 목화)` };
  if (deg >= 157.5 && deg < 202.5)  return { dirLabel: '정남방(南 · 주작)', element: 'fire',  fact: `거시 방위: 서울 중심축 기준 정남방 ${km}km (주작 · 화기)` };
  if (deg >= 202.5 && deg < 247.5)  return { dirLabel: '남서방(西南)',      element: 'earth', fact: `거시 방위: 서울 중심축 기준 남서방 ${km}km (곤방 · 화토)` };
  if (deg >= 247.5 && deg < 292.5)  return { dirLabel: '정서방(西 · 백호)', element: 'metal', fact: `거시 방위: 서울 중심축 기준 정서방 ${km}km (백호 · 금기)` };
  return { dirLabel: '북서방(西北)', element: 'metal', fact: `거시 방위: 서울 중심축 기준 북서방 ${km}km (건방 · 금수)` };
}

// 풍수 SSOT 명산·권역 매칭 (원본 검색어 + 역지오코딩 주소 + GPS 근접 좌표 모두 검사)
export function matchFengshuiSSOT({ rawQuery, resolvedAddress, lat, lng }) {
  const combined = `${rawQuery || ''} ${resolvedAddress || ''}`.toLowerCase().replace(/\s+/g, '');

  // 1) 키워드 직접 매칭
  for (const item of FENGSHUI_LANDMARK_SSOT) {
    if (item.kw.some(k => combined.includes(k.toLowerCase()))) {
      return item;
    }
  }

  // 2) 대표 명산·랜드마크 GPS 반경 근접 매칭 (예: 남산 정상에서 GPS 클릭 시)
  if (typeof lat === 'number' && typeof lng === 'number') {
    for (const item of FENGSHUI_LANDMARK_SSOT) {
      if (item.center) {
        const d = haversineMeters(lat, lng, item.center.lat, item.center.lng);
        if (d <= item.center.radiusM) {
          return item;
        }
      }
    }
  }
  return null;
}

// 주소 ↔ 좌표 변환 (원본 검색어 보존 + V-World 우선 + Nominatim 폴백)
async function resolveGeoLocation({ query, lat, lng }) {
  const vworldKey = process.env.VWORLD_API_KEY;
  let resolvedLat = typeof lat === 'number' && !Number.isNaN(lat) ? lat : null;
  let resolvedLng = typeof lng === 'number' && !Number.isNaN(lng) ? lng : null;
  const rawQuery = String(query || '').trim();
  let adminAddress = '';
  let geoSource = null;

  // A) 텍스트 입력 시 좌표 검색
  if ((resolvedLat === null || resolvedLng === null) && rawQuery) {
    if (vworldKey) {
      for (const searchType of ['place', 'district', 'address']) {
        const vwSearch = await fetchJsonSafe(
          `https://api.vworld.kr/req/search?service=search&request=search&version=2.0&crs=EPSG:4326&size=1&page=1&query=${encodeURIComponent(rawQuery)}&type=${searchType}&format=json&errorformat=json&key=${vworldKey}`
        );
        const item = vwSearch?.response?.result?.items?.[0];
        if (item?.point?.x && item?.point?.y) {
          resolvedLng = Number(item.point.x);
          resolvedLat = Number(item.point.y);
          adminAddress = item.address?.parcel || item.title || '';
          geoSource = 'V-World 지명검색';
          break;
        }
      }
    }
    if (resolvedLat === null || resolvedLng === null) {
      const nom = await fetchJsonSafe(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(rawQuery)}&countrycodes=kr&limit=1&accept-language=ko`,
        { headers: { 'User-Agent': 'OhaengDaily/3.0 (ohaeng-daily-app)' } }
      );
      if (Array.isArray(nom) && nom[0]?.lat && nom[0]?.lon) {
        resolvedLat = Number(nom[0].lat);
        resolvedLng = Number(nom[0].lon);
        geoSource = 'OSM Nominatim';
      }
    }
  }

  // B) 좌표 기반 행정동 역지오코딩
  if (resolvedLat !== null && resolvedLng !== null) {
    if (vworldKey) {
      const vwAddr = await fetchJsonSafe(
        `https://api.vworld.kr/req/address?service=address&request=getAddress&version=2.0&crs=epsg:4326&point=${resolvedLng},${resolvedLat}&format=json&type=both&zipcode=false&simple=false&key=${vworldKey}`
      );
      const result = vwAddr?.response?.result?.[0];
      if (result?.structure) {
        const s = result.structure;
        const addr = [s.level1, s.level2, s.level4A || s.level4L].filter(Boolean).join(' ');
        if (addr) {
          adminAddress = addr;
          geoSource = '국토부 V-World 역지오코딩';
        }
      }
    } else {
      const nomRev = await fetchJsonSafe(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${resolvedLat}&lon=${resolvedLng}&accept-language=ko`,
        { headers: { 'User-Agent': 'OhaengDaily/3.0 (ohaeng-daily-app)' } }
      );
      if (nomRev?.address) {
        const a = nomRev.address;
        const composed = [a.city || a.province || a.state, a.borough || a.county || a.city_district, a.quarter || a.suburb || a.neighbourhood || a.village]
          .filter(Boolean)
          .join(' ');
        if (composed) {
          adminAddress = composed;
          geoSource = 'OSM 역지오코딩';
        }
      }
    }
  }

  // 표시용 장소명: 검색어가 행정동과 다르면(예: '남산' -> '용산구 용산동2가') 둘 다 명확히 표시
  const isGpsPlaceholder = rawQuery.startsWith('현재 GPS');
  let displayName = adminAddress || rawQuery || '현재 머무는 공간';
  if (rawQuery && !isGpsPlaceholder && adminAddress && !adminAddress.includes(rawQuery)) {
    displayName = `${rawQuery} (${adminAddress})`;
  } else if (rawQuery && !isGpsPlaceholder && !adminAddress) {
    displayName = rawQuery;
  }

  return {
    lat: resolvedLat,
    lng: resolvedLng,
    rawQuery: isGpsPlaceholder ? '' : rawQuery,
    adminAddress,
    displayName,
    geoSource
  };
}

// Open-Meteo 8방위 실측 고도 링
async function fetchElevationRing(lat, lng) {
  const bearings = [
    { key: 'N',  deg: 0 },   { key: 'NE', deg: 45 },
    { key: 'E',  deg: 90 },  { key: 'SE', deg: 135 },
    { key: 'S',  deg: 180 }, { key: 'SW', deg: 225 },
    { key: 'W',  deg: 270 }, { key: 'NW', deg: 315 }
  ];

  const points = [{ lat, lng }];
  bearings.forEach(b => points.push(destinationPoint(lat, lng, 500, b.deg)));
  bearings.forEach(b => points.push(destinationPoint(lat, lng, 1500, b.deg)));

  const lats = points.map(p => p.lat.toFixed(5)).join(',');
  const lngs = points.map(p => p.lng.toFixed(5)).join(',');
  const data = await fetchJsonSafe(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`);
  const elevs = data?.elevation;
  if (!Array.isArray(elevs) || elevs.length < 17) return null;

  const centerElev = Math.round(elevs[0]);
  const ring500 = elevs.slice(1, 9);
  const ring1500 = elevs.slice(9, 17);

  const dirDeltas = {};
  bearings.forEach((b, i) => {
    dirDeltas[b.key] = Math.round(ring1500[i] - elevs[0]);
  });

  const allVals = [elevs[0], ...ring500, ...ring1500];
  const mean = allVals.reduce((a, b) => a + b, 0) / allVals.length;
  const variance = allVals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / allVals.length;
  const stdDev = Math.round(Math.sqrt(variance));

  const northAvgDelta = Math.round((dirDeltas.N + dirDeltas.NW + dirDeltas.NE) / 3);
  const southAvgDelta = Math.round((dirDeltas.S + dirDeltas.SE + dirDeltas.SW) / 3);
  const maxDirEntry = Object.entries(dirDeltas).sort((a, b) => b[1] - a[1])[0];

  let terrainType = '평탄 지형';
  if (centerElev >= 120 || stdDev >= 45) terrainType = '산악·고지대 지형';
  else if (stdDev >= 18) terrainType = '구릉·완경사 지형';

  const isBaesan = northAvgDelta >= 22 && (northAvgDelta - southAvgDelta) >= 15;

  return {
    centerElev,
    stdDev,
    terrainType,
    isBaesan,
    northAvgDelta,
    southAvgDelta,
    highestDir: maxDirEntry[0],
    highestDelta: maxDirEntry[1],
    dirDeltas
  };
}

// Open-Meteo 실시간 기상 조회
async function fetchLiveWeather(lat, lng) {
  const data = await fetchJsonSafe(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&timezone=Asia%2FSeoul`
  );
  const cur = data?.current;
  if (!cur) return null;

  const code = Number(cur.weather_code || 0);
  let skyLabel = '맑음';
  if (code >= 71 && code <= 86) skyLabel = '눈';
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) skyLabel = '비·소나기';
  else if (code >= 45 && code <= 48) skyLabel = '안개';
  else if (code >= 2 && code <= 3) skyLabel = '구름 많음·흐림';

  return {
    temp: Math.round(Number(cur.temperature_2m) * 10) / 10,
    humidity: Math.round(Number(cur.relative_humidity_2m)),
    precipitation: Number(cur.precipitation || 0),
    windSpeed: Math.round(Number(cur.wind_speed_10m) * 10) / 10,
    skyLabel
  };
}

// 국토부 V-World 용도지역 & 하천 수계 실측 조회
async function fetchVWorldSpatial(lat, lng) {
  const vworldKey = process.env.VWORLD_API_KEY;
  if (!vworldKey) return null;

  const pointFilter = encodeURIComponent(`POINT(${lng} ${lat})`);
  const [zoneRes, riverRes] = await Promise.all([
    fetchJsonSafe(`https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_C_UQ111&key=${vworldKey}&format=json&size=10&geomFilter=${pointFilter}&buffer=350&crs=EPSG:4326`),
    fetchJsonSafe(`https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_C_WKMSTRM&key=${vworldKey}&format=json&size=5&geomFilter=${pointFilter}&buffer=1000&crs=EPSG:4326`)
  ]);

  const zoneFeatures = zoneRes?.response?.result?.featureCollection?.features || [];
  const riverFeatures = riverRes?.response?.result?.featureCollection?.features || [];

  const zoneNames = [...new Set(zoneFeatures.map(f => f?.properties?.uname).filter(Boolean))];
  const riverNames = [...new Set(riverFeatures.map(f => f?.properties?.riv_nm || f?.properties?.name).filter(Boolean))];

  const counts = { residential: 0, commercial: 0, industrial: 0, green: 0 };
  zoneNames.forEach(z => {
    if (/주거/.test(z)) counts.residential++;
    else if (/상업/.test(z)) counts.commercial++;
    else if (/공업/.test(z)) counts.industrial++;
    else if (/녹지|공원|보전|산림/.test(z)) counts.green++;
  });

  return {
    zoneNames: zoneNames.slice(0, 4),
    riverNames: riverNames.slice(0, 3),
    hasWaterNearby: riverNames.length > 0,
    counts
  };
}

// 실측 물리 팩트 정리 + 천기(날씨·절기) 미세 보정 벡터 계산
function buildSpatialFactsAndWeather({ elevation, weather, vworld, macroDir }) {
  const facts = [];
  const dataSources = [];

  if (macroDir) {
    facts.push(macroDir.fact);
  }

  if (vworld && (vworld.zoneNames.length > 0 || vworld.hasWaterNearby)) {
    dataSources.push('국토부 V-World 공간정보');
    if (vworld.zoneNames.length > 0) facts.push(`용도지역(V-World): ${vworld.zoneNames.join(', ')}`);
    if (vworld.hasWaterNearby) facts.push(`반경 1km 수계(V-World): ${vworld.riverNames.join(', ')} 인접 (득수 지형)`);
  }

  if (elevation) {
    dataSources.push('Open-Meteo 8방위 실측 고도');
    facts.push(`실측 고도: 해발 ${elevation.centerElev}m (${elevation.terrainType}, 기복 σ=${elevation.stdDev}m)`);
    if (elevation.isBaesan) {
      facts.push(`형기 판별: 북측 1.5km 고도 +${elevation.northAvgDelta}m (실측 배산 지형)`);
    } else if (elevation.highestDelta >= 22) {
      const dirKor = { N: '북', NE: '북동', E: '동', SE: '남동', S: '남', SW: '남서', W: '서', NW: '북서' }[elevation.highestDir];
      facts.push(`주변 지세: ${dirKor}쪽 1.5km 지점이 +${elevation.highestDelta}m로 가장 높음`);
    }
  }

  // 천기(실시간 기상 + 절기) 벡터
  const month = new Date().getMonth() + 1;
  const seasonVec =
    month >= 3 && month <= 5  ? { wood: 42, fire: 18, earth: 18, metal: 12, water: 10, label: '봄(목기 생발)' } :
    month >= 6 && month <= 8  ? { wood: 14, fire: 46, earth: 18, metal: 12, water: 10, label: '여름(화기 왕성)' } :
    month >= 9 && month <= 11 ? { wood: 10, fire: 14, earth: 18, metal: 44, water: 14, label: '가을(금기 수렴)' } :
                                { wood: 10, fire: 8,  earth: 16, metal: 24, water: 42, label: '겨울(수기 응집)' };

  const weatherVec = { wood: seasonVec.wood, fire: seasonVec.fire, earth: seasonVec.earth, metal: seasonVec.metal, water: seasonVec.water };

  if (weather) {
    dataSources.push('Open-Meteo 실시간 기상');
    facts.push(`실시간 천기: ${weather.temp}°C · 습도 ${weather.humidity}% · 풍속 ${weather.windSpeed}m/s (${weather.skyLabel}, ${seasonVec.label})`);
    if (weather.precipitation > 0) weatherVec.water += 24;
    if (weather.humidity >= 75) { weatherVec.water += 10; weatherVec.earth += 10; }
    else if (weather.humidity <= 40) { weatherVec.metal += 14; weatherVec.fire += 6; }
    if (weather.temp >= 27) weatherVec.fire += 22;
    else if (weather.temp <= 4) { weatherVec.water += 16; weatherVec.metal += 8; }
    if (weather.windSpeed >= 5.5) weatherVec.wood += 16;
  } else {
    facts.push(`절기 기준: ${seasonVec.label}`);
  }

  return {
    facts,
    dataSources,
    weatherRatios: normalizeRatios(weatherVec),
    hasVWorld: Boolean(vworld && (vworld.zoneNames.length > 0 || vworld.hasWaterNearby))
  };
}

// 오프라인/AI 미응답 시 사용하는 중립적 풍수 폴백 ('산=목' 편향 완전 제거)
function buildNeutralFengshuiFallback({ elevation, vworld, macroDir, placeName }) {
  const vec = { wood: 16, fire: 16, earth: 22, metal: 16, water: 16 };
  const factors = [];

  if (macroDir) {
    vec[macroDir.element] += 22;
    factors.push({ axis: '거시 방위', title: macroDir.dirLabel, element: macroDir.element, note: macroDir.fact });
  }

  if (vworld && (vworld.zoneNames.length > 0 || vworld.hasWaterNearby)) {
    vec.earth += vworld.counts.residential * 18;
    vec.fire  += vworld.counts.commercial * 22;
    vec.metal += vworld.counts.industrial * 24 + vworld.counts.commercial * 8;
    vec.wood  += vworld.counts.green * 20;
    if (vworld.hasWaterNearby) {
      vec.water += 32;
      factors.push({ axis: '자연 지형', title: `${vworld.riverNames[0]} 수계 인접`, element: 'water', note: '반경 1km 수계 득수 지형' });
    }
    if (vworld.zoneNames.length > 0) {
      const topZone = vworld.zoneNames[0];
      const zEl = /상업/.test(topZone) ? 'fire' : /공업/.test(topZone) ? 'metal' : /녹지|공원/.test(topZone) ? 'wood' : 'earth';
      factors.push({ axis: '인문·물상', title: topZone, element: zEl, note: '국토부 용도지역 기준 도시 기능' });
    }
  } else if (/강|바다|호수|천|해변/.test(placeName)) {
    vec.water += 32;
    factors.push({ axis: '자연 지형', title: '수변·하천 인접', element: 'water', note: '물길 인접 득수 지형' });
  }

  if (elevation) {
    // 오성산체 구분: 급경사 험준 산지(σ>=45)는 화·금, 완만한 구릉은 토, 평탄 저지대는 토·수
    if (elevation.stdDev >= 45) {
      vec.fire += 16;
      vec.metal += 14;
      factors.push({ axis: '오성산체', title: '고지대·급경사 산체', element: 'fire', note: `해발 ${elevation.centerElev}m, 기복 σ=${elevation.stdDev}m (화·금 기세)` });
    } else if (elevation.stdDev >= 18) {
      vec.earth += 20;
      factors.push({ axis: '오성산체', title: '완만한 구릉 지세', element: 'earth', note: `해발 ${elevation.centerElev}m 완경사 육산(토)` });
    } else {
      vec.earth += 16;
      if (elevation.centerElev <= 22) vec.water += 12;
      factors.push({ axis: '오성산체', title: '평탄 대지 지세', element: 'earth', note: `해발 ${elevation.centerElev}m 평탄 지반(토)` });
    }
  }

  return {
    ratios: normalizeRatios(vec),
    factors: factors.slice(0, 3)
  };
}

// ==========================================
// 7. Gemini AI 호출 래퍼
// ==========================================
async function callGeminiJSON(apiKey, parts, temperature = 0.2) {
  const model = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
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

function calculateFromAIDecomposition(aiRes, servingTemp, adjustments) {
  const items = Array.isArray(aiRes?.ingredients) ? aiRes.ingredients : [];
  if (items.length === 0) return null;

  const roleWeights = { primary: 0.55, sauce: 0.28, sub: 0.17 };
  const roleLabels = { primary: '주재료(군)', sauce: '국물·양념(신)', sub: '부재료(좌사)' };
  const roleBuckets = { primary: [], sauce: [], sub: [] };

  items.forEach(item => {
    const role = roleWeights[item?.role] ? item.role : 'sub';
    roleBuckets[role].push(item);
  });

  const totalVec = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  const breakdown = [];
  let activeWeightSum = 0;

  Object.entries(roleBuckets).forEach(([role, list]) => {
    if (list.length === 0) return;
    activeWeightSum += roleWeights[role];
    const perItemWeight = roleWeights[role] / list.length;

    list.forEach(item => {
      const ingName = String(item.name || '').trim();
      const matchedGroup = INGREDIENT_TOKENS.find(g => g.kw.some(k => isKeywordValidMatch(ingName, k)));
      let itemRatios;
      let elKey;
      let note;

      if (matchedGroup) {
        itemRatios = matchedGroup.ratios;
        elKey = matchedGroup.primaryEl;
        note = `SSOT 일치 · ${matchedGroup.note}`;
      } else {
        elKey = sanitizeElement(item.element, 'earth');
        itemRatios = { wood: 10, fire: 10, earth: 10, metal: 10, water: 10 };
        itemRatios[elKey] = 60;
        note = item.reason || `AI 기미론 추정(${OHAENG_META[elKey].name})`;
      }

      ELEMENT_KEYS.forEach(k => {
        totalVec[k] += itemRatios[k] * perItemWeight;
      });
      breakdown.push({
        role: roleLabels[role],
        item: ingName || '식재료',
        element: elKey,
        note
      });
    });
  });

  if (activeWeightSum <= 0) return null;
  let ratios = normalizeRatios(totalVec);

  const cookText = String(aiRes.cookingMethod || aiRes.name || '');
  const matchedCook = COOKING_MODIFIERS.find(m => m.regex.test(cookText));
  if (matchedCook) {
    ratios = applyDeltaVector(ratios, matchedCook.delta);
    breakdown.push({
      role: '조리법(포제)',
      item: matchedCook.label,
      element: matchedCook.element,
      note: matchedCook.note
    });
  }

  const tempMod = TEMP_MODIFIERS[servingTemp];
  if (tempMod && servingTemp !== 'warm') {
    ratios = applyDeltaVector(ratios, tempMod.delta);
    breakdown.push({ role: '섭취 온도', item: tempMod.label, element: tempMod.element, note: tempMod.note });
  }
  if (Array.isArray(adjustments)) {
    adjustments.forEach(adjKey => {
      const chip = USER_ADJUSTMENT_CHIPS[adjKey];
      if (chip) {
        ratios = applyDeltaVector(ratios, chip.delta);
        breakdown.push({ role: '사용자 보정', item: chip.label, element: chip.element, note: '실제 체감 특성 반영' });
      }
    });
  }

  return { ratios, breakdown: breakdown.slice(0, 6) };
}

// ==========================================
// 8. 사용자 피드백 저장 (Supabase 선택 연동)
// ==========================================
async function saveFeedbackRecord(payload) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const record = {
    query: String(payload.query || '').slice(0, 80),
    rating: payload.rating === 'adjust' ? 'adjust' : 'up',
    adjustments: Array.isArray(payload.adjustments) ? payload.adjustments.slice(0, 6) : [],
    original_ratios: payload.originalRatios || null,
    adjusted_ratios: payload.adjustedRatios || null,
    serving_temp: String(payload.servingTemp || 'warm'),
    created_at: new Date().toISOString()
  };

  if (supabaseUrl && supabaseKey) {
    try {
      const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/ohaeng_food_feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(record)
      });
      if (res.ok) return { storedInDb: true, record };
    } catch (_) {}
  }

  console.log('[OHAENG_FEEDBACK]', JSON.stringify(record));
  return { storedInDb: false, record };
}

// ==========================================
// 9. 메인 핸들러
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
    // [C] 사용자 1초 피드백 저장 모드
    // ---------------------------------------------------------
    if (type === 'feedback') {
      const { storedInDb } = await saveFeedbackRecord(body);
      return res.status(200).json({
        ok: true,
        storedInDb,
        message: body.rating === 'up'
          ? '정확도 피드백이 기록되었습니다. 감사합니다!'
          : '보정 의견이 학습 대기열에 기록되었습니다.'
      });
    }

    // ---------------------------------------------------------
    // [A] 위치·공간 풍수 오행 판독 모드 v3
    //     (풍수 SSOT / 3축 구조화 판독 85% + 실측 천기 15%)
    // ---------------------------------------------------------
    if (type === 'location') {
      const { query, lat, lng } = body;

      // 1) 좌표 & 행정동 확정
      const geo = await resolveGeoLocation({ query, lat, lng });

      // 2) 실측 GIS 데이터 병렬 수집 (보조 팩트 및 천기 보정용)
      let elevation = null;
      let weather = null;
      let vworld = null;

      if (geo.lat !== null && geo.lng !== null) {
        [elevation, weather, vworld] = await Promise.all([
          fetchElevationRing(geo.lat, geo.lng),
          fetchLiveWeather(geo.lat, geo.lng),
          fetchVWorldSpatial(geo.lat, geo.lng)
        ]);
      }

      const macroDir = calcSeoulMacroDirection(geo.lat, geo.lng);
      const spatialMeta = buildSpatialFactsAndWeather({ elevation, weather, vworld, macroDir });

      // 3) 풍수 기준 오행 결정 (1순위: 명산·권역 풍수 SSOT / 2순위: Gemini 풍수 3축 판독 / 3순위: 중립 폴백)
      const ssotMatch = matchFengshuiSSOT({
        rawQuery: geo.rawQuery,
        resolvedAddress: geo.adminAddress,
        lat: geo.lat,
        lng: geo.lng
      });

      let baseRatios = null;
      let fengshuiFactors = [];
      let summary = null;
      let tip = null;
      const dataSources = [...spatialMeta.dataSources];

      if (ssotMatch) {
        dataSources.unshift('전통 풍수 권역 기준표(SSOT)');
        baseRatios = ssotMatch.ratios;
        fengshuiFactors = ssotMatch.factors;
        summary = ssotMatch.summary;

        // SSOT가 확정된 경우에도 현재 날씨·사용자 맞춤 팁만 가볍게 생성
        if (apiKey) {
          const tipPrompt = `당신은 대한민국 풍수·명리 전문가입니다.
확정 장소 '${ssotMatch.label}'의 핵심 해석은 "${ssotMatch.summary}"입니다.
현재 실측 팩트(${spatialMeta.facts.join(' / ')})와 사용자 기준(${userName}님, 보완 오행: ${OHAENG_META[needEl].name}, 주의 오행: ${OHAENG_META[excessEl].name})을 반영해, 이 공간에서 균형을 맞추는 구체적 행동 팁 1문장만 JSON으로 작성하세요.
{"tip": "1문장 팁"}`;
          try {
            const aiTip = await callGeminiJSON(apiKey, [{ text: tipPrompt }], 0.25);
            if (aiTip?.tip) tip = aiTip.tip;
          } catch (_) {}
        }
      } else if (apiKey) {
        // 미등록 지역: Gemini가 전통 풍수 3축(거시 방위·오성산체·인문 물상)을 구조화 판독
        const fengshuiPrompt = `당신은 대한민국 형기풍수(오성산체)·이기론(오방위)·현대 양택풍수 전문가입니다.
주어진 장소와 실측 지리 팩트를 바탕으로, 이 지역의 고유한 풍수 오행(목·화·토·금·수 합계 100)과 3축 판독 근거를 JSON으로 산출하세요.

[필수 준수 풍수 원칙 — 절대 단순 물리 공식으로 오판하지 마세요]
1. 산(山)이라고 무조건 목(木)으로 보지 마세요!
   - 뾰족한 암봉·화산·정남방·봉수대/첨탑(예: 남산·관악산) = 화(火) 주축
   - 거대 화강암 바위산(예: 북한산·도봉산·인왕산) = 금(金)·화(火) 중심
   - 흙이 두텁고 완만한 육산·구릉(예: 우면산) = 토(土) 중심
   - 평지 수목원·도심 숲(예: 서울숲) = 목(木) 주축
2. 도시 인문 물상을 정확히 반영하세요:
   - 교육·학원가·대학·창작·성장 = 목(木)
   - 번화가·문화·조명·방송·타워·트렌드·열기 = 화(火)
   - 정주 주거지·역사 중심지·평탄 대지 = 토(土)
   - 금융·대형 오피스·법조·관청·공업·철골 = 금(金)
   - 강·하천·호수·바다·항구·유통 수변 = 수(水)
3. 지역별 개성이 뚜렷하게 드러나도록 주축 오행을 명확히(보통 34~55%) 잡으세요. 다섯 오행을 20%씩 비슷하게 평탄화하지 마세요.

[대상 장소] ${geo.displayName}
[실측 보조 팩트] ${spatialMeta.facts.join(' / ') || '지명 기반 분석'}
[사용자 기준] ${userName}님 (보완 오행: ${OHAENG_META[needEl].name}, 주의 오행: ${OHAENG_META[excessEl].name})

반드시 아래 JSON 형식으로만 응답하세요:
{
  "baseRatios": { "wood": 20, "fire": 20, "earth": 20, "metal": 20, "water": 20 },
  "factors": [
    { "axis": "거시 방위", "title": "핵심 방위 특징", "element": "wood|fire|earth|metal|water", "note": "짧은 풍수 근거" },
    { "axis": "산형·지형", "title": "오성산체 또는 지형/수계 특징", "element": "wood|fire|earth|metal|water", "note": "짧은 풍수 근거" },
    { "axis": "인문·물상", "title": "지역 고유의 도시·역사 물상", "element": "wood|fire|earth|metal|water", "note": "짧은 풍수 근거" }
  ],
  "summary": "이 지역의 풍수 3축 특징과 실측 팩트를 연결한 설득력 있는 해석 2문장",
  "tip": "이 공간에서 사용자 보완 오행(${OHAENG_META[needEl].name}) 균형을 맞추는 구체적 행동 팁 1문장"
}`;
        try {
          const aiFs = await callGeminiJSON(apiKey, [{ text: fengshuiPrompt }], 0.2);
          if (aiFs?.baseRatios) {
            dataSources.unshift('풍수 3축(방위·산형·물상) 분석');
            baseRatios = normalizeRatios(aiFs.baseRatios);
            if (Array.isArray(aiFs.factors)) {
              fengshuiFactors = aiFs.factors.slice(0, 3).map(f => ({
                axis: String(f.axis || '풍수 근거'),
                title: String(f.title || ''),
                element: sanitizeElement(f.element, 'earth'),
                note: String(f.note || '')
              }));
            }
            summary = aiFs.summary || null;
            tip = aiFs.tip || null;
          }
        } catch (_) {}
      }

      if (!baseRatios) {
        dataSources.unshift('풍수 기본 지세 분석');
        const fb = buildNeutralFengshuiFallback({
          elevation,
          vworld,
          macroDir,
          placeName: geo.displayName
        });
        baseRatios = fb.ratios;
        fengshuiFactors = fb.factors;
      }

      // 4) 최종 합산: 땅의 고유 풍수 오행(85%) + 실시간 천기(15%) -> 본질 왜곡 원천 차단
      const blended = {};
      ELEMENT_KEYS.forEach(k => {
        blended[k] = baseRatios[k] * 0.85 + spatialMeta.weatherRatios[k] * 0.15;
      });
      const ratios = normalizeRatios(blended);

      const dominantKey = Object.entries(ratios).sort((a, b) => b[1] - a[1])[0][0];
      const dominantMeta = OHAENG_META[dominantKey];
      const needMeta = OHAENG_META[needEl];
      const { score: harmonyScore, harmonyTags } = evaluateHarmony(ratios, needEl, excessEl);

      const displayPlace = ssotMatch
        ? (geo.adminAddress && !ssotMatch.label.includes(geo.adminAddress) ? `${ssotMatch.label}` : ssotMatch.label)
        : geo.displayName;

      const crossMenus = RECOMMENDED_MENU_POOL[needEl] || RECOMMENDED_MENU_POOL.water;

      return res.status(200).json({
        place: displayPlace,
        adminAddress: geo.adminAddress || null,
        coords: geo.lat !== null ? { lat: Number(geo.lat.toFixed(5)), lng: Number(geo.lng.toFixed(5)) } : null,
        ratios,
        dominantKey,
        dominantLabel: `주축: ${dominantMeta.name} (${ratios[dominantKey]}%)`,
        harmonyScore,
        harmonyTags,
        fengshuiFactors,
        facts: spatialMeta.facts,
        dataSources: [...new Set(dataSources)],
        hasVWorld: spatialMeta.hasVWorld,
        elevationGrid: elevation ? {
          centerElev: elevation.centerElev,
          isBaesan: elevation.isBaesan,
          terrainType: elevation.terrainType,
          dirDeltas: elevation.dirDeltas
        } : null,
        weather,
        analysisDesc: summary || `'${displayPlace}' 공간은 방위·산형·인문 물상 기준 ${dominantMeta.name} 기운(${ratios[dominantKey]}%)이 중심을 이룹니다. ${userName}님의 보완 오행(${needMeta.name})과의 상생·균형 흐름을 고려해 머무시는 것이 좋습니다.`,
        actionTip: tip
          ? `💡 ${tip}`
          : `💡 추천 개운 행동: ${needMeta.name} 방위(${needMeta.dir})를 향해 잠시 심호흡하거나, ${needMeta.name} 기운을 보충하는 차와 식사를 곁들여 보세요.`,
        recommendedFoods: crossMenus.slice(0, 3)
      });
    }

    // ---------------------------------------------------------
    // [B] 걸신 · 음식/식재료 오행 판독 모드 v2
    // ---------------------------------------------------------
    const { imageBase64, mimeType, query, servingTemp = 'warm', adjustments = [] } = body;
    const cleanQuery = String(query || '').trim();

    if (!cleanQuery && !imageBase64) {
      return res.status(400).json({ error: '음식 이름 또는 사진을 입력해 주세요.' });
    }

    if (!imageBase64 && cleanQuery) {
      const localRes = analyzeFoodTextLocal(cleanQuery, { servingTemp, adjustments });
      if (localRes.matched) {
        return res.status(200).json(buildFoodResponse({
          name: cleanQuery,
          ratios: localRes.ratios,
          notes: localRes.notes,
          breakdown: localRes.breakdown,
          serverTip: null,
          needEl,
          excessEl,
          userName,
          source: 'ssot_local'
        }));
      }
    }

    if (apiKey) {
      const foodPrompt = `당신은 황제내경 육장육부·오행식 기미론 식재료 분해 전문가입니다.
제공된 음식 사진(또는 음식명)의 구성 재료를 실제 섭취 비중인 군신좌사(primary: 주재료, sauce: 국물/양념, sub: 부재료)로 정확히 분해하세요.

[필수 준수 오행식 기준 (이 분류를 절대 벗어나지 마세요)]
- fire(화): 고사리, 인삼, 취나물, 팥, 커피, 양고기, 상추, 쑥갓, 도라지, 곱창, 순대, 초콜릿, 짜장, 옥수수, 녹두, 숙주, 콩나물, 오이, 토마토, 오리고기, 장어, 버섯(표고·영지 제외)
- earth(토): 쌀·밥·떡, 시금치, 당근, 양배추, 브로콜리, 미나리, 감자, 소고기, 고구마, 호박, 꿀, 버터, 당면, 카레, 감, 바나나
- metal(금): 배추, 표고버섯, 와사비, 무, 배, 마늘, 양파, 파, 생강, 고추·고추장, 현미, 우유, 조개류, 흰살생선, 어묵
- water(수): 검은콩, 메밀, 대두, 두부, 된장, 청국장, 가지, 밤, 간장, 소금, 치즈, 돼지고기, 햄·베이컨, 오징어, 낙지, 해산물, 미역, 다시마, 김
- wood(목): 밀(면·빵·파스타·피자), 보리, 닭고기, 계란, 등푸른생선(고등어·참치), 부추, 깻잎, 김치, 참깨, 들깨, 식초, 키위, 딸기, 사과, 귤, 포도

반드시 아래 JSON 형식으로만 응답하세요:
{
  "name": "식별된 정확한 한국어 음식명",
  "cookingMethod": "구이/튀김/볶음/국·탕/찜/생식/발효 중 가장 가까운 조리법",
  "ingredients": [
    { "role": "primary", "name": "주재료 한국어명", "element": "wood|fire|earth|metal|water", "reason": "짧은 기미론 근거" },
    { "role": "sauce", "name": "양념/국물 한국어명", "element": "wood|fire|earth|metal|water", "reason": "짧은 근거" },
    { "role": "sub", "name": "부재료 한국어명", "element": "wood|fire|earth|metal|water", "reason": "짧은 근거" }
  ],
  "ratios": { "wood": 20, "fire": 20, "earth": 20, "metal": 20, "water": 20 },
  "summary": "핵심 기미론·오행 근거 1~2문장",
  "tip": "균형 식재료 추천 1문장"
}`;

      const parts = [{ text: `${foodPrompt}\n\n사용자 입력: ${cleanQuery || '사진 기반 자동 판별'}` }];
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
        if (aiRes) {
          const identifiedName = aiRes.name || cleanQuery || '이미지 판독 음식';
          const localCheck = analyzeFoodTextLocal(identifiedName, { servingTemp, adjustments });
          if (localCheck.matched && !imageBase64) {
            return res.status(200).json(buildFoodResponse({
              name: identifiedName,
              ratios: localCheck.ratios,
              notes: [aiRes.summary, ...localCheck.notes].filter(Boolean),
              breakdown: localCheck.breakdown,
              serverTip: aiRes.tip || null,
              needEl,
              excessEl,
              userName,
              source: 'ai_mapped_ssot'
            }));
          }

          const decomposed = calculateFromAIDecomposition(aiRes, servingTemp, adjustments);
          if (decomposed) {
            return res.status(200).json(buildFoodResponse({
              name: identifiedName,
              ratios: decomposed.ratios,
              notes: [aiRes.summary || 'AI 원재료 분해 · SSOT 기미론 계산 결과'],
              breakdown: decomposed.breakdown,
              serverTip: aiRes.tip || null,
              needEl,
              excessEl,
              userName,
              source: 'ai_decomposed_ssot'
            }));
          }

          if (aiRes.ratios) {
            return res.status(200).json(buildFoodResponse({
              name: identifiedName,
              ratios: aiRes.ratios,
              notes: [aiRes.summary || 'AI 기미론·오행 정밀 판독 결과'],
              breakdown: [],
              serverTip: aiRes.tip || null,
              needEl,
              excessEl,
              userName,
              source: 'ai_direct'
            }));
          }
        }
      } catch (_) {}
    }

    return res.status(200).json(buildFoodResponse({
      name: cleanQuery || '첨부한 식단',
      ratios: { wood: 20, fire: 20, earth: 30, metal: 15, water: 15 },
      notes: ['일반 복합 식단 (중앙 토기 중심 오행 균형)'],
      breakdown: [{ role: '기본 추정', item: cleanQuery || '복합 식단', element: 'earth', note: '일반 균형 식단' }],
      serverTip: null,
      needEl,
      excessEl,
      userName,
      source: 'fallback'
    }));
  } catch (err) {
    return res.status(500).json({ error: '분석 처리 중 일시적인 오류가 발생했습니다.' });
  }
}