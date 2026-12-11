/**
 * 오행 데일리 비공개 백엔드 API v2 (Vercel Serverless Function)
 * ------------------------------------------------------------
 * [음식 엔진 v2]
 *  - 황제내경 육장육부·오행식 단일 기준표(SSOT) 유지
 *  - 조리법(포제) · 섭취 온도 · 사용자 보정 칩 매트릭스 적용
 *  - 상생(相生)·상극(相克) 기반 정밀 궁합 점수 및 원리 태그 산출
 *  - 군신좌사(君臣佐使) 재료 분해 리포트 생성
 *  - 사용자 1초 피드백 수집 (Supabase 선택 연동 / 서버 로그 폴백)
 *
 * [위치·공간 엔진 v2]
 *  - 국토교통부 V-World API(용도지역·하천 수계·정확한 행정동) 연동 (환경변수 VWORLD_API_KEY)
 *  - Open-Meteo 8방위 실측 고도 링(17개 좌표) 기반 배산임수·지형 기복 수학 판별 (무료, 키 불필요)
 *  - Open-Meteo 실시간 기상 + 절기 기반 천기(天氣) 결합 (무료, 키 불필요)
 *  - 객관적 물리 팩트(Facts)와 풍수·오행 해석(Interpretation) 분리 반환
 *  - 공간 × 개인 오행 교차 추천 음식 제공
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
  wood: 'water', // 수생목
  fire: 'wood',  // 목생화
  earth: 'fire', // 화생토
  metal: 'earth',// 토생금
  water: 'metal' // 금생수
};

const SANGGEUK_CONTROLLER = {
  wood: 'metal', // 금극목
  fire: 'water', // 수극화
  earth: 'wood', // 목극토
  metal: 'fire', // 화극금
  water: 'earth' // 토극수
};

const SANGSAENG_CHILD = {
  wood: 'fire',  // 목생화 (목 설기)
  fire: 'earth', // 화생토 (화 설기)
  earth: 'metal',// 토생금 (토 설기)
  metal: 'water',// 금생수 (금 설기)
  water: 'wood'  // 수생목 (수 설기)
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

// 사용자가 결과 카드에서 '🔧 보정' 칩을 눌렀을 때 즉시 적용되는 보정값
const USER_ADJUSTMENT_CHIPS = {
  more_broth:    { label: '짠맛·진한 육수(함미)', delta: { wood: -2, fire: -4, earth: 0, metal: -4, water: 10 }, element: 'water' },
  spicier:       { label: '매운맛 강함',          delta: { wood: -4, fire: 6, earth: -4, metal: 12, water: -6 }, element: 'metal' },
  grilled_fried: { label: '구이·튀김 열기', delta: { wood: -4, fire: 14, earth: 0, metal: -2, water: -8 }, element: 'fire' },
  cold_served:   { label: '차갑게 섭취',    delta: { wood: 0, fire: -10, earth: -2, metal: 4, water: 8 }, element: 'water' },
  sour_ferment:  { label: '신맛·발효 강함', delta: { wood: 12, fire: -4, earth: -6, metal: -2, water: 2 }, element: 'wood' },
  sweeter:       { label: '단맛·고소함 강함', delta: { wood: -4, fire: -2, earth: 12, metal: -4, water: -2 }, element: 'earth' }
};

// ==========================================
// 3. 보안 유틸리티 (Rate Limit & Origin 검사)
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
// 4. 음식 오행 핵심 연산 엔진 (SSOT + 검증용 export)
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

  // 1) 대표 복합 요리 매칭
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
    // 2) 단일·조합 식재료 매칭 (주재료 1.6배 · 부재료 1.0배 가중치)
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

  // 3) 조리법(포제) 보정 — 복합 요리 단일 정확 매칭에는 이미 조리법이 녹아있으므로 중복 적용 방지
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

  // 4) 섭취 온도 보정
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

  // 5) 사용자 보정 칩 즉시 반영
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

// 상생(相生)·상극(相克) 정밀 궁합 점수 및 원리 태그 계산
export function evaluateHarmony(ratios, needEl, excessEl) {
  const needVal = ratios[needEl] || 0;
  const excessVal = ratios[excessEl] || 0;
  const parentEl = SANGSAENG_PARENT[needEl];       // 희신 (보완 오행을 생해줌)
  const controllerEl = SANGGEUK_CONTROLLER[excessEl]; // 과잉 오행을 제어
  const drainEl = SANGSAENG_CHILD[excessEl];       // 과잉 오행을 부드럽게 설기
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

  // 상생·상극 원리 태그 생성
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
// 5. 위치·공간 실측 GIS 엔진 (V-World + Open-Meteo)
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

function destinationPoint(lat, lng, distanceMeters, bearingDeg) {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distanceMeters * Math.cos(rad)) / 111320;
  const dLng = (distanceMeters * Math.sin(rad)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

// 5-1. 주소 ↔ 좌표 변환 (V-World 우선, Nominatim 무료 폴백)
async function resolveGeoLocation({ query, lat, lng }) {
  const vworldKey = process.env.VWORLD_API_KEY;
  let resolvedLat = typeof lat === 'number' && !Number.isNaN(lat) ? lat : null;
  let resolvedLng = typeof lng === 'number' && !Number.isNaN(lng) ? lng : null;
  let placeName = String(query || '').trim();
  let geoSource = null;

  // A) 텍스트만 입력된 경우 -> 좌표 검색 (Forward Geocoding)
  if ((resolvedLat === null || resolvedLng === null) && placeName) {
    if (vworldKey) {
      for (const searchType of ['place', 'district', 'address']) {
        const vwSearch = await fetchJsonSafe(
          `https://api.vworld.kr/req/search?service=search&request=search&version=2.0&crs=EPSG:4326&size=1&page=1&query=${encodeURIComponent(placeName)}&type=${searchType}&format=json&errorformat=json&key=${vworldKey}`
        );
        const item = vwSearch?.response?.result?.items?.[0];
        if (item?.point?.x && item?.point?.y) {
          resolvedLng = Number(item.point.x);
          resolvedLat = Number(item.point.y);
          placeName = item.address?.parcel || item.title || placeName;
          geoSource = 'V-World 지명검색';
          break;
        }
      }
    }
    if (resolvedLat === null || resolvedLng === null) {
      const nom = await fetchJsonSafe(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(placeName)}&countrycodes=kr&limit=1&accept-language=ko`,
        { headers: { 'User-Agent': 'OhaengDaily/2.0 (ohaeng-daily-app)' } }
      );
      if (Array.isArray(nom) && nom[0]?.lat && nom[0]?.lon) {
        resolvedLat = Number(nom[0].lat);
        resolvedLng = Number(nom[0].lon);
        geoSource = 'OSM Nominatim';
      }
    }
  }

  // B) 좌표가 있는 경우 -> 정확한 행정동 역지오코딩 (Reverse Geocoding)
  if (resolvedLat !== null && resolvedLng !== null) {
    if (vworldKey) {
      const vwAddr = await fetchJsonSafe(
        `https://api.vworld.kr/req/address?service=address&request=getAddress&version=2.0&crs=epsg:4326&point=${resolvedLng},${resolvedLat}&format=json&type=both&zipcode=false&simple=false&key=${vworldKey}`
      );
      const result = vwAddr?.response?.result?.[0];
      if (result?.structure) {
        const s = result.structure;
        const adminAddr = [s.level1, s.level2, s.level4A || s.level4L].filter(Boolean).join(' ');
        if (adminAddr) {
          placeName = adminAddr;
          geoSource = '국토부 V-World 역지오코딩';
        }
      }
    } else if (!placeName || placeName.startsWith('현재 GPS')) {
      const nomRev = await fetchJsonSafe(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${resolvedLat}&lon=${resolvedLng}&accept-language=ko`,
        { headers: { 'User-Agent': 'OhaengDaily/2.0 (ohaeng-daily-app)' } }
      );
      if (nomRev?.address) {
        const a = nomRev.address;
        const composed = [a.city || a.province || a.state, a.borough || a.county || a.city_district, a.quarter || a.suburb || a.neighbourhood || a.village]
          .filter(Boolean)
          .join(' ');
        if (composed) {
          placeName = composed;
          geoSource = 'OSM 역지오코딩';
        }
      }
    }
  }

  return {
    lat: resolvedLat,
    lng: resolvedLng,
    placeName: placeName || '현재 머무는 공간',
    geoSource
  };
}

// 5-2. Open-Meteo 8방위 실측 고도 링 (17개 좌표 1회 호출 -> 배산임수·지형 기복 수학 판별)
async function fetchElevationRing(lat, lng) {
  const bearings = [
    { key: 'N',  label: '북',   deg: 0 },
    { key: 'NE', label: '북동', deg: 45 },
    { key: 'E',  label: '동',   deg: 90 },
    { key: 'SE', label: '남동', deg: 135 },
    { key: 'S',  label: '남',   deg: 180 },
    { key: 'SW', label: '남서', deg: 225 },
    { key: 'W',  label: '서',   deg: 270 },
    { key: 'NW', label: '북서', deg: 315 }
  ];

  const points = [{ lat, lng }]; // index 0 = center
  bearings.forEach(b => points.push(destinationPoint(lat, lng, 500, b.deg)));  // 1..8 (500m)
  bearings.forEach(b => points.push(destinationPoint(lat, lng, 1500, b.deg))); // 9..16 (1.5km)

  const lats = points.map(p => p.lat.toFixed(5)).join(',');
  const lngs = points.map(p => p.lng.toFixed(5)).join(',');
  const data = await fetchJsonSafe(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`);
  const elevs = data?.elevation;
  if (!Array.isArray(elevs) || elevs.length < 17) return null;

  const centerElev = Math.round(elevs[0]);
  const ring500 = elevs.slice(1, 9);
  const ring1500 = elevs.slice(9, 17);

  // 각 방위별 1.5km 고도차 (중심 대비)
  const dirDeltas = {};
  bearings.forEach((b, i) => {
    dirDeltas[b.key] = Math.round(ring1500[i] - elevs[0]);
  });

  // 표준편차(지형 기복) 계산
  const allVals = [elevs[0], ...ring500, ...ring1500];
  const mean = allVals.reduce((a, b) => a + b, 0) / allVals.length;
  const variance = allVals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / allVals.length;
  const stdDev = Math.round(Math.sqrt(variance));

  // 배산 판별: 북·북서·북동 평균 고도차 vs 남·남동·남서 평균 고도차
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

// 5-3. Open-Meteo 실시간 기상 조회 (천기)
async function fetchLiveWeather(lat, lng) {
  const data = await fetchJsonSafe(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&timezone=Asia%2FSeoul`
  );
  const cur = data?.current;
  if (!cur) return null;

  const code = Number(cur.weather_code || 0);
  let skyLabel = '맑음';
  if (code >= 71 && code <= 86) skyLabel = '눈';
  else if (code >= 51 && code <= 67 || code >= 80 && code <= 99) skyLabel = '비·소나기';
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

// 5-4. 국토부 V-World 용도지역 & 하천 수계 실측 조회 (VWORLD_API_KEY 설정 시 작동)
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

// 5-5. 실측 물리 데이터 → 정량 공간 오행 벡터 변환 (지형·방위 80% + 천기 20%, 대비 강화)
function computeSpatialOhaeng({ placeName, envType, elevation, weather, vworld }) {
  const facts = [];
  const dataSources = [];

  // [1] 지형·용도 기본 벡터 (평탄화 방지를 위해 기본 깔림을 낮추고 환경 대비 강화)
  const envDefaults = {
    city:   { wood: 6,  fire: 34, earth: 16, metal: 30, water: 6 },
    nature: { wood: 52, fire: 8,  earth: 22, metal: 4,  water: 10 },
    water:  { wood: 10, fire: 4,  earth: 12, metal: 10, water: 58 }
  };
  const geoVec = { ...(envDefaults[envType] || envDefaults.city) };

  // V-World 실측 용도지역 & 수계 반영
  if (vworld && (vworld.zoneNames.length > 0 || vworld.hasWaterNearby)) {
    dataSources.push('국토부 V-World 공간정보');
    // V-World 실측값이 있으면 기본 깔림을 최소화하고 실제 토지 용도 중심으로 산출
    geoVec.wood = 6; geoVec.fire = 8; geoVec.earth = 10; geoVec.metal = 8; geoVec.water = 6;

    geoVec.earth += vworld.counts.residential * 22;
    geoVec.fire  += vworld.counts.commercial * 26;
    geoVec.metal += vworld.counts.commercial * 10 + vworld.counts.industrial * 28;
    geoVec.wood  += vworld.counts.green * 30;

    if (vworld.zoneNames.length > 0) {
      facts.push(`용도지역(V-World): ${vworld.zoneNames.join(', ')}`);
    }
    if (vworld.hasWaterNearby) {
      geoVec.water += 42;
      facts.push(`반경 1km 수계(V-World): ${vworld.riverNames.join(', ')} 인접 (득수 지형)`);
    }
  } else {
    // V-World 키 미설정 시 지명·지형 키워드 보조 반영
    if (/산|숲|공원|수목원|남산|북한산|우면|관악|청계/.test(placeName)) { geoVec.wood += 26; geoVec.fire = Math.max(4, geoVec.fire - 10); }
    if (/강|바다|해운대|호수|천|해변|한강|석촌|광안리|포구|나루/.test(placeName)) { geoVec.water += 36; geoVec.fire = Math.max(4, geoVec.fire - 10); }
    if (/강남|역삼|테헤란|종로|명동|여의도|판교|을지로|삼성동/.test(placeName)) { geoVec.metal += 18; geoVec.fire += 14; }
  }

  // Open-Meteo 8방위 실측 고도 반영 (형기론 오성산체 + 이기론 오방위 지세)
  if (elevation) {
    dataSources.push('Open-Meteo 8방위 실측 고도');
    facts.push(`실측 고도: 해발 ${elevation.centerElev}m (${elevation.terrainType}, 기복 σ=${elevation.stdDev}m)`);

    // 1) 오성산체 지형 기복 반영
    if (elevation.terrainType === '산악·고지대 지형') {
      geoVec.wood += 26;
      geoVec.fire += elevation.stdDev >= 55 ? 14 : 6; // 급경사·험준 지세(화성산체)
      geoVec.earth += 8;
    } else if (elevation.terrainType === '구릉·완경사 지형') {
      geoVec.earth += 22;
      geoVec.wood += 16;
    } else {
      // 평탄 저지대: 안정된 대지(토) + 수계 저지대 특성
      geoVec.earth += 16;
      if (elevation.centerElev <= 22) {
        geoVec.water += 14;
      }
    }

    // 2) 오방위(동=목, 남=화, 서=금, 북=수·배산) 실측 고도차 반영
    const d = elevation.dirDeltas || {};
    const dirNotes = [];
    if ((d.E || 0) >= 18 || (d.NE || 0) >= 22) {
      geoVec.wood += 14;
      dirNotes.push(`동측 고지(+${Math.max(d.E || 0, d.NE || 0)}m · 목기)`);
    }
    if ((d.S || 0) >= 20) {
      geoVec.fire += 12;
      dirNotes.push(`남측 고지(+${d.S}m · 화기)`);
    }
    if ((d.W || 0) >= 18 || (d.NW || 0) >= 22) {
      geoVec.metal += 12;
      dirNotes.push(`서측 고지(+${Math.max(d.W || 0, d.NW || 0)}m · 금기)`);
    }

    if (elevation.isBaesan) {
      geoVec.earth += 18;
      geoVec.wood += 10;
      facts.push(`형기 판별: 북측 1.5km 고도 +${elevation.northAvgDelta}m (실측 배산 지형 · 토목 안정)`);
    } else if (dirNotes.length > 0) {
      facts.push(`오방위 지세: ${dirNotes.join(', ')}`);
    } else if (elevation.highestDelta >= 22) {
      const dirKor = { N: '북', NE: '북동', E: '동', SE: '남동', S: '남', SW: '남서', W: '서', NW: '북서' }[elevation.highestDir];
      facts.push(`주변 지세: ${dirKor}쪽 1.5km 지점이 +${elevation.highestDelta}m로 가장 높음`);
    }
  }

  // [2] 실시간 기상 + 절기 천기(天氣) 벡터 (20%)
  const month = new Date().getMonth() + 1;
  const seasonVec =
    month >= 3 && month <= 5  ? { wood: 44, fire: 18, earth: 18, metal: 10, water: 10, label: '봄(목기 생발)' } :
    month >= 6 && month <= 8  ? { wood: 14, fire: 48, earth: 18, metal: 10, water: 10, label: '여름(화기 왕성)' } :
    month >= 9 && month <= 11 ? { wood: 10, fire: 14, earth: 18, metal: 44, water: 14, label: '가을(금기 수렴)' } :
                                { wood: 10, fire: 8,  earth: 14, metal: 24, water: 44, label: '겨울(수기 응집)' };

  const weatherVec = { wood: seasonVec.wood, fire: seasonVec.fire, earth: seasonVec.earth, metal: seasonVec.metal, water: seasonVec.water };

  if (weather) {
    dataSources.push('Open-Meteo 실시간 기상');
    facts.push(`실시간 천기: ${weather.temp}°C · 습도 ${weather.humidity}% · 풍속 ${weather.windSpeed}m/s (${weather.skyLabel}, ${seasonVec.label})`);

    if (weather.precipitation > 0) weatherVec.water += 26;
    if (weather.humidity >= 75) { weatherVec.water += 12; weatherVec.earth += 10; }
    else if (weather.humidity <= 40) { weatherVec.metal += 16; weatherVec.fire += 6; }

    if (weather.temp >= 27) weatherVec.fire += 24;
    else if (weather.temp <= 4) { weatherVec.water += 18; weatherVec.metal += 8; }

    if (weather.windSpeed >= 5.5) weatherVec.wood += 18;
  } else {
    facts.push(`절기 기준: ${seasonVec.label}`);
  }

  const normGeo = normalizeRatios(geoVec);
  const normWeather = normalizeRatios(weatherVec);

  // 지기(80%) + 천기(20%) 합산 후 대비(Contrast) 강화로 지역별 개성 부각
  const sharpened = {};
  ELEMENT_KEYS.forEach(k => {
    const raw = normGeo[k] * 0.8 + normWeather[k] * 0.2;
    sharpened[k] = Math.pow(Math.max(1, raw), 1.32);
  });

  return {
    ratios: normalizeRatios(sharpened),
    facts,
    dataSources: dataSources.length > 0 ? dataSources : ['지형 환경 프로파일'],
    hasVWorld: Boolean(vworld && (vworld.zoneNames.length > 0 || vworld.hasWaterNearby))
  };
}

// ==========================================
// 6. Gemini AI 호출 래퍼 (구조화 추출 & 실측 기반 해설)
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

// AI가 분해한 재료 리스트를 SSOT 기준표로 검증·재계산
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

  // 조리법 반영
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

  // 온도 및 보정 칩 반영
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
// 7. 사용자 피드백 저장 (Supabase 선택 연동)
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
    } catch (_) {
      // DB 오류 시 로그로 안전 전환
    }
  }

  // Supabase 미연결 시 Vercel Runtime Log에 구조화 JSON 기록
  console.log('[OHAENG_FEEDBACK]', JSON.stringify(record));
  return { storedInDb: false, record };
}

// ==========================================
// 8. 메인 핸들러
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
    // [C] 사용자 1초 피드백 저장 모드 (자가 진화 루프)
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
    // [A] 위치·공간 기운 측정 모드 (V-World + 8방위 고도 + 실시간 날씨)
    // ---------------------------------------------------------
    if (type === 'location') {
      const { query, lat, lng, envType } = body;

      // 1) 좌표 & 정확한 행정동 확정
      const geo = await resolveGeoLocation({ query, lat, lng });

      // 2) 실측 GIS 데이터 병렬 수집 (Open-Meteo 고도 + 날씨 + V-World 용도/수계)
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

      // 3) 정량 오행 비율 & 객관적 팩트 산출
      const spatial = computeSpatialOhaeng({
        placeName: geo.placeName,
        envType: envType || 'city',
        elevation,
        weather,
        vworld
      });

      const ratios = spatial.ratios;
      const dominantKey = Object.entries(ratios).sort((a, b) => b[1] - a[1])[0][0];
      const dominantMeta = OHAENG_META[dominantKey];
      const needMeta = OHAENG_META[needEl];
      const { score: harmonyScore, harmonyTags } = evaluateHarmony(ratios, needEl, excessEl);

      // 4) Gemini는 실측된 팩트와 확정 비율만을 근거로 풍수·생활 해설만 작성 (환각 방지)
      let summary = null;
      let tip = null;

      if (apiKey) {
        const interpretPrompt = `당신은 대한민국 형기풍수(形氣風水)·지리·오행 전문가입니다.
아래는 서버가 국토부 지리데이터·8방위 실측 고도·실시간 기상으로 이미 계산 완료한 팩트와 확정 오행 비율입니다.
숫자나 행정동을 새로 지어내지 말고, 주어진 팩트만을 근거로 자연스럽고 설득력 있는 해석을 작성하세요.

[확정 장소] ${geo.placeName}
[실측 팩트] ${spatial.facts.join(' / ')}
[확정 오행 비율] 목 ${ratios.wood}%, 화 ${ratios.fire}%, 토 ${ratios.earth}%, 금 ${ratios.metal}%, 수 ${ratios.water}% (주축: ${dominantMeta.name})
[사용자 기준] ${userName}님 (보완 오행: ${needMeta.name}, 주의 오행: ${OHAENG_META[excessEl].name})

반드시 아래 JSON으로만 응답하세요:
{
  "summary": "실측된 지형(고도/배산/용도지역)과 실시간 날씨를 연결해 이 공간의 기운을 설명하는 2문장",
  "tip": "이 공간에서 사용자 보완 오행(${needMeta.name}) 균형을 맞추는 구체적인 행동 팁 1문장"
}`;
        try {
          const aiInterp = await callGeminiJSON(apiKey, [{ text: interpretPrompt }], 0.25);
          if (aiInterp) {
            summary = aiInterp.summary || null;
            tip = aiInterp.tip || null;
          }
        } catch (_) {
          // 폴백 문구 사용
        }
      }

      // 5) 공간 × 음식 교차 추천 (사용자 보완 오행 우선 + 공간 과잉 억제)
      const crossMenus = RECOMMENDED_MENU_POOL[needEl] || RECOMMENDED_MENU_POOL.water;

      return res.status(200).json({
        place: geo.placeName,
        coords: geo.lat !== null ? { lat: Number(geo.lat.toFixed(5)), lng: Number(geo.lng.toFixed(5)) } : null,
        ratios,
        dominantKey,
        dominantLabel: `주축: ${dominantMeta.name} (${ratios[dominantKey]}%)`,
        harmonyScore,
        harmonyTags,
        facts: spatial.facts,
        dataSources: spatial.dataSources,
        hasVWorld: spatial.hasVWorld,
        elevationGrid: elevation ? {
          centerElev: elevation.centerElev,
          isBaesan: elevation.isBaesan,
          terrainType: elevation.terrainType,
          dirDeltas: elevation.dirDeltas
        } : null,
        weather,
        analysisDesc: summary || `'${geo.placeName}' 공간은 실측 지형과 현재 천기 기준으로 ${dominantMeta.name} 기운(${ratios[dominantKey]}%)이 중심을 이룹니다. ${userName}님의 보완 오행(${needMeta.name})과의 상생·균형 흐름을 고려해 머무시는 것이 좋습니다.`,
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

    // 1) 텍스트 조회 시 SSOT 로컬 DB 우선 매칭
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

    // 2) 이미지 판독 또는 미등록 신메뉴 -> Gemini 구조화 원재료 분해 후 SSOT 결정론적 계산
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
          // 먼저 식별된 이름으로 로컬 SSOT 재조회 (사진으로 '김치찌개'가 인식된 경우 SSOT 일관성 보장)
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

          // AI가 분해한 원재료 목록을 백엔드 SSOT 공식으로 결정론적 계산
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
      } catch (_) {
        // AI 호출 실패 시 안전 폴백
      }
    }

    // 3) 최종 안전 폴백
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