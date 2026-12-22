// These clips illustrate only the default questions. User-submitted URLs use their own capture.
export const clips = {
  hongyuan: {
    mp4: './assets/tours/hongyuan.mp4',
    webm: './assets/tours/hongyuan.webm',
    label: '호텔 다이닝 · 실제 화면 기반 영상',
  },
  travel: {
    mp4: './assets/tours/travel.mp4',
    webm: './assets/tours/travel.webm',
    label: '여행 · 예시 웹 화면 영상',
  },
  dental: {
    mp4: './assets/tours/dental.mp4?v=1222',
    webm: './assets/tours/dental.webm?v=1222',
    label: '병원 · 실제 화면 기반 영상',
  },
  gunsan: {
    mp4: './assets/tours/gunsan.mp4',
    webm: './assets/tours/gunsan.webm',
    label: '관광지 · 실제 화면 기반 영상',
  },
};

function frame(index, image, title, regions, height = 634) {
  return {
    index,
    image,
    title,
    example: true,
    width: 1280,
    height,
    visionTokens: 1105,
    items: regions.map(([label, value, box], i) => ({
      label,
      value,
      box,
      type: 'fact',
      time: Number(((index - 1 + (i + 0.5) / regions.length) * 1.91).toFixed(2)),
    })),
  };
}

export const examples = {
  dental: [
    frame(1, './assets/scenes/dental_1.jpg?v=1222', '서울탑플란트치과 첫 화면', [
      ['브랜드 제목', '서울탑플란트치과', [30, 56, 242, 36]],
      ['의료진', '통합치의학과 전문의 김찬영 대표원장', [390, 497, 500, 33]],
      ['상담 전화', '053-744-2804', [1180, 120, 60, 70]],
    ]),
    frame(2, './assets/scenes/dental_2.jpg?v=1222', '대표원장 소개', [
      ['대표원장', '김찬영 대표원장', [452, 140, 206, 46]],
      ['전문 분야', '서울대 치의학과, 통합치의학과 전문의', [452, 214, 370, 32]],
    ]),
    frame(3, './assets/scenes/dental_3.jpg?v=1222', '진료시간 안내', [
      ['월·화·금', '10:00 - 19:00, 접수 마감 18:00', [737, 195, 404, 34]],
      ['목요일 (야간)', '10:00 - 21:00, 접수 마감 20:00', [737, 231, 404, 34]],
      ['토요일', '10:00 - 14:00, 접수 마감 13:00', [737, 267, 424, 56]],
      ['수요일·일요일·공휴일', '휴무', [737, 368, 222, 34]],
      ['주차 안내', '건물 지하 주차타워, 1시간 30분 무료', [737, 432, 424, 52]],
    ]),
    frame(4, './assets/scenes/dental_4.jpg?v=1222', '목요일 야간 접수 마감', [
      ['야간 접수 마감', '목요일 야간 접수 마감 20:00', [132, 126, 874, 71]],
    ]),
  ],
  travel: [
    frame(1, './assets/scenes/travel_1.jpg', '여행 예시 · 규슈 온천 여행', [
      ['여행 상품', '규슈, 온천에서 쉬어가다', [60, 222, 652, 84]],
      ['여행 일정', '유후인 료칸 · 벳푸 온천 3박 4일', [60, 312, 550, 59]],
    ]),
    frame(2, './assets/scenes/travel_2.jpg', '여행 예시 · 상품 안내', [
      ['성인 1인 기준', '1,490,000원', [100, 385, 300, 65]],
      ['최소 출발 인원', '8명 이상', [460, 385, 290, 65]],
      ['추가 요금', '1인 객실 사용 시 380,000원 별도', [99, 472, 490, 52]],
    ]),
    frame(3, './assets/scenes/travel_3.jpg', '여행 예시 · 취소 및 환불 규정', [
      ['출발 30일 전까지', '계약금 전액 환불', [84, 190, 1096, 66]],
      ['출발 29일 ~ 20일 전', '여행 총액의 10%', [84, 259, 1096, 66]],
      ['출발 19일 ~ 10일 전', '여행 총액의 20%', [84, 328, 1096, 66]],
      ['출발 9일 ~ 4일 전', '여행 총액의 40%', [84, 397, 1096, 66]],
      ['출발 3일 전 ~ 당일', '여행 총액의 60%', [84, 466, 1096, 66]],
    ]),
    frame(4, './assets/scenes/travel_4.jpg', '여행 예시 · 위약금 구간', [
      ['취소 위약금', '출발 9일 ~ 4일 전 여행 상품 총액의 40%', [69, 275, 982, 84]],
    ]),
  ],
  gunsan: [
    frame(
      1,
      './assets/scenes/gunsan_1.jpg',
      '군산 여행 안내',
      [
        ['관광 안내', '군산 여행의 모든 것', [540, 76, 539, 89]],
        ['검색', '군산 관광지 검색', [492, 215, 617, 64]],
        ['메뉴', '관광지 · 음식점 · 숙소 · 코스', [493, 301, 613, 104]],
      ],
      633,
    ),
    frame(
      2,
      './assets/scenes/gunsan_2.jpg',
      '근대역사박물관 안내',
      [
        ['관광지', '근대역사박물관', [405, 149, 269, 47]],
        ['이용시간', '3~10월 09:00 - 18:00, 입장 마감 17:30', [420, 442, 359, 71]],
        ['동절기', '11~2월 09:00 - 17:00, 입장 마감 16:30', [420, 516, 249, 27]],
      ],
      633,
    ),
    frame(3, './assets/scenes/gunsan_3.jpg', '휴관일과 관람 시간', [
      ['휴관일', '매주 월요일과 1월 1일에 휴관합니다.', [284, 269, 681, 108]],
      ['이용시간', '3~10월 09:00 - 18:00, 입장 마감 17:30', [315, 438, 490, 108]],
    ]),
    frame(4, './assets/scenes/gunsan_4.jpg', '동절기 입장 마감', [
      ['동절기', '11~2월 09:00 - 17:00, 입장 마감 16:30', [188, 376, 732, 95]],
    ]),
  ],
};
