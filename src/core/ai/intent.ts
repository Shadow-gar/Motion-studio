import type { Intent } from './plan';
import { createMatcher, detectAspect, detectDuration, extractQuotes, findColor, withoutQuotes } from './text';
import { detectStyle } from './themes';

const NOUN = '(?:video|vid|clip|intro|outro|trailer|story|reel|reels|shorts|dự án|quảng cáo|thiệp|slideshow|promo)';
const FILLER = '(?:\\s+(?:cho|giúp|giùm|hộ|tôi|mình|em|anh|chị|một|1|cái|đoạn|thêm|a|an|me|new|short|ngắn|mới))';
const DEMONSTRATIVE = '(?:này|đó|kia|vừa|hiện tại|trên|đấy)';
/** "tạo một video…", "cần intro…", "video mới" — but not "làm video này nhanh hơn". */
const CREATE = [
  `(?:tạo|làm|dựng|thiết kế|sản xuất|make|create|build|design|generate)${FILLER}{0,4}\\s+${NOUN}(?!\\s+${DEMONSTRATIVE})`,
  `(?:muốn|cần)(?:\\s+(?:có|một|1|cái|thêm))*\\s+${NOUN}(?!\\s+${DEMONSTRATIVE})`,
  `cho\\s+(?:tôi|mình|em|anh|chị)\\s+(?:một|1|cái)?\\s*${NOUN}(?!\\s+${DEMONSTRATIVE})`,
  `${NOUN}\\s+(?:mới|khác)`,
  `new\\s+${NOUN}`,
].join('|');
const EDIT_VERB = '(?:sửa|chỉnh|đổi|thay|tăng|giảm|thêm|chèn|bớt|xóa|xoá|bỏ|gỡ|tắt|rút|kéo dài|chuyển(?!\\s+cảnh)|di chuyển|đưa|viết lại|làm lại|edit|change|update|add|remove|delete|increase|decrease|replace)';
const LEAD = '(?:(?:hãy|làm ơn|vui lòng|giúp (?:mình|tôi|em)|bạn ơi|bạn|ok|oke|okay|rồi|giờ|bây giờ|đẹp (?:đó|rồi|quá)|được rồi|hay quá|nhưng|mà|và|now|please|pls)[\\s,!.:]+)';
const COMPARATIVE = '(?:(?:to|lớn|nhỏ|nhanh|chậm|dài|ngắn|sáng|tối|đậm|rõ|đẹp|xịn|chuyên nghiệp|sinh động|nổi bật) hơn|faster|slower|bigger|smaller|longer|shorter)';
const REFERENCE = `(?:(?:video|dự án|clip|intro|cái|chỗ|đoạn|cảnh|phần|chữ|màu)\\s+${DEMONSTRATIVE}|vừa tạo|vừa rồi|vừa xong|ở đây)`;
/** "cảnh 2 …", "ở cảnh cuối …" point at part of an existing video. */
const SCENE = '(?:(?:ở|trong|của)\\s+(?:cảnh|đoạn|scene)\\s*(?:số\\s*)?(?:\\d+(?!\\s*(?:giây|s|phút))|đầu|cuối)|^(?:cảnh|đoạn|scene)\\s*(?:số\\s*)?(?:\\d+|đầu|cuối))';
const HOW_TO = '(?:làm sao|làm thế nào|làm cách nào|bằng cách nào|thế nào|như nào|ra sao|tại sao|vì sao|cách (?:tạo|làm|sửa|mở|xuất|tải|dùng|đổi|thêm)|how (?:do|to|can))';
const QUESTION = '(?:là gì|gì vậy|gì thế|cái gì|gì không|được gì|giúp gì|được không|được ko|bao nhiêu|bao lâu|mấy|ở đâu|khi nào|bạn là ai|what|which|where|why)';
export const GREETING = '(?:xin chào|chào|hello|hi|hey|alo)(?:\\s+(?:bạn|ai|nhé|nha|ad))?';
export const THANKS = '(?:cảm ơn|cám ơn|thank you|thanks|tks)(?:\\s+(?:bạn|ai|nhé|nha|nhiều))*';
export const PRAISE = '(?:ok|oke|okay|được rồi|được đấy|đẹp|hay|tuyệt|xịn|ổn|good|nice|wow|tốt|chuẩn)(?:\\s+(?:quá|lắm|đó|đấy|rồi|vậy|thế|nha|nhé|vời|bạn|ghê))*';

/**
 * Decides what a chat message asks for. A description always becomes a new project;
 * an existing one only changes when the user says so or replies to it.
 */
export function detectIntent(prompt: string, { replying, hasProject }: { replying: boolean; hasProject: boolean }): Intent {
  const bare = withoutQuotes(prompt.normalize('NFC'));
  const m = createMatcher(bare);
  const quoted = extractQuotes(prompt).length > 0;
  const duration = detectDuration(bare) !== undefined;
  if (m.has(HOW_TO)) return 'answer';
  if (m.whole(GREETING) || m.whole(THANKS) || m.whole(PRAISE)) return 'answer';
  const asks = m.text.endsWith('?') || m.has(QUESTION);
  // "Bạn có làm được video 3D không?" asks about ability; a request with details is still a request.
  if (asks && !quoted && !duration && m.starts('(?:bạn|ai|trợ lý)\\s+(?:có|làm)')) return 'answer';
  const creates = m.has(CREATE);
  const editsAtStart = m.starts(`${LEAD}*${EDIT_VERB}`) || m.has(`(?:nhưng|hãy|giúp (?:mình|tôi|em)|giờ|bây giờ)\\s+${EDIT_VERB}`);
  if (creates) return 'create';
  if (replying) return asks && !editsAtStart ? 'answer' : 'edit';
  const specifies = m.has(EDIT_VERB) || duration || Boolean(findColor(bare) || detectAspect(bare) || detectStyle(bare));
  const changes = m.has(COMPARATIVE) || ((m.has(REFERENCE) || m.has(SCENE)) && specifies);
  // "Chữ to hơn được không?" is a polite request, not a question about the app.
  const polite = m.has('(?:được không|được ko|đc không|đc ko|được chứ)');
  if (editsAtStart || (changes && (!asks || polite))) return 'edit';
  if (asks) return 'answer';
  // "chữ màu đỏ" with no subject of its own adjusts the current video.
  if (hasProject && !duration && !m.has(NOUN) && m.starts('(?:chữ|màu|nền|tiêu đề|phụ đề|nút)')) return 'edit';
  const describes = m.text.split(/\s+/).filter(Boolean).length >= 3 || quoted || duration || m.has(NOUN) || Boolean(detectStyle(bare) || detectAspect(bare));
  return describes ? 'create' : 'answer';
}
