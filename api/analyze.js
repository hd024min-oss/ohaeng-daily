export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: '서버에 GEMINI_API_KEY가 설정되지 않았습니다.' });
  }

  try {
    const { type, imageBase64, mimeType, query, mode, lat, lng } = req.body || {};

    // 1. 위치 기운 측정 모드 (위경도 좌표 + 동네명 기반 한국 지형·풍수 AI 판독)
    if (type === 'location') {
      const hasCoords = typeof lat === 'number' && typeof lng === 'number';
      const targetDesc = hasCoords
        ? `위도 ${lat.toFixed(5)}, 경도 ${lng.toFixed(5)} (대한민국 GPS 좌표)`
        : `지역명: ${(query || '').trim()}`;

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
  "goodFor": "이 공간에서 유리한 활동 3가지",
  "tip": "이 공간에서 오행 균형을 맞추는 실용 팁 1문장"
}`;

      const locAiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${locPrompt}\n\n대상 위치: ${targetDesc}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          })
        }
      );

      const locData = await locAiRes.json();
      const locText = locData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!locText) {
        return res.status(502).json({ error: '위치 AI 응답을 해석하지 못했습니다.' });
      }
      return res.status(200).json(JSON.parse(locText));
    }

    // 2. 음식 · 식재료 비전 AI 판독 모드
    const systemPrompt = `당신은 전통 명리학·본초학 기반 식재료 및 음식 판독 전문가입니다.
사용자가 보낸 사진이나 텍스트를 보고 정확한 품목명(예: 배, 무, 씀바귀, 오리고기, 방어회, 고등어, 생 양갈비, 생 소고기 등)을 식별하고 오행 비율(wood, fire, earth, metal, water 합계 100)을 JSON으로 반환하세요.
- 배: 금(金) 45%, 수(水) 40%, 토(土) 15% (윤폐청열)
- 무: 금(金) 50%, 토(土) 25%, 수(水) 15%, 목(木) 10% (소화·하기)
- 씀바귀: 목(木) 40%, 화(火) 35%, 수(水) 20%, 토(土) 5% (고미 청열)
- 오리고기: 수(水) 55%, 토(土) 25%, 목(木) 10%, 화(火) 10% (동의보감 수금 凉性)
- 바다 생선·회(방어, 고등어 등): 수(水) 60%, 토(土) 20%, 목(木) 10%, 화(火) 5%, 금(金) 5%
- 양고기: 화(火) 70%, 토(土) 15%, 목(木) 10%, 수(水) 5% (대열 보양)
- 소고기: 토(土) 70%, 수(水) 15%, 화(火) 10%, 목(木) 5% (비위 보강)
반드시 아래 JSON 형식으로만 응답하세요:
{
  "name": "식별된 정확한 한국어 품목명",
  "stateType": "raw 또는 cooked",
  "stateLabel": "상태 설명",
  "ratios": { "wood": 20, "fire": 20, "earth": 20, "metal": 20, "water": 20 },
  "summary": "핵심 설명 1~2문장",
  "baseReason": "원재료 본초 근거",
  "cookingReason": "조리·생식 상태 반영 근거",
  "tip": "섭취 및 체질 팁"
}`;

    const parts = [{ text: `${systemPrompt}\n\n사용자 입력 텍스트: ${query || '없음'}\n분석 모드: ${mode || 'auto'}` }];
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType: mimeType || 'image/jpeg',
          data: imageBase64
        }
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
        })
      }
    );

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return res.status(502).json({ error: 'AI 응답을 해석하지 못했습니다.', raw: data });
    }

    return res.status(200).json(JSON.parse(text));
  } catch (err) {
    return res.status(500).json({ error: err.message || '서버 오류' });
  }
}
