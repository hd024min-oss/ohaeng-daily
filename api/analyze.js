export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: '서버에 GEMINI_API_KEY가 설정되지 않았습니다.' });
  }

  try {
    const { imageBase64, mimeType, query, mode } = req.body || {};

    const systemPrompt = `당신은 전통 명리학·본초학 기반 식재료 및 음식 판독 전문가입니다.
사용자가 보낸 사진이나 텍스트를 보고 정확한 품목명(예: 배, 무, 씀바귀, 민들레, 생 양갈비, 생 소고기 등)을 식별하고 오행 비율(wood, fire, earth, metal, water 합계 100)을 JSON으로 반환하세요.
- 배: 금(金) 45%, 수(水) 40%, 토(土) 15% (윤폐청열)
- 무: 금(金) 50%, 토(土) 25%, 수(水) 15%, 목(木) 10% (소화·하기)
- 씀바귀: 목(木) 40%, 화(火) 35%, 수(水) 20%, 토(土) 5% (고미 청열)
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