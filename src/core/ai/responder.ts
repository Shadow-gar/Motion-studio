import { isBlankProject } from '../project/createProject';
import type { ProjectDocument } from '../../types/project';
import { GREETING, PRAISE, THANKS } from './intent';
import { EDIT_EXAMPLES } from './reviser';
import { summarizeProject } from './summary';
import { createMatcher } from './text';
import { THEMES } from './themes';

const CREATE_EXAMPLE = '“Video dọc 15 giây quảng cáo quán cà phê Mộc, phong cách ấm áp”';
const CAPABILITIES = [
  'Mình làm được 3 việc:',
  `• Tạo video mới từ mô tả — mỗi mô tả là một dự án riêng (#1, #2…). Ví dụ: ${CREATE_EXAMPLE}.`,
  '• Sửa video khi bạn nói “sửa …” hoặc bấm “Trả lời” trên video đó.',
  '• Trả lời câu hỏi về video và cách dùng app.',
].join('\n');

/** Answers a chat question without changing any project. */
export function answerQuestion(prompt: string, target: ProjectDocument | undefined, projects: ProjectDocument[]): string {
  const m = createMatcher(prompt);
  const current = target && !isBlankProject(target) ? target : undefined;

  if (m.whole(GREETING)) return `Chào bạn! Mình là trợ lý dựng video của Motion Studio. Bạn cứ mô tả video muốn làm, ví dụ ${CREATE_EXAMPLE}. Cần sửa thì nói “sửa …” hoặc bấm “Trả lời”.`;
  if (m.whole(THANKS) || m.whole(PRAISE)) return 'Rất vui vì bạn thích! Muốn chỉnh video vừa làm thì nói “sửa …”, còn mô tả mới thì mình tạo dự án mới.';
  if (m.has('bạn là ai|bạn là gì|ai đấy|who are you|mô hình gì|model gì|chatgpt|claude|gemini')) return 'Mình là trợ lý chạy ngay trong trình duyệt, hiểu yêu cầu bằng bộ quy tắc có sẵn — chưa phải mô hình AI lớn như ChatGPT. Vì vậy mình không gửi mô tả của bạn đi đâu, nhưng chỉ giỏi việc dựng và sửa video.';
  if (m.has('(?<!sản )xuất|export|mp4|render|download|tải (?:video|về|xuống)|chia sẻ|đăng (?:lên|tiktok|youtube|facebook)')) return 'App chưa xuất được file MP4. Deck 09 Export hiện chỉ lưu dự án dạng JSON để sao lưu.\nTạm thời: mở video, bấm nút toàn màn hình rồi dùng chức năng quay màn hình của điện thoại.';
  if (m.has('nhạc|music|âm thanh|audio|giọng đọc|lồng tiếng|voice')) return 'Mình chưa tự thêm nhạc hay giọng đọc. Bạn mở video → Import media → chọn file âm thanh; nó nằm ở track A1 và phát cùng video.';
  if (m.has('logo|hình ảnh|(?:chèn|thêm|kèm|đưa|dùng) (?:ảnh|hình)|ảnh của|footage|video của (?:tôi|mình)')) return 'Mở video → Import media → chọn ảnh hoặc video của bạn. File được đặt vào track V1: nằm trên nền, dưới lớp chữ.';
  if (m.has('mở video|xem video|xem lại|xem ở đâu|mở ở đâu|xem kiểu gì')) return 'Bấm “Mở video” trên thẻ dự án (trong khung chat hoặc mục “Dự án”). Video mở ở Deck 02 Video Editor và tự phát.';
  if (m.has('(?:xóa|xoá) dự án')) return 'Bấm nút thùng rác trên thẻ dự án (trong khung chat hoặc mục “Dự án”). Mình sẽ hỏi lại trước khi xóa.';
  if (m.has('tối đa|dài nhất|ngắn nhất|giới hạn|khung hình|tỉ lệ|tỷ lệ|kích thước|độ phân giải')) return 'Video dài từ 3 đến 120 giây (mặc định 15 giây), 30 FPS.\nKhung: ngang 16:9 (mặc định), dọc 9:16 (ghi “dọc”, TikTok, Reels, Shorts) hoặc vuông 1:1.';
  if (m.has('mất bao lâu|bao lâu (?:thì )?(?:xong|có|được)')) return 'Thường khoảng 6–10 giây một video, tùy số cảnh.';
  if (m.has('phong cách|style|theme|mẫu nào|kiểu nào')) return `Có ${Object.keys(THEMES).length} phong cách: ${Object.values(THEMES).map((theme) => theme.name).join(', ')}.\nGhi tên phong cách trong mô tả; nếu không ghi, mình tự chọn theo chủ đề.`;

  if (current && m.has('(?:video|dự án|clip|cái) (?:này|đó|hiện tại|vừa tạo|vừa rồi)|có gì|gồm (?:những )?gì|mấy cảnh|bao nhiêu (?:cảnh|track|clip|keyframe|hiệu ứng|effect|giây)|dài bao (?:nhiêu|lâu)|chữ gì')) {
    const info = summarizeProject(current);
    return [
      `“${current.name}”: ${info.seconds} giây, ${info.aspect}${info.theme ? `, phong cách ${info.theme}` : ''}${info.scenes ? `, ${info.scenes} cảnh` : ''}.`,
      info.headlines.length ? `Tiêu đề: ${info.headlines.map((text) => `“${text}”`).join(' → ')}.` : '',
      `Gồm ${info.tracks} track, ${info.clips} clip, ${info.keyframes} keyframe, ${info.effects} effect.`,
    ].filter(Boolean).join('\n');
  }
  if (m.has('(?:làm sao|làm thế nào|cách)(?:\\s+(?:để|nào để))?\\s+tạo')) return `Chỉ cần gõ mô tả rồi bấm Gửi, ví dụ: ${CREATE_EXAMPLE}. Bạn có thể ghi thêm thời lượng, khung dọc/ngang, phong cách, màu chữ, và đặt tiêu đề trong ngoặc kép.`;
  if (m.has('dự án|bao nhiêu video|các video|những video|danh sách|lịch sử')) {
    if (!projects.length) return `Bạn chưa có dự án AI nào. Thử mô tả: ${CREATE_EXAMPLE}.`;
    const listed = projects.slice(0, 8).map((project) => `• ${project.name}`);
    return [`Bạn có ${projects.length} dự án:`, ...listed, projects.length > listed.length ? '…' : '', 'Bấm “Dự án” ở đầu khung chat để mở lại.'].filter(Boolean).join('\n');
  }
  if (m.has('sửa|chỉnh|đổi|thay|xóa|xoá')) return `Nói “sửa …” để sửa video đang chọn, hoặc bấm “Trả lời” trên đúng video muốn sửa.\n${EDIT_EXAMPLES}`;
  if (m.has('được (?:\\S+ )?gì|giúp (?:được )?gì|chức năng|tính năng|hướng dẫn|cách dùng|làm sao|làm thế nào|help|what can you do')) return CAPABILITIES;
  return `Mình chưa trả lời được câu này — mình chỉ hiểu về việc tạo và sửa video trong app.\nNếu muốn tạo video về chủ đề đó, hãy ghi rõ, ví dụ: “Tạo video về ${prompt.trim().replace(/[?!.\s]+$/g, '').slice(0, 60)}”. Hoặc hỏi “Bạn làm được gì?”.`;
}
