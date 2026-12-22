/** English labels for Korean publishers shown on licensed-title cards. */
const PUBLISHER_EN: Record<string, string> = {
  김영사: "Gimmyoung Publishers",
  다봄: "Dabom",
  다빈치하우스: "Da Vinci House",
  다산: "Dasan Books",
  맛있는책: "Masitnun Books",
  반니: "Banni",
  밝은미래: "Bright Future",
  빌리버튼: "Billy Button",
  서삼독: "Seosamdok",
  수오서재: "Suo Books",
  시크릿하우스: "Secret House",
  위즈덤하우스: "Wisdom House",
  "지니의 서재": "Genie's Library",
  특별한서재: "Special Bookshelf",
  포레스트북스: "Forest Books",
  피카: "PICA",
  피카주니어: "PICA Junior",
  필름: "Film",
  현대지성: "Hyundae Jisung",
};

export function publisherLabel(
  koreanName: string | undefined,
  lang: "ko" | "en"
): string {
  const name = (koreanName || "").trim();
  if (!name) return "";
  if (lang === "ko") return name;
  return PUBLISHER_EN[name] || name;
}
